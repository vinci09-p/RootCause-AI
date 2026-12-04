"""FastAPI JWT authentication routes backed by MongoDB Atlas."""

from __future__ import annotations

import logging
import secrets
from datetime import timedelta

from bson import ObjectId
from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import (
    AuthenticatedUser,
    create_access_token,
    create_refresh_token,
    decode_jwt_token,
    generate_secure_token,
    get_current_user,
    hash_password,
    hash_token,
    verify_password,
)
from app.repositories.mongo import serialize_doc, utcnow
from app.schemas.schemas import (
    AuthTokenResponse,
    ForgotPasswordRequest,
    LoginRequest,
    ProfileOut,
    RefreshRequest,
    RegisterRequest,
    ResetPasswordRequest,
    UserPublicOut,
)
from app.services.audit import record_audit_log

logger = logging.getLogger("rootcause.auth")
router = APIRouter(prefix="/auth", tags=["Authentication"])

REFRESH_COOKIE_NAME = "rc_refresh_token"


def _set_refresh_cookie(response: Response, refresh_token: str) -> None:
    settings = get_settings()
    samesite = "none" if (settings.is_production and settings.CROSS_SITE_COOKIES) else "lax"
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh_token,
        httponly=True,
        secure=settings.is_production,
        samesite=samesite,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
        path=f"{settings.API_V1_PREFIX}/auth",
    )


def _clear_refresh_cookie(response: Response) -> None:
    settings = get_settings()
    samesite = "none" if (settings.is_production and settings.CROSS_SITE_COOKIES) else "lax"
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        httponly=True,
        secure=settings.is_production,
        samesite=samesite,
        path=f"{settings.API_V1_PREFIX}/auth",
    )


def _issue_session(
    db: Database,
    response: Response,
    *,
    user_doc: dict,
) -> AuthTokenResponse:
    settings = get_settings()
    user_id = str(user_doc["_id"])
    jti = secrets.token_hex(16)
    access_token = create_access_token(
        user_id=user_id,
        email=user_doc["email"],
        role=user_doc.get("role", "engineer"),
    )
    refresh_token = create_refresh_token(user_id=user_id, jti=jti)

    db["users"].update_one(
        {"_id": user_doc["_id"]},
        {
            "$set": {
                "refresh_token_hash": hash_token(refresh_token),
                "updated_at": utcnow(),
            }
        },
    )
    _set_refresh_cookie(response, refresh_token)

    return AuthTokenResponse(
        access_token=access_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=UserPublicOut(**serialize_doc(user_doc, exclude={"password_hash", "refresh_token_hash", "reset_token_hash"})),
    )


@router.post("/register", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    response: Response,
    db: Database = Depends(get_db),
) -> AuthTokenResponse:
    email = payload.email.strip().lower()
    existing = db["users"].find_one({"email": email})
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    now = utcnow()
    user_doc = {
        "email": email,
        "password_hash": hash_password(payload.password),
        "full_name": payload.full_name.strip(),
        "role": "engineer",
        "is_active": True,
        "refresh_token_hash": None,
        "reset_token_hash": None,
        "reset_token_expires_at": None,
        "created_at": now,
        "updated_at": now,
    }
    try:
        res = db["users"].insert_one(user_doc)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        ) from exc

    user_doc["_id"] = res.inserted_id
    user_id = str(res.inserted_id)

    db["profiles"].insert_one(
        {
            "user_id": user_id,
            "email": email,
            "full_name": payload.full_name.strip(),
            "role": "Site Reliability Engineer",
            "organization": (payload.organization or "RootCause Engineering").strip(),
            "avatar_url": None,
            "notification_preferences": {
                "critical_alerts": True,
                "anomaly_alerts": True,
                "daily_digest": False,
            },
            "created_at": now,
            "updated_at": now,
        }
    )

    record_audit_log(
        db,
        user_id=user_id,
        entity_type="user",
        entity_id=user_id,
        action="register",
        details={"email": email},
    )

    return _issue_session(db, response, user_doc=user_doc)


@router.post("/login", response_model=AuthTokenResponse)
def login(
    payload: LoginRequest,
    response: Response,
    db: Database = Depends(get_db),
) -> AuthTokenResponse:
    email = payload.email.strip().lower()
    user_doc = db["users"].find_one({"email": email})

    if user_doc is None or not verify_password(payload.password, user_doc.get("password_hash", "")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user_doc.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This user account is deactivated.",
        )

    record_audit_log(
        db,
        user_id=str(user_doc["_id"]),
        entity_type="user",
        entity_id=str(user_doc["_id"]),
        action="login",
        details={"email": email},
    )

    return _issue_session(db, response, user_doc=user_doc)


