import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { message } from 'antd';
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
import {
  getOrgModules, hasEmployeeDirectory, hasAlerts, hasPeopleModule, usesCameras,
} from '../../utils/modules';
import { ArrowLeft, Edit2, Ban, CheckCircle, Building2, Bell, LayoutGrid, Users, UserRoundCheck, CarFront, Camera, MapPin, ShieldCheck, Radio } from 'lucide-react';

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
  const [alertCount, setAlertCount] = useState(0);
  const { user, hasRole } = useAuth();

  // What this organization has switched on (enforced by the backend too)
  const modules = useMemo(() => getOrgModules(organization), [organization]);
  const alertsOn = hasAlerts(modules);

  const refreshAlertCount = useCallback(async () => {
    if (!id || !alertsOn) return;

    try {
      // Only the number: the list (with photos) is loaded by the sidebar itself
      const response = await visitorService.getVisitorAlertsNew(id, {
        unacknowledged_only: true,
        count_only: true
      });
      const count = Number(response?.data?.count) || 0;
      setAlertCount(count);
      if (count > 0) {
        setIsAlertSidebarOpen(true);
      }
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
    if (count > 0) {
      setIsAlertSidebarOpen(true);
    }
  }, []);

  // Verify user has access to this organization
  useEffect(() => {
    const isSuperAdmin = hasRole('super_admin');
    const isOrgAdmin = hasRole('org_admin');
    const userOrgId = user?.organization_id;

    if (!isSuperAdmin && isOrgAdmin && userOrgId && String(userOrgId) !== String(id)) {
      message.error('Access denied. You can only view your own organization.');
      navigate(dashboardPath);
    }
  }, [user, id, navigate, dashboardPath, hasRole]);

  const tabPathSegments = tabPath.split('/').filter(Boolean);
  const legacyTabParam = new URLSearchParams(location.search).get('tab');
  const requestedTab = tabPathSegments[0] || legacyTabParam || 'info';
  const requestedSubTab = tabPathSegments[1] || '';

  const getCleanTabLabel = (label) => label.replace(/^[^A-Za-z0-9]+\s*/, '');

  const getTabIcon = (tabId) => {
    switch (tabId) {
      case 'info':
        return <LayoutGrid className="w-4 h-4" />;
      case 'employees':
        return <Users className="w-4 h-4" />;
      case 'visitors':
        return <UserRoundCheck className="w-4 h-4" />;
      case 'access':
        return <ShieldCheck className="w-4 h-4" />;
      case 'onsite':
        return <Radio className="w-4 h-4" />;
      case 'lpr':
        return <CarFront className="w-4 h-4" />;
      case 'cameras':
        return <Camera className="w-4 h-4" />;
      case 'locations':
        return <MapPin className="w-4 h-4" />;
      default:
        return null;
    }
  };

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
  };

  // Tabs follow the organization's modules (any combination works on its own):
  //  - Employee Directory: Employee Management, or Access Control (whose faces are authorized)
  //  - Visitor Management / Access Control / License Plate Recognition: their module
  //  - On Site Now: any module that tracks people
  //  - Cameras: any module that uses cameras; Locations: always (cameras and visits need them)
  const enabledFeatures = organization?.enabled_features || {};
  const getAvailableTabs = () => {
    const tabs = [
      { id: 'info', name: '◐ Organization Overview', component: 'info', alwaysShow: true }
    ];

    if (hasEmployeeDirectory(modules)) {
      tabs.push(
        { id: 'employees', name: '▣ Employee Directory', component: 'employees' }
      );
    }

    if (modules.visitor_management) {
      tabs.push({ id: 'visitors', name: '◉ Visitor Management', component: 'visitors' });
    }

    if (modules.access_control) {
      tabs.push({ id: 'access', name: 'Access Control', component: 'access' });
    }

    if (hasPeopleModule(modules)) {
      tabs.push({ id: 'onsite', name: 'On Site Now', component: 'onsite' });
    }

    if (modules.lpr_integration) {
      tabs.push({ id: 'lpr', name: '~ License Plate Recognition', component: 'lpr' });
    }

    if (usesCameras(modules) && enabledFeatures.camera_integration !== false) {
      tabs.push({ id: 'cameras', name: '⬢ Cameras', component: 'cameras' });
    }

    if (enabledFeatures.multi_location !== false) {
      tabs.push({ id: 'locations', name: '◈ Locations', component: 'locations' });
    }

    // if (enabledFeatures.advanced_analytics) {
    //   tabs.push({ id: 'statistics', name: '◐ Analytics', component: 'statistics' });
    // }



    // // Always show alerts and rules
    // tabs.push(
    //   { id: 'alerts', name: '⚠ Alerts', component: 'alerts', alwaysShow: true },
    //   { id: 'rules', name: '≡ Rules', component: 'rules', alwaysShow: true }
    // );

    return tabs;
  };

  const availableTabs = getAvailableTabs();

  const activeTabExists = availableTabs.some((tab) => tab.id === requestedTab);
  const activeTab = activeTabExists ? requestedTab : 'info';

  const tabConfig = tabSubTabConfig[activeTab];
  const activeSubTab = tabConfig
    ? (tabConfig.valid.includes(requestedSubTab) ? requestedSubTab : tabConfig.default)
    : '';

  useEffect(() => {
    fetchOrganization();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const fetchOrganization = async () => {
    try {
      setLoading(true);
      // v2 API returns: { success: true, data: {...organization object...}, message: "Success" }
      const response = await organizationsService.getById(id);
      setOrganization(response.data);
    } catch (error) {
      console.error('Error fetching organization:', error);
      message.error(error.response?.data?.message || 'Failed to load organization details');
      navigate(backPath);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = () => {
    navigate(`${getOrganizationBasePath()}/edit`);
  };

  const handleDisable = async () => {
    if (!window.confirm(`Are you sure you want to ${organization.is_active ? 'disable' : 'enable'} this organization?`)) {
      return;
    }

    try {
      await organizationsService.update(id, { is_active: !organization.is_active });
      message.success(organization.is_active ? 'Organization disabled successfully' : 'Organization enabled successfully');
      fetchOrganization();
    } catch (error) {
      console.error('Error updating organization:', error);
      message.error(error.response?.data?.message || 'Failed to update organization status');
    }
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

  return (
    <div className="flex-1 flex flex-col bg-canvas">
      {/* Page header: identity, actions, tab bar */}
      <div className="sticky top-0 z-30 bg-surface border-b border-line">
        <div className="w-full px-3 sm:px-4 lg:px-6">
          <div className="flex items-center justify-between gap-3 pt-3 pb-2">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => navigate(backPath)}
                className="ah-btn ah-btn-secondary ah-btn-sm w-9 px-0 shrink-0"
                aria-label="Go back"
                title="Back"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <span className="hidden sm:flex w-9 h-9 shrink-0 rounded-xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100 items-center justify-center">
                <Building2 className="w-[18px] h-[18px]" />
              </span>
              <div className="min-w-0">
                <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-fg truncate leading-tight">
                  {organization.name}
                </h1>
                <div className="mt-0.5 flex items-center gap-2 text-xs">
                  <span className="text-fg-subtle">Code</span>
                  <span className="font-mono font-semibold text-fg">{organization.code}</span>
                  <span className="w-1 h-1 rounded-full bg-line-strong" aria-hidden="true" />
                  <span className={`inline-flex items-center gap-1.5 font-semibold ${organization.is_active ? 'text-green-700' : 'text-red-700'}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${organization.is_active ? 'bg-green-500' : 'bg-red-500'}`} />
                    {organization.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button type="button" className="ah-btn ah-btn-secondary ah-btn-sm" onClick={handleEdit}>
                <Edit2 className="w-4 h-4" />
                <span className="hidden sm:inline">Edit</span>
              </button>
              <button
                type="button"
                className={`ah-btn ah-btn-sm border ${organization.is_active
                  ? 'bg-surface text-red-600 border-red-200 hover:bg-red-50 hover:border-red-300'
                  : 'bg-green-600 text-white border-green-600 hover:bg-green-700'
                  }`}
                onClick={handleDisable}
              >
                {organization.is_active ? <Ban className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
                <span className="hidden sm:inline">{organization.is_active ? 'Disable' : 'Enable'}</span>
              </button>
            </div>
          </div>

          {/* Tab bar + alerts */}
          <div className="flex items-end gap-3">
            <nav className="flex-1 min-w-0 overflow-x-auto no-scrollbar" aria-label="Organization sections">
              <div role="tablist" className="flex items-center gap-1 w-max">
                {availableTabs.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`relative inline-flex items-center gap-1.5 h-11 px-3 text-sm whitespace-nowrap transition-colors duration-150 ${active
                        ? 'text-fg font-semibold'
                        : 'text-fg-muted font-medium hover:text-fg'
                        }`}
                      onClick={() => setActiveTab(tab.id)}
                    >
                      <span className={active ? 'text-brand-600' : 'text-fg-subtle'}>{getTabIcon(tab.id)}</span>
                      <span>{getCleanTabLabel(tab.name)}</span>
                      <span
                        className={`absolute left-2 right-2 bottom-0 h-0.5 rounded-full bg-brand-600 transition-opacity duration-150 ${active ? 'opacity-100' : 'opacity-0'}`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </nav>

            {alertsOn && (
            <button
              type="button"
              onClick={() => setIsAlertSidebarOpen(true)}
              className={`relative mb-1.5 inline-flex items-center gap-2 h-9 px-3 rounded-xl text-sm font-medium border transition-colors ${isAlertSidebarOpen
                ? 'bg-brand-50 text-brand-700 border-brand-200'
                : 'bg-surface text-fg-muted border-line hover:text-fg hover:border-line-strong'
                }`}
              aria-label={alertCount > 0 ? `Open alerts (${alertCount})` : 'Open alerts'}
            >
              <Bell className={`w-4 h-4 ${alertCount > 0 ? 'text-red-600 bell-alert-shake' : ''}`} />
              <span className="hidden md:inline">Alerts</span>
              {alertCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[11px] font-semibold flex items-center justify-center leading-none">
                  {alertCount}
                </span>
              )}
            </button>
            )}
          </div>
        </div>
      </div>

      {/* Tabs + Right Sidebar Alerts */}
      <div className="w-full px-3 sm:px-4 lg:px-6 py-3 flex-1 flex flex-col">
        <div className={`grid grid-cols-1 lg:grid-cols-12 gap-3 flex-1 ${isAlertSidebarOpen ? 'h-[calc(100vh-90px)]' : ''}`}>
          <div className={`${isAlertSidebarOpen ? 'lg:col-span-10 h-full overflow-hidden' : 'lg:col-span-12 min-h-full'} min-w-0 flex flex-col`}>
            <div className={`ah-card overflow-hidden ${isAlertSidebarOpen ? 'h-full' : 'min-h-full'} flex flex-col`}>
              {/* Tab Content */}
              <div className="p-4 flex-1 flex flex-col">
                {activeTab === 'info' && (
                  <OrganizationInfo
                    organization={organization}
                    onUpdate={fetchOrganization}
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

          {isAlertSidebarOpen && alertsOn && (
            <aside className="lg:col-span-2 h-full transition-all duration-300 overflow-hidden">
              <div className="h-full">
                <OrganizationAlerts
                  organizationId={id}
                  activeTab={activeTab}
                  showActivityLog={false}
                  onCloseSidebar={() => setIsAlertSidebarOpen(false)}
                  onAlertCountChange={handleAlertCountChange}
                />
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  
  );
};

export default OrganizationDetail;
