import uuid

from fastapi import APIRouter, HTTPException

from app.adapters.reports import ReportsUnavailableError, load_report, save_report
from app.api.routes.feasibility import run_feasibility
from app.api.schemas import FeasibilityRequest, ReportCreated, ReportRequest, ReportResponse

router = APIRouter(tags=["reports"])

MAX_REPORT_BYTES = 300_000


@router.post("", response_model=ReportCreated, status_code=201)
def create_report(body: ReportRequest) -> ReportCreated:
    """Run the analysis and save it. The result is never taken from the browser, so a link
    cannot show an answer this app did not give."""
    request = FeasibilityRequest(**body.model_dump(exclude={"label"}))
    result = run_feasibility(request)
    if len(request.model_dump_json()) + len(result.model_dump_json()) > MAX_REPORT_BYTES:
        raise HTTPException(status_code=413, detail="This parcel is too detailed to share.")
    try:
        report = save_report(
            body.label, request.model_dump(mode="json"), result.model_dump(mode="json")
        )
    except ReportsUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return ReportCreated(id=report.id)


@router.get("/{report_id}", response_model=ReportResponse)
def get_report(report_id: str) -> ReportResponse:
    try:
        report = load_report(uuid.UUID(report_id))
    except ValueError:
        report = None  # a mistyped link is a missing report, not a malformed request
    except ReportsUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    if report is None:
        raise HTTPException(status_code=404, detail="This report does not exist.")
    return ReportResponse(
        id=report.id,
        label=report.label,
        created_at=report.created_at,
        request=report.request,
        result=report.result,
    )
