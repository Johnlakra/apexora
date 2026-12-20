from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.audit import audit, snapshot
from app.core.permissions import Principal, permission_cache, require
from app.core.security import hash_password, revoke_all_for_user
from app.db.session import get_db
from app.models import Module, Role, RolePermission, User
from app.schemas.auth import ModuleOut, PermissionRow, RoleDetail, RoleIn, RoleOut, UserCreate, UserOut, UserUpdate
from app.schemas.common import Page

router = APIRouter(tags=["Users & Roles"])


def _roles(db: Session, ids: list[int]) -> list[Role]:
    roles = list(db.scalars(select(Role).where(Role.id.in_(ids)))) if ids else []
    if len(roles) != len(set(ids)):
        raise HTTPException(422, "Unknown role")
    return roles


@router.get("/users", response_model=Page[UserOut])
def list_users(db: Session = Depends(get_db), _: Principal = Depends(require("users", "list")),
               q: str | None = None, page: int = Query(1, ge=1), page_size: int = Query(50, le=200)):
    stmt = select(User)
    if q:
        stmt = stmt.where(or_(User.name.ilike(f"%{q}%"), User.email.ilike(f"%{q}%")))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    items = db.scalars(stmt.order_by(User.name).offset((page - 1) * page_size).limit(page_size)).all()
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.get("/users/options", response_model=list[UserOut])
def user_options(db: Session = Depends(get_db), _: Principal = Depends(require("leads", "list"))):
    """Active users for assignee pickers."""
    return db.scalars(select(User).where(User.is_active.is_(True)).order_by(User.name)).all()


@router.post("/users", response_model=UserOut, status_code=201)
def create_user(body: UserCreate, db: Session = Depends(get_db), p: Principal = Depends(require("users", "create"))):
    if db.scalar(select(User.id).where(User.email == body.email.lower())):
        raise HTTPException(409, "A user with this email already exists")
    roles = _roles(db, body.role_ids)
    if any(r.is_superuser for r in roles) and not p.perms.superuser:
        raise HTTPException(403, "Only a super admin can grant the super admin role")
    u = User(name=body.name, email=body.email.lower(), phone=body.phone, password_hash=hash_password(body.password),
             is_active=body.is_active, created_by=p.id)
    u.roles = roles
    db.add(u)
    db.flush()
    audit(db, actor_id=p.id, module="users", entity="app_user", entity_id=u.id, action="create", after=snapshot(u), ip=p.ip)
    db.commit()
    return u


@router.put("/users/{user_id}", response_model=UserOut)
def update_user(user_id: int, body: UserUpdate, db: Session = Depends(get_db), p: Principal = Depends(require("users", "update"))):
    u = db.get(User, user_id)
    if u is None:
        raise HTTPException(404, "User not found")
    before = snapshot(u)
    if body.name is not None:
        u.name = body.name
    if body.phone is not None:
        u.phone = body.phone
    if body.password:
        u.password_hash = hash_password(body.password)
        revoke_all_for_user(db, u.id)
    if body.role_ids is not None:
        roles = _roles(db, body.role_ids)
        if any(r.is_superuser for r in roles) and not p.perms.superuser:
            raise HTTPException(403, "Only a super admin can grant the super admin role")
        u.roles = roles
        u.perm_version += 1
    if body.is_active is not None:
        if u.id == p.id and not body.is_active:
            raise HTTPException(400, "You cannot disable your own account")
        u.is_active = body.is_active
        if not body.is_active:
            revoke_all_for_user(db, u.id)
    u.updated_by = p.id
    audit(db, actor_id=p.id, module="users", entity="app_user", entity_id=u.id, action="update", before=before, after=snapshot(u), ip=p.ip)
    db.commit()
    permission_cache.clear()
    return u


@router.get("/modules", response_model=list[ModuleOut])
def list_modules(db: Session = Depends(get_db), _: Principal = Depends(require("roles", "list"))):
    return db.scalars(select(Module).order_by(Module.sort_order)).all()


def _role_detail(r: Role) -> dict:
    return {
        "id": r.id, "name": r.name, "description": r.description, "is_system": r.is_system, "is_superuser": r.is_superuser,
        "permissions": [
            PermissionRow(module_key=rp.module.key, scope=rp.scope, **{f"can_{a}": getattr(rp, f"can_{a}") for a in
                          ("list", "view", "create", "update", "delete", "export", "publish", "assign")})
            for rp in sorted(r.permissions, key=lambda x: x.module.sort_order)
        ],
    }


@router.get("/roles", response_model=list[RoleOut])
def list_roles(db: Session = Depends(get_db), _: Principal = Depends(require("roles", "list"))):
    return db.scalars(select(Role).order_by(Role.id)).all()


@router.get("/roles/{role_id}", response_model=RoleDetail)
def get_role(role_id: int, db: Session = Depends(get_db), _: Principal = Depends(require("roles", "view"))):
    r = db.get(Role, role_id)
    if r is None:
        raise HTTPException(404, "Role not found")
    return _role_detail(r)


def _apply_permissions(db: Session, role: Role, rows: list[PermissionRow]) -> None:
    modules = {m.key: m for m in db.scalars(select(Module))}
    role.permissions.clear()
    db.flush()
    for row in rows:
        m = modules.get(row.module_key)
        if m is None:
            raise HTTPException(422, f"Unknown module {row.module_key}")
        role.permissions.append(RolePermission(module_id=m.id, **row.model_dump(exclude={"module_key"})))
    # bump perm_version of everyone with this role so clients refetch
    for u in db.scalars(select(User).join(User.roles).where(Role.id == role.id)):
        u.perm_version += 1


@router.post("/roles", response_model=RoleDetail, status_code=201)
def create_role(body: RoleIn, db: Session = Depends(get_db), p: Principal = Depends(require("roles", "create"))):
    if db.scalar(select(Role.id).where(Role.name == body.name)):
        raise HTTPException(409, "Role name already exists")
    r = Role(name=body.name, description=body.description, created_by=p.id)
    db.add(r)
    db.flush()
    _apply_permissions(db, r, body.permissions)
    audit(db, actor_id=p.id, module="roles", entity="role", entity_id=r.id, action="create", after=body.model_dump(), ip=p.ip)
    db.commit()
    permission_cache.clear()
    db.refresh(r)
    return _role_detail(r)


@router.put("/roles/{role_id}", response_model=RoleDetail)
def update_role(role_id: int, body: RoleIn, db: Session = Depends(get_db), p: Principal = Depends(require("roles", "update"))):
    r = db.get(Role, role_id)
    if r is None:
        raise HTTPException(404, "Role not found")
    if r.is_superuser:
        raise HTTPException(400, "The super admin role always has every permission")
    before = _role_detail(r)
    r.name, r.description, r.updated_by = body.name, body.description, p.id
    _apply_permissions(db, r, body.permissions)
    audit(db, actor_id=p.id, module="roles", entity="role", entity_id=r.id, action="update",
          before={"name": before["name"]}, after=body.model_dump(), ip=p.ip)
    db.commit()
    permission_cache.clear()
    db.refresh(r)
    return _role_detail(r)


@router.delete("/roles/{role_id}", status_code=204)
def delete_role(role_id: int, db: Session = Depends(get_db), p: Principal = Depends(require("roles", "delete"))):
    r = db.get(Role, role_id)
    if r is None:
        raise HTTPException(404, "Role not found")
    if r.is_system:
        raise HTTPException(400, "System roles cannot be deleted")
    db.delete(r)
    audit(db, actor_id=p.id, module="roles", entity="role", entity_id=role_id, action="delete", ip=p.ip)
    db.commit()
    permission_cache.clear()
