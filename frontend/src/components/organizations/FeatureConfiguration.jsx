/**
 * Feature Configuration Component
 * Allows enabling/disabling specific features based on subscription plan
 */
import React from 'react';
import { BarChart3 as LuBarChart3, Building2 as LuBuilding2, Car as LuCar, ClipboardList as LuClipboardList, MapPin as LuMapPin, ScanFace as LuScanFace, Search as LuSearch, Settings as LuSettings, ShieldCheck as LuShieldCheck, User as LuUser, Users as LuUsers, Video as LuVideo } from 'lucide-react';

const FeatureConfiguration = ({
  subscriptionPlan,
  enabledFeatures,
  onPlanChange,
  onFeatureToggle
}) => {
  // Locked features that are always enabled by default and cannot be unchecked
  const LOCKED_FEATURES = ['advanced_analytics', 'camera_integration', 'multi_location', 'security_alerts', 'video_search'];

  // Modules: each works on its own or with any of the others (plans only cap how many)
  // Free: 1 · Starter: 2 · Professional / Enterprise: all
  const KEY_FEATURES = ['employee_attendance', 'visitor_management', 'access_control', 'lpr_integration'];

  // Feature configuration based on subscription plans
  const SUBSCRIPTION_FEATURES = {
    free: {
      name: 'Free Plan',
      description: 'Basic features for small teams',
      max_employees: 5,
      max_cameras: 2,
      max_locations: 1,
      // free plan allows selecting from key features (logic enforced in parent) + defaults
      available_features: [...KEY_FEATURES, ...LOCKED_FEATURES]
    },
    starter: {
      name: 'Starter Plan',
      description: 'Growing businesses with visitor management',
      max_employees: 50,
      max_cameras: 10,
      max_locations: 3,
      available_features: [...KEY_FEATURES, ...LOCKED_FEATURES]
    },
    professional: {
      name: 'Professional Plan',
      description: 'Full featured for established organizations',
      max_employees: 200,
      max_cameras: 50,
      max_locations: 10,
      available_features: [...KEY_FEATURES, ...LOCKED_FEATURES]
    },
    enterprise: {
      name: 'Enterprise Plan',
      description: 'Unlimited everything with custom features',
      max_employees: -1,
      max_cameras: -1,
      max_locations: -1,
      available_features: [...KEY_FEATURES, ...LOCKED_FEATURES]
    }
  };

  const FEATURE_DESCRIPTIONS = {
    employee_attendance: {
      name: 'Employee Attendance',
      description: 'Track employee check-ins, attendance, and shift management',
      icon: <LuUsers className="ah-icon" aria-hidden="true" />,
      useCase: 'Essential for organizations tracking staff attendance'
    },
    visitor_management: {
      name: 'Visitor Management',
      description: 'Register visitors, print badges, and track entry/exit',
      icon: <LuUser className="ah-icon" aria-hidden="true" />,
      useCase: 'Perfect for offices with regular visitors and guests'
    },
    access_control: {
      name: 'Access Control',
      description: 'Instant alerts for unrecognised people, floor logs of everyone, live on-site roster',
      icon: <LuScanFace className="ah-icon" aria-hidden="true" />,
      useCase: 'Sites that must know who is on the premises at all times'
    },
    lpr_integration: {
      name: 'License Plate Recognition',
      description: 'AI-powered vehicle tracking with Superior Night Vision & Anti-Glare',
      icon: <LuCar className="ah-icon" aria-hidden="true" />,
      useCase: 'Automated vehicle entry/exit for high-traffic facilities'
    },
    advanced_analytics: {
      name: 'Advanced Analytics',
      description: 'Detailed reports, dashboards, and insights',
      icon: <LuBarChart3 className="ah-icon" aria-hidden="true" />,
      useCase: 'For data-driven decisions on facility usage'
    },
    camera_integration: {
      name: 'Camera Integration',
      description: 'CCTV integration, facial recognition, and monitoring',
      icon: <LuVideo className="ah-icon" aria-hidden="true" />,
      useCase: 'High-security facilities requiring video monitoring'
    },
    multi_location: {
      name: 'Multi-Location Support',
      description: 'Manage multiple offices and locations',
      icon: <LuBuilding2 className="ah-icon" aria-hidden="true" />,
      useCase: 'Organizations with multiple branches or buildings'
    },
    security_alerts: {
      name: 'Security & Blacklisting',
      description: 'Automated Blacklisting & Instant Red-Flag Alerts',
      icon: <LuShieldCheck className="ah-icon" aria-hidden="true" />,
      useCase: 'Restricted access control and security monitoring'
    },
    video_search: {
      name: 'Smart Video Search',
      description: 'Historical AI Tracking & 3-second Context Retrieval',
      icon: <LuSearch className="ah-icon" aria-hidden="true" />,
      useCase: 'Rapid incident investigation and vehicle auditing'
    }
  };

  return (
    <div className="feature-configuration">
      {/* Subscription Plan Selection */}
      <div className="mb-8 p-4 bg-ink-50 border border-ink-200 rounded-xl">
        <h3 className="text-lg font-bold text-ink-800 mb-2 flex items-center">
          <span className="mr-2"><LuClipboardList className="ah-icon" aria-hidden="true" /></span>
          Choose Subscription Plan
        </h3>
        <p className="text-sm text-ink-600 mb-4">
          Select a plan that scales with your organization's size.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Object.entries(SUBSCRIPTION_FEATURES).map(([planId, plan]) => (
            <div
              key={planId}
              className={`relative p-4 border-2 rounded-xl cursor-pointer transition-all hover:shadow-md ${subscriptionPlan === planId
                ? 'border-brand-600 bg-white ring-2 ring-brand-100'
                : 'border-ink-200 bg-white hover:border-ink-300'
                }`}
              onClick={() => onPlanChange(planId)}
            >
              <div className="flex items-center justify-between mb-2">
                <h4 className={`font-bold ${subscriptionPlan === planId ? 'text-brand-700' : 'text-ink-800'}`}>{plan.name}</h4>
                <div className="flex items-center">
                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${subscriptionPlan === planId ? 'border-brand-600' : 'border-ink-300'}`}>
                    {subscriptionPlan === planId && <div className="w-2.5 h-2.5 rounded-full bg-brand-600" />}
                  </div>
                </div>
              </div>
              <p className="text-sm text-ink-600 mb-3">{plan.description}</p>
              <div className="grid grid-cols-3 gap-2 text-xs font-semibold text-ink-500 bg-ink-50 p-2 rounded-lg">
                <span><LuUsers className="ah-icon" aria-hidden="true" /> {plan.max_employees === -1 ? 'Unlimited' : plan.max_employees} Staff</span>
                <span><LuVideo className="ah-icon" aria-hidden="true" /> {plan.max_cameras === -1 ? 'Unlimited' : plan.max_cameras} Cams</span>
                <span><LuMapPin className="ah-icon" aria-hidden="true" /> {plan.max_locations === -1 ? 'Unlimited' : plan.max_locations} Loc</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Feature Selection */}
      <div>
        <h3 className="text-lg font-bold text-ink-800 mb-2 flex items-center">
          <span className="mr-2"><LuSettings className="ah-icon" aria-hidden="true" /></span>
          Enable Features
        </h3>
        <p className="text-sm text-ink-600 mb-6">
          Pick any combination of modules — each works on its own.
          <strong> Free:</strong> 1 module. <strong>Starter:</strong> 2. <strong>Professional / Enterprise:</strong> all.
          <br />
          (Analytics, cameras, locations and security alerts are included with every module)
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Object.entries(FEATURE_DESCRIPTIONS).map(([featureKey, feature]) => {
            const currentPlan = SUBSCRIPTION_FEATURES[subscriptionPlan];
            const isAvailable = currentPlan?.available_features.includes(featureKey);

            // Locked features are always enabled if available in the plan
            const isLocked = LOCKED_FEATURES.includes(featureKey);
            const isEnabled = isLocked ? isAvailable : enabledFeatures[featureKey];

            return (
              <div
                key={featureKey}
                className={`relative p-4 border-2 rounded-xl transition-all ${!isAvailable
                  ? 'border-ink-100 bg-ink-50 opacity-50 grayscale'
                  : isEnabled
                    ? isLocked
                      ? 'border-ink-200 bg-ink-50/50'
                      : 'border-green-500 bg-green-50 shadow-sm'
                    : 'border-ink-200 hover:border-ink-300 cursor-pointer bg-white'
                  }`}
                onClick={() => isAvailable && !isLocked && onFeatureToggle(featureKey)}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-start gap-3">
                    <span className="text-2xl mt-1">{feature.icon}</span>
                    <div>
                      <h4 className={`font-bold text-sm ${!isAvailable ? 'text-ink-500' : 'text-ink-800'}`}>
                        {feature.name}
                      </h4>
                      {isLocked && isAvailable && (
                        <span className="text-[11px] uppercase font-bold text-ink-600 bg-ink-100 px-1.5 py-0.5 rounded ml-2">Included</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center">
                    {isAvailable && (
                      <div className={`w-5 h-5 rounded border-2 flex items-center justify-center ${isEnabled
                          ? isLocked ? 'bg-ink-600 border-ink-600' : 'bg-green-500 border-green-500'
                          : 'border-ink-300 bg-white'
                        }`}>
                        {isEnabled && (
                          <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <p className={`text-xs mb-3 leading-relaxed ${!isAvailable ? 'text-ink-500' : 'text-ink-600'}`}>
                  {feature.description}
                </p>

                {!isAvailable && (
                  <div className="absolute top-2 right-2">
                    <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-bold bg-ink-200 text-ink-500">
                      Upgrade
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Feature Summary */}
        <div className="mt-8 p-4 bg-gradient-to-r from-ink-50 to-white border border-ink-200 rounded-xl">
          <h4 className="font-bold text-ink-800 mb-3 text-sm uppercase tracking-wide">Configuration Summary</h4>
          <div className="flex flex-wrap gap-2">
            {Object.entries(enabledFeatures)
              .filter(([key, enabled]) => enabled && FEATURE_DESCRIPTIONS[key])
              .map(([key, enabled]) => (
                <span
                  key={key}
                  className={`inline-flex items-center px-3 py-1.5 rounded-lg text-sm font-medium border ${LOCKED_FEATURES.includes(key)
                      ? 'bg-ink-50 text-ink-700 border-ink-100'
                      : 'bg-green-50 text-green-700 border-green-100'
                    }`}
                >
                  <span className="mr-1.5">{FEATURE_DESCRIPTIONS[key].icon}</span>
                  {FEATURE_DESCRIPTIONS[key].name}
                </span>
              ))
            }
            {LOCKED_FEATURES.map(key => {
              // Ensure locked features are shown in summary even if state sync lags slightly, as they are visually "enabled"
              if (!enabledFeatures[key] && SUBSCRIPTION_FEATURES[subscriptionPlan].available_features.includes(key)) {
                return (
                  <span key={key} className="inline-flex items-center px-3 py-1.5 rounded-lg text-sm font-medium border bg-ink-50 text-ink-700 border-ink-100">
                    <span className="mr-1.5">{FEATURE_DESCRIPTIONS[key].icon}</span>
                    {FEATURE_DESCRIPTIONS[key].name}
                  </span>
                )
              }
              return null;
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default FeatureConfiguration;
