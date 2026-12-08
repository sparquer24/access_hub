"""
Startup security settings: allowed browser origins (CORS) and a check that
secrets are not weak. Values are never logged, only their names.
"""
import os
import re
from urllib.parse import urlparse

# Always allowed: localhost, 127.0.0.1 and private LAN addresses
# (10.x, 172.16-31.x, 192.168.x), http or https, on ANY port.
LOCAL_ORIGIN_PATTERN = (
    r"^https?://("
    r"localhost|127\.0\.0\.1|"
    r"10\.\d{1,3}\.\d{1,3}\.\d{1,3}|"
    r"192\.168\.\d{1,3}\.\d{1,3}|"
    r"172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}"
    r")(:\d+)?$"
)
_LOCAL_ORIGIN_RE = re.compile(LOCAL_ORIGIN_PATTERN)
MIN_SECRET_LENGTH = 32


def _configured_origins():
    raw = os.getenv("CORS_ORIGINS", "").strip()
    return [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]


def _server_name_pattern():
    """The public address nginx serves (SERVER_NAME), http or https, any port."""
    name = os.getenv("SERVER_NAME", "").strip().lower()
    if not name or name == "_":
        return None
    return rf"^https?://{re.escape(name)}(:\d+)?$"


def allowed_origins():
    """
    Origins for flask-cors: local/LAN hosts and SERVER_NAME on any port, plus any
    listed in CORS_ORIGINS="https://app.example.com,https://admin.example.com".
    CORS_ORIGINS="*" allows every website (not recommended with credentials).
    """
    configured = _configured_origins()
    if "*" in configured:
        return "*"
    server = _server_name_pattern()
    return configured + [LOCAL_ORIGIN_PATTERN] + ([server] if server else [])


def is_origin_allowed(origin):
    """Same rule as allowed_origins(), as a check for Socket.IO."""
    if not origin:
        return True  # non-browser clients send no Origin header
    configured = _configured_origins()
    if "*" in configured:
        return True
    origin = origin.rstrip("/")
    if origin in configured or _LOCAL_ORIGIN_RE.match(origin):
        return True
    server = _server_name_pattern()
    return bool(server and re.match(server, origin, re.IGNORECASE))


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
