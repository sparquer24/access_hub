/**
 * Create / edit an event: details, dates, registration types (each with its
 * own capacity and approval rule), which form fields to ask for, and whether
 * the event is listed publicly.
 */
import React, { useEffect, useState } from 'react';
import { Modal, message } from 'antd';
import {
  AlertCircle, ArrowLeft, Building2, CalendarDays, Eye, EyeOff, FileText, Layers, Plus, Settings2, Trash2, User, Users,
} from 'lucide-react';
import { eventsService, apiFieldErrors, apiMessage } from '../../services/eventsService';
import { getTimezoneOptionsWith, getBrowserTimezone } from '../../utils/timezones';
import { FORM_FIELDS, KIND } from './eventUtils';

const KIND_ICON = { INDIVIDUAL: User, GROUP: Users, COMPANY: Building2 };

const pad = (n) => String(n).padStart(2, '0');
const localInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const tomorrowAt = (h) => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(h, 0, 0, 0);
  return localInput(d);
};

const newType = (kind = 'INDIVIDUAL') => ({
  key: Math.random().toString(36).slice(2),
  name: KIND[kind].label,
  kind,
  capacity: '',
  min_participants: kind === 'GROUP' ? 2 : 1,
  max_participants_per_registration: kind === 'INDIVIDUAL' ? 1 : kind === 'GROUP' ? 20 : 50,
  requires_approval: kind !== 'INDIVIDUAL',
  is_active: true,
  description: '',
});

const DEFAULT_FIELDS = {
  email: { enabled: true, required: false },
  phone: { enabled: true, required: true },
  designation: { enabled: false, required: false },
  organization: { enabled: false, required: false },
  city: { enabled: false, required: false },
  id_number: { enabled: false, required: false },
};

const Section = ({ icon: Icon, title, hint, children }) => (
  <section className="ah-card">
    <header className="flex items-start gap-3 border-b border-line px-4 py-3.5 sm:px-5 sm:py-4 lg:px-6">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <h3 className="font-semibold text-fg">{title}</h3>
        {hint && <p className="text-sm text-fg-muted">{hint}</p>}
      </div>
    </header>
    <div className="px-4 py-4 sm:px-5 sm:py-5 lg:px-6">{children}</div>
  </section>
);

const Err = ({ text }) => (text ? (
  <p className="ah-error flex items-center gap-1" role="alert"><AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{text}</p>
) : null);

