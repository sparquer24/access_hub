"""
Notifications API routes (v2).
Provides endpoints for retrieving, marking as read, and scanning alerts
for late arrivals, absent staff, and leave/correction decisions.
"""
from flask import Blueprint, request
from flask_jwt_extended import jwt_required
from ...utils.helpers import (
    assert_org_access,
    success_response,
    error_response,
    paginate,
    get_current_user,
)
from ...services.notification_service import NotificationService
from ...models import Notification
from marshmallow import Schema, fields, validate

bp = Blueprint('notifications_api', __name__, url_prefix='/api/v2/notifications')


class NotificationSchema(Schema):
    id = fields.String(dump_only=True)
    organization_id = fields.String(dump_only=True)
    user_id = fields.String(dump_only=True)
    employee_id = fields.String(dump_only=True)
    employee_name = fields.String(dump_only=True)
    type = fields.String(dump_only=True)
    title = fields.String(dump_only=True)
    message = fields.String(dump_only=True)
    data = fields.Dict(dump_only=True)
    is_read = fields.Boolean(dump_only=True)
    read_at = fields.DateTime(dump_only=True)
    created_at = fields.DateTime(dump_only=True)
    updated_at = fields.DateTime(dump_only=True)


@bp.route('', methods=['GET'])
@jwt_required()
def list_notifications():
    """List notifications for current user/organization."""
    current_user = get_current_user()
    if not current_user:
        return error_response('Unauthorized', status_code=401)

    user_id = current_user.get('id')
    org_id = current_user.get('organization_id')

    # Query params
    page = request.args.get('page', 1, type=int)
    per_page = min(request.args.get('per_page', 20, type=int), 100)
    is_read_param = request.args.get('is_read')
    is_read = None
    if is_read_param is not None:
        is_read = is_read_param.lower() in ('true', '1')

    query = NotificationService.list_notifications(
        user_id=user_id,
        organization_id=org_id,
        is_read=is_read,
        page=page,
        per_page=per_page
    )

    result = paginate(query, page, per_page, NotificationSchema)
    unread_count = NotificationService.get_unread_count(user_id, org_id)
    result['unread_count'] = unread_count
    return success_response(data=result)


@bp.route('/unread-count', methods=['GET'])
@jwt_required()
def get_unread_count():
    """Get count of unread notifications for current user/organization."""
    current_user = get_current_user()
    if not current_user:
        return error_response('Unauthorized', status_code=401)

    user_id = current_user.get('id')
    org_id = current_user.get('organization_id')

    count = NotificationService.get_unread_count(user_id, org_id)
    return success_response(data={'unread_count': count})


@bp.route('/<string:notification_id>/read', methods=['PUT'])
@jwt_required()
def mark_as_read(notification_id):
    """Mark a notification as read."""
    current_user = get_current_user()
    user_id = current_user.get('id') if current_user else None

    notif = NotificationService.mark_as_read(notification_id, user_id=user_id)
    if not notif:
        return error_response('Notification not found', status_code=404)

    return success_response(
        data=NotificationSchema().dump(notif),
        message='Notification marked as read'
    )


@bp.route('/mark-all-read', methods=['PUT'])
@jwt_required()
def mark_all_read():
    """Mark all notifications for the current user/org as read."""
    current_user = get_current_user()
    if not current_user:
        return error_response('Unauthorized', status_code=401)

    user_id = current_user.get('id')
    org_id = current_user.get('organization_id')

    count = NotificationService.mark_all_as_read(user_id, org_id)
    return success_response(
        data={'marked_count': count},
        message=f'Marked {count} notifications as read'
    )


@bp.route('/scan-absent', methods=['POST'])
@jwt_required()
def scan_absent():
    """
    Trigger daily/on-demand absence scan for the organization.
    Detects scheduled employees with no attendance and no approved leave.
    """
    current_user = get_current_user()
    if not current_user:
        return error_response('Unauthorized', status_code=401)

    org_id = current_user.get('organization_id')
    body = request.get_json(silent=True) or {}
    target_date = body.get('date')

    summary = NotificationService.notify_absent_employees(org_id, target_date=target_date)
    return success_response(
        data=summary,
        message=f"Absence scan complete: {summary['absent_count']} absent employees flagged."
    )
