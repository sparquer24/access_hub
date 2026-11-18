import React, { useState } from 'react';
import PropTypes from 'prop-types';
import VisitorEntryForm from './VisitorEntryForm';
import VisitorLogsList from './VisitorLogsList';
import VisitorOverview from './VisitorOverview';
import VisitorPreRegistration from './VisitorPreRegistration';
import { Users, BarChart3, UserCheck, RefreshCw, MapPin, QrCode } from 'lucide-react';
import { getOrgModules } from '../../../utils/modules';

const OrganizationVisitors = ({
  organizationId,
  organization,
  activeSubTab = 'activeVisitors',
  onSubTabChange
}) => {
  const [internalActiveSubTab, setInternalActiveSubTab] = useState('activeVisitors');
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const modules = getOrgModules(organization);

  const visitorTabs = ['activeVisitors', 'preRegistration', 'floorLogs', 'overview', 'checkin'];
  const selectedSubTab = visitorTabs.includes(activeSubTab) ? activeSubTab : internalActiveSubTab;

  const setActiveSubTab = (subTabId) => {
    if (typeof onSubTabChange === 'function') {
      onSubTabChange(subTabId);
      return;
    }

    setInternalActiveSubTab(subTabId);
  };

  const handleVisitorCreated = () => {
    setRefreshTrigger(prev => prev + 1);
    setActiveSubTab('floorLogs');
  };

  return (
    <div className="space-y-3 flex-1">
      {/* Header */}
      <div className="ah-card overflow-visible relative">
        <div className="px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between relative z-30">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 ring-1 ring-inset ring-brand-100">
                <Users className="w-[18px] h-[18px] text-brand-700" />
              </span>
              <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-fg">
                Visitor Management System
              </h2>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-ink-600">
              Streamline guest access, security, and tracking.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 xl:justify-end w-full xl:w-auto">
            {/* Refresh button for overview */}
            {selectedSubTab === 'overview' && (
              <button
                onClick={() => setRefreshTrigger(prev => prev + 1)}
                className="h-10 w-10 inline-flex items-center justify-center text-ink-500 hover:text-brand-600 hover:bg-ink-100 rounded-lg transition-colors border border-ink-200 bg-white shadow-sm"
                title="Refresh Data"
                type="button"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}

            {/* Sub-tabs */}
            <div className="ah-segmented overflow-x-auto no-scrollbar max-w-full">
              <button
                onClick={() => setActiveSubTab('activeVisitors')}
                className={`ah-segment ${selectedSubTab === 'activeVisitors'
                  ? 'ah-segment-active'
                  : 'ah-segment-idle'
                  }`}
                type="button"
              >
                <Users className="w-4 h-4" /> Active Visitors
              </button>
              <button
                onClick={() => setActiveSubTab('preRegistration')}
                className={`ah-segment ${selectedSubTab === 'preRegistration'
                  ? 'ah-segment-active'
                  : 'ah-segment-idle'
                  }`}
                type="button"
              >
                <QrCode className="w-4 h-4" /> Pre-Registration &amp; Passes
              </button>
              <button
                onClick={() => setActiveSubTab('floorLogs')}
                className={`ah-segment ${selectedSubTab === 'floorLogs'
                  ? 'ah-segment-active'
                  : 'ah-segment-idle'
                  }`}
                type="button"
              >
                <MapPin className="w-4 h-4" /> Floor Logs
              </button>
              <button
                onClick={() => setActiveSubTab('overview')}
                className={`ah-segment ${selectedSubTab === 'overview'
                  ? 'ah-segment-active'
                  : 'ah-segment-idle'
                  }`}
                type="button"
              >
                <BarChart3 className="w-4 h-4" /> Overview
              </button>
              <button
                onClick={() => setActiveSubTab('checkin')}
                className={`ah-segment ${selectedSubTab === 'checkin'
                  ? 'ah-segment-active'
                  : 'ah-segment-idle'
                  }`}
                type="button"
              >
                <UserCheck className="w-4 h-4" /> Check In
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div>
        {(selectedSubTab === 'activeVisitors' || selectedSubTab === 'floorLogs') && (
          <VisitorLogsList
            organizationId={organizationId}
            refreshTrigger={refreshTrigger}
            selectedTabKey={selectedSubTab === 'activeVisitors' ? 'active' : 'logs'}
            showTabs={false}
            modules={modules}
          />
        )}

        {selectedSubTab === 'overview' && (
          <VisitorOverview
            organizationId={organizationId}
            refreshTrigger={refreshTrigger}
          />
        )}

        {selectedSubTab === 'checkin' && (
          <VisitorEntryForm
            organizationId={organizationId}
            organization={organization}
            onSubmitSuccess={handleVisitorCreated}
          />
        )}

        {selectedSubTab === 'preRegistration' && (
          <VisitorPreRegistration
            organizationId={organizationId}
            organization={organization}
          />
        )}
      </div>
    </div>
  );
};

export default OrganizationVisitors;

OrganizationVisitors.propTypes = {
  organizationId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  organization: PropTypes.object,
  activeSubTab: PropTypes.string,
  onSubTabChange: PropTypes.func
};
