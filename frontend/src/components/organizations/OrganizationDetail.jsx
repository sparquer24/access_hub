import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { message, Modal } from 'antd';
import { organizationsService } from '../../services/organizationsService';
import OrganizationInfo from './tabs/OrganizationInfo';
import Loader from '../common/Loader';
import OrganizationEmployees from './tabs/OrganizationEmployees';
import OrganizationCameras from './tabs/OrganizationCameras';
import OrganizationLocations from './tabs/OrganizationLocations';
import OrganizationRules from './tabs/OrganizationRules';
import OrganizationAlerts from './tabs/OrganizationAlerts';
import OrganizationStatistics from './tabs/OrganizationStatistics';
import OrganizationVisitors from './tabs/OrganizationVisitors';
import OrganizationLPR from './tabs/OrganizationLPR';
import OnSiteRoster from './tabs/OnSiteRoster';
import OrganizationAccessControl from './tabs/OrganizationAccessControl';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { visitorService } from '../../services/visitorService';
import { getOrgModules, hasEmployeeDirectory, hasAlerts, hasPeopleModule, usesCameras } from '../../utils/modules';
import {
  ArrowLeft, Edit2, Ban, CheckCircle, Building2, Bell, Home, Users, UserRoundCheck, CarFront, Camera, MapPin, ShieldCheck, Radio,
  HelpCircle, LayoutDashboard, AlertTriangle, Settings, Menu, X, ChevronRight, XCircle
} from 'lucide-react';

// Plain-language menu. The ids are the URL segments (kept so old links still work);
// only the words and the grouping are for people.
const NAV_META = {
  info: { label: 'Home', hint: 'Today at a glance, and what needs your attention', icon: LayoutDashboard, group: 'today', shortLabel: 'Home' },
  onsite: { label: "Who's Here Now", hint: 'Everyone currently inside, live', icon: Radio, group: 'today', shortLabel: "Who's Here" },
  access: { label: 'Entry Log', hint: 'Everyone who came in, went out, or was seen by a camera', icon: ShieldCheck, group: 'today', shortLabel: 'Entry Log' },
  employees: { label: 'Employees', hint: 'Your team, their attendance and shifts', icon: Users, group: 'people', shortLabel: 'Employees' },
  visitors: { label: 'Visitors', hint: 'Check visitors in and out, and expect guests', icon: UserRoundCheck, group: 'people', shortLabel: 'Visitors' },
  lpr: { label: 'Vehicles', hint: 'Vehicles that came in or left, read from number plates', icon: CarFront, group: 'people', shortLabel: 'Vehicles' },
  cameras: { label: 'Cameras', hint: 'Add cameras and check they are working', icon: Camera, group: 'setup', shortLabel: 'Cameras' },
  locations: { label: 'Sites & Areas', hint: 'Gates, floors, and rooms your cameras watch', icon: MapPin, group: 'setup', shortLabel: 'Sites' },
};

const NAV_GROUPS = [
  { id: 'today', label: 'Today', icon: Home },
  { id: 'people', label: 'People & Vehicles', icon: Users },
  { id: 'setup', label: 'Setup', icon: Settings },
];

