from datetime import datetime
from pydantic import BaseModel, EmailStr, Field
from app.schemas.common import ORM


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=200)
    remember: bool = False


class RoleBrief(ORM):
    id: int
    name: str


class UserOut(ORM):
    id: int
    name: str
    email: EmailStr
    phone: str | None = None
    is_active: bool
    avatar_url: str | None = None
    last_login_at: datetime | None = None
    roles: list[RoleBrief] = []


class SessionOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut
    permissions: dict[str, str]
    scopes: dict[str, str]
    superuser: bool
    perm_version: int


class ForgotIn(BaseModel):
    email: EmailStr


class ResetIn(BaseModel):
    token: str
    password: str = Field(min_length=8, max_length=200)


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=200)


class UserCreate(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    phone: str | None = None
    password: str = Field(min_length=8, max_length=200)
    role_ids: list[int] = []
    is_active: bool = True


class UserUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    phone: str | None = None
    password: str | None = Field(default=None, min_length=8, max_length=200)
    role_ids: list[int] | None = None
    is_active: bool | None = None


class ModuleOut(ORM):
    id: int
    key: str
    name: str
    group: str
    sort_order: int
    supports_scope: bool


class PermissionRow(BaseModel):
    module_key: str
    can_list: bool = False
    can_view: bool = False
    can_create: bool = False
    can_update: bool = False
    can_delete: bool = False
    can_export: bool = False
    can_publish: bool = False
    can_assign: bool = False
    scope: str = Field(default="all", pattern="^(own|all)$")


class RoleOut(ORM):
    id: int
    name: str
    description: str | None = None
    is_system: bool
    is_superuser: bool


class RoleDetail(RoleOut):
    permissions: list[PermissionRow] = []


class RoleIn(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    description: str | None = None
    permissions: list[PermissionRow] = []
