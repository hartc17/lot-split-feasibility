"""Verify the engine stays pure: it may only import from a short list of modules without I/O."""

import ast
from pathlib import Path

import pytest

_ALLOWED = (
    "__future__",
    "collections",
    "dataclasses",
    "enum",
    "itertools",
    "math",
    "typing",
    "numpy",
    "pyproj",
    "shapely",
    "app.engine",
    "app.parsers.projection",
)


def _violations(source: str) -> list[str]:
    found = []
    for node in ast.walk(ast.parse(source)):
        if isinstance(node, ast.Import):
            modules = [alias.name for alias in node.names]
        elif isinstance(node, ast.ImportFrom):
            modules = ["." * node.level + (node.module or "")]
        elif isinstance(node, ast.Name) and node.id in ("open", "__import__"):
            modules = [node.id]
        else:
            continue
        found += [m for m in modules if not any(m == a or m.startswith(f"{a}.") for a in _ALLOWED)]
    return found


@pytest.mark.parametrize("path", sorted(Path("app/engine").rglob("*.py")), ids=lambda p: p.stem)
def test_engine_module_has_no_io(path):
    assert _violations(path.read_text(encoding="utf-8")) == []


@pytest.mark.parametrize(
    "source",
    [
        "import requests",
        "from sqlalchemy import select",
        "from app.models import Parcel",
        "from app.adapters.buildings import fetch_footprints",
        "import os.path",
        "data = open('parcel.json')",
    ],
)
def test_engine_isolation_check_catches_io(source):
    assert _violations(source) != []
