"""
Public Event Management API (no login): /api/v2/public/...

Event discovery, the event page, self-registration and the attendee's pass.
Every route is rate-limited per IP; registration also has a honeypot field.
"""
from flask import Blueprint, jsonify, request

from ...services import event_registration_service as reg_svc
from ...services import event_service as svc
from ...utils.event_helpers import rate_limit
from ...utils.exceptions import NotFoundError, ValidationError

bp = Blueprint('event_management_public', __name__)


def _ok(data=None, status=200, **extra):
    body = {'success': True, 'data': data}
    body.update(extra)
    return jsonify(body), status


def _body():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def _int_arg(name, default):
    try:
        return int(request.args.get(name, default))
    except (TypeError, ValueError):
        return default


@bp.route('/events', methods=['GET'])
@rate_limit('public_events_read', 120, 60)
def discover_events():
    page, per_page = _int_arg('page', 1), _int_arg('per_page', 12)
    items, total = svc.public_events(request.args.get('search'), page, per_page, when=request.args.get('when'))
    return _ok(items, pagination={'page': page, 'per_page': per_page, 'total': total})


@bp.route('/events/<slug>', methods=['GET'])
@rate_limit('public_events_read', 120, 60)
def event_page(slug):
    return _ok(svc.public_event_to_dict(svc.public_event_by_slug(slug)))


@bp.route('/events/<slug>/registrations', methods=['POST'])
@rate_limit('public_event_register', 10, 600)
def register(slug):
    body = _body()
    # Honeypot: a hidden field people never fill in, bots usually do
    if (body.get('website') or '').strip():
        raise ValidationError('Your registration could not be submitted.')
    event = svc.public_event_by_slug(slug)
    registration, token = reg_svc.create_registration(event, body, reg_svc.SOURCE_PUBLIC)
    data = reg_svc.pass_to_dict(registration)
    data['pass_token'] = token
    return _ok(data, 201, message='Registration received')


@bp.route('/event-passes/<token>', methods=['GET'])
@rate_limit('public_event_pass', 60, 60)
def view_pass(token):
    registration = reg_svc.registration_by_token(token)
    if not svc.org_has_events_module(registration.event.organization):
        raise NotFoundError('Pass')
    return _ok(reg_svc.pass_to_dict(registration))


@bp.route('/event-passes/<token>/cancel', methods=['POST'])
@rate_limit('public_event_pass_cancel', 10, 600)
def cancel_pass(token):
    registration = reg_svc.registration_by_token(token)
    if not svc.org_has_events_module(registration.event.organization):
        raise NotFoundError('Pass')
    reg_svc.attendee_cancel(registration)
    return _ok(reg_svc.pass_to_dict(registration), message='Your registration has been cancelled')
