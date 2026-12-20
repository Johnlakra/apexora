"""Mounts every APIRouter found in app/api/v1 (under /v1) and app/api/public — DOJ-BE style auto-discovery."""
import importlib
import pkgutil

from fastapi import APIRouter, FastAPI

import app.api.public as public_pkg
import app.api.v1 as v1_pkg


def _collect(pkg) -> list[APIRouter]:
    routers = []
    for m in pkgutil.iter_modules(pkg.__path__):
        mod = importlib.import_module(f"{pkg.__name__}.{m.name}")
        r = getattr(mod, "router", None)
        if isinstance(r, APIRouter):
            routers.append(r)
    return routers


def mount(app: FastAPI) -> None:
    for r in _collect(v1_pkg):
        app.include_router(r, prefix="/v1")
    for r in _collect(public_pkg):
        app.include_router(r)