@router.get("/me")
def get_me(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict:
    user_doc = db["users"].find_one({"_id": ObjectId(current_user.id)})
    if user_doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    profile_doc = db["profiles"].find_one({"user_id": current_user.id})
    if profile_doc is None:
        now = utcnow()
        profile_doc = {
            "user_id": current_user.id,
            "email": current_user.email,
            "full_name": user_doc.get("full_name"),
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
        ins = db["profiles"].insert_one(profile_doc)
        profile_doc["_id"] = ins.inserted_id

    return {
        "user": UserPublicOut(
            **serialize_doc(
                user_doc,
                exclude={"password_hash", "refresh_token_hash", "reset_token_hash"},
            )
        ),
        "profile": ProfileOut(**serialize_doc(profile_doc)),
    }


@router.post("/refresh", response_model=AuthTokenResponse)
def refresh_session(
    response: Response,
    payload: RefreshRequest | None = None,
    rc_refresh_token: str | None = Cookie(default=None, alias=REFRESH_COOKIE_NAME),
    db: Database = Depends(get_db),
) -> AuthTokenResponse:
    raw_token = rc_refresh_token or (payload.refresh_token if payload else None)
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing refresh token.",
        )

    decoded = decode_jwt_token(raw_token, expected_type="refresh")
    user_id = str(decoded["sub"])
    if not ObjectId.is_valid(user_id):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token.")

    user_doc = db["users"].find_one({"_id": ObjectId(user_id)})
    if (
        user_doc is None
        or not user_doc.get("is_active", True)
        or user_doc.get("refresh_token_hash") != hash_token(raw_token)
    ):
        _clear_refresh_cookie(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token is invalid or has been revoked.",
        )

    return _issue_session(db, response, user_doc=user_doc)


@router.post("/logout")
def logout(
    response: Response,
    rc_refresh_token: str | None = Cookie(default=None, alias=REFRESH_COOKIE_NAME),
    db: Database = Depends(get_db),
) -> dict:
    if rc_refresh_token:
        try:
            decoded = decode_jwt_token(rc_refresh_token, expected_type="refresh")
            user_id = str(decoded.get("sub", ""))
            if ObjectId.is_valid(user_id):
                db["users"].update_one(
                    {"_id": ObjectId(user_id)},
                    {"$set": {"refresh_token_hash": None, "updated_at": utcnow()}},
                )
        except HTTPException:
            pass

    _clear_refresh_cookie(response)
    return {"message": "Logged out successfully."}


@router.post("/forgot-password")
def forgot_password(
    payload: ForgotPasswordRequest,
    db: Database = Depends(get_db),
) -> dict:
    settings = get_settings()
    email = payload.email.strip().lower()
    user_doc = db["users"].find_one({"email": email})

    if user_doc is None:
        return {
            "message": "If an account exists for that email, a password reset token has been generated.",
            "email_configured": False,
        }

    raw_token = generate_secure_token()
    expires_at = utcnow() + timedelta(minutes=15)
    db["users"].update_one(
        {"_id": user_doc["_id"]},
        {
            "$set": {
                "reset_token_hash": hash_token(raw_token),
                "reset_token_expires_at": expires_at,
                "updated_at": utcnow(),
            }
        },
    )
    record_audit_log(
        db,
        user_id=str(user_doc["_id"]),
        entity_type="user",
        entity_id=str(user_doc["_id"]),
        action="forgot_password",
        details={"email": email},
    )

    if not settings.is_production:
        return {
            "message": (
                "Email delivery is not configured in development mode. "
                "Use the development-only reset token below within 15 minutes."
            ),
            "email_configured": False,
            "dev_reset_token": raw_token,
            "expires_in_minutes": 15,
        }

    logger.warning(
        "Password reset requested for %s, but outbound SMTP/email delivery is not configured.",
        email,
    )
    return {
        "message": (
            "Password reset token generated, but outbound email delivery is not configured on this server. "
            "Contact your workspace administrator."
        ),
        "email_configured": False,
    }


@router.post("/reset-password")
def reset_password(
    payload: ResetPasswordRequest,
    db: Database = Depends(get_db),
) -> dict:
    token_hash = hash_token(payload.token.strip())
    user_doc = db["users"].find_one({"reset_token_hash": token_hash})

    if user_doc is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired password reset token.",
        )

    expires_at = user_doc.get("reset_token_expires_at")
    now = utcnow()
    if expires_at is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Reset token has expired.")
    if expires_at.tzinfo is None:
        from datetime import timezone
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password reset token has expired.",
        )

    db["users"].update_one(
        {"_id": user_doc["_id"]},
        {
            "$set": {
                "password_hash": hash_password(payload.new_password),
                "reset_token_hash": None,
                "reset_token_expires_at": None,
                "refresh_token_hash": None,
                "updated_at": now,
            }
        },
    )
    record_audit_log(
        db,
        user_id=str(user_doc["_id"]),
        entity_type="user",
        entity_id=str(user_doc["_id"]),
        action="reset_password",
        details={},
    )
    return {"message": "Password has been reset successfully. Please sign in with your new password."}
