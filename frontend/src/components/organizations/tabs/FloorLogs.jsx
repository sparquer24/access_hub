/**
 * Unified floor log: every movement of employees, visitors and unrecognised
 * people (cameras, reception, kiosk), from GET /organizations/:id/floor-logs.
 * Shows only the person types the organization's modules include.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Modal, Select } from 'antd';
import moment from 'moment';
import {
  MapPin, Users, UserRound, UserX, ShieldCheck, ShieldAlert, Camera as CameraIcon,
  LogIn, LogOut, Eye, Image as ImageIcon, Search, RefreshCw,
} from 'lucide-react';
import { floorLogService } from '../../../services/floorLogService';
import { socketService } from '../../../services/socketService';
import { useToast } from '../../../contexts/ToastContext';
import Loader from '../../common/Loader';
import { visiblePersonTypes } from '../../../utils/modules';

const PAGE_SIZE = 25;

const TYPE_META = {
  employee: { label: 'Employee', plural: 'Employees', icon: Users, badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  visitor: { label: 'Visitor', plural: 'Visitors', icon: UserRound, badge: 'bg-iris-100 text-iris-700 ring-iris-200' },
  unknown: { label: 'Unknown', plural: 'Unknown', icon: UserX, badge: 'bg-ink-100 text-ink-700 ring-ink-200' },
};

const DIRECTION_META = {
  ENTRY: { label: 'Entry', icon: LogIn, className: 'text-emerald-700' },
  EXIT: { label: 'Exit', icon: LogOut, className: 'text-amber-700' },
  SEEN: { label: 'On floor', icon: Eye, className: 'text-ink-600' },
};

const SOURCE_LABELS = { reception: 'Reception', kiosk: 'Kiosk', pre_registration: 'Pass' };

const PRESETS = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'all', label: 'All time' },
];

const presetRange = (preset) => {
  const today = moment();
  if (preset === 'today') return [today.format('YYYY-MM-DD'), today.format('YYYY-MM-DD')];
  if (preset === 'week') return [today.clone().startOf('week').format('YYYY-MM-DD'), today.format('YYYY-MM-DD')];
  if (preset === 'month') return [today.clone().startOf('month').format('YYYY-MM-DD'), today.format('YYYY-MM-DD')];
  return ['', ''];
};

const formatTime = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
};

const formatClock = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '');

const FloorLogs = ({
  organizationId,
  modules,
  defaultPersonType = 'all',
  defaultStatus = 'all',
  lockStatus = false,
}) => {
  const { error: showError } = useToast();
  const allowedTypes = useMemo(() => visiblePersonTypes(modules), [modules]);

  const [preset, setPreset] = useState('today');
  const [[dateFrom, dateTo], setRange] = useState(() => presetRange('today'));
  const [personType, setPersonType] = useState(defaultPersonType);
  const [status, setStatus] = useState(defaultStatus);
  const [direction, setDirection] = useState('all');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ logs: [], total: 0, summary: null });
  const [loading, setLoading] = useState(true);
  const [photo, setPhoto] = useState({ open: false, loading: false, src: null, log: null });
  const refreshTimer = useRef(null);

  useEffect(() => { setStatus(defaultStatus); setPage(1); }, [defaultStatus]);
  useEffect(() => {
    if (personType !== 'all' && !allowedTypes.includes(personType)) setPersonType('all');
  }, [allowedTypes, personType]);

  // Debounced search box
  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const fetchLogs = useCallback(async ({ silent = false } = {}) => {
    if (!organizationId) return;
    try {
      if (!silent) setLoading(true);
      const response = await floorLogService.list(organizationId, {
        person_type: personType,
        access_status: status,
        direction,
        q: query,
        date_from: dateFrom,
        date_to: dateTo,
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      });
      if (response?.success) {
        setData({
          logs: response.data?.logs || [],
          total: response.data?.total || 0,
          summary: response.data?.summary || null,
        });
      }
    } catch (err) {
      if (!silent) showError(err.response?.data?.message || 'Failed to load floor logs');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [organizationId, personType, status, direction, query, dateFrom, dateTo, page, showError]);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  // Live updates: refresh the first page when a movement arrives (at most every 2 s)
  useEffect(() => {
    if (!organizationId) return undefined;
    socketService.ensureOrganization(organizationId);
    const onMovement = (payload) => {
      if (payload?.organization_id && String(payload.organization_id) !== String(organizationId)) return;
      if (page !== 1 || (dateTo && dateTo < moment().format('YYYY-MM-DD'))) return;
      if (refreshTimer.current) return;
      refreshTimer.current = setTimeout(() => {
        refreshTimer.current = null;
        fetchLogs({ silent: true });
      }, 2000);
    };
    socketService.on('floor_log', onMovement);
    return () => {
      socketService.off('floor_log', onMovement);
      if (refreshTimer.current) {
        clearTimeout(refreshTimer.current);
        refreshTimer.current = null;
      }
    };
  }, [organizationId, page, dateTo, fetchLogs]);

  const choosePreset = (value) => {
    setPreset(value);
    setRange(presetRange(value));
    setPage(1);
  };

  const setDate = (which, value) => {
    setPreset('custom');
    setRange(([from, to]) => (which === 'from' ? [value, to] : [from, value]));
    setPage(1);
  };

  const openPhoto = async (log) => {
    setPhoto({ open: true, loading: true, src: null, log });
    try {
      const src = await floorLogService.snapshot(organizationId, log.id);
      setPhoto({ open: true, loading: false, src, log });
    } catch (err) {
      setPhoto({ open: true, loading: false, src: null, log });
    }
  };

  const summary = data.summary || {};
  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const typeTabs = [{ key: 'all', label: 'Everyone', count: summary.total }]
    .concat(allowedTypes.map((t) => ({ key: t, label: TYPE_META[t].plural, count: summary[t] })));

  if (allowedTypes.length === 0) {
    return (
      <div className="ah-card p-10 text-center text-ink-600">
        Floor logs need Employee Management, Visitor Management or Access Control.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="ah-card p-3 sm:p-4 space-y-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="ah-segmented overflow-x-auto no-scrollbar max-w-full" role="tablist" aria-label="People">
            {typeTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={personType === tab.key}
                onClick={() => { setPersonType(tab.key); setPage(1); }}
                className={`ah-segment ${personType === tab.key ? 'ah-segment-active' : 'ah-segment-idle'}`}
              >
                {tab.label}
                {typeof tab.count === 'number' && (
                  <span className="ml-1.5 text-[11px] font-semibold text-ink-500">{tab.count}</span>
                )}
              </button>
            ))}
          </div>

          {!lockStatus && (
            <div className="ah-segmented" role="tablist" aria-label="Access">
              {[
                { key: 'all', label: 'All' },
                { key: 'authorized', label: 'Authorized' },
                { key: 'unauthorized', label: `Unauthorized${summary.unauthorized ? ` · ${summary.unauthorized}` : ''}` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={status === tab.key}
                  onClick={() => { setStatus(tab.key); setPage(1); }}
                  className={`ah-segment ${status === tab.key ? 'ah-segment-active' : 'ah-segment-idle'}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={preset === 'custom' ? undefined : preset}
              placeholder="Custom range"
              onChange={choosePreset}
              options={PRESETS}
              className="w-36"
              size="middle"
            />
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDate('from', e.target.value)}
              className="px-3 py-1.5 border border-ink-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
              aria-label="From date"
            />
            <span className="text-ink-500">→</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDate('to', e.target.value)}
              className="px-3 py-1.5 border border-ink-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
              aria-label="To date"
            />
            <Select
              value={direction}
              onChange={(v) => { setDirection(v); setPage(1); }}
              className="w-36"
              size="middle"
              options={[
                { value: 'all', label: 'All movements' },
                { value: 'ENTRY', label: 'Entries' },
                { value: 'EXIT', label: 'Exits' },
                { value: 'SEEN', label: 'On floor' },
              ]}
            />
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-full lg:w-64">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name, code or phone"
                className="w-full pl-9 pr-3 py-1.5 border border-ink-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => fetchLogs()}
              className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg border border-ink-200 bg-white text-ink-500 hover:text-brand-600 hover:bg-ink-50"
              title="Refresh"
              aria-label="Refresh floor logs"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="ah-card overflow-hidden">
        {loading ? (
          <div className="flex justify-center items-center py-14"><Loader size="large" /></div>
        ) : data.logs.length === 0 ? (
          <div className="text-center py-14 px-4">
            <MapPin className="w-12 h-12 text-ink-300 mx-auto mb-3" />
            <p className="text-ink-700 font-semibold">No movements in this range</p>
            <p className="text-ink-500 text-sm mt-1">
              Camera sightings, reception check-ins and kiosk check-ins appear here as they happen.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto max-h-[calc(100vh-360px)] overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="bg-surface-muted border-b border-line sticky top-0 z-10">
                  <tr>
                    {['#', 'Person', 'Access', 'Movement', 'Where', 'Time', ''].map((h, i) => (
                      <th key={h || i} className="px-4 py-3 text-left text-xs font-semibold text-fg-subtle uppercase tracking-wider whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {data.logs.map((log, index) => {
                    const type = TYPE_META[log.person_type] || TYPE_META.unknown;
                    const TypeIcon = type.icon;
                    const move = DIRECTION_META[log.direction] || DIRECTION_META.SEEN;
                    const MoveIcon = move.icon;
                    const unauthorized = log.access_status === 'unauthorized';
                    const subline = log.person_type === 'employee'
                      ? log.employee_code
                      : log.person_type === 'visitor' ? log.visitor_phone : 'Not registered';
                    return (
                      <tr key={log.id} className={`transition-colors ${unauthorized ? 'bg-red-50/40 hover:bg-red-50/70' : 'hover:bg-ink-50/70'}`}>
                        <td className="px-4 py-3 text-ink-500 tabular-nums">{(page - 1) * PAGE_SIZE + index + 1}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5 min-w-[180px]">
                            <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-1 ring-inset ${type.badge}`}>
                              <TypeIcon className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="font-semibold text-ink-900 truncate">{log.name}</p>
                              <p className="text-xs text-ink-500 truncate">
                                {type.label}{subline ? ` · ${subline}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {unauthorized ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-100 text-red-700">
                              <ShieldAlert className="w-3.5 h-3.5" /> Unauthorized
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
                              <ShieldCheck className="w-3.5 h-3.5" /> Authorized
                            </span>
                          )}
                          {log.reason_label && (
                            <p className="text-[11px] text-ink-500 mt-1 whitespace-nowrap">
                              {log.reason_label}
                              {log.alert_id && (log.alert_status === 'handled' ? ' · alert handled' : ' · alert open')}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 font-medium ${move.className}`}>
                            <MoveIcon className="w-4 h-4" /> {move.label}
                          </span>
                          {log.source !== 'camera' && (
                            <p className="text-[11px] text-ink-500 mt-0.5">{SOURCE_LABELS[log.source] || log.source}</p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="min-w-[140px]">
                            <p className="text-ink-800 truncate inline-flex items-center gap-1">
                              {log.camera_name && <CameraIcon className="w-3.5 h-3.5 text-ink-400 shrink-0" />}
                              {log.camera_name || log.location_name || '—'}
                            </p>
                            <p className="text-xs text-ink-500 truncate">
                              {[log.building, log.floor].filter(Boolean).join(' · ') || (log.camera_name ? log.location_name : '') || ''}
                            </p>
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="text-ink-800 tabular-nums">{formatTime(log.first_seen_at)}</p>
                          {log.sighting_count > 1 && (
                            <p className="text-[11px] text-ink-500">
                              until {formatClock(log.last_seen_at)} · {log.sighting_count} sightings
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {log.has_snapshot && (
                            <button
                              type="button"
                              onClick={() => openPhoto(log)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-ink-200 text-xs text-ink-700 hover:bg-ink-50"
                            >
                              <ImageIcon className="w-3.5 h-3.5" /> Photo
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="bg-ink-50 border-t border-ink-200 px-4 py-3 flex items-center justify-between">
              <span className="text-sm text-ink-600">
                Page <span className="font-semibold text-brand-600">{page}</span> of {totalPages}
                <span className="text-ink-500 ml-2">({data.total} total)</span>
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-4 py-1.5 bg-white border border-ink-300 rounded-lg hover:bg-brand-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  aria-label="Previous page"
                >←</button>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="px-4 py-1.5 bg-white border border-ink-300 rounded-lg hover:bg-brand-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  aria-label="Next page"
                >→</button>
              </div>
            </div>
          </>
        )}
      </div>

      <Modal
        open={photo.open}
        onCancel={() => setPhoto({ open: false, loading: false, src: null, log: null })}
        footer={null}
        width={520}
        destroyOnClose
        title={photo.log ? `${photo.log.name} · ${formatTime(photo.log.first_seen_at)}` : 'Photo'}
      >
        {photo.loading ? (
          <div className="py-10 flex justify-center"><Loader size="medium" /></div>
        ) : photo.src ? (
          <img src={photo.src} alt={photo.log?.name || 'Person seen by the camera'} className="w-full h-auto rounded-lg" />
        ) : (
          <p className="py-8 text-center text-ink-500">No photo for this entry.</p>
        )}
        {photo.log && (
          <p className="mt-3 text-xs text-ink-500">
            {photo.log.camera_name || photo.log.location_name || ''}
            {photo.log.floor ? ` · ${photo.log.floor}` : ''}
            {photo.log.reason_label ? ` · ${photo.log.reason_label}` : ''}
          </p>
        )}
      </Modal>
    </div>
  );
};

FloorLogs.propTypes = {
  organizationId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  modules: PropTypes.object,
  defaultPersonType: PropTypes.string,
  defaultStatus: PropTypes.string,
  lockStatus: PropTypes.bool,
};

export default FloorLogs;
