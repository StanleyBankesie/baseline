"""
Service-to-Service Authentication & Replay Protection Middleware.
Verifies X-Service-Key and optional HMAC-SHA256 signature (X-Request-Signature + X-Request-Timestamp).
"""

import hashlib
import hmac
import time
from fastapi import Request, HTTPException, status

from config import config


async def verify_service_auth(request: Request) -> str:
    """
    Validates internal service authentication from the Node.js backend.
    Returns the request_id for audit correlation.
    """
    request_id = request.headers.get("x-request-id") or f"bio-{int(time.time() * 1000)}"

    # Fail closed in production if BIOMETRIC_SERVICE_API_KEY is not configured
    if config.environment == "production" and not config.api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Biometric service authentication is not configured.",
        )

    if config.api_key:
        provided_key = request.headers.get("x-service-key", "")
        if not provided_key or not hmac.compare_digest(provided_key, config.api_key):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Unauthorized service credentials.",
            )

    # Optional HMAC-SHA256 timestamp + body signature verification for replay protection
    if config.hmac_secret:
        ts_raw = request.headers.get("x-request-timestamp", "")
        sig = request.headers.get("x-request-signature", "")
        if not ts_raw or not sig:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Missing request signature headers.",
            )
        try:
            ts = int(ts_raw)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid request timestamp.",
            )

        if abs(int(time.time()) - ts) > config.max_clock_skew_seconds:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Request timestamp outside allowed replay window.",
            )

        body_bytes = await request.body()
        signing_payload = f"{ts}.{request_id}.".encode("utf-8") + body_bytes
        expected_sig = hmac.new(
            config.hmac_secret.encode("utf-8"),
            signing_payload,
            hashlib.sha256,
        ).hexdigest()

        if not hmac.compare_digest(sig, expected_sig):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid request signature.",
            )

    return request_id
