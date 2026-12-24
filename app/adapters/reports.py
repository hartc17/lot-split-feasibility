"""Saves reports to share by link, and loads them back."""

import logging
import uuid

from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.adapters.db import get_engine
from app.models import Report

_LOG = logging.getLogger(__name__)

# Anyone can save a report, so storage needs a ceiling: about 300 MB with these limits.
MAX_REPORTS = 1_000


class ReportsUnavailableError(Exception):
    """Reports cannot be saved or loaded right now. The message is safe to show."""


def save_report(label: str, request: dict, result: dict) -> Report:
    with _session() as session:
        try:
            if session.scalar(select(func.count()).select_from(Report)) >= MAX_REPORTS:
                raise ReportsUnavailableError(
                    "Report storage is full, so no new links can be made."
                )
            report = Report(label=label, request=request, result=result)
            session.add(report)
            session.commit()
        except SQLAlchemyError as exc:
            raise _unreachable(exc) from exc
        return report


def load_report(report_id: uuid.UUID) -> Report | None:
    with _session() as session:
        try:
            return session.get(Report, report_id)
        except SQLAlchemyError as exc:
            raise _unreachable(exc) from exc


def _session() -> Session:
    engine = get_engine()
    if engine is None:
        raise ReportsUnavailableError("Sharing needs a database, and none is connected.")
    return Session(engine, expire_on_commit=False)


def _unreachable(exc: SQLAlchemyError) -> ReportsUnavailableError:
    _LOG.warning("Report storage failed: %s", exc)
    return ReportsUnavailableError("Reports are not available right now. Try again in a minute.")
