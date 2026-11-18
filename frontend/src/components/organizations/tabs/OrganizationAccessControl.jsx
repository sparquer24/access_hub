/**
 * Access Control module: who moved where (everyone the cameras, reception and
 * kiosk saw) and the unauthorized entries that raised alerts.
 */
import React from 'react';
import PropTypes from 'prop-types';
import { ShieldCheck, MapPin, ShieldAlert } from 'lucide-react';
import FloorLogs from './FloorLogs';
import { getOrgModules } from '../../../utils/modules';

const SUB_TABS = [
  { id: 'floorLogs', label: 'Floor Logs', icon: MapPin },
  { id: 'unauthorized', label: 'Unauthorized Entries', icon: ShieldAlert },
];

const OrganizationAccessControl = ({ organizationId, organization, activeSubTab = 'floorLogs', onSubTabChange }) => {
  const modules = getOrgModules(organization);
  const selected = SUB_TABS.some((t) => t.id === activeSubTab) ? activeSubTab : 'floorLogs';

  return (
    <div className="space-y-3 flex-1">
      <div className="ah-card overflow-visible">
        <div className="px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 ring-1 ring-inset ring-brand-100">
                <ShieldCheck className="w-[18px] h-[18px] text-brand-700" />
              </span>
              <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-fg">Access Control</h2>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-ink-600">
              Every entry, exit and floor sighting of employees, visitors and unrecognised people.
            </p>
          </div>
          <div className="ah-segmented overflow-x-auto no-scrollbar max-w-full" role="tablist" aria-label="Access control">
            {SUB_TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={selected === id}
                onClick={() => onSubTabChange?.(id)}
                className={`ah-segment ${selected === id ? 'ah-segment-active' : 'ah-segment-idle'}`}
              >
                <Icon className="w-4 h-4" /> {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {selected === 'floorLogs' ? (
        <FloorLogs organizationId={organizationId} modules={modules} />
      ) : (
        <FloorLogs organizationId={organizationId} modules={modules} defaultStatus="unauthorized" lockStatus />
      )}
    </div>
  );
};

OrganizationAccessControl.propTypes = {
  organizationId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  organization: PropTypes.object,
  activeSubTab: PropTypes.string,
  onSubTabChange: PropTypes.func,
};

export default OrganizationAccessControl;
