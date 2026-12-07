# Event Management: codebase assessment and implementation plan

**Status:** plan only; nothing is implemented yet. Written 2026-12-01 from a direct read of the code. Paths are relative to `access_hub/` unless they say otherwise.

**Scope of the first version:**
- Organisations can run multiple events and configure their own event categories.
- Registration types such as Individual, Group, Company, VIP or any custom type. Each type has its own capacity and its own approval rule.
- Two ways to register: attendees register themselves on a public page, or organisers register people from inside AccessHub. Both use the same backend service.
- One QR pass per registration. At the gate, staff can check in some of a registration's participants and not others.
- Email and SMS notifications.
- Reports, with Excel export.
- A public page listing events from all organisations, plus unlisted links.
- Registration is free.
- Completely independent of Visitor Management.

---

## 1. Decisions this plan is built on

| # | Decision | What it means in the build |
|---|---|---|
| 1 | Any user with Event Management access can create events | Access comes from the user's role or from a per-user grant made by the org admin. See §1.1. |
| 2 | Event categories are configurable per organisation | `event_categories` table |
| 3 | Events can span several days (start and end date); no daily sessions | `start_date` / `end_date` on the event. Each participant checks in once per event (open question O2). |
| 4 | Group and company registrations collect every participant's details | One `event_participants` row per person |
| 5 | Organisers switch predefined form fields on or off | `events.form_fields` JSON |
| 6 | Duplicates: warn the organiser and let them decide | Duplicates are flagged, never blocked. See §6.4. |
| 7 | One scan opens the participant list; the gate operator ticks who has arrived | Check-in is per participant, not per registration (§6.5). This **replaces** the earlier rule that the whole registration checks in together, and removes `CHECKED_IN` as a registration status. |
| 8 | Already checked in: show a message, the details and the check-in time; never check in twice | Lookup returns each participant's check-in time. Confirming a check-in twice has no extra effect. |
| 9 | Approval is configurable per registration type | `requires_approval` on the type |
| 10 | When a type is full: stop accepting, but let the organiser override | `capacity_override` flag, recorded in the audit log |
| 11 | Attendees and organisers can both cancel | Cancel button on the attendee's pass page |
| 12 | Email and SMS notifications | New work: nothing in the backend sends email or SMS today. See §1.2. |
| 13 | All suggested reports | A stats endpoint plus Excel export |
| 14 | The public listing shows public events from every organisation | Public `/events` page |
| 15 | Organisers can share unlisted links | `visibility = UNLISTED`, with a random suffix on the link |
| 16 | Free now, payments later | No payment columns now. Adding payments later won't change these tables. |

### 1.1 Finding: an org admin can't grant permissions through roles

- **Roles are shared by every organisation.** `roles.name` is unique and roles have no `organization_id` (`backend/app/models/role.py`). All organisations share the same 7 roles.
- **The seed overwrites role permissions.** `backend/app/seeds/seed_master_data.py` rewrites every role's permissions each time it runs.
- **Org admins can't edit roles.** They have no `roles` permission.

So an org admin can't give Event Management to one of their users by editing a role. The change would apply to every organisation, and the next seed run would undo it.

**Plan:**
- **Role defaults** (added to the seed):
  - `org_admin` gets `events: [read, manage, checkin]`.
  - `security` gets `events: [read, checkin]`.
  - `super_admin` already has `*`.
- **Per-user grants:** a new `event_staff` table. The org admin gives a user `MANAGE` or `CHECKIN` access for their organisation.
- **Access check:** a decorator inside the events module, `require_event_access(level)`. It passes if either the role permission or a grant gives that level. The shared `rbac_middleware.py` stays unchanged.

### 1.2 Finding: the backend can't send email or SMS

`backend/app/services/notification_service.py` saves a database row and pushes a Socket.IO message to users who are logged in. Nothing else exists: no SMTP, email or SMS code, and no such library in `requirements.txt`. Email and SMS therefore mean:

