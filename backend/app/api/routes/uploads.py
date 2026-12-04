"""Log file analysis and CSV batch incident dataset upload endpoints backed by MongoDB."""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from pymongo import DESCENDING
from pymongo.database import Database

from app.core.database import get_db
from app.core.security import AuthenticatedUser, get_current_user
from app.repositories.mongo import IncidentRepository, serialize_doc, utcnow
from app.schemas.schemas import LogUploadOut
from app.services.audit import record_audit_log
from app.services.csv_processor import SAMPLE_CSV_CONTENT, compute_upload_metadata, process_csv_upload
from app.services.log_parser import parse_log_content

router = APIRouter(prefix="/uploads", tags=["Logs & CSV Uploads"])


@router.get("/logs", response_model=list[LogUploadOut])
def list_log_uploads(
    search: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=25, ge=1, le=100),
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[LogUploadOut]:
    query: dict = {"user_id": current_user.id}
    if search:
        regex = {"$regex": search.strip(), "$options": "i"}
        query["$or"] = [{"filename": regex}, {"summary": regex}]
    uploads = db["log_uploads"].find(query).sort("created_at", DESCENDING).limit(limit)
    return [LogUploadOut(**serialize_doc(u)) for u in uploads]


@router.post("/logs", response_model=LogUploadOut, status_code=status.HTTP_201_CREATED)
async def upload_log_file(
    file: UploadFile = File(...),
    incident_id: str | None = Form(default=None),
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> LogUploadOut:
    if incident_id:
        IncidentRepository(db).get_owned(incident_id, current_user.id)

    raw_bytes = await file.read()
    filename = file.filename or "upload.log"
    try:
        parsed = parse_log_content(filename, raw_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    # Stateless processing in memory; persist metadata, checksum, and parsed entries in MongoDB
    upload_meta = compute_upload_metadata(filename=filename, content=raw_bytes)
    doc = {
        "user_id": current_user.id,
        "incident_id": incident_id or None,
        "filename": filename,
        **upload_meta,
        "created_at": utcnow(),
        **parsed,
    }
    res = db["log_uploads"].insert_one(doc)
    doc["_id"] = res.inserted_id

    record_audit_log(
        db,
        user_id=current_user.id,
        entity_type="log_upload",
        entity_id=str(res.inserted_id),
        action="upload_log",
        details={
            "filename": filename,
            "storage_mode": upload_meta["storage_mode"],
            "content_sha256": upload_meta["content_sha256"],
            "errors": parsed["error_count"],
        },
    )
    return LogUploadOut(**serialize_doc(doc))


@router.get("/csv/sample")
def download_sample_csv() -> Response:
    return Response(
        content=SAMPLE_CSV_CONTENT,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="rootcause_sample_incidents.csv"'},
    )


@router.post("/csv", status_code=status.HTTP_201_CREATED)
async def upload_csv_dataset(
    file: UploadFile = File(...),
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict:
    raw_bytes = await file.read()
    try:
        return process_csv_upload(
            db,
            user_id=current_user.id,
            filename=file.filename or "incidents.csv",
            content=raw_bytes,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
