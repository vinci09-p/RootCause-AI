"""User profile and settings endpoints backed by MongoDB."""

from __future__ import annotations

from bson import ObjectId
from fastapi import APIRouter, Depends
from pymongo.database import Database

from app.core.database import get_db
from app.core.security import AuthenticatedUser, get_current_user
from app.repositories.mongo import serialize_doc, utcnow
from app.schemas.schemas import ProfileOut, ProfileUpdate
from app.services.audit import record_audit_log

router = APIRouter(prefix="/profile", tags=["Profile & Settings"])


@router.get("", response_model=ProfileOut)
def get_profile(
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ProfileOut:
    profile = db["profiles"].find_one({"user_id": current_user.id})
    if profile is None:
        now = utcnow()
        profile = {
            "user_id": current_user.id,
            "email": current_user.email,
            "full_name": current_user.full_name,
            "role": "Site Reliability Engineer",
            "organization": "RootCause Engineering",
            "avatar_url": None,
            "notification_preferences": {
                "critical_alerts": True,
                "anomaly_alerts": True,
                "daily_digest": False,
            },
            "created_at": now,
            "updated_at": now,
        }
        ins = db["profiles"].insert_one(profile)
        profile["_id"] = ins.inserted_id
    return ProfileOut(**serialize_doc(profile))


@router.patch("", response_model=ProfileOut)
def update_profile(
    payload: ProfileUpdate,
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ProfileOut:
    updates = payload.model_dump(exclude_unset=True)
    now = utcnow()

    profile = db["profiles"].find_one({"user_id": current_user.id})
    if profile is None:
        profile = {
            "user_id": current_user.id,
            "email": current_user.email,
            "full_name": current_user.full_name,
            "role": "Site Reliability Engineer",
            "organization": "RootCause Engineering",
            "avatar_url": None,
            "notification_preferences": {
                "critical_alerts": True,
                "anomaly_alerts": True,
                "daily_digest": False,
            },
            "created_at": now,
            "updated_at": now,
        }
        ins = db["profiles"].insert_one(profile)
        profile["_id"] = ins.inserted_id

    if updates:
        updates["updated_at"] = now
        db["profiles"].update_one({"user_id": current_user.id}, {"$set": updates})
        if "full_name" in updates and ObjectId.is_valid(current_user.id):
            db["users"].update_one(
                {"_id": ObjectId(current_user.id)},
                {"$set": {"full_name": updates["full_name"], "updated_at": now}},
            )
        record_audit_log(
            db,
            user_id=current_user.id,
            entity_type="profile",
            entity_id=current_user.id,
            action="update",
            details={"updated_fields": [k for k in updates.keys() if k != "updated_at"]},
        )

    refreshed = db["profiles"].find_one({"user_id": current_user.id})
    return ProfileOut(**serialize_doc(refreshed))
