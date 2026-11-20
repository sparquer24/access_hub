"""
Keeps the face index (Qdrant, via qdrant-api) in step with employee status:
deleted / deactivated employees are removed so the cameras stop recognizing them,
and reactivated employees are re-enrolled from their stored photos.

All calls run in a background thread: the employee change itself must never fail
or slow down because the face service is unreachable. Failures are logged; the
attendance endpoint also rejects inactive employees as a second line of defence.
"""
import os
import threading

import requests

from app.utils.logger import setup_logger

logger = setup_logger("face_index")

# Same env vars the enrollment code posts to; DELETE goes to <url>/<id>.
AMS_EMBEDDING_URL = os.environ.get("FASTAPI_EMBEDDING_URL", "http://localhost:8000/embedding_AMS")
VMS_EMBEDDING_URL = os.environ.get("FASTAPI_EMBEDDING_URL_VMS", "http://localhost:8000/embedding")

MAX_REENROLL_PHOTOS = 5


def _delete(url, label, entity_id):
    try:
        r = requests.delete(f"{url.rstrip('/')}/{entity_id}", timeout=10)
        r.raise_for_status()
        logger.info(f"[FACE_INDEX] Removed {r.json().get('deleted')} face vector(s) for {label} {entity_id}")
        return True
    except Exception as e:
        logger.error(f"[FACE_INDEX] FAILED to remove face vectors for {label} {entity_id}: {e}")
        return False


def remove_employee_face(employee_id):
    return _delete(AMS_EMBEDDING_URL, "employee", employee_id)


def remove_visitor_face(visitor_id):
    return _delete(VMS_EMBEDDING_URL, "visitor", visitor_id)


def stored_face_photos(entity_type, entity_id, limit=MAX_REENROLL_PHOTOS):
    """
    Most recent stored face photos for an entity (primary first), as base64 strings.
    Only photo/profile images are used; ID cards and signatures are skipped.
    """
    from app.models.image import Image  # local import: avoid circular imports at app start

    images = (
        Image.query.filter(
            Image.entity_type == entity_type,
            Image.entity_id == entity_id,
            Image.is_active.is_(True),
            Image.deleted.is_(False),
            Image.image_type.in_(("photo", "profile")),
        )
        .order_by(Image.primary.desc(), Image.created_at.desc())
        .limit(limit)
        .all()
    )
    return [img.image_base64 for img in images]


def _in_background(fn, *args, **kwargs):
    threading.Thread(target=fn, args=args, kwargs=kwargs, daemon=True).start()


def on_employee_removed(employee_id):
    """Call after an employee is deleted or deactivated (after commit)."""
    _in_background(remove_employee_face, employee_id)


def on_employee_reactivated(employee_id):
    """Call after an employee is reactivated (after commit): re-enroll from stored photos."""
    from app.models.employee import Employee
    from app.utils.face_enrollment_background import process_face_enrollment_background

    employee = Employee.query.filter_by(id=employee_id).first()
    photos = stored_face_photos("employee", employee_id)
    if not photos:
        logger.warning(f"[FACE_INDEX] Employee {employee_id} reactivated but has no stored photo; enroll a new one")
        return
    _in_background(process_face_enrollment_background, entity_id=employee_id, images_b64=photos,
                   organization_id=employee.organization_id if employee else None)