const OrganizationDetail = ({
  backPath = '/super-admin/organizations',
  dashboardPath = '/super-admin/dashboard'
}) => {
  const { id, '*': tabPath = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isDarkMode } = useTheme();
  const [organization, setOrganization] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isAlertSidebarOpen, setIsAlertSidebarOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const scrollRef = useRef(null);
  const [alertCount, setAlertCount] = useState(0);
  const { user, hasRole } = useAuth();
  const isSuperAdmin = hasRole('super_admin');

  // What this organization has switched on (enforced by the backend too)
  const modules = useMemo(() => getOrgModules(organization), [organization]);
  const alertsOn = hasAlerts(modules);

  const refreshAlertCount = useCallback(async () => {
    if (!id || !alertsOn) return;

    try {
      const response = await visitorService.getVisitorAlertsNew(id, {
        unacknowledged_only: true,
        count_only: true
      });
      const count = Number(response?.data?.count) || 0;
      setAlertCount(count);
    } catch (error) {
      console.error('Error loading alert count:', error);
      setAlertCount(0);
    }
  }, [id, alertsOn]);

  useEffect(() => {
    if (!alertsOn) {
      setAlertCount(0);
      setIsAlertSidebarOpen(false);
      return undefined;
    }
    refreshAlertCount();
    const intervalId = setInterval(refreshAlertCount, 30000);
    return () => clearInterval(intervalId);
  }, [refreshAlertCount, alertsOn]);

  const handleAlertCountChange = useCallback((count) => {
    setAlertCount(count);
  }, []);

  // Verify user has access to this organization
  useEffect(() => {
    const isOrgAdmin = hasRole('org_admin');
    const userOrgId = user?.organization_id;

    if (!isSuperAdmin && isOrgAdmin && userOrgId && String(userOrgId) !== String(id)) {
      message.error('Access denied. You can only view your own organization.');
      navigate(dashboardPath);
    }
  }, [user, id, navigate, dashboardPath, hasRole, isSuperAdmin]);

  const tabPathSegments = tabPath.split('/').filter(Boolean);
  const legacyTabParam = new URLSearchParams(location.search).get('tab');
  const requestedTab = tabPathSegments[0] || legacyTabParam || 'info';
  const requestedSubTab = tabPathSegments[1] || '';

  const getOrganizationBasePath = useCallback(() => {
    const pathSegments = location.pathname.split('/').filter(Boolean);
    const orgIdIndex = pathSegments.findIndex((segment) => segment === String(id));

    if (orgIdIndex === -1) {
      return location.pathname;
    }

    return `/${pathSegments.slice(0, orgIdIndex + 1).join('/')}`;
  }, [location.pathname, id]);

  const tabSubTabConfig = useMemo(() => ({
    employees: {
      valid: ['list', 'analytics', 'logs', 'records', 'calendar', 'departments', 'shifts'],
      default: 'list'
    },
    visitors: {
      valid: ['activeVisitors', 'preRegistration', 'floorLogs', 'overview', 'checkin'],
      default: 'activeVisitors'
    },
    access: {
      valid: ['floorLogs', 'unauthorized'],
      default: 'floorLogs'
    },
    lpr: {
      valid: ['overview', 'logs', 'manualEntry'],
      default: 'logs'
    }
  }), []);

  const navigateToTab = useCallback((tabId, subTabId, options = {}) => {
    const basePath = getOrganizationBasePath();
    const tabConfig = tabSubTabConfig[tabId];

    if (tabConfig) {
      const nextSubTab = tabConfig.valid.includes(subTabId) ? subTabId : tabConfig.default;
      navigate(`${basePath}/${tabId}/${nextSubTab}`, options);
      return;
    }

    navigate(`${basePath}/${tabId}`, options);
  }, [getOrganizationBasePath, navigate, tabSubTabConfig]);

  // Function to update tab in URL
  const setActiveTab = (tabId, subTabId) => {
    navigateToTab(tabId, subTabId);
    setIsMobileMenuOpen(false);
  };

  // Tabs follow the organization's modules (any combination works on its own):
  //  - Employee Directory: Employee Management, or Access Control (whose faces are authorized)
  //  - Visitor Management / Access Control / License Plate Recognition: their module
  //  - On Site Now: any module that tracks people
  //  - Cameras: any module that uses cameras; Locations: always (cameras and visits need them)
  const enabledFeatures = organization?.enabled_features || {};
  const getAvailableTabs = () => {
    const tabs = [{ id: 'info' }];

    if (hasPeopleModule(modules)) tabs.push({ id: 'onsite' });
    if (hasPeopleModule(modules)) tabs.push({ id: 'access' });
    if (hasEmployeeDirectory(modules)) tabs.push({ id: 'employees' });
    if (modules.visitor_management) tabs.push({ id: 'visitors' });
    if (modules.lpr_integration) tabs.push({ id: 'lpr' });
    if (usesCameras(modules) && enabledFeatures.camera_integration !== false) tabs.push({ id: 'cameras' });
    if (enabledFeatures.multi_location !== false) tabs.push({ id: 'locations' });

    return tabs;
  };

  const availableTabs = getAvailableTabs();

  const activeTabExists = availableTabs.some((tab) => tab.id === requestedTab);
  const activeTab = activeTabExists ? requestedTab : 'info';

  const tabConfig = tabSubTabConfig[activeTab];
  const activeSubTab = tabConfig
    ? (tabConfig.valid.includes(requestedSubTab) ? requestedSubTab : tabConfig.default)
    : '';

  const fetchOrganization = useCallback(async () => {
    try {
      setLoading(true);
      const response = await organizationsService.getById(id);
      setOrganization(response.data);
    } catch (error) {
      console.error('Error fetching organization:', error);
      message.error(error.response?.data?.message || 'Failed to load organization details');
      navigate(backPath);
    } finally {
      setLoading(false);
    }
  }, [id, navigate, backPath]);

  useEffect(() => {
    fetchOrganization();
  }, [fetchOrganization]);

  // Moving to another section or sub-tab always starts at the top of the page
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [activeTab, activeSubTab]);

  useEffect(() => {
    if (!organization) return;

    if (!tabPathSegments[0] && legacyTabParam) {
      navigateToTab(legacyTabParam, requestedSubTab || undefined, { replace: true });
      return;
    }

    if (!activeTabExists) {
      navigateToTab('info', undefined, { replace: true });
      return;
    }

    if (tabConfig) {
      if (!requestedSubTab || !tabConfig.valid.includes(requestedSubTab)) {
        navigateToTab(activeTab, tabConfig.default, { replace: true });
      }
    }
  }, [organization, tabPathSegments, legacyTabParam, activeTabExists, tabConfig, requestedSubTab, activeTab, navigateToTab]);

  const handleEdit = () => {
    navigate(`${getOrganizationBasePath()}/edit`);
  };

  const handleDisable = () => {
    const disabling = organization.is_active;
    Modal.confirm({
      title: disabling ? `Turn off ${organization.name}?` : `Turn ${organization.name} back on?`,
      content: disabling
        ? 'This organization will be marked Inactive. You can turn it back on at any time.'
        : 'This organization will be marked Active again.',
      okText: disabling ? 'Yes, turn off' : 'Yes, turn on',
      okButtonProps: disabling ? { danger: true } : undefined,
      cancelText: 'Cancel',
      onOk: async () => {
        try {
          await organizationsService.update(id, { is_active: !disabling });
          message.success(disabling ? 'Organization turned off' : 'Organization turned on');
          fetchOrganization();
        } catch (error) {
          console.error('Error updating organization:', error);
          message.error(error.response?.data?.message || 'Could not change the organization status. Please try again.');
        }
      },
    });
  };

  if (loading) {
    return (
      <div className={`flex flex-col items-center justify-center min-h-screen ${isDarkMode ? 'bg-canvas' : 'bg-ink-50'}`}>
        <Loader size="large" text="Loading organization details..." />
      </div>
    );
  }

  if (!organization) {
    return null;
  }

  const getStatusConfig = (isActive) => ({
    active: { label: 'Active', icon: CheckCircle, dotColor: 'bg-green-500', textColor: isDarkMode ? 'text-green-400' : 'text-green-700', bgColor: isDarkMode ? 'bg-green-900/30' : 'bg-green-100' },
    inactive: { label: 'Inactive', icon: XCircle, dotColor: 'bg-orange-500', textColor: isDarkMode ? 'text-orange-400' : 'text-orange-700', bgColor: isDarkMode ? 'bg-orange-900/30' : 'bg-orange-100' },
  })[organization.is_active ? 'active' : 'inactive'];

  return (
    <div className={`ah-scroll flex-1 min-h-0 overflow-y-auto ${isDarkMode ? 'bg-canvas' : 'bg-ink-50'}`}>
      {/* Mobile Menu Overlay */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Page Header */}
      <header className={`lg:sticky lg:top-0 z-30 border-b shadow-sm ${isDarkMode ? 'bg-ink-900/90 border-ink-700' : 'bg-white border-ink-200/60'}`}>
        <div className="w-full px-3 sm:px-4 lg:px-6">
          <div className="flex items-center justify-between gap-3 py-3">
            {/* Left: Back + Organization Info */}
            <div className="flex items-center gap-3 min-w-0">
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => navigate(backPath)}
                  className="ah-btn ah-btn-secondary ah-btn-sm w-9 px-0 shrink-0"
                  aria-label="Back to all organizations"
                  title="Back to all organizations"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <div className="hidden sm:flex w-10 h-10 shrink-0 rounded-xl bg-brand-100 text-brand-600 ring-1 ring-inset ring-brand-100 items-center justify-center">
                <Building2 className="w-[20px] h-[20px]" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-ink-900 truncate leading-tight">
                  {organization.name}
                </h1>
                <div className="mt-1 flex items-center gap-2 text-xs">
                  <span className={`inline-flex items-center gap-1.5 font-semibold ${getStatusConfig.textColor}`}>
                    <span className={`w-2 h-2 rounded-full ${getStatusConfig.dotColor}`} />
                    {getStatusConfig.label}
                  </span>
                  {isSuperAdmin && organization.code && (
                    <>
                      <span className="w-1 h-1 rounded-full bg-ink-300" aria-hidden="true" />
                      <span className="text-ink-500">Code</span>
                      <span className="font-mono font-semibold text-ink-700">{organization.code}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Help Button */}
              <button
                type="button"
                onClick={() => setShowHelp(!showHelp)}
                className="ah-btn ah-btn-secondary ah-btn-sm w-9 h-9 px-0"
                aria-label={showHelp ? 'Hide help' : 'Show help'}
                title={showHelp ? 'Hide help' : 'Show help'}
              >
                <HelpCircle className={`w-5 h-5 ${showHelp ? 'text-brand-600' : 'text-ink-500'}`} />
              </button>

              {/* Alerts Button */}
              {alertsOn && (
                <button
                  type="button"
                  onClick={() => setIsAlertSidebarOpen((open) => !open)}
                  className={`relative inline-flex items-center gap-2 h-9 px-3 rounded-xl text-sm font-medium border transition-colors ${
                    alertCount > 0
                      ? 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                      : isAlertSidebarOpen
                      ? 'bg-brand-50 text-brand-700 border-brand-200'
                      : 'bg-surface text-ink-600 border-ink-200 hover:text-ink-900 hover:border-ink-300'
                  }`}
                  aria-label={alertCount > 0 ? `Alerts: ${alertCount} to review` : 'Alerts: nothing to review'}
                  title={alertCount > 0 ? `${alertCount} to review` : 'No alerts to review'}
                >
                  <Bell className={`w-4 h-4 ${alertCount > 0 ? 'animate-heartbeat' : ''}`} />
                  <span className="hidden md:inline">Alerts</span>
                  {alertCount > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[11px] font-semibold flex items-center justify-center leading-none">
                      {alertCount}
                    </span>
                  )}
                </button>
              )}

              {/* Edit Button */}
              <button
                type="button"
                className="ah-btn ah-btn-secondary ah-btn-sm"
                onClick={handleEdit}
                title="Change name, contact details, working hours"
              >
                <Edit2 className="w-4 h-4" />
                <span className="hidden sm:inline">Edit</span>
              </button>

              {/* Disable/Enable Button */}
              {isSuperAdmin && (
                <button
                  type="button"
                  className={`ah-btn ah-btn-sm border ${organization.is_active
                    ? 'bg-surface text-red-600 border-red-200 hover:bg-red-50 hover:border-red-300'
                    : 'bg-green-600 text-white border-green-600 hover:bg-green-700'
                  }`}
                  onClick={handleDisable}
                >
                  {organization.is_active ? <Ban className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
                  <span className="hidden sm:inline">{organization.is_active ? 'Turn off' : 'Turn on'}</span>
                </button>
              )}

              {/* Mobile Menu Toggle */}
              <button
                type="button"
                className="lg:hidden ah-btn ah-btn-secondary ah-btn-sm w-9 h-9 px-0"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                aria-label={isMobileMenuOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={isMobileMenuOpen}
              >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {isMobileMenuOpen && (
        <aside className="fixed inset-y-0 left-0 z-50 w-[calc(100vw-3rem)] max-w-sm lg:hidden bg-white shadow-xl animate-slide-in-right" role="dialog" aria-label="Navigation">
          <div className="flex flex-col h-full">
            <div className="p-4 border-b border-ink-200 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-ink-900">Sections</h2>
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                className="w-9 h-9 rounded-xl hover:bg-ink-100 flex items-center justify-center"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-4" aria-label="Sections">
              {NAV_GROUPS.map((group) => {
                const items = availableTabs.filter((tab) => NAV_META[tab.id].group === group.id);
                if (items.length === 0) return null;
                return (
                  <div key={group.id}>
                    <div className="flex items-center gap-2 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-ink-500">
                      <group.icon className="w-4 h-4" />
                      {group.label}
                    </div>
                    <ul className="space-y-1">
                      {items.map((tab) => {
                        const meta = NAV_META[tab.id];
                        const Icon = meta.icon;
                        const active = activeTab === tab.id;
                        return (
                          <li key={tab.id}>
                            <button
                              type="button"
                              aria-current={active ? 'page' : undefined}
                              onClick={() => setActiveTab(tab.id)}
                              className={`w-full flex items-center gap-3 h-11 px-3 rounded-xl text-sm text-left transition-colors ${active
                                ? 'bg-brand-50 text-brand-700 font-semibold ring-1 ring-inset ring-brand-100'
                                : 'text-ink-600 font-medium hover:text-ink-900 hover:bg-ink-100'
                              }`}
                            >
                              <Icon className={`w-5 h-5 shrink-0 ${active ? 'text-brand-600' : 'text-ink-400'}`} />
                              <span className="truncate">{meta.label}</span>
                              {active && <ChevronRight className="w-4 h-4 text-brand-500 ml-auto" />}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </nav>
          </div>
        </aside>
      )}

      {/* Help Panel */}
      {showHelp && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-label="Help">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowHelp(false)} />
          <aside className="fixed right-0 top-0 bottom-0 z-50 w-[calc(100vw-3rem)] max-w-sm bg-white shadow-xl animate-slide-in-right flex flex-col">
            <div className="p-4 border-b border-ink-200 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-ink-900">Help & Guidance</h2>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="w-9 h-9 rounded-xl hover:bg-ink-100 flex items-center justify-center"
                aria-label="Close help"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div className="p-3 bg-brand-50 border border-brand-200 rounded-xl">
                <h3 className="font-semibold text-brand-800 mb-2">Quick Start</h3>
                <ol className="space-y-2 text-sm text-brand-700">
                  <li className="flex items-start gap-2"><span className="flex-shrink-0 w-5 h-5 rounded-full bg-brand-600 text-white text-xs font-bold flex items-center justify-center">1</span> Add your sites/areas in <strong>Sites & Areas</strong></li>
                  <li className="flex items-start gap-2"><span className="flex-shrink-0 w-5 h-5 rounded-full bg-brand-600 text-white text-xs font-bold flex items-center justify-center">2</span> Connect cameras in <strong>Cameras</strong></li>
                  <li className="flex items-start gap-2"><span className="flex-shrink-0 w-5 h-5 rounded-full bg-brand-600 text-white text-xs font-bold flex items-center justify-center">3</span> Add employees in <strong>Employees</strong></li>
                  <li className="flex items-start gap-2"><span className="flex-shrink-0 w-5 h-5 rounded-full bg-brand-600 text-white text-xs font-bold flex items-center justify-center">4</span> Enable features in <strong>Edit → Features & Plan</strong></li>
                </ol>
              </div>
              <div className="p-3 bg-ink-50 border border-ink-200 rounded-xl">
                <h3 className="font-semibold text-ink-800 mb-2">What Each Section Does</h3>
                <dl className="space-y-2 text-sm text-ink-600">
                  {availableTabs.map((tab) => {
                    const meta = NAV_META[tab.id];
                    return (
                      <div key={tab.id} className="flex items-start gap-2">
                        <meta.icon className="w-5 h-5 shrink-0 text-brand-600" />
                        <div>
                          <dt className="font-medium">{meta.label}</dt>
                          <dd className="text-xs text-ink-500">{meta.hint}</dd>
                        </div>
                      </div>
                    );
                  })}
                </dl>
              </div>
              <div className="p-3 bg-green-50 border border-green-200 rounded-xl">
                <h3 className="font-semibold text-green-800 mb-2">Need More Help?</h3>
                <p className="text-sm text-green-700">Contact your system administrator or check the documentation for detailed guides.</p>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Left Navigation + Content (+ Alert panel on the right) */}
      <div className="lg:flex lg:items-start w-full">
      <div className="hidden lg:block flex-1 min-w-0 px-3 sm:px-4 lg:px-6 py-3">
        <div className="flex gap-4">
          {/* Left Sidebar Navigation */}
          <nav className="w-56 shrink-0" aria-label="Sections">
            <div className="sticky top-20 space-y-5">
              {NAV_GROUPS.map((group) => {
                const items = availableTabs.filter((tab) => NAV_META[tab.id].group === group.id);
                if (items.length === 0) return null;
                return (
                  <div key={group.id}>
                    <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-500 flex items-center gap-1.5">
                      <group.icon className="w-4 h-4" />
                      {group.label}
                    </p>
                    <ul className="space-y-0.5">
                      {items.map((tab) => {
                        const meta = NAV_META[tab.id];
                        const Icon = meta.icon;
                        const active = activeTab === tab.id;
                        return (
                          <li key={tab.id}>
                            <button
                              type="button"
                              aria-current={active ? 'page' : undefined}
                              title={meta.hint}
                              onClick={() => setActiveTab(tab.id)}
                              className={`w-full flex items-center gap-2.5 h-10 px-3 rounded-xl text-sm text-left transition-colors ${active
                                ? 'bg-brand-50 text-brand-700 font-semibold ring-1 ring-inset ring-brand-100'
                                : 'text-ink-600 font-medium hover:text-ink-900 hover:bg-ink-100'
                              }`}
                            >
                              <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-brand-600' : 'text-ink-400'}`} />
                              <span className="truncate">{meta.label}</span>
                              {active && <ChevronRight className="w-4 h-4 text-brand-500 ml-auto" />}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          </nav>

          {/* Main Content Area */}
          <div className="flex-1 min-w-0">
            {/* Alert Banner */}
            {alertsOn && alertCount > 0 && !isAlertSidebarOpen && (
              <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 mb-4 animate-fade-in">
                <p className="flex items-center gap-2 text-sm font-medium text-red-800">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {alertCount === 1
                    ? '1 alert needs your review: someone was not recognised or is not allowed here.'
                    : `${alertCount} alerts need your review: people were not recognised or are not allowed here.`}
                </p>
                <button type="button" className="ah-btn ah-btn-sm bg-red-600 text-white border border-red-600 hover:bg-red-700" onClick={() => setIsAlertSidebarOpen(true)}>
                  Review Now
                </button>
              </div>
            )}

            {/* Tab Content */}
            <div className="ah-card flex flex-col">
              <div className="p-4 flex-1 flex flex-col">
                {activeTab === 'info' && (
                  <OrganizationInfo
                    organization={organization}
                    onUpdate={fetchOrganization}
                    onNavigate={setActiveTab}
                    alertCount={alertsOn ? alertCount : 0}
                    onOpenAlerts={() => setIsAlertSidebarOpen(true)}
                  />
                )}
                {activeTab === 'employees' && (
                  <OrganizationEmployees
                    organizationId={id}
                    organization={organization}
                    modules={modules}
                    isAlertSidebarOpen={isAlertSidebarOpen}
                    activeSubTab={activeSubTab}
                    onSubTabChange={(subTabId) => setActiveTab('employees', subTabId)}
                  />
                )}
                {activeTab === 'cameras' && (
                  <OrganizationCameras
                    organizationId={id}
                    organization={organization}
                  />
                )}
                {activeTab === 'locations' && (
                  <OrganizationLocations
                    organizationId={id}
                    organization={organization}
                  />
                )}
                {activeTab === 'rules' && (
                  <OrganizationRules
                    organizationId={id}
                    organization={organization}
                    onUpdate={fetchOrganization}
                  />
                )}
                {activeTab === 'statistics' && (
                  <OrganizationStatistics
                    organization={organization}
                  />
                )}
                {activeTab === 'visitors' && (
                  <OrganizationVisitors
                    organizationId={id}
                    organization={organization}
                    activeSubTab={activeSubTab}
                    onSubTabChange={(subTabId) => setActiveTab('visitors', subTabId)}
                    onOpenEntryLog={() => setActiveTab('access', 'floorLogs')}
                  />
                )}
                {activeTab === 'access' && (
                  <OrganizationAccessControl
                    organizationId={id}
                    organization={organization}
                    activeSubTab={activeSubTab}
                    onSubTabChange={(subTabId) => setActiveTab('access', subTabId)}
                  />
                )}
                {activeTab === 'onsite' && (
                  <OnSiteRoster organizationId={id} />
                )}
                {activeTab === 'lpr' && (
                  <OrganizationLPR
                    organization={organization}
                    activeSubTab={activeSubTab}
                    onSubTabChange={(subTabId) => setActiveTab('lpr', subTabId)}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Alert Sidebar: fixed popup on mobile, right-hand column on desktop */}
      {isAlertSidebarOpen && alertsOn && (
        <aside className="fixed right-3 bottom-3 z-40 w-[calc(100vw-1.5rem)] sm:w-96 shadow-2xl lg:sticky lg:right-auto lg:bottom-auto lg:top-20 lg:z-auto lg:shadow-none lg:shrink-0 lg:mr-6 lg:mt-3">
          <OrganizationAlerts
            organizationId={id}
            activeTab={activeTab}
            showActivityLog={false}
            onCloseSidebar={() => setIsAlertSidebarOpen(false)}
            onAlertCountChange={handleAlertCountChange}
          />
        </aside>
      )}
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-ink-200 bg-white/95 backdrop-blur-sm shadow-lg" aria-label="Sections">
        <div className="px-2 py-1.5 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 w-max">
            {availableTabs.map((tab) => {
              const meta = NAV_META[tab.id];
              const Icon = meta.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex flex-col items-center gap-1 h-20 px-3 rounded-xl text-[10px] font-medium whitespace-nowrap border transition-colors ${active
                    ? 'bg-brand-50 text-brand-700 font-semibold ring-1 ring-inset ring-brand-100'
                    : 'text-ink-600 hover:text-ink-900 hover:bg-ink-100'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${active ? 'text-brand-600' : 'text-ink-400'}`} />
                  <span className="truncate max-w-[60px]">{meta.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

    </div>
  );
};

export default OrganizationDetail;