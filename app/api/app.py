import pathlib

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.limits import RequestSizeLimit
from app.api.routes.buildings import router as buildings_router
from app.api.routes.feasibility import router as feasibility_router
from app.api.routes.geocode import router as geocode_router
from app.api.routes.parcels import router as parcels_router
from app.api.routes.parse import router as parse_router
from app.api.routes.reports import router as reports_router
from app.api.routes.split import router as split_router
from app.api.routes.zoning import router as zoning_router

_STATIC_DIR = pathlib.Path(__file__).parent.parent / "static"

app = FastAPI(
    title="Lot Split Feasibility API",
    version="0.3.0",
    description="Determine whether a residential parcel can be subdivided and how many lots it yields.",
)
app.add_middleware(RequestSizeLimit)

app.include_router(parse_router, prefix="/v1/parse")
app.include_router(feasibility_router, prefix="/v1/feasibility")
app.include_router(split_router, prefix="/v1/split")
app.include_router(buildings_router, prefix="/v1/buildings")
app.include_router(geocode_router, prefix="/v1/geocode")
app.include_router(parcels_router, prefix="/v1/parcels")
app.include_router(reports_router, prefix="/v1/reports")
app.include_router(zoning_router, prefix="/v1/zoning")


@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "version": "0.3.0"}


@app.get("/")
async def root() -> FileResponse:
    return FileResponse(_STATIC_DIR / "index.html")


@app.get("/r/{report_id}")
async def report_page(report_id: str) -> FileResponse:
    """The same page as "/". It loads the report itself, and says so if there is none."""
    # Reports are for whoever has the link, so they stay out of search engines.
    return FileResponse(_STATIC_DIR / "index.html", headers={"X-Robots-Tag": "noindex"})


# Serve CSS, JS, and other static assets at /static/*
app.mount("/static", StaticFiles(directory=_STATIC_DIR), name="static")
