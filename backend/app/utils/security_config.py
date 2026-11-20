"""
Startup security settings: allowed browser origins (CORS) and a check that
secrets are not weak. Values are never logged, only their names.
"""
import os
from urllib.parse import urlparse

# Browser origins allowed when CORS_ORIGINS is not set: local development only.
DEV_ORIGINS = [
    "http://localhost",
    "https://localhost",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
MIN_SECRET_LENGTH = 32


def allowed_origins():
    """
    CORS_ORIGINS="https://app.example.com,https://admin.example.com".
    Was "*" with credentials, which let any website call the API from a
    signed-in user's browser. CORS_ORIGINS="*" restores that explicitly.
    """
    raw = os.getenv("CORS_ORIGINS", "").strip()
    if raw == "*":
        return "*"
    if raw:
        return [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]
    return DEV_ORIGINS


def weak_secrets():
    """Names of secrets shorter than MIN_SECRET_LENGTH (the database password
    is read from DATABASE_URL)."""
    weak = []
    for name in ("SECRET_KEY", "JWT_SECRET_KEY", "INTERNAL_SERVICE_KEY"):
        if len(os.getenv(name, "")) < MIN_SECRET_LENGTH:
            weak.append(name)
    db_url = os.getenv("DATABASE_URL", "")
    if db_url:
        password = urlparse(db_url).password or ""
        if len(password) < 16:
            weak.append("POSTGRES_PASSWORD")
    return weak


def check_secrets(app, environment):
    """Refuse to start in prod with weak secrets; warn everywhere else."""
    weak = weak_secrets()
    if not weak:
        return
    message = (
        f"Weak or missing secrets: {', '.join(weak)} "
        f"(need {MIN_SECRET_LENGTH}+ random characters; database password 16+). "
        "Generate with: python -c \"import secrets; print(secrets.token_urlsafe(48))\""
    )
    if environment == "prod":
        raise RuntimeError(message)
    app.logger.warning(message)