- **Email:** SMTP settings for any mail provider.
- **SMS:** an account with an SMS provider. **Sending SMS to Indian numbers requires DLT registration with TRAI.** Before the first message goes out, the business registers itself, a sender ID and the exact text of every message template. That takes paperwork and approval time, so it should start now. The build ships with SMS switched off until approval arrives.
- **Background sending:** the backend has no job runner. Face enrollment runs in threads inside the API process, and those threads die when the container restarts (`PROJECT_CONTEXT.md` §9). Every message is therefore written to an outbox table first, so a failed or lost send is visible and can be retried (§5, §6.6).

---

## 2. Existing code to reuse

| What | Where | Used for |
|---|---|---|
| Layered layout | `backend/app/api/<area>/routes.py` → `app/services/` → `app/models/` | Follow this layout instead of the `backend/modules/event_management/` tree proposed earlier. Blueprints are registered in `app/__init__.py`, and Alembic only sees models imported in `app/models/__init__.py`. |
| Public routes with no login | `backend/app/api/kiosk/routes.py` | Template for public routes: finds the organisation by code, and checks the module itself (`_kiosk_disabled`) |
| Module switches | `backend/app/utils/modules.py` (`has_module`, `module_disabled_message`) and `_MODULE_GUARDS` in `backend/app/__init__.py` | The new `event_management` module key. `_MODULE_GUARDS` already returns 403 to signed-in users of a module that's switched off. |
| Organisation scoping | `backend/app/utils/helpers.py`: `get_current_user`, `assert_org_access` | Every admin route |
| Organisation timezone | `backend/app/utils/org_time.py`: `org_now`, `org_today` | Registration windows, the "upcoming events" filter, check-in days |
| Audit log | `backend/app/services/audit_service.py`: `create_audit_log` | Approvals, rejections, cancellations, capacity overrides, check-ins, staff grants |
| In-app notifications | `notification_service.py`: `create_notification` | Telling organisers about registrations waiting for approval |
| Excel / CSV export | `backend/app/utils/export.py`: `DataExporter.to_excel`, `to_csv` (openpyxl and pandas are already installed) | Registration export |
| Test setup | `backend/tests/conftest.py`: in-memory SQLite, two organisations in `setup_test_data` | Event tests |
| API client | `frontend/src/services/api.jsx`: axios with the auth header added automatically | `eventService.js` |
| Module gating in the UI | `frontend/src/utils/modules.js`, `components/auth/ModuleRoute` | Event pages |
| Permission check in the UI | `AuthContext.hasPermission(resource, action)` | Menu visibility |
| QR display | antd `QRCode`, already used in `pages/VisitorKiosk.jsx` | The pass. No new library needed to show it. |
| Gate screen | `frontend/src/pages/SecurityGate.jsx`, a tab list with `allowed: (m) => …` | Add an "Event check-in" tab so security staff use the screen they already know |

---

## 3. New files to create

**Backend**

| File | Contents |
|---|---|
| `app/models/event.py` | `EventCategory`, `Event`, `EventRegistrationType`, `EventRegistration`, `EventParticipant`, `EventStaff`, `EventNotification`. One file, the same way `models/visitor.py` holds three models. |
| `app/schemas/event.py` | Marshmallow input validation |
| `app/services/event_service.py` | Events, categories and registration types; publish, close and cancel; link (slug) generation; stats |
| `app/services/event_registration_service.py` | The single path for creating, editing, approving, rejecting and cancelling registrations (§6.4) |
| `app/services/event_checkin_service.py` | Look up a pass by token or registration number; check in participants |
| `app/services/event_notification_service.py` | Writing to the outbox, sending, retries, reminders |
| `app/utils/messaging/email_sender.py`, `sms_sender.py` | Provider adapters: SMTP now, SMS once a provider is chosen |
| `app/utils/event_access.py` | `require_event_access(level)`, plus the organisation and module checks |
| `app/api/events/__init__.py`, `routes.py` | Admin API at `/api/v2/events`, blueprint name `events_api` |
| `app/api/public_events/__init__.py`, `routes.py` | Public API at `/api/v2/public/events`, blueprint name `public_events_api` |
| CLI commands `flask events send-pending`, `flask events send-reminders` | Retry unsent messages; queue reminders. Copy the existing command setup in `backend/manage.py` (check it first). |
| `migrations/versions/add_event_management.py` | The migration (§5) |
| `tests/test_events_*.py` | §10 |

