"""
Camera URLs carry credentials (rtsp://user:password@host/...). These helpers keep them
out of API responses and logs.
"""
import re
from urllib.parse import urlsplit

_CREDENTIALS = re.compile(r"([a-z][a-z0-9+.-]*://)[^/@\s]+@", re.IGNORECASE)
MASK = "***"


def mask_url(url):
    """rtsp://admin:secret@10.0.0.5:554/stream -> rtsp://***@10.0.0.5:554/stream"""
    if not url:
        return url
    return _CREDENTIALS.sub(rf"\1{MASK}@", str(url))


def redact(text):
    """Mask every URL credential inside free text (error messages, GStreamer debug output)."""
    if text is None:
        return None
    return _CREDENTIALS.sub(rf"\1{MASK}@", str(text))


def is_masked(url):
    """True for a URL the API handed out masked; saving it back would destroy the real one."""
    return bool(url) and f"://{MASK}@" in url


def safe_source_config(config):
    """source_config without credentials (substream_url has the same ones as source_url)."""
    if not isinstance(config, dict):
        return config or {}
    return {k: (mask_url(v) if isinstance(v, str) and "://" in v else v) for k, v in config.items()}


def validate_stream_url(url):
    """Error message for an unusable camera stream URL, or None when it's fine."""
    if not url:
        return None
    parts = urlsplit(url.strip())
    if parts.scheme.lower() not in ("rtsp", "rtsps"):
        return "Stream URL must start with rtsp:// or rtsps://"
    if not parts.hostname:
        return "Stream URL has no host"
    try:
        parts.port  # raises on a non-numeric port
    except ValueError:
        return "Stream URL has an invalid port"
    return None
