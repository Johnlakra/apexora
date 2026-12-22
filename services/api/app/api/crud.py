"""Generic permissioned + audited CRUD router for simple library tables."""
from collections.abc import Callable
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.audit import audit, snapshot
from app.core.idempotency import Idempotency, idempotency_header
from app.core.permissions import Principal, require
from app.db.session import get_db
from app.schemas.common import Page
from app.services.notify import revalidate


def _coerce(column, raw: str):
    """Query strings are text; convert to the column's Python type (bool/int) so comparisons are typed."""
    try:
        py = column.type.python_type
    except NotImplementedError:
        return raw
    if py is bool:
        return raw.strip().lower() in ("1", "true", "yes")
    if py is int:
        try:
            return int(raw)
        except ValueError:
            raise HTTPException(422, "Filter value must be a number")
    return raw


def crud_router(
    *, prefix: str, tag: str, model, in_schema: type[BaseModel], out_schema: type[BaseModel], module: str,
    search: tuple[str, ...] = ("name",), order_by: str = "id", to_out: Callable[[Any], Any] | None = None,
    prepare: Callable[[Session, dict], dict] | None = None, revalidate_tags: list[str] | None = None,
    filters: tuple[str, ...] = (), include_list: bool = True,
) -> APIRouter:
    """include_list=False lets a module define its own richer GET list (e.g. suppliers' array filters)."""
    router = APIRouter(prefix=prefix, tags=[tag])
    conv = to_out or (lambda o: o)
    entity = model.__tablename__

    def list_items(
        db: Session = Depends(get_db), _: Principal = Depends(require(module, "list")),
        q: str | None = None, page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=500),
        filter_key: str | None = Query(None, alias="filter"), filter_value: str | None = None,
    ):
        stmt = select(model)
        if q:
            stmt = stmt.where(or_(*[getattr(model, f).ilike(f"%{q}%") for f in search]))
        if filter_key and filter_key in filters and filter_value is not None:
            stmt = stmt.where(getattr(model, filter_key) == _coerce(getattr(model, filter_key), filter_value))
        total = db.scalar(select(func.count()).select_from(stmt.subquery()))
        rows = db.scalars(stmt.order_by(getattr(model, order_by)).offset((page - 1) * page_size).limit(page_size)).unique().all()
        return {"items": [conv(r) for r in rows], "total": total, "page": page, "page_size": page_size}

    if include_list:
        router.add_api_route("", list_items, methods=["GET"], response_model=Page[out_schema])

    @router.get("/{item_id}", response_model=out_schema)
    def get_item(item_id: int, db: Session = Depends(get_db), _: Principal = Depends(require(module, "view"))):
        obj = db.get(model, item_id)
        if obj is None:
            raise HTTPException(404, f"{tag} not found")
        return conv(obj)

    @router.post("", response_model=out_schema, status_code=201)
    def create_item(body: in_schema, bg: BackgroundTasks, db: Session = Depends(get_db),
                    p: Principal = Depends(require(module, "create")),
                    idempotency_key: str | None = Depends(idempotency_header)):
        idem = Idempotency(db, scope=f"crud:{entity}", key=idempotency_key, user_id=p.id)
        prior = idem.begin()
        if prior is not None:
            existing = db.get(model, prior.entity_id) if prior.entity_id else None
            if existing is None:
                raise HTTPException(409, f"This {tag.lower()} was already created and has since been deleted")
            return conv(existing)
        data = body.model_dump()
        if prepare:
            data = prepare(db, data)
        obj = model(**data)
        if hasattr(obj, "created_by"):
            obj.created_by = p.id
        db.add(obj)
        db.flush()
        audit(db, actor_id=p.id, module=module, entity=entity, entity_id=obj.id, action="create", after=snapshot(obj), ip=p.ip)
        idem.finish(entity_id=obj.id)
        db.commit()
        db.refresh(obj)
        if revalidate_tags:
            bg.add_task(revalidate, revalidate_tags)
        return conv(obj)

    @router.put("/{item_id}", response_model=out_schema)
    def update_item(item_id: int, body: in_schema, bg: BackgroundTasks, db: Session = Depends(get_db),
                    p: Principal = Depends(require(module, "update"))):
        obj = db.get(model, item_id)
        if obj is None:
            raise HTTPException(404, f"{tag} not found")
        before = snapshot(obj)
        data = body.model_dump()
        if prepare:
            data = prepare(db, data | {"_id": item_id})
        data.pop("_id", None)
        for k, v in data.items():
            setattr(obj, k, v)
        if hasattr(obj, "updated_by"):
            obj.updated_by = p.id
        db.flush()
        audit(db, actor_id=p.id, module=module, entity=entity, entity_id=obj.id, action="update", before=before, after=snapshot(obj), ip=p.ip)
        db.commit()
        db.refresh(obj)
        if revalidate_tags:
            bg.add_task(revalidate, revalidate_tags)
        return conv(obj)

    @router.delete("/{item_id}", status_code=204)
    def delete_item(item_id: int, bg: BackgroundTasks, db: Session = Depends(get_db),
                    p: Principal = Depends(require(module, "delete"))):
        obj = db.get(model, item_id)
        if obj is None:
            raise HTTPException(404, f"{tag} not found")
        before = snapshot(obj)
        db.delete(obj)
        try:
            db.flush()
        except Exception:  # FK in use
            db.rollback()
            raise HTTPException(409, f"This {tag.lower()} is in use and cannot be deleted")
        audit(db, actor_id=p.id, module=module, entity=entity, entity_id=item_id, action="delete", before=before, ip=p.ip)
        db.commit()
        if revalidate_tags:
            bg.add_task(revalidate, revalidate_tags)

    return router