**Frontend**

| File | Contents |
|---|---|
| `services/eventService.js` | Admin API calls |
| `services/publicEventService.js` | Public API calls, sent without the auth header |
| `hooks/useEventAccess.js` | Calls `GET /events/me/access` once; menus and route guards use the result |
| `pages/events/PublicEventList.jsx` | `/events`: public events from all organisations |
| `pages/events/PublicEventRegister.jsx` | `/events/:slug`: event details, type picker, registration form, confirmation |
| `pages/events/EventPass.jsx` | `/events/pass/:token`: the pass, its QR, status and a cancel button |
| `components/events/EventDashboard.jsx` | All events, their status and numbers, and a create button |
| `components/events/EventEditor.jsx` | Details, category, dates, venue, visibility, form fields |
| `components/events/RegistrationTypesEditor.jsx` | Types, capacity, participant limits, approval rule, "organiser only" setting |
| `components/events/RegistrationsTable.jsx` | List and filters, approve / reject / cancel, duplicate flags, export |
| `components/events/RegistrationForm.jsx` | Organiser-assisted registration |
| `components/events/ParticipantsFieldset.jsx` | Participant rows, shared by the public form and the organiser form |
| `components/events/EventCheckIn.jsx` | Scan, see the participant list, tick who arrived, confirm |
| `components/events/EventReports.jsx` | Reports |
| `components/events/EventSettings.jsx` | Categories and staff access (org admin only) |

---

## 4. Existing files to modify

Only these existing files change.

**Backend**

| File | Change |
|---|---|
| `app/utils/modules.py` | Add `EVENT_MANAGEMENT = 'event_management'` to `MODULES` and `MODULE_LABELS`, and to `_MISSING_KEY_DEFAULT` with value `False`. See open question O4. |
| `app/__init__.py` | Register both blueprints. Add `'events_api': {'modules': ('event_management',)}` to `_MODULE_GUARDS`. Set up Flask-Limiter. |
| `app/models/__init__.py` | Import the event models |
| `app/seeds/seed_master_data.py` | Add `events` permissions for `org_admin` and `security`. Optionally add a demo event. |
| `app/config.py` | `SMTP_*`, `SMS_*`, `SMS_ENABLED`, `PUBLIC_APP_URL`, rate-limit settings |
| `requirements.txt` | Add `Flask-Limiter`. Add an SMS library only if the chosen provider needs one; most are plain HTTP, and `requests` is already installed. |
| Compose root: `docker-compose.yml`, `.env.example` | Pass the new settings to the backend. Add a small looping service that runs the two CLI commands every few minutes. |

**Frontend**

| File | Change |
|---|---|
| `src/utils/modules.js` | `EVENTS` key, its label and its default |
| `src/routes/RoutesV2.jsx` | 3 public routes, and admin routes wrapped in `ModuleRoute` |
| `src/components/dashboards/OrgAdminDashboard.jsx` | "Events" item in the sidebar |
| Menu for managers and employees (probably `src/components/layout/Header.jsx`; check) | "Events" link for users who have a grant |
| `src/pages/SecurityGate.jsx` | "Event check-in" tab |
| `src/components/organizations/FeatureConfiguration.jsx` | Event Management on/off switch |
| `src/components/landing/LandingPage.jsx` | A fourth module card in `MODULES` and an "Events" nav link to `/events`. Change "Three modules" to "Four modules" (line 357) and "all three modules" (line 402). Change the grid `lg:grid-cols-3` to `md:grid-cols-2 xl:grid-cols-4` so the fourth card doesn't sit alone. Add an FAQ entry. **Do this last:** a comment in the file says module cards must describe what the product does today. |
| `package.json` | A camera QR-scanning library, e.g. `html5-qrcode` |

