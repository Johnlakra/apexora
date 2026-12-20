"""RBAC: role x module x action (+ scope own/all). Pattern from DOJ-BE require_permission, with caching
and data scope. Super-user roles bypass checks (still audited)."""
import threading
import time
from dataclasses import dataclass, field

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db.session import get_db
from app.models import User

ACTIONS = ("list", "view", "create", "update", "delete", "export", "publish", "assign")
LETTER = {"list": "l", "view": "v", "create": "c", "update": "u", "delete": "d", "export": "x", "publish": "p", "assign": "a"}

_bearer = HTTPBearer(auto_error=False)


@dataclass
class PermissionSet:
    superuser: bool = False
    actions: dict[str, set[str]] = field(default_factory=dict)  # module -> {actions}
    scopes: dict[str, str] = field(default_factory=dict)  # module -> own|all

    def can(self, module: str, action: str) -> bool:
        return self.superuser or action in self.actions.get(module, set())

    def scope(self, module: str) -> str:
        return "all" if self.superuser else self.scopes.get(module, "own")

    def compact(self) -> dict[str, str]:
        return {m: "_".join(LETTER[a] for a in ACTIONS if a in acts) for m, acts in self.actions.items() if acts}


def build_permission_set(user: User) -> PermissionSet:
    ps = PermissionSet()
    for role in user.roles:
        if role.is_superuser:
            ps.superuser = True
        for rp in role.permissions:
            key = rp.module.key
            acts = ps.actions.setdefault(key, set())
            for a in ACTIONS:
                if getattr(rp, f"can_{a}"):
                    acts.add(a)
            # union of scopes: "all" wins
            if acts and (ps.scopes.get(key) != "all"):
                ps.scopes[key] = rp.scope
    return ps


class _Cache:
    def __init__(self, ttl: int = 60):
        self.ttl = ttl
        self._d: dict[int, tuple[int, float, PermissionSet]] = {}
        self._lock = threading.Lock()

    def get(self, user_id: int, perm_version: int) -> PermissionSet | None:
        with self._lock:
            hit = self._d.get(user_id)
            if hit and hit[0] == perm_version and hit[1] > time.monotonic():
                return hit[2]
        return None

    def put(self, user_id: int, perm_version: int, ps: PermissionSet) -> None:
        with self._lock:
            self._d[user_id] = (perm_version, time.monotonic() + self.ttl, ps)

    def clear(self) -> None:
        with self._lock:
            self._d.clear()


permission_cache = _Cache()


@dataclass
class Principal:
    user: User
    perms: PermissionSet
    ip: str | None = None
    scope: str = "all"  # scope for the module of the current route

    @property
    def id(self) -> int:
        return self.user.id


def get_principal(
    request: Request,
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> Principal:
    if creds is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    payload = decode_access_token(creds.credentials)
    user = db.get(User, int(payload["sub"]))
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account disabled")
    ps = permission_cache.get(user.id, user.perm_version)
    if ps is None:
        ps = build_permission_set(user)
        permission_cache.put(user.id, user.perm_version, ps)
    ip = request.client.host if request.client else None
    return Principal(user=user, perms=ps, ip=ip)


def require(module: str, action: str):
    if action not in ACTIONS:
        raise ValueError(f"Unknown action {action}")

    def dep(principal: Principal = Depends(get_principal)) -> Principal:
        if not principal.perms.can(module, action):
            raise HTTPException(status.HTTP_403_FORBIDDEN, f"Missing permission {module}:{action}")
        return Principal(user=principal.user, perms=principal.perms, ip=principal.ip, scope=principal.perms.scope(module))

    return dep