const Toggle = ({ checked, onChange, label, disabled }) => (
  <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-40 ${checked ? 'bg-brand-600' : 'bg-line-strong'}`}>
    <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-[#fff] shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
  </button>
);

const EventEditor = ({ orgId, organization, eventId, onSaved, onCancel }) => {
  const isEdit = Boolean(eventId);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [categories, setCategories] = useState([]);
  const [catModal, setCatModal] = useState(false);
  const [newCat, setNewCat] = useState('');
  const [status, setStatus] = useState('DRAFT');
  const [form, setForm] = useState({
    title: '',
    category_id: '',
    description: '',
    venue: '',
    timezone: organization?.timezone || getBrowserTimezone(),
    start_at: tomorrowAt(9),
    end_at: tomorrowAt(18),
    registration_start: '',
    registration_end: '',
    visibility: 'PUBLIC',
    allow_attendee_cancellation: true,
    form_fields: DEFAULT_FIELDS,
    registration_types: [newType('INDIVIDUAL')],
  });

  const loadCategories = async () => {
    try {
      setCategories((await eventsService.categories(orgId)).data);
    } catch {
      /* the select still works without categories */
    }
  };

  useEffect(() => {
    loadCategories();
    if (!isEdit) return;
    (async () => {
      try {
        const e = (await eventsService.get(orgId, eventId)).data;
        setStatus(e.status);
        setForm({
          title: e.title,
          category_id: e.category_id || '',
          description: e.description || '',
          venue: e.venue || '',
          timezone: e.timezone,
          start_at: e.start_at,
          end_at: e.end_at,
          registration_start: e.registration_start || '',
          registration_end: e.registration_end || '',
          visibility: e.visibility,
          allow_attendee_cancellation: e.allow_attendee_cancellation,
          form_fields: e.form_fields,
          registration_types: e.registration_types.map((t) => ({ ...t, key: t.id, capacity: t.capacity ?? '', description: t.description || '' })),
        });
      } catch (err) {
        message.error(apiMessage(err, 'Could not load the event'));
        onCancel();
      } finally {
        setLoading(false);
      }
    })();
  }, [orgId, eventId]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const setType = (index, key, value) =>
    setForm((f) => ({ ...f, registration_types: f.registration_types.map((t, i) => (i === index ? { ...t, [key]: value } : t)) }));
  const setKind = (index, kind) => {
    const fresh = newType(kind);
    setForm((f) => ({
      ...f,
      registration_types: f.registration_types.map((t, i) => (i === index ? {
        ...t, kind,
        name: Object.values(KIND).some((k) => k.label === t.name) ? fresh.name : t.name,
        min_participants: fresh.min_participants,
        max_participants_per_registration: fresh.max_participants_per_registration,
      } : t)),
    }));
  };
  const setField = (key, patch) =>
    setForm((f) => {
      const next = { ...f.form_fields[key], ...patch };
      if (!next.enabled) next.required = false;
      return { ...f, form_fields: { ...f.form_fields, [key]: next } };
    });

  const payload = () => ({
    ...form,
    category_id: form.category_id || null,
    registration_types: form.registration_types.map(({ key, ...t }) => ({
      ...t,
      capacity: t.capacity === '' || t.capacity === null ? null : Number(t.capacity),
      min_participants: Number(t.min_participants) || 1,
      max_participants_per_registration: Number(t.max_participants_per_registration) || 1,
    })),
  });

  const save = async (publish = false) => {
    setSaving(true);
    setErrors({});
    try {
      let saved = isEdit
        ? (await eventsService.update(orgId, eventId, payload())).data
        : (await eventsService.create(orgId, payload())).data;
      if (publish) saved = (await eventsService.setStatus(orgId, saved.id, 'publish')).data;
      message.success(publish ? 'Event published' : 'Event saved');
      onSaved(saved);
    } catch (err) {
      const fieldErrors = apiFieldErrors(err);
      setErrors(fieldErrors);
      message.error(Object.keys(fieldErrors).length ? 'Please fix the highlighted fields' : apiMessage(err, 'Could not save the event'));
    } finally {
      setSaving(false);
    }
  };

  const addCategory = async () => {
    if (!newCat.trim()) return;
    try {
      await eventsService.createCategory(orgId, newCat.trim());
      setNewCat('');
      loadCategories();
    } catch (err) {
      message.error(apiFieldErrors(err).name || apiMessage(err, 'Could not add the category'));
    }
  };
  const removeCategory = async (cat) => {
    try {
      await eventsService.deleteCategory(orgId, cat.id);
      if (form.category_id === cat.id) set('category_id', '');
      loadCategories();
    } catch (err) {
      message.error(apiMessage(err, 'Could not remove the category'));
    }
  };

  if (loading) {
    return <div className="space-y-4">{[1, 2, 3].map((i) => <div key={i} className="ah-skeleton h-40" />)}</div>;
  }

  const typeErr = (i, key) => errors[`registration_types.${i}.${key}`];
  const removedErrors = Object.entries(errors).filter(([k, v]) => k.startsWith('registration_types.removed') && v);

  return (
    <div className="space-y-5">
      <div>
        <button type="button" onClick={onCancel} className="inline-flex items-center gap-1.5 text-sm font-medium text-fg-muted hover:text-brand-700">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {isEdit ? 'Back to event' : 'Events'}
        </button>
        <h2 className="mt-2 font-display text-xl font-bold text-fg">{isEdit ? 'Edit event' : 'New event'}</h2>
        <p className="text-sm text-fg-muted">
          {isEdit ? 'Changes apply straight away, including on the public page.' : 'Save as a draft first, or publish now to open registration.'}
        </p>
      </div>

      <Section icon={FileText} title="Event details">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="md:col-span-2">
            <label htmlFor="ev-title" className="ah-label">Title<span className="ml-0.5 text-red-500">*</span></label>
            <input id="ev-title" className="ah-input" value={form.title} maxLength={200} autoFocus={!isEdit}
              onChange={(e) => set('title', e.target.value)} aria-invalid={errors.title ? 'true' : 'false'} placeholder="e.g. Technology Conference 2027" />
            <Err text={errors.title} />
          </div>
          <div>
            <div className="flex items-baseline justify-between">
              <label htmlFor="ev-category" className="ah-label">Event type</label>
              <button type="button" onClick={() => setCatModal(true)} className="text-xs font-semibold text-brand-700 hover:underline">Manage types</button>
            </div>
            <select id="ev-category" className="ah-input" value={form.category_id} onChange={(e) => set('category_id', e.target.value)}>
              <option value="">No type</option>
              {categories.filter((c) => c.is_active || c.id === form.category_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <Err text={errors.category_id} />
          </div>
          <div>
            <label htmlFor="ev-venue" className="ah-label">Venue</label>
            <input id="ev-venue" className="ah-input" value={form.venue} maxLength={255} onChange={(e) => set('venue', e.target.value)}
              placeholder="e.g. Main Auditorium, Hyderabad" />
            <Err text={errors.venue} />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="ev-desc" className="ah-label">Description</label>
            <textarea id="ev-desc" className="ah-input h-auto min-h-[6rem] resize-y py-2.5" rows={4} maxLength={5000}
              value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="What the event is about, the agenda, what to bring…" />
            <Err text={errors.description} />
          </div>
        </div>
      </Section>

      <Section icon={CalendarDays} title="Date and time" hint="Times are in the event’s time zone.">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="md:col-span-2">
            <label htmlFor="ev-tz" className="ah-label">Time zone</label>
            <select id="ev-tz" className="ah-input" value={form.timezone} onChange={(e) => set('timezone', e.target.value)}>
              {getTimezoneOptionsWith(form.timezone).map((tz) => <option key={tz.value} value={tz.value}>{tz.label}</option>)}
            </select>
            <Err text={errors.timezone} />
          </div>
          {[
            ['start_at', 'Starts', true], ['end_at', 'Ends', true],
            ['registration_start', 'Registration opens', false], ['registration_end', 'Registration closes', false],
          ].map(([key, label, required]) => (
            <div key={key}>
              <label htmlFor={`ev-${key}`} className="ah-label">
                {label}{required ? <span className="ml-0.5 text-red-500">*</span> : <span className="ml-1.5 text-xs font-normal text-fg-subtle">Optional</span>}
              </label>
              <input id={`ev-${key}`} type="datetime-local" className="ah-input" value={form[key]} onChange={(e) => set(key, e.target.value)}
                aria-invalid={errors[key] ? 'true' : 'false'} />
              <Err text={errors[key]} />
              {key === 'registration_start' && !errors[key] && <p className="ah-help">Empty: open as soon as you publish.</p>}
              {key === 'registration_end' && !errors[key] && <p className="ah-help">Empty: open until the event ends.</p>}
            </div>
          ))}
        </div>
      </Section>

      <Section icon={Layers} title="Registration types" hint="Each type has its own places. Groups and companies use one place per person.">
        <div className="space-y-4">
          {form.registration_types.map((t, i) => {
            const locked = t.has_registrations;
            return (
              <div key={t.key} className={`rounded-xl border p-4 ${t.is_active ? 'border-line' : 'border-dashed border-line-strong opacity-75'}`}>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_auto]">
                  <div>
                    <label className="ah-label" htmlFor={`t${i}-name`}>Name</label>
                    <input id={`t${i}-name`} className="ah-input" value={t.name} maxLength={80} onChange={(e) => setType(i, 'name', e.target.value)}
                      aria-invalid={typeErr(i, 'name') ? 'true' : 'false'} placeholder="e.g. Individual, Company, VIP" />
                    <Err text={typeErr(i, 'name')} />
                  </div>
                  <div>
                    <span className="ah-label">Who registers</span>
                    <div className="ah-segmented grid w-full grid-cols-3 sm:inline-flex sm:w-auto" role="radiogroup" aria-label="Who registers">
                      {Object.entries(KIND).map(([kind, meta]) => {
                        const Icon = KIND_ICON[kind];
                        return (
                          <button key={kind} type="button" role="radio" aria-checked={t.kind === kind} disabled={locked && t.kind !== kind}
                            onClick={() => setKind(i, kind)} title={locked ? 'Can’t change once people have registered' : meta.hint}
                            className={`ah-segment justify-center px-2 sm:px-3 ${t.kind === kind ? 'ah-segment-active' : 'ah-segment-idle'} disabled:opacity-40`}>
                            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="truncate">{meta.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <Err text={typeErr(i, 'kind')} />
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
                  <div className={t.kind === 'INDIVIDUAL' ? 'col-span-2 md:col-span-1' : ''}>
                    <label className="ah-label" htmlFor={`t${i}-cap`}>Places</label>
                    <input id={`t${i}-cap`} type="number" min="1" className="ah-input" value={t.capacity} placeholder="No limit"
                      onChange={(e) => setType(i, 'capacity', e.target.value)} aria-invalid={typeErr(i, 'capacity') ? 'true' : 'false'} />
                    <Err text={typeErr(i, 'capacity')} />
                    {locked && !typeErr(i, 'capacity') && <p className="ah-help">{t.reserved} taken</p>}
                  </div>
                  {t.kind !== 'INDIVIDUAL' && (
                    <>
                      <div>
                        <label className="ah-label" htmlFor={`t${i}-min`}>Min. people</label>
                        <input id={`t${i}-min`} type="number" min="1" className="ah-input" value={t.min_participants}
                          onChange={(e) => setType(i, 'min_participants', e.target.value)} />
                        <Err text={typeErr(i, 'min_participants')} />
                      </div>
                      <div>
                        <label className="ah-label" htmlFor={`t${i}-max`}>Max. people</label>
                        <input id={`t${i}-max`} type="number" min="1" max="500" className="ah-input" value={t.max_participants_per_registration}
                          onChange={(e) => setType(i, 'max_participants_per_registration', e.target.value)} />
                        <Err text={typeErr(i, 'max_participants_per_registration')} />
                      </div>
                    </>
                  )}
                  <div className={t.kind === 'INDIVIDUAL' ? 'col-span-2 md:col-span-3' : 'col-span-2 md:col-span-1'}>
                    <span className="ah-label">Options</span>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1.5 sm:pt-2 text-sm text-fg-muted">
                      <label className="inline-flex items-center gap-2">
                        <Toggle checked={t.requires_approval} onChange={(v) => setType(i, 'requires_approval', v)} label="Needs approval" />
                        Needs approval
                      </label>
                      <label className="inline-flex items-center gap-2">
                        <Toggle checked={t.is_active} onChange={(v) => setType(i, 'is_active', v)} label="Open for registration" />
                        Open
                      </label>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="min-w-0 flex-1">
                    <label className="ah-label" htmlFor={`t${i}-desc`}>Short note <span className="text-xs font-normal text-fg-subtle">Optional</span></label>
                    <input id={`t${i}-desc`} className="ah-input" value={t.description} maxLength={300}
                      onChange={(e) => setType(i, 'description', e.target.value)} placeholder="Shown under the name on the registration page" />
                  </div>
                  {form.registration_types.length > 1 && (
                    <button type="button" className="ah-btn ah-btn-md ah-btn-ghost self-start text-red-600 sm:self-auto" disabled={locked}
                      title={locked ? 'People have registered with this type. Turn it off instead.' : 'Remove'}
                      onClick={() => set('registration_types', form.registration_types.filter((_, j) => j !== i))}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {removedErrors.map(([k, v]) => <Err key={k} text={v} />)}
          <Err text={errors.registration_types} />
          <div className="flex flex-wrap gap-2">
            {Object.entries(KIND).map(([kind, meta]) => (
              <button key={kind} type="button" className="ah-btn ah-btn-md ah-btn-secondary"
                onClick={() => set('registration_types', [...form.registration_types, newType(kind)])}>
                <Plus className="h-4 w-4" aria-hidden="true" /> {meta.label}
              </button>
            ))}
          </div>
        </div>
      </Section>

      <Section icon={Settings2} title="Registration form" hint="Full name is always asked. Choose what else to collect from each person.">
        <div className="divide-y divide-line rounded-xl border border-line">
          {FORM_FIELDS.map(({ key, label }) => {
            const cfg = form.form_fields[key] || { enabled: false, required: false };
            return (
              <div key={key} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <span className="font-medium text-fg">{label}</span>
                <div className="flex items-center gap-5 text-sm text-fg-muted">
                  <label className="inline-flex items-center gap-2">
                    <Toggle checked={cfg.enabled} onChange={(v) => setField(key, { enabled: v })} label={`Ask for ${label}`} /> Ask
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <Toggle checked={cfg.required} disabled={!cfg.enabled} onChange={(v) => setField(key, { required: v })} label={`${label} required`} /> Required
                  </label>
                </div>
              </div>
            );
          })}
        </div>
        <p className="ah-help mt-3">Each person needs a phone number or an email so the organiser can reach them.</p>
      </Section>

      <Section icon={Eye} title="Who can find it">
        <div role="radiogroup" className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {[
            ['PUBLIC', Eye, 'Public', 'Listed on the AccessHub events page, and anyone with the link can register.'],
            ['UNLISTED', EyeOff, 'Unlisted', 'Not listed anywhere. Only people you share the link with can register.'],
          ].map(([value, Icon, title, hint]) => (
            <button key={value} type="button" role="radio" aria-checked={form.visibility === value} onClick={() => set('visibility', value)}
              className={`flex items-start gap-3 rounded-xl border p-4 text-left ${form.visibility === value ? 'border-brand-500 bg-brand-50 ring-4 ring-brand-500/10' : 'border-line hover:border-line-strong'}`}>
              <Icon className={`mt-0.5 h-5 w-5 ${form.visibility === value ? 'text-brand-600' : 'text-fg-subtle'}`} aria-hidden="true" />
              <span>
                <span className="block font-semibold text-fg">{title}</span>
                <span className="block text-sm text-fg-muted">{hint}</span>
              </span>
            </button>
          ))}
        </div>
        {isEdit && form.visibility === 'UNLISTED' && status !== 'DRAFT' && (
          <p className="ah-help mt-2">Switching a public event to unlisted gives it a new link; the old link stops working.</p>
        )}
        <label className="mt-5 flex items-center gap-3 text-sm text-fg">
          <Toggle checked={form.allow_attendee_cancellation} onChange={(v) => set('allow_attendee_cancellation', v)} label="Attendees can cancel" />
          Attendees can cancel their own registration from their pass, until the event starts
        </label>
      </Section>

      <div className="ah-glass sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <button type="button" onClick={onCancel} className="ah-btn ah-btn-md ah-btn-ghost" disabled={saving}>Cancel</button>
        <button type="button" onClick={() => save(false)} className={`ah-btn ah-btn-md flex-1 sm:flex-none ${status === 'DRAFT' ? 'ah-btn-secondary' : 'ah-btn-primary'}`} disabled={saving}>
          {status === 'DRAFT' ? 'Save draft' : 'Save changes'}
        </button>
        {status === 'DRAFT' && (
          <button type="button" onClick={() => save(true)} className="ah-btn ah-btn-md ah-btn-primary flex-1 sm:flex-none" disabled={saving}>Save and publish</button>
        )}
      </div>

      <Modal title="Event types" open={catModal} onCancel={() => setCatModal(false)} footer={null}>
        <p className="mb-3 text-sm text-fg-muted">Used to label your events, e.g. Conference or Workshop.</p>
        <ul className="mb-4 max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-line">
          {categories.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="text-fg">{c.name}</span>
              <button type="button" onClick={() => removeCategory(c)} className="ah-btn ah-btn-sm ah-btn-ghost text-red-600" aria-label={`Remove ${c.name}`}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={(e) => { e.preventDefault(); addCategory(); }} className="flex gap-2">
          <input className="ah-input" value={newCat} onChange={(e) => setNewCat(e.target.value)} maxLength={80} placeholder="New event type" />
          <button type="submit" className="ah-btn ah-btn-md ah-btn-primary" disabled={!newCat.trim()}>Add</button>
        </form>
      </Modal>
    </div>
  );
};

export default EventEditor;