---

## 5. Database migration plan

- **One migration**, `add_event_management`, with `down_revision = 'add_visitor_enroll_status'`. That is the current single head; I checked all 19 migrations.
- **Same conventions as existing tables:** IDs are `String(36)` UUIDs and timestamps are UTC `DateTime`.
- **No links to visitor or employee tables:** the only foreign keys go to `organizations` and `users`.

```
event_categories
  id, organization_id -> organizations, name, is_active, created_at
  unique (organization_id, name)

events
  id, organization_id -> organizations, category_id -> event_categories (nullable)
  title, slug (unique across all organisations), description, venue
  start_date, end_date, start_time, end_time   (times optional; shown in organizations.timezone)
  registration_start, registration_end          (UTC)
  visibility   PUBLIC | UNLISTED
  status       DRAFT | PUBLISHED | CLOSED | CANCELLED
  form_fields  JSON, e.g. {"designation": "optional", "company": "required", "id_number": "off"}
  created_by -> users, created_at, updated_at, deleted_at
  index (status, visibility, end_date)          -- public listing

event_registration_types
  id, event_id -> events, name, description
  capacity                            -- counted in participants, not registrations
  min_participants (default 1), max_participants_per_registration
  requires_company_name, requires_approval
  allow_public                        -- false = organiser-only, e.g. VIP
  is_active, sort_order, created_at

event_registrations
  id, event_id -> events, organization_id (copied from the event, for tenant filters)
  registration_type_id -> event_registration_types
  registration_number                 -- e.g. EVR-27-4K7Q9M, unique; typed at the gate if a QR won't scan
  contact_name, contact_email, contact_phone, company_name
  participant_count
  status          PENDING | CONFIRMED | REJECTED | CANCELLED
  qr_token_hash   -- sha256 of the pass token, unique
  possible_duplicate, capacity_override
  registration_source  PUBLIC | ORGANIZER, created_by -> users (empty for public)
  decided_by, decided_at, decision_note, cancelled_by, cancelled_at
  consent_at, created_at, updated_at

event_participants
  id, registration_id -> event_registrations, event_id (copied, for duplicate search and reports)
  full_name, email, phone, designation, company, id_number_last4
  checked_in_at, checked_in_by -> users
  created_at
  index (event_id, phone), index (event_id, email)

event_staff
  id, organization_id, user_id -> users, access MANAGE | CHECKIN, granted_by, created_at
  unique (organization_id, user_id)

event_notifications
  id, registration_id -> event_registrations
  channel EMAIL | SMS, template, recipient
  status PENDING | SENT | FAILED, attempts, last_error, sent_at, created_at
```

**Changes from the earlier four-table design**

- **Three tables added:**
  - `event_categories` for decision 2.
  - `event_staff` for decision 1 (see §1.1).
  - `event_notifications` for decision 12 (see §1.2).
- **Check-in moved to participants:** `checked_in_at` and `checked_in_by` now live on `event_participants`, because of decision 7.
- **`CHECKED_IN` removed** from the registration statuses. "Checked in" and "not yet arrived" are now counted from participant rows.
- **New columns on registration types:** `min_participants`, `requires_company_name` and `allow_public`. One generic type table then covers Individual, Group, Company and VIP.

**Capacity rules**

- **What counts as used:** `used(type)` = the sum of `participant_count` over that type's registrations with status `PENDING` or `CONFIRMED`. Registrations waiting for approval hold their places.
- **Create, edit and approve** each run in one transaction:
  1. Lock the type's row (`with_for_update()`, which becomes `SELECT … FOR UPDATE`).
  2. Work out the places used.
  3. Check there's room.
  4. Write the registration and commit.
  
  This stops two people from both taking the last place.
- **Reject and cancel** free the places automatically, because those registrations no longer count.
- **Lowering capacity:** a type's capacity can't be set below its places already used.
- **Override:** an organiser can exceed capacity only by sending `override_capacity: true` with `MANAGE` access. The registration's `capacity_override` is set and an audit entry is written.

---

## 6. API plan

