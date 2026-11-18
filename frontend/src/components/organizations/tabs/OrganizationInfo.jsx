import React, { useState, useEffect, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell, AreaChart, Area, Legend,
} from 'recharts';
import {
  Users, Camera, MapPin, Layers, CalendarDays, Copy, Check, Globe, Mail, Phone,
  Building2, TrendingUp, UserCheck, Activity, Clock, Settings,
} from 'lucide-react';
import {
  organizationsService, camerasService, locationsService, CAMERA_STATUS,
} from '../../../services/organizationsService';
import { useToast } from '../../../contexts/ToastContext';
import { getOrgModules } from '../../../utils/modules';
import { CHART_COLORS, STATUS_SCALE, chartTooltipStyle } from '../../../utils/chartTheme';
import { Panel, ChartBox, SummaryStrip, axisProps, chartCursor } from '../../common/analytics/AnalyticsKit';

// Matches the page size the Cameras / Locations tabs request
const LIST_LIMIT = 100;

const DetailRow = ({ label, children, onCopy, copied }) => (
  <div className="flex items-start justify-between gap-4 py-2.5">
    <dt className="text-xs text-fg-subtle shrink-0 pt-0.5">{label}</dt>
    <dd className="flex items-center gap-1.5 min-w-0 text-sm text-fg text-right">
      <span className="min-w-0 break-words">{children}</span>
      {onCopy && (
        <button
          type="button"
          onClick={onCopy}
          className="shrink-0 w-6 h-6 inline-flex items-center justify-center rounded-md text-fg-subtle hover:text-fg hover:bg-ink-100 transition-colors"
          aria-label={`Copy ${label}`}
          title="Copy"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
        </button>
      )}
    </dd>
  </div>
);

