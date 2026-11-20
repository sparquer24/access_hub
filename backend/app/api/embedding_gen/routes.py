import threading

from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required

from app.middlewares.rbac_middleware import require_permission
from app.utils.helpers import assert_org_access

from app.models import Employee, OrganizationVisitor
from app.utils.face_enrollment_background import process_face_enrollment_background
from app.utils.face_prototype import MAX_ENROLL_PHOTOS
from app.utils.generate_faceenrollment_background_vms import (
    process_face_enrollment_background_vms,
)


face_enroll_bp = Blueprint("face_enroll_bp", __name__, url_prefix="/api/v1")


def _parse_enroll_request():
    """
    Returns (entity_id, img_b64, images_b64, error_response).
    At least one photo is required, via img_b64 and/or images_b64.
    """
    data = request.get_json(silent=True) or {}
    entity_id = data.get("entity_id")
    img_b64 = data.get("img_b64")
    images_b64 = data.get("images_b64") or []

    if not isinstance(images_b64, list) or not all(isinstance(i, str) for i in images_b64):
        return None, None, None, (jsonify({"ok": False, "error": "images_b64 must be a list of base64 strings"}), 400)
    if not entity_id or not (img_b64 or images_b64):
        return None, None, None, (jsonify({"ok": False, "error": "entity_id and img_b64 (or images_b64) are required"}), 400)
    if len(images_b64) + (1 if img_b64 else 0) > MAX_ENROLL_PHOTOS:
        return None, None, None, (jsonify({"ok": False, "error": f"at most {MAX_ENROLL_PHOTOS} photos per enrollment"}), 400)
    return entity_id, img_b64, images_b64, None


def _organization_of(model, entity_id):
    """The person's organization; vectors are stored with it so cameras only match their own org."""
    entity = model.query.filter_by(id=entity_id).first()
    return entity.organization_id if entity else None


def _start(target, entity_id, img_b64, images_b64, organization_id):
    # Run heavy pipeline in background thread so API responds immediately
    threading.Thread(
        target=target,
        kwargs={"entity_id": entity_id, "img_b64": img_b64, "images_b64": images_b64,
                "organization_id": organization_id},
        daemon=True,
    ).start()


# --- Employee enrollment with a stored outcome -------------------------------
# Failures used to reach only the backend log. The outcome is now saved on the
# employee (face_enrollment_status / _error) so the app can show and retry it.

def _set_enrollment_status(employee_id, status, error=None, stored=None):
    from datetime import datetime
    from app.extensions import db
    employee = Employee.query.filter_by(id=employee_id).first()
    if not employee:
        return
    employee.face_enrollment_status = status
    employee.face_enrollment_error = (error or None) and str(error)[:255]
    employee.face_enrollment_updated_at = datetime.utcnow()
    if stored is not None:
        employee.face_photos_enrolled = stored
    db.session.commit()


def _enroll_employee_with_status(app, entity_id, photos, organization_id):
    import requests
    from app.extensions import db
    from app.utils.face_enrollment_background import FASTAPI_EMBEDDING_URL, logger
    from app.utils.face_prototype import enroll_photos

    with app.app_context():
        result = {}
        try:
            ok = enroll_photos(entity_id, photos, FASTAPI_EMBEDDING_URL, "employee_id", logger, "[ENROLL]",
                               organization_id=organization_id, result=result)
            if ok:
                _set_enrollment_status(entity_id, "enrolled", stored=result.get("stored"))
            else:
                _set_enrollment_status(entity_id, "failed", result.get("reason") or "No usable face found", stored=0)
        except requests.RequestException as e:
            logger.exception(f"[ENROLL] FAILED - face database unreachable for {entity_id}: {e}")
            _set_enrollment_status(entity_id, "failed", "Face database is unreachable. Retry in a minute.")
        except Exception as e:
            logger.exception(f"[ENROLL] FAILED - face enrollment for {entity_id}: {e}")
            _set_enrollment_status(entity_id, "failed", f"Enrollment error: {e}")
        finally:
            db.session.remove()


def _start_employee_enrollment(entity_id, photos, organization_id):
    from flask import current_app
    _set_enrollment_status(entity_id, "processing")
    threading.Thread(
        target=_enroll_employee_with_status,
        args=(current_app._get_current_object(), entity_id, photos, organization_id),
        daemon=True,
    ).start()


