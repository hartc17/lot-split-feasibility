import pathlib
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.adapters.db import get_engine
from app.api.routes.buildings import router as buildings_router
from app.api.routes.feasibility import router as feasibility_router
from app.api.routes.parse import router as parse_router
from app.api.routes.split import router as split_router

_STATIC_DIR = pathlib.Path(__file__).parent.parent / "static"


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
    yield
    get_engine().dispose()


app = FastAPI(
    title="Lot Split Feasibility API",
    version="0.3.0",
    description="Determine whether a residential parcel can be subdivided and how many lots it yields.",
    lifespan=lifespan,
)

app.include_router(parse_router, prefix="/v1/parse")
app.include_router(feasibility_router, prefix="/v1/feasibility")
app.include_router(split_router, prefix="/v1/split")
app.include_router(buildings_router, prefix="/v1/buildings")


@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "version": "0.3.0"}


@app.get("/")
async def root() -> FileResponse:
    return FileResponse(_STATIC_DIR / "index.html")


# Serve CSS, JS, and other static assets at /static/*
app.mount("/static", StaticFiles(directory=_STATIC_DIR), name="static")