const OrganizationInfo = ({ organization }) => {
  const { error: showError } = useToast();
  const [copiedField, setCopiedField] = useState(null);

  const [loading, setLoading] = useState(true);
  const [attendanceStats, setAttendanceStats] = useState(null);
  const [visitorStats, setVisitorStats] = useState(null);
  const [departmentStats, setDepartmentStats] = useState(null);

  const [assetsLoading, setAssetsLoading] = useState(true);
  const [cameras, setCameras] = useState(null);
  const [locations, setLocations] = useState(null);

  const orgId = organization?.id || organization?.uuid;

  // Attendance / visitor / department statistics
  useEffect(() => {
    const fetchAllData = async () => {
      if (!orgId) return;
      setLoading(true);
      try {
        const [attendanceData, visitorData, deptData] = await Promise.all([
          organizationsService.getAttendanceStats(orgId).catch((err) => {
            console.error('Error fetching attendance stats:', err);
            return { success: false };
          }),
          organizationsService.getVisitorStats(orgId).catch((err) => {
            console.error('Error fetching visitor stats:', err);
            return { success: false };
          }),
          organizationsService.getDepartmentAttendance(orgId).catch((err) => {
            console.error('Error fetching department stats:', err);
            return { success: false };
          }),
        ]);
        if (attendanceData.success) setAttendanceStats(attendanceData.data);
        if (visitorData.success) setVisitorStats(visitorData.data);
        if (deptData.success) setDepartmentStats(deptData.data);
      } catch (error) {
        console.error('Error fetching organization statistics:', error);
        showError('Failed to fetch organization statistics');
      } finally {
        setLoading(false);
      }
    };
    fetchAllData();
  }, [orgId, showError]);

  // Cameras and locations, for real camera health and coverage
  useEffect(() => {
    const fetchAssets = async () => {
      if (!orgId) return;
      setAssetsLoading(true);
      const [cameraRes, locationRes] = await Promise.all([
        camerasService.list({ organization_id: orgId, per_page: LIST_LIMIT }).catch((err) => {
          console.error('Error fetching cameras:', err);
          return null;
        }),
        locationsService.list({ organization_id: orgId, per_page: LIST_LIMIT, is_active: true }).catch((err) => {
          console.error('Error fetching locations:', err);
          return null;
        }),
      ]);
      setCameras(cameraRes ? cameraRes.data?.items || [] : null);
      setLocations(locationRes ? locationRes.data?.items || [] : null);
      setAssetsLoading(false);
    };
    fetchAssets();
  }, [orgId]);

  const cameraStats = useMemo(() => {
    if (!cameras) return null;
    const count = (status) => cameras.filter((c) => c.status === status).length;
    const online = count(CAMERA_STATUS.ONLINE);
    const offline = count(CAMERA_STATUS.OFFLINE);
    const error = count(CAMERA_STATUS.ERROR);
    const linked = cameras.filter((c) => c.location_id).length;
    const coveredLocationIds = new Set(cameras.map((c) => c.location_id).filter(Boolean));
    return {
      total: cameras.length,
      online,
      offline,
      error,
      unknown: cameras.length - online - offline - error,
      disabled: cameras.filter((c) => c.is_active === false).length,
      linked,
      unlinked: cameras.length - linked,
      locationsWithoutCameras: locations ? locations.filter((l) => !coveredLocationIds.has(l.id)).length : null,
      truncated: cameras.length >= LIST_LIMIT,
    };
  }, [cameras, locations]);

  const copyToClipboard = (text, field) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const formatDate = (dateString) => {
    if (!dateString) return '—';
    return new Date(dateString).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  };

  const getDaysActive = () => {
    if (!organization.created_at) return 0;
    return Math.floor((new Date() - new Date(organization.created_at)) / (1000 * 60 * 60 * 24));
  };

  const enabledFeatures = organization.enabled_features || {};
  // Modules as the backend enforces them (utils/modules.js)
  const modules = getOrgModules(organization);
  const hasAttendanceFeature = modules.employee_attendance;
  const hasVisitorFeature = modules.visitor_management;

  // Real values only — null renders as "—" rather than an invented number
  const activeToday = attendanceStats?.active_today ?? organization.active_employees_today ?? null;
  const attendanceRate = attendanceStats?.attendance_rate ?? organization.attendance_rate ?? null;
  const attendanceTrend = attendanceStats?.attendance_trend ?? organization.attendance_trend ?? null;

  const asList = (data) => (Array.isArray(data) ? data : []);
  const attendanceTrendData = asList(attendanceStats?.trend_data);
  const punctualityData = asList(attendanceStats?.punctuality_data);
  const employeeTrendData = asList(attendanceStats?.employee_trend);
  const departmentAttendanceData = asList(departmentStats);
  const visitorTrendData = asList(visitorStats?.monthly_trend);
  const visitorWeeklyData = asList(visitorStats?.weekly_activity);
  const totalVisitorsToday = visitorStats?.visitors_today ?? null;
  const activeVisitors = visitorStats?.active_visitors ?? null;

  const featureList = [
    { key: 'employee_attendance', label: 'Employee Management', enabled: modules.employee_attendance },
    { key: 'visitor_management', label: 'Visitor Management', enabled: modules.visitor_management },
    { key: 'access_control', label: 'Access Control', enabled: modules.access_control },
    { key: 'lpr_integration', label: 'LPR Integration', enabled: modules.lpr_integration },
    { key: 'camera_integration', label: 'Camera Integration', enabled: enabledFeatures.camera_integration },
    { key: 'multi_location', label: 'Multi-Location', enabled: enabledFeatures.multi_location },
    { key: 'advanced_analytics', label: 'Advanced Analytics', enabled: enabledFeatures.advanced_analytics },
  ];

  const hours = organization.working_hours || {};
  const workingHours = hours.start && hours.end ? `${hours.start} – ${hours.end}` : 'Not set';
  const workingDays = Array.isArray(hours.days) && hours.days.length
    ? hours.days.map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', ')
    : 'Not set';

  const dash = (v, suffix = '') => (v === null || v === undefined ? '—' : `${v}${suffix}`);

  // ── Summary strip ──────────────────────────────────────────────────────
  const summary = [
    {
      icon: Users, label: 'Employees', value: organization.employees_count || 0,
      hint: hasAttendanceFeature && activeToday !== null ? `${activeToday} present today` : 'Total workforce',
    },
    { icon: Layers, label: 'Departments', value: organization.departments_count || 0, hint: 'Organizational units' },
    {
      icon: MapPin, label: 'Locations', value: organization.locations_count || 0,
      hint: cameraStats?.locationsWithoutCameras ? `${cameraStats.locationsWithoutCameras} without cameras` : 'Physical sites',
    },
    {
      icon: Camera, label: 'Cameras', value: organization.cameras_count || 0,
      hint: cameraStats ? `${cameraStats.online} online` : assetsLoading ? 'Checking status…' : 'Status unavailable',
    },
  ];
  if (hasAttendanceFeature) {
    summary.push({ icon: UserCheck, label: 'Attendance rate', value: dash(attendanceRate, '%'), trend: attendanceTrend, hint: 'Today' });
  }
  if (hasVisitorFeature) {
    summary.push({ icon: Activity, label: 'Visitors today', value: dash(totalVisitorsToday), hint: activeVisitors !== null ? `${activeVisitors} on-site now` : undefined });
  }

  const hasCharts = hasAttendanceFeature || hasVisitorFeature;

  return (
    <div className="space-y-4 animate-fadeIn overflow-y-auto max-h-[calc(100vh-180px)] pr-1 pb-4">
      {/* Summary strip */}
      <SummaryStrip cells={summary} />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
        {/* Main column: activity charts */}
        <div className="xl:col-span-2 space-y-4">
          {hasAttendanceFeature && (
            <>
              <Panel icon={CalendarDays} title="Attendance rate" aside={attendanceRate !== null ? `Current ${attendanceRate}%` : undefined}>
                <ChartBox loading={loading} hasData={attendanceTrendData.length > 0} emptyText="No attendance history yet">
                  <AreaChart data={attendanceTrendData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="ov-attendance" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={CHART_COLORS.pink} stopOpacity={0.16} />
                        <stop offset="100%" stopColor={CHART_COLORS.pink} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
                    <XAxis dataKey="name" {...axisProps} />
                    <YAxis {...axisProps} domain={[0, 100]} />
                    <Tooltip contentStyle={chartTooltipStyle} formatter={(value) => [`${value}%`, 'Attendance']} />
                    <Area type="monotone" dataKey="value" stroke={CHART_COLORS.pink} strokeWidth={2.5} fill="url(#ov-attendance)" />
                  </AreaChart>
                </ChartBox>
              </Panel>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Panel icon={Clock} title="Punctuality">
                  <ChartBox loading={loading} hasData={punctualityData.length > 0} emptyText="No arrival data yet" height="h-52">
                    <BarChart data={punctualityData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
                      <XAxis dataKey="name" {...axisProps} />
                      <YAxis {...axisProps} />
                      <Tooltip contentStyle={chartTooltipStyle} cursor={chartCursor} />
                      <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="onTime" name="On time" stackId="p" fill={STATUS_SCALE.good} />
                      <Bar dataKey="late" name="Late" stackId="p" fill={STATUS_SCALE.watch} />
                      <Bar dataKey="absent" name="Absent" stackId="p" fill={STATUS_SCALE.problem} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ChartBox>
                </Panel>

                <Panel icon={Layers} title="By department">
                  <ChartBox loading={loading} hasData={departmentAttendanceData.length > 0} emptyText="No department data yet" height="h-52">
                    <BarChart data={departmentAttendanceData} layout="vertical" margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid horizontal={false} stroke={CHART_COLORS.grid} />
                      <XAxis type="number" domain={[0, 100]} {...axisProps} />
                      <YAxis dataKey="name" type="category" width={92} {...axisProps} />
                      <Tooltip contentStyle={chartTooltipStyle} cursor={chartCursor} formatter={(value) => [`${value}%`, 'Attendance']} />
                      <Bar dataKey="rate" radius={[0, 4, 4, 0]} barSize={14}>
                        {departmentAttendanceData.map((entry, index) => (
                          <Cell key={`dept-${index}`} fill={entry.rate >= 85 ? STATUS_SCALE.good : STATUS_SCALE.problem} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ChartBox>
                </Panel>
              </div>

              {employeeTrendData.length > 0 && (
                <Panel icon={Users} title="Headcount">
                  <ChartBox loading={loading} hasData height="h-44">
                    <AreaChart data={employeeTrendData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <defs>
                        <linearGradient id="ov-headcount" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={CHART_COLORS.navy} stopOpacity={0.14} />
                          <stop offset="100%" stopColor={CHART_COLORS.navy} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
                      <XAxis dataKey="name" {...axisProps} />
                      <YAxis {...axisProps} />
                      <Tooltip contentStyle={chartTooltipStyle} formatter={(value) => [`${value} employees`, 'Headcount']} />
                      <Area type="monotone" dataKey="value" stroke={CHART_COLORS.navy} strokeWidth={2} fill="url(#ov-headcount)" />
                    </AreaChart>
                  </ChartBox>
                </Panel>
              )}
            </>
          )}

          {hasVisitorFeature && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Panel icon={Activity} title="Visitors this week">
                <ChartBox loading={loading} hasData={visitorWeeklyData.length > 0} emptyText="No visitor activity this week" height="h-52">
                  <BarChart data={visitorWeeklyData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
                    <XAxis dataKey="name" {...axisProps} />
                    <YAxis {...axisProps} allowDecimals={false} />
                    <Tooltip contentStyle={chartTooltipStyle} cursor={chartCursor} formatter={(value) => [`${value} visitors`, 'Visitors']} />
                    <Bar dataKey="value" fill={CHART_COLORS.navy} radius={[4, 4, 0, 0]} barSize={18} />
                  </BarChart>
                </ChartBox>
              </Panel>

              <Panel icon={TrendingUp} title="Visitor trend">
                <ChartBox loading={loading} hasData={visitorTrendData.length > 0} emptyText="No visitor history yet" height="h-52">
                  <AreaChart data={visitorTrendData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="ov-visitors" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={CHART_COLORS.pink} stopOpacity={0.16} />
                        <stop offset="100%" stopColor={CHART_COLORS.pink} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
                    <XAxis dataKey="name" {...axisProps} />
                    <YAxis {...axisProps} allowDecimals={false} />
                    <Tooltip contentStyle={chartTooltipStyle} formatter={(value) => [`${value} visitors`, 'Visitors']} />
                    <Area type="monotone" dataKey="value" stroke={CHART_COLORS.pink} strokeWidth={2.5} fill="url(#ov-visitors)" />
                  </AreaChart>
                </ChartBox>
              </Panel>
            </div>
          )}

          {!hasCharts && (
            <Panel icon={Activity} title="Activity">
              <p className="text-sm text-fg-subtle">Enable Employee Attendance or Visitor Management to see activity here.</p>
            </Panel>
          )}
        </div>

        {/* Side column: cameras, profile, features */}
        <div className="space-y-4">
          <Panel
            icon={Camera}
            title="Cameras & coverage"
            aside={cameraStats?.truncated ? `First ${LIST_LIMIT} cameras` : undefined}
          >
            {assetsLoading ? (
              <div className="space-y-3">
                <div className="ah-skeleton h-8 w-24" />
                <div className="ah-skeleton h-2 w-full rounded-full" />
                <div className="ah-skeleton h-20 w-full" />
              </div>
            ) : !cameraStats ? (
              <p className="text-sm text-fg-subtle">Camera status is unavailable right now.</p>
            ) : cameraStats.total === 0 ? (
              <p className="text-sm text-fg-subtle">No cameras have been added yet.</p>
            ) : (
              <>
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-3xl font-bold text-fg tabular leading-none">{cameraStats.online}</span>
                  <span className="text-sm text-fg-subtle">of {cameraStats.total} online</span>
                </div>

                <div className="mt-3 flex h-2 rounded-full overflow-hidden bg-ink-100" role="img"
                  aria-label={`${cameraStats.online} online, ${cameraStats.offline} offline, ${cameraStats.error} with errors`}>
                  {[
                    [cameraStats.online, STATUS_SCALE.good],
                    [cameraStats.offline, STATUS_SCALE.watch],
                    [cameraStats.error, STATUS_SCALE.problem],
                  ].map(([value, color], i) => value > 0 && (
                    <span key={i} style={{ width: `${(value / cameraStats.total) * 100}%`, backgroundColor: color }} />
                  ))}
                </div>

                <ul className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  {[
                    ['Online', cameraStats.online, STATUS_SCALE.good],
                    ['Offline', cameraStats.offline, STATUS_SCALE.watch],
                    ['Error', cameraStats.error, STATUS_SCALE.problem],
                  ].map(([label, value, color]) => (
                    <li key={label} className="flex items-center gap-1.5 text-fg-muted">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
                      {label} <span className="font-semibold text-fg tabular">{value}</span>
                    </li>
                  ))}
                </ul>

                <dl className="mt-4 pt-1 border-t border-line divide-y divide-line">
                  <DetailRow label="Assigned to a location">{cameraStats.linked} of {cameraStats.total}</DetailRow>
                  <DetailRow label="Not assigned">
                    <span className={cameraStats.unlinked > 0 ? 'text-brand-600 font-semibold' : ''}>{cameraStats.unlinked}</span>
                  </DetailRow>
                  {cameraStats.locationsWithoutCameras !== null && (
                    <DetailRow label="Locations without cameras">
                      <span className={cameraStats.locationsWithoutCameras > 0 ? 'text-brand-600 font-semibold' : ''}>{cameraStats.locationsWithoutCameras}</span>
                    </DetailRow>
                  )}
                  {cameraStats.disabled > 0 && <DetailRow label="Disabled">{cameraStats.disabled}</DetailRow>}
                </dl>
              </>
            )}
          </Panel>

          <Panel icon={Building2} title="Organization" bodyClassName="px-4 py-1">
            <dl className="divide-y divide-line">
              <DetailRow label="Code" onCopy={() => copyToClipboard(organization.code, 'code')} copied={copiedField === 'code'}>
                <span className="font-mono font-semibold">{organization.code || '—'}</span>
              </DetailRow>
              <DetailRow label="Type">
                <span className="capitalize">{organization.organization_type ? organization.organization_type.replaceAll('_', ' ') : '—'}</span>
              </DetailRow>
              <DetailRow label="Plan"><span className="capitalize">{organization.subscription_tier || '—'}</span></DetailRow>
              <DetailRow label="Status">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className={`w-1.5 h-1.5 rounded-full ${organization.is_active ? 'bg-green-500' : 'bg-red-500'}`} />
                  {organization.is_active ? 'Active' : 'Inactive'}
                </span>
              </DetailRow>
              <DetailRow label="Working hours">{workingHours}</DetailRow>
              <DetailRow label="Working days">{workingDays}</DetailRow>
              <DetailRow label="Timezone">{organization.timezone || '—'}</DetailRow>
              {organization.contact_email && (
                <DetailRow label={<span className="inline-flex items-center gap-1"><Mail className="w-3 h-3" />Email</span>}>
                  <a href={`mailto:${organization.contact_email}`} className="hover:text-brand-600 break-all">{organization.contact_email}</a>
                </DetailRow>
              )}
              {organization.contact_phone && (
                <DetailRow label={<span className="inline-flex items-center gap-1"><Phone className="w-3 h-3" />Phone</span>}>
                  {organization.contact_phone}
                </DetailRow>
              )}
              {organization.address && (
                <DetailRow label={<span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" />Address</span>}>
                  {organization.address}
                </DetailRow>
              )}
              {organization.website && (
                <DetailRow label={<span className="inline-flex items-center gap-1"><Globe className="w-3 h-3" />Website</span>}>
                  <a href={organization.website} target="_blank" rel="noopener noreferrer" className="hover:text-brand-600 break-all">
                    {organization.website}
                  </a>
                </DetailRow>
              )}
              <DetailRow label="Created">
                <span>{formatDate(organization.created_at)}</span>
                {organization.created_by_username && <span className="block text-xs text-fg-subtle">by {organization.created_by_username}</span>}
              </DetailRow>
              <DetailRow label="Last updated">
                <span>{formatDate(organization.updated_at)}</span>
                {organization.updated_by_username && <span className="block text-xs text-fg-subtle">by {organization.updated_by_username}</span>}
              </DetailRow>
              <DetailRow label="Active for">{getDaysActive()} days</DetailRow>
              <DetailRow
                label="Organization ID"
                onCopy={() => copyToClipboard(organization.id || organization.uuid, 'uuid')}
                copied={copiedField === 'uuid'}
              >
                <span className="font-mono text-xs text-fg-muted" title={organization.id || organization.uuid}>
                  {String(organization.id || organization.uuid || '—').slice(0, 13)}…
                </span>
              </DetailRow>
            </dl>
          </Panel>

          <Panel icon={Settings} title="Features">
            <ul className="flex flex-wrap gap-2">
              {featureList.map((feature) => (
                <li
                  key={feature.key}
                  className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs font-medium ${feature.enabled
                    ? 'bg-surface text-fg ring-1 ring-line'
                    : 'text-fg-subtle border border-dashed border-line-strong'
                    }`}
                >
                  {feature.enabled
                    ? <Check className="w-3 h-3 text-brand-600" />
                    : <span className="w-1.5 h-1.5 rounded-full bg-ink-300" />}
                  {feature.label}
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
};

export default OrganizationInfo;