@face_enroll_bp.route("/face/enroll", methods=["POST"])
@jwt_required()
@require_permission("employees:update")
def face_enroll():
    """
    Enroll face for recognition (Employee)
    ---
    tags:
      - Face Recognition
    security:
      - Bearer: []
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - entity_id
          properties:
            entity_id:
              type: string
              description: Employee ID for enrollment
              example: "emp-123"
            img_b64:
              type: string
              description: Base64 encoded photo (required unless images_b64 is given)
              example: "iVBORw0KGgoAAAANS..."
            images_b64:
              type: array
              description: >
                Up to 5 base64 photos of the same person (e.g. frontal, slightly left,
                slightly right). Each becomes its own face vector; more angles improve
                recognition of faces not looking straight at the camera.
              items:
                type: string
    responses:
      202:
        description: Face enrollment accepted and processing in background
        schema:
          type: object
          properties:
            ok:
              type: boolean
              example: true
            message:
              type: string
              example: "Enrollment started"
      400:
        description: Missing or invalid fields
        schema:
          type: object
          properties:
            ok:
              type: boolean
              example: false
            error:
              type: string
              example: "entity_id and img_b64 (or images_b64) are required"
      401:
        $ref: '#/responses/UnauthorizedError'
    """
    entity_id, img_b64, images_b64, error = _parse_enroll_request()
    if error:
        return error

    organization_id = _organization_of(Employee, entity_id)
    if not organization_id:
        return jsonify({"ok": False, "error": f"employee {entity_id} not found"}), 404
    # Was open: anyone could enroll their own face as any employee.
    assert_org_access(organization_id)

    photos = ([img_b64] if img_b64 else []) + list(images_b64 or [])
    _start_employee_enrollment(entity_id, photos, organization_id)
    return jsonify({
        "ok": True,
        "message": "Attendance Enrollment has been started and is processing in the background"
    }), 202


@face_enroll_bp.route("/face/enroll/<string:employee_id>/retry", methods=["POST"])
@jwt_required()
@require_permission("employees:update")
def face_enroll_retry(employee_id):
    """
    Re-run enrollment for one employee from the photos already stored
    ---
    tags:
      - Face Recognition
    security:
      - Bearer: []
    responses:
      202:
        description: Enrollment restarted; poll the employee's face_enrollment_status
      400:
        description: No stored photo to enroll from
      404:
        description: Employee not found
    """
    from app.utils.face_index import stored_face_photos

    organization_id = _organization_of(Employee, employee_id)
    if not organization_id:
        return jsonify({"ok": False, "error": f"employee {employee_id} not found"}), 404
    assert_org_access(organization_id)
    photos = stored_face_photos("employee", employee_id)
    if not photos:
        return jsonify({"ok": False, "error": "No stored photo for this employee. Upload a photo first."}), 400
    _start_employee_enrollment(employee_id, photos, organization_id)
    return jsonify({"ok": True, "message": "Enrollment restarted", "photos": len(photos)}), 202


@face_enroll_bp.route("/face/enroll_VMS", methods=["POST"])
@jwt_required()
@require_permission("visitors:create")
def face_enroll_vms():
    """
    Enroll face for VMS recognition (Visitor)
    ---
    tags:
      - Face Recognition
    security:
      - Bearer: []
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - entity_id
          properties:
            entity_id:
              type: string
              description: Visitor ID for VMS enrollment
              example: "visitor-123"
            img_b64:
              type: string
              description: Base64 encoded photo (required unless images_b64 is given)
              example: "iVBORw0KGgoAAAANS..."
            images_b64:
              type: array
              description: Up to 5 base64 photos of the same person (different angles)
              items:
                type: string
    responses:
      202:
        description: VMS face enrollment accepted and processing in background
        schema:
          type: object
          properties:
            ok:
              type: boolean
              example: true
            message:
              type: string
              example: "VMS enrollment started"
      400:
        description: Missing or invalid fields
        schema:
          type: object
          properties:
            ok:
              type: boolean
              example: false
            error:
              type: string
              example: "entity_id and img_b64 (or images_b64) are required"
      401:
        $ref: '#/responses/UnauthorizedError'
    """
    entity_id, img_b64, images_b64, error = _parse_enroll_request()
    if error:
        return error

    organization_id = _organization_of(OrganizationVisitor, entity_id)
    if not organization_id:
        return jsonify({"ok": False, "error": f"visitor {entity_id} not found"}), 404
    assert_org_access(organization_id)

    _start(process_face_enrollment_background_vms, entity_id, img_b64, images_b64, organization_id)
    return jsonify({
        "ok": True,
        "message": "VMS enrollment has been started and is processing in the background"
    }), 202