### 6.1 Conventions

- **Admin API:** `/api/v2/events…`, blueprint `events_api`, login required. Module checks happen through `_MODULE_GUARDS`.
- **Public API:** `/api/v2/public/events…`, blueprint `public_events_api`, no login. `_MODULE_GUARDS` skips callers who aren't signed in, so each public route checks `has_module` itself, as the kiosk routes do.
- **Responses** use `{success, message, data, error_code}`, the same as the kiosk API.
- **Which organisation:** admin routes use the signed-in user's `organization_id`. A super admin passes `organization_id` explicitly. Any record that belongs to another organisation returns 404, so the API doesn't confirm that it exists.

### 6.2 Admin endpoints

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/events` | read | Filters: status, category, date range |
| POST | `/events` | manage | New events start as `DRAFT` |
| GET | `/events/:id` | read | Includes each type's capacity, places used and places left |
| PUT | `/events/:id` | manage | After publishing, changing the date, time or venue queues an `EVENT_CHANGED` message |
| POST | `/events/:id/publish`, `/close`, `/cancel` | manage | Publishing needs at least one active type. Cancelling queues an `EVENT_CANCELLED` message. |
| DELETE | `/events/:id` | manage | Soft delete, and only when the event has no registrations. Otherwise cancel it. |
| GET, POST | `/events/:id/types` | read / manage | |
| PUT, DELETE | `/events/:id/types/:type_id` | manage | A type with registrations can't be deleted, only switched off |
| GET | `/events/:id/registrations` | read | Filters: type, status, duplicates only, text search. Paginated. |
| POST | `/events/:id/registrations` | manage | Organiser-assisted registration. Accepts `confirm_duplicate` and `override_capacity`. |
| GET, PUT | `/events/:id/registrations/:rid` | read / manage | Editing re-checks capacity when participants are added |
| POST | `/events/:id/registrations/:rid/approve`, `/reject`, `/cancel` | manage | |
| POST | `/events/:id/registrations/:rid/resend-pass` | manage | Issues a new token, so the old QR stops working, and re-sends the pass |
| GET | `/events/:id/registrations/export?format=xlsx\|csv` | read | Uses `DataExporter` |
| GET | `/events/:id/stats` | read | Reports (§7) |
| POST | `/events/check-in/lookup` | checkin | §6.5 |
| POST | `/events/check-in` | checkin | §6.5 |
| GET | `/events/me/access` | signed in | Returns `{access: none \| checkin \| manage}`, used to build menus |
| GET, POST, PUT, DELETE | `/events/categories` | read / manage | |
| GET, POST, DELETE | `/events/staff` | `org_admin` role only | Someone with a grant can't grant access to others |
| POST | `/events/notifications/:nid/retry` | manage | |

The earlier plan had a single `POST /events/check-in`. It is split into a lookup and a confirm because of decision 7.

### 6.3 Public endpoints (no login, rate limited)

| Method | Path | Notes |
|---|---|---|
| GET | `/public/events` | Published, `PUBLIC` events that haven't ended, from all organisations. Supports search, category and paging. Returns only the organisation's name. |
| GET | `/public/events/:slug` | A published event, `PUBLIC` or `UNLISTED`. Returns types with `allow_public` set, the places left in each, and the form fields. |
| POST | `/public/events/:slug/register` | Goes through the shared service. The pass token is returned once. |
| GET | `/public/event-passes/:token` | Registration number, event, type, participant names and status. The QR only appears when the status is `CONFIRMED`. Never shows phone numbers or email addresses. |
| POST | `/public/event-passes/:token/cancel` | The attendee cancels their own registration (decision 11) |

- **Rate limits** use Flask-Limiter with the Redis already in the stack:
  - Registering: 10 per minute and 50 per hour, per IP address.
  - Pass view and cancel: 30 per minute.
  - The public listing and event details: 60 per minute.
- **Spam:** the registration form also has a hidden honeypot field that real users never fill in.
- **Unlisted links** get a random suffix, e.g. `board-offsite-2027-k7f3q`, so nobody can guess them from the title. The slug `pass` is reserved.

### 6.4 Registration rules (one service, used by both public and organiser registration)

1. **Event open?** The event must be `PUBLISHED` and not deleted. Public registrations must fall inside the registration window. Organisers can register people at any time before the event ends.
2. **Type available?** The type must be active. Public registrations also need `allow_public`.
3. **Participants valid?**
   - The number of participants must be between the type's minimum and maximum.
   - A company name is needed if the type requires one.
   - Every participant must satisfy the event's form-field settings.
   - Phone numbers are stored in international format, with India as the default country. Emails are stored in lowercase.
4. **Contact details:** the contact's name, phone and email are always required, because the pass and the messages go to them.
5. **Duplicates** (decision 6): look for a participant phone or email that matches a participant in a `PENDING` or `CONFIRMED` registration for the same event.
   - **Organiser registration:** return 409 `DUPLICATE_WARNING` with the matching registrations. The organiser resends with `confirm_duplicate: true` if they want to go ahead.
   - **Public registration:** accept it, set `possible_duplicate`, and tell the registrant nothing. Showing a match would tell strangers who else has registered. Organisers can filter registrations by the flag.
6. **Capacity:** lock the type row and check places as described in §5. Organisers can override.
7. **Status:**
   - Public registrations are `PENDING` if the type requires approval, otherwise `CONFIRMED`.
   - Organiser registrations are `CONFIRMED` straight away, because the organiser is the approver.
8. **Pass:** generate the registration number and the pass token. Store only the token's hash.
9. **Records:** in the same transaction, write the outbox messages and the audit entry. If the registration is pending, also send organisers an in-app notification.
10. **Commit, then send.**

**After registration**

- **Approve:** `PENDING` becomes `CONFIRMED`. The places were already held, so no new capacity check is needed.
- **Reject and cancel are final.** Starting again means a new registration.
- **No cancelling after arrival:** a registration can't be cancelled once any of its participants has checked in.

### 6.5 Check-in

1. **Lookup.** The input is either a scanned QR (the pass link, from which the token is taken) or a registration number typed by staff. The response contains:
   - the registration: number, type, company and contact;
   - the event;
   - the status;
   - each participant, with `checked_in_at` and who checked them in.
2. **Clear refusals:**
   - Not found. A pass for another organisation's event counts as not found.
   - Status `PENDING`, `REJECTED` or `CANCELLED`: "Pass not valid", with the reason.
   - The event isn't published, or today (in the organisation's timezone) is outside its start and end dates.
3. **Confirm.** The operator sends the `participant_ids` they ticked. Each one is updated with `UPDATE … SET checked_in_at = now WHERE id = :id AND checked_in_at IS NULL`, so two gates scanning the same pass at once can't both check the same person in. The response lists who was checked in now and who was already in, with the time and who did it (decision 8). One audit entry is written per confirm.
4. **Scanning options:**
   - **Phone or tablet camera:** uses the QR library. Browsers only allow camera access over HTTPS; production already serves on 443, and localhost works in development.
   - **USB or handheld scanners:** these type the link followed by Enter into the same input box.
   - **Manual fallback:** search by registration number.

### 6.6 Notifications

| Template | When | Email | SMS |
|---|---|---|---|
| `REGISTRATION_PENDING` | Registration created and waiting for approval | yes | yes |
| `REGISTRATION_CONFIRMED` | Registration created as confirmed, or approved. Includes the pass link. | yes | yes |
| `REGISTRATION_REJECTED` | Rejected | yes | yes |
| `REGISTRATION_CANCELLED` | Cancelled by the attendee or the organiser | yes | yes |
| `EVENT_CHANGED` | Date, time or venue changed after publishing | yes | yes |
| `EVENT_CANCELLED` | Event cancelled | yes | yes |
| `EVENT_REMINDER` | One day before the start date | yes | yes |

- **Recipient:** the registration contact only (open question O5).
- **How messages flow:**
  1. Message rows are written to `event_notifications` in the same transaction as the change that triggers them.
  2. After the commit, a background thread sends the `PENDING` rows and records `SENT`, or `FAILED` with the error.
  3. `flask events send-pending` retries `PENDING` and `FAILED` rows, up to 5 attempts.
  4. `flask events send-reminders` queues the reminders.
  5. Both commands run every few minutes from the looping service in `docker-compose.yml`, so a message lost in a restart still goes out.
- **Visible failures:** a failed message shows on its registration in the UI, with a Retry button.
- **SMS rules:** each SMS template must match its DLT-approved text exactly. `SMS_ENABLED=false` until approval.

### 6.7 QR pass token

- **Generation:** `secrets.token_urlsafe(24)`. The database stores only its sha256 hash, so a leaked database can't be turned into valid passes.
- **What the QR holds:** `{PUBLIC_APP_URL}/events/pass/<token>`. Any phone camera opens the pass page; the gate scanner extracts the token from the link.
- **When the token is visible:** only at creation, i.e. on the confirmation screen, in the organiser's print view and in the messages. Because only the hash is stored, a lost pass is replaced with "Resend pass". That issues a new token, and the old QR stops working.
- **Ownership:** having the pass link is the attendee's proof that the registration is theirs. That's what lets them cancel without a login.

---

## 7. Frontend plan

**Routes**

| Path | Who | Screen |
|---|---|---|
| `/events` | Public | List of public events |
| `/events/:slug` | Public | Event page and registration form |
| `/events/pass/:token` | Public | Pass, QR, status, cancel |
| `/org-admin/events` | Event access | Event dashboard |
| `/org-admin/events/new` | manage | Create event |
| `/org-admin/events/:id` | Event access | Tabs: Overview · Details & form · Registration types · Registrations · Check-in · Reports |
| `/org-admin/events/settings` | `org_admin` | Categories, staff access |
| `/security/gate`, "Event check-in" tab | checkin | Check-in for gate staff |

- **Public pages** are lazy-loaded and need no login.
- **Admin pages** are wrapped in `ModuleRoute` for `EVENTS`, plus a check using `useEventAccess`. The existing `RoleBasedRoute` only checks roles, so it can't handle per-user grants.

**The five agreed screens:**

| Agreed screen | Components |
|---|---|
| Event Dashboard | `EventDashboard` |
| Event Configuration | `EventEditor`, `RegistrationTypesEditor` |
| Public Registration | `PublicEventRegister` |
| Registration Management | `RegistrationsTable`, `RegistrationForm` |
| QR Check-in | `EventCheckIn` |

The public listing, the pass page and the settings page are extra.

**Public registration flow**

1. **Pick a type.** Each type card shows the places left and an "Approval required" badge where it applies.
2. **Contact details.**
3. **Participants.** Add rows up to the type's maximum.
4. **Consent checkbox.** Saved as `consent_at`.
5. **Submit.**
6. **Result.** Either a confirmation with the pass, or a "waiting for approval" message.

**Reports** (decision 13):
- Total registrations.
- Registrations by type. Individual, Group and Company are types, so this covers their counts.
- Total participants.
- Participants checked in, and participants not yet arrived.
- Excel export of registrations and their participants.

---

## 8. What must stay untouched

- **Visitor Management:** the `visitors`, `visitor_history_details` and `visitor_movement_logs` tables, the kiosk, visitor check-in, and visitor quotas (`visitors_per_month`). Event registrations never create visitor records, so they don't use up the visitor quota.
- **Camera and AI pipeline:** `face_recognition_mastercode`, `qdrant-api` and the Qdrant collections.
- **Other modules:** attendance, leaves, shifts and LPR.
- **Login and permissions code:** `auth_service.py` and `rbac_middleware.py`. Existing role permissions only gain a new `events` entry.

---

## 9. Implementation order

Effort is a rough estimate for one developer.

| Phase | Work | Done when | Effort |
|---|---|---|---|
| 1 | Module key; 7 models; migration; seed permissions | `flask db upgrade` creates the tables on a copy of the database; the module switch appears in the organisation settings | 1 day |
| 2 | Event, category and type management; access decorator; staff grants | Tests show organisations can't see each other's data, and access levels work | 1.5 days |
| 3 | Registration service; public and organiser endpoints; rate limits; duplicate flag; capacity lock | Registration and capacity tests pass, including the PostgreSQL concurrency test | 2 days |
| 4 | Approve, reject, cancel, resend; pass page API | Places are freed correctly; attendees can cancel | 1 day |
| 5 | Check-in lookup and confirm | Partial check-in, repeat scans and two simultaneous gates behave correctly | 1 day |
| 6 | Outbox, email sender, in-app notices; SMS adapter behind its switch; reminder and retry commands | Messages sent and failures shown; SMS waits for DLT approval | 2 days |
| 7 | Frontend: public pages → dashboard and configuration → registrations → check-in (including the gate tab) → reports and export → settings | Full walkthrough in the browser | 5 days |
| 8 | Landing page card and nav link | Shipped together with the module | 0.5 day |
| 9 | Verification and deployment: backend tests, browser walkthrough, rebuild the backend and frontend images, run the migration | Running on the live stack | 1.5 days |

That totals about 15 developer-days. DLT approval for SMS runs separately and may take longer than the build.

---

## 10. Tests

Backend tests go in `backend/tests/test_events_*.py`. The test setup uses in-memory SQLite, which ignores row locks (`with_for_update()`). **The concurrent-capacity test therefore needs a separate, throwaway PostgreSQL database, never the live `access_hub` database.** That's the same reason `conftest.py` forces SQLite.

- One organisation can create several events.
- One organisation can't read or change another organisation's events, registrations or check-ins; those return 404.
- A user with a `CHECKIN` grant can check people in but can't edit events. A user without access gets 403.
- The public can register without logging in. Organisers can register people from AccessHub.
- Individual, group and company registrations work, and the minimum and maximum participant limits are enforced.
- A group of 10 uses 10 places. Each type's capacity is independent of the others.
- Two registrations at the same time can't exceed capacity (PostgreSQL only).
- Pending registrations hold places; rejecting or cancelling frees them; capacity can't be lowered below places used.
- An organiser can override a full type, and an audit entry is written.
- Duplicates: organiser registration gets a 409 warning, then succeeds with `confirm_duplicate`. Public registration succeeds and is flagged, and the response doesn't reveal the match.
- Each registration has exactly one pass token. Resending replaces it and the old token stops working.
- A pass for a pending, rejected or cancelled registration is refused at check-in.
- Partial check-in works. A repeat scan shows who is already in and when. The same participant can't be checked in twice, even from two gates at once.
- Attendees can cancel from the pass link, but not after anyone in the registration has checked in.
- Public routes return 403 `MODULE_DISABLED` when the organisation has the module switched off.
- The public listing shows only published, `PUBLIC`, upcoming events, never unlisted or draft ones.
- Messages: outbox rows are created for each trigger; a failed send is recorded and retried.
- Event registrations don't change visitor counts or the visitor quota.

---

## 11. Open questions

| # | Question | Assumed in this plan |
|---|---|---|
| O1 | Which SMS provider, and who in the business handles DLT registration? | Email ships first; SMS stays switched off until approved |
| O2 | For multi-day events, does each participant check in once, or once per day? | Once per event |
| O3 | Do staff grants apply to all of an organisation's events, or to one event at a time? | All of the organisation's events |
| O4 | `modules_from_features` switches **every** module on for organisations whose `enabled_features` is empty. Should Events be left out of that, so it stays off until someone switches it on? | Yes, leave Events out |
| O5 | Do messages go to the registration contact only, or to every participant with an email or phone? Messaging every participant multiplies SMS cost. | Contact only |
| O6 | If the "ID number" field is Aadhaar, store only the last 4 digits? Storing full Aadhaar numbers is legally restricted. | Last 4 digits only |
| O7 | How long is public registrants' personal data kept after an event? India's DPDP Act requires consent (captured as `consent_at`) and limits on how long data is kept. | Not decided |
