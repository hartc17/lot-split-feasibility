"""A throwaway PostGIS database, built by the real migrations."""

import os
from collections.abc import Iterator

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, create_engine, make_url, text

_SERVER_URL = os.environ.get(
    "POSTGIS_TEST_URL", "postgresql://postgres:postgres@localhost:5432/postgres"
)
_TEST_DATABASE = "lotsplit_test"


def pytest_collection_modifyitems(items: list[pytest.Item]) -> None:
    for item in items:
        if "tests/postgis" in item.path.as_posix():
            item.add_marker(pytest.mark.postgis)


@pytest.fixture(scope="session")
def migrated_engine() -> Iterator[Engine]:
    server = create_engine(_SERVER_URL, isolation_level="AUTOCOMMIT")
    url = make_url(_SERVER_URL).set(database=_TEST_DATABASE)
    with server.connect() as connection:
        connection.execute(text(f"DROP DATABASE IF EXISTS {_TEST_DATABASE} WITH (FORCE)"))
        connection.execute(text(f"CREATE DATABASE {_TEST_DATABASE}"))
    engine = create_engine(url)
    with engine.begin() as connection:
        connection.execute(text("CREATE EXTENSION IF NOT EXISTS postgis"))

    config = Config("alembic.ini")
    with pytest.MonkeyPatch.context() as patch:
        patch.setenv("DATABASE_URL", url.render_as_string(hide_password=False))
        command.upgrade(config, "head")
        command.downgrade(config, "base")
        command.upgrade(config, "head")
    yield engine

    engine.dispose()
    with server.connect() as connection:
        connection.execute(text(f"DROP DATABASE {_TEST_DATABASE} WITH (FORCE)"))
    server.dispose()


@pytest.fixture
def database(migrated_engine: Engine, mocker) -> Engine:
    """The test database with no rows, used by the app in place of its own."""
    with migrated_engine.begin() as connection:
        connection.execute(text("TRUNCATE flood_zones, reports"))
    for module in ("flood_zones", "parcel_lookup", "reports", "zoning"):
        mocker.patch(f"app.adapters.{module}.get_engine", return_value=migrated_engine)
    return migrated_engine
