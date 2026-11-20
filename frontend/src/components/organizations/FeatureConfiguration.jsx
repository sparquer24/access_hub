/**
 * Feature Configuration Component
 * Allows enabling/disabling specific features based on subscription plan
 * Improved version with plain language, better visual hierarchy, and progressive disclosure
 */
import React from 'react';
import {
  BarChart3 as LuBarChart3,
  Building2 as LuBuilding2,
  Car as LuCar,
  ClipboardList as LuClipboardList,
  MapPin as LuMapPin,
  ScanFace as LuScanFace,
  Search as LuSearch,
  Settings as LuSettings,
  ShieldCheck as LuShieldCheck,
  User as LuUser,
  Users as LuUsers,
  Video as LuVideo,
  ChevronDown,
  ChevronRight,
  CheckCircle,
  AlertCircle,
  Info
} from 'lucide-react';

const FeatureConfiguration = ({
  subscriptionPlan,
  enabledFeatures,
  onPlanChange,
  onFeatureToggle,
  compact = false,
  showPlanSelector = true
}) => {
  // Locked features that are always enabled by default and cannot be unchecked
  const LOCKED_FEATURES = ['advanced_analytics', 'camera_integration', 'multi_location', 'security_alerts', 'video_search'];

  // Modules: each works on its own or with any of the others (plans only cap how many)
  // Free: 1 · Starter: 2 · Professional / Enterprise: all
  const KEY_FEATURES = ['employee_attendance', 'visitor_management', 'access_control', 'lpr_integration'];

  // Feature configuration based on subscription plans
  const SUBSCRIPTION_FEATURES = {
    free: {
      name: 'Free',
      description: 'Perfect for trying things out or very small teams',
      max_employees: 5,
      max_cameras: 2,
      max_locations: 1,
      available_features: [...KEY_FEATURES, ...LOCKED_FEATURES],
      price: 'Free forever',
      highlight: false
    },
    starter: {
      name: 'Starter',
      description: 'For growing teams that need visitor management',
      max_employees: 50,
      max_cameras: 10,
      max_locations: 3,
      available_features: [...KEY_FEATURES, ...LOCKED_FEATURES],
      price: 'Upgrade to unlock',
      highlight: false
    },
    professional: {
      name: 'Professional',
      description: 'Full-featured for established organizations',
      max_employees: 200,
      max_cameras: 50,
      max_locations: 10,
      available_features: [...KEY_FEATURES, ...LOCKED_FEATURES],
      price: 'Upgrade to unlock',
      highlight: true
    },
    enterprise: {
      name: 'Enterprise',
      description: 'Unlimited everything with custom features',
      max_employees: -1,
      max_cameras: -1,
      max_locations: -1,
      available_features: [...KEY_FEATURES, ...LOCKED_FEATURES, 'video_search'],
      price: 'Contact sales',
      highlight: true
    }
  };

  const FEATURE_DESCRIPTIONS = {
    employee_attendance: {
      name: 'Employee Attendance',
      description: 'Track when employees arrive, leave, and their shifts',
      icon: <LuUsers className="w-6 h-6" aria-hidden="true" />,
      useCase: 'Essential for any organization tracking staff attendance',
      category: 'core'
    },
    visitor_management: {
      name: 'Visitor Management',
      description: 'Register visitors, print badges, track entry/exit',
      icon: <LuUser className="w-6 h-6" aria-hidden="true" />,
      useCase: 'Perfect for offices with regular visitors and guests',
      category: 'core'
    },
    access_control: {
      name: 'Access Control',
      description: 'Instant alerts for unknown people, live on-site roster, floor logs',
      icon: <LuScanFace className="w-6 h-6" aria-hidden="true" />,
      useCase: 'Sites that must know who is on the premises at all times',
      category: 'security'
    },
    lpr_integration: {
      name: 'Vehicle Recognition (LPR)',
      description: 'AI-powered vehicle tracking with night vision & anti-glare',
      icon: <LuCar className="w-6 h-6" aria-hidden="true" />,
      useCase: 'Automated vehicle entry/exit for parking and gates',
      category: 'security'
    },
    advanced_analytics: {
      name: 'Advanced Reports',
      description: 'Detailed dashboards, trends, and insights',
      icon: <LuBarChart3 className="w-6 h-6" aria-hidden="true" />,
      useCase: 'For data-driven decisions on facility usage',
      category: 'included'
    },
    camera_integration: {
      name: 'Camera Integration',
      description: 'CCTV integration, facial recognition, and monitoring',
      icon: <LuVideo className="w-6 h-6" aria-hidden="true" />,
      useCase: 'High-security facilities requiring video monitoring',
      category: 'included'
    },
    multi_location: {
      name: 'Multiple Locations',
      description: 'Manage multiple offices, buildings, or sites',
      icon: <LuBuilding2 className="w-6 h-6" aria-hidden="true" />,
      useCase: 'Organizations with multiple branches or buildings',
      category: 'included'
    },
    security_alerts: {
      name: 'Security Alerts',
      description: 'Automated blocklists & instant red-flag alerts',
      icon: <LuShieldCheck className="w-6 h-6" aria-hidden="true" />,
      useCase: 'Restricted access control and security monitoring',
      category: 'included'
    },
    video_search: {
      name: 'Smart Video Search',
      description: 'Historical AI tracking & 3-second context retrieval',
      icon: <LuSearch className="w-6 h-6" aria-hidden="true" />,
      useCase: 'Rapid incident investigation and vehicle auditing',
      category: 'enterprise'
    }
  };

  const currentPlan = SUBSCRIPTION_FEATURES[subscriptionPlan];
  const maxKeyFeatures = subscriptionPlan === 'free' ? 1 : subscriptionPlan === 'starter' ? 2 : 4;
  const activeKeyCount = KEY_FEATURES.filter(k => enabledFeatures[k]).length;
  const canAddMore = activeKeyCount < maxKeyFeatures;

  const getPlanLimits = (plan) => {
    const p = SUBSCRIPTION_FEATURES[plan];
    return {
      employees: p.max_employees === -1 ? 'Unlimited' : p.max_employees,
      cameras: p.max_cameras === -1 ? 'Unlimited' : p.max_cameras,
      locations: p.max_locations === -1 ? 'Unlimited' : p.max_locations,
    };
  };

  if (compact) {
    return (
      <div className="feature-configuration-compact space-y-4">
        {/* Plan Selector - Compact */}
        {showPlanSelector && (
          <div className="p-3 bg-ink-50 border border-ink-200 rounded-xl">
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-semibold text-ink-800 flex items-center gap-2">
                <LuClipboardList className="w-4 h-4 text-brand-600" />
                Current Plan: <span className="font-bold text-brand-600">{currentPlan.name}</span>
              </h4>
              <button
                type="button"
                onClick={() => onPlanChange(subscriptionPlan)} // placeholder, handled by parent
                className="text-sm font-medium text-brand-600 hover:text-brand-700 flex items-center gap-1"
              >
                Change plan
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs font-semibold text-ink-500 bg-white p-2 rounded-lg border border-ink-200">
              <span><LuUsers className="w-3 h-3 inline mr-1" /> {getPlanLimits(subscriptionPlan).employees} Staff</span>
              <span><LuVideo className="w-3 h-3 inline mr-1" /> {getPlanLimits(subscriptionPlan).cameras} Cams</span>
              <span><LuMapPin className="w-3 h-3 inline mr-1" /> {getPlanLimits(subscriptionPlan).locations} Locations</span>
            </div>
          </div>
        )}

        {/* Feature Grid - Compact */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {Object.entries(FEATURE_DESCRIPTIONS).map(([featureKey, feature]) => {
            const isAvailable = currentPlan?.available_features.includes(featureKey);
            const isLocked = LOCKED_FEATURES.includes(featureKey);
            const isEnabled = isLocked ? isAvailable : enabledFeatures[featureKey];
            const isKeyFeature = KEY_FEATURES.includes(featureKey);

            return (
              <FeatureCardCompact
                key={featureKey}
                feature={feature}
                featureKey={featureKey}
                isAvailable={isAvailable}
                isEnabled={isEnabled}
                isLocked={isLocked}
                isKeyFeature={isKeyFeature}
                canToggle={isAvailable && !isLocked}
                onToggle={() => onFeatureToggle(featureKey)}
                atLimit={!canAddMore && isKeyFeature && !isEnabled}
              />
            );
          })}
        </div>

        {/* Summary */}
        <div className="p-3 bg-gradient-to-r from-ink-50 to-white border border-ink-200 rounded-xl">
          <h5 className="font-semibold text-ink-800 mb-2 text-xs uppercase tracking-wide">Active Features</h5>
          <div className="flex flex-wrap gap-2">
            {Object.entries(enabledFeatures)
              .filter(([key, enabled]) => enabled && FEATURE_DESCRIPTIONS[key])
              .map(([key, enabled]) => (
                <span
                  key={key}
                  className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium border ${
                    LOCKED_FEATURES.includes(key)
                      ? 'bg-ink-50 text-ink-700 border-ink-100'
                      : 'bg-green-50 text-green-700 border-green-100'
                  }`}
                >
                  <span className="mr-1.5">{FEATURE_DESCRIPTIONS[key].icon}</span>
                  {FEATURE_DESCRIPTIONS[key].name}
                </span>
              ))}
            {LOCKED_FEATURES.filter(key =>
              currentPlan?.available_features.includes(key) && !enabledFeatures[key]
            ).map(key => (
              <span key={key} className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium border bg-ink-50 text-ink-700 border-ink-100">
                <span className="mr-1.5">{FEATURE_DESCRIPTIONS[key].icon}</span>
                {FEATURE_DESCRIPTIONS[key].name}
              </span>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Full version with detailed plan comparison
  return (
    <div className="feature-configuration-full space-y-6">
      {/* Subscription Plan Selection */}
      {showPlanSelector && (
        <section className="p-4 bg-ink-50 border border-ink-200 rounded-xl" aria-labelledby="plan-selector-heading">
          <h3 id="plan-selector-heading" className="text-lg font-bold text-ink-800 mb-2 flex items-center gap-2">
            <LuClipboardList className="w-5 h-5 text-brand-600" />
            Choose Your Plan
          </h3>
          <p className="text-sm text-ink-600 mb-4">
            Select a plan that scales with your organization. All plans include analytics, cameras, locations & security alerts.
            The plan only limits how many <strong>main features</strong> you can turn on at once.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4" role="radiogroup" aria-label="Subscription plan">
            {Object.entries(SUBSCRIPTION_FEATURES).map(([planId, plan]) => (
              <article
                key={planId}
                className={`relative p-4 border-2 rounded-xl cursor-pointer transition-all ${
                  subscriptionPlan === planId
                    ? 'border-brand-600 bg-white ring-2 ring-brand-100 shadow-sm'
                    : 'border-ink-200 bg-white hover:border-ink-300 hover:shadow-md'
                } ${plan.highlight && 'ring-2 ring-brand-200'}`}
                onClick={() => onPlanChange(planId)}
                role="radio"
                aria-checked={subscriptionPlan === planId}
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPlanChange(planId); }}}
              >
                {plan.highlight && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-brand-600 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                    Recommended
                  </div>
                )}
                <div className="flex items-center justify-between mb-3">
                  <h4 className={`font-bold ${subscriptionPlan === planId ? 'text-brand-700' : 'text-ink-800'}`}>
                    {plan.name}
                    {planId === 'free' && <span className="ml-2 text-xs font-normal text-green-600 bg-green-50 px-1.5 py-0.5 rounded">Free forever</span>}
                  </h4>
                  <div className="flex items-center">
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${subscriptionPlan === planId ? 'border-brand-600' : 'border-ink-300'}`}>
                      {subscriptionPlan === planId && <div className="w-2.5 h-2.5 rounded-full bg-brand-600" />}
                    </div>
                  </div>
                </div>
                <p className="text-sm text-ink-600 mb-3">{plan.description}</p>
                <div className="grid grid-cols-3 gap-2 text-xs font-semibold text-ink-500 bg-white p-2 rounded-lg border border-ink-200 mb-3">
                  <span><LuUsers className="w-3 h-3 inline mr-1" /> {getPlanLimits(planId).employees} Staff</span>
                  <span><LuVideo className="w-3 h-3 inline mr-1" /> {getPlanLimits(planId).cameras} Cameras</span>
                  <span><LuMapPin className="w-3 h-3 inline mr-1" /> {getPlanLimits(planId).locations} Locations</span>
                </div>
                <div className="text-xs text-ink-500 mb-3">
                  Main features allowed: <strong>{planId === 'free' ? '1' : planId === 'starter' ? '2' : 'All 4'}</strong>
                </div>
                {planId !== 'free' && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onPlanChange(planId); }}
                    className="w-full text-sm font-semibold text-brand-600 hover:text-brand-700"
                  >
                    {plan.price}
                  </button>
                )}
              </article>
            ))}
          </div>

          {/* Plan limits explanation */}
          <details className="mt-4 group">
            <summary className="flex items-center gap-2 cursor-pointer list-none text-sm font-medium text-ink-600 hover:text-brand-600">
              <ChevronRight className="w-4 h-4 transition-transform group-open:rotate-90 text-ink-400" />
              How plans work &mdash; what&rsquo;s limited and what&rsquo;s not
            </summary>
            <div className="mt-3 p-3 bg-white border border-ink-200 rounded-lg text-sm text-ink-600 space-y-2">
              <p><strong>Every plan includes:</strong> Analytics, Camera Integration, Multiple Locations, Security Alerts</p>
              <p><strong>Plans only limit:</strong> How many <em>main features</em> (Attendance, Visitors, Access Control, Vehicles) you can turn on at once</p>
              <ul className="list-disc list-inside space-y-1 ml-4">
                <li><strong>Free:</strong> 1 main feature</li>
                <li><strong>Starter:</strong> 2 main features</li>
                <li><strong>Professional:</strong> All 4 main features</li>
                <li><strong>Enterprise:</strong> All 4 + Smart Video Search</li>
              </ul>
              <p>You can mix and match any combination. Turn features on/off anytime.</p>
            </div>
          </details>
        </section>
      )}

      {/* Feature Selection */}
      <section aria-labelledby="features-heading">
        <div className="flex items-center justify-between mb-4">
          <h3 id="features-heading" className="text-lg font-bold text-ink-800 flex items-center gap-2">
            <LuSettings className="w-5 h-5 text-brand-600" />
            Enable Features
          </h3>
          <div className="flex items-center gap-3 text-sm text-ink-600">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-green-50 text-green-700 border border-green-100">
              <CheckCircle className="w-3.5 h-3.5" /> {activeKeyCount}/{maxKeyFeatures} main features
            </span>
            {!canAddMore && activeKeyCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-100">
                <AlertCircle className="w-3.5 h-3.5" /> Upgrade plan to add more
              </span>
            )}
          </div>
        </div>

        <p className="text-sm text-ink-600 mb-6">
          Pick any combination of main features &mdash; each works on its own.
          <strong>Analytics, cameras, locations & security alerts</strong> are included with every main feature.
        </p>

        {/* Main Features */}
        <div className="mb-6">
          <h4 className="font-semibold text-ink-700 mb-3 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-brand-100 text-brand-600 flex items-center justify-center text-xs font-bold">1</span>
            Main Features (choose up to {maxKeyFeatures})
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {KEY_FEATURES.map(featureKey => {
              const feature = FEATURE_DESCRIPTIONS[featureKey];
              const isAvailable = currentPlan?.available_features.includes(featureKey);
              const isEnabled = enabledFeatures[featureKey];
              const atLimit = !canAddMore && !isEnabled;

              return (
                <FeatureCard
                  key={featureKey}
                  feature={feature}
                  featureKey={featureKey}
                  isAvailable={isAvailable}
                  isEnabled={isEnabled}
                  isKeyFeature={true}
                  canToggle={isAvailable && !atLimit}
                  atLimit={atLimit}
                  onToggle={() => onFeatureToggle(featureKey)}
                />
              );
            })}
          </div>
        </div>

        {/* Included Features */}
        <div className="mb-6">
          <h4 className="font-semibold text-ink-700 mb-3 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-green-100 text-green-600 flex items-center justify-center text-xs font-bold">2</span>
            Included with Every Plan
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {['advanced_analytics', 'camera_integration', 'multi_location', 'security_alerts'].map(featureKey => {
              const feature = FEATURE_DESCRIPTIONS[featureKey];
              const isAvailable = currentPlan?.available_features.includes(featureKey);
              const isEnabled = isAvailable; // Always enabled when available

              return (
                <FeatureCard
                  key={featureKey}
                  feature={feature}
                  featureKey={featureKey}
                  isAvailable={isAvailable}
                  isEnabled={isEnabled}
                  isLocked={true}
                  isKeyFeature={false}
                  canToggle={false}
                  onToggle={() => {}}
                />
              );
            })}
          </div>
        </div>

        {/* Enterprise Feature */}
        {subscriptionPlan === 'enterprise' && (
          <div>
            <h4 className="font-semibold text-ink-700 mb-3 flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-purple-100 text-purple-600 flex items-center justify-center text-xs font-bold">3</span>
              Enterprise Exclusive
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {['video_search'].map(featureKey => {
                const feature = FEATURE_DESCRIPTIONS[featureKey];
                const isAvailable = currentPlan?.available_features.includes(featureKey);
                const isEnabled = enabledFeatures[featureKey];

                return (
                  <FeatureCard
                    key={featureKey}
                    feature={feature}
                    featureKey={featureKey}
                    isAvailable={isAvailable}
                    isEnabled={isEnabled}
                    isLocked={false}
                    isKeyFeature={false}
                    canToggle={isAvailable}
                    onToggle={() => onFeatureToggle(featureKey)}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Feature Summary */}
        <div className="p-4 bg-gradient-to-r from-ink-50 to-white border border-ink-200 rounded-xl">
          <h4 className="font-bold text-ink-800 mb-3 text-sm uppercase tracking-wide">Configuration Summary</h4>
          <div className="flex flex-wrap gap-2">
            {Object.entries(enabledFeatures)
              .filter(([key, enabled]) => enabled && FEATURE_DESCRIPTIONS[key])
              .map(([key, enabled]) => (
                <span
                  key={key}
                  className={`inline-flex items-center px-3 py-1.5 rounded-lg text-sm font-medium border ${
                    LOCKED_FEATURES.includes(key)
                      ? 'bg-ink-50 text-ink-700 border-ink-100'
                      : 'bg-green-50 text-green-700 border-green-100'
                  }`}
                >
                  <span className="mr-1.5">{FEATURE_DESCRIPTIONS[key].icon}</span>
                  {FEATURE_DESCRIPTIONS[key].name}
                </span>
              ))}
            {LOCKED_FEATURES.filter(key =>
              currentPlan?.available_features.includes(key) && !enabledFeatures[key]
            ).map(key => (
              <span key={key} className="inline-flex items-center px-3 py-1.5 rounded-lg text-sm font-medium border bg-ink-50 text-ink-700 border-ink-100">
                <span className="mr-1.5">{FEATURE_DESCRIPTIONS[key].icon}</span>
                {FEATURE_DESCRIPTIONS[key].name}
              </span>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

/**
 * Compact feature card for summary views
 */
const FeatureCardCompact = ({
  feature,
  featureKey,
  isAvailable,
  isEnabled,
  isLocked,
  isKeyFeature,
  canToggle,
  atLimit,
  onToggle
}) => {
  if (!isAvailable) return null;

  const cardStyle = isEnabled && !isLocked
    ? 'border-green-500 bg-green-50 shadow-sm'
    : isLocked
    ? 'border-ink-200 bg-ink-50/50'
    : 'border-ink-200 hover:border-ink-300 cursor-pointer bg-white';

  const labelStyle = isEnabled && !isLocked
    ? 'text-green-700'
    : isLocked
    ? 'text-ink-700'
    : 'text-ink-800';

  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={!canToggle}
      className={`relative p-3 border-2 rounded-xl transition-all ${cardStyle} ${!canToggle ? 'opacity-60 cursor-not-allowed' : ''}`}
      aria-pressed={isEnabled}
    >
      <div className="flex items-start justify-between mb-2">
        <div className="flex items-start gap-2">
          <span className="text-xl mt-0.5">{feature.icon}</span>
          <div className="min-w-0">
            <h5 className={`font-bold text-sm truncate ${labelStyle}`}>{feature.name}</h5>
            {isLocked && (
              <span className="text-[10px] uppercase font-bold text-ink-600 bg-ink-100 px-1.5 py-0.5 rounded ml-2">Included</span>
            )}
          </div>
        </div>
        {canToggle && (
          <div className={`w-5 h-5 rounded border-2 flex items-center justify-center ${isEnabled ? 'bg-green-500 border-green-500' : 'border-ink-300 bg-white'}`}>
            {isEnabled && <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}
          </div>
        )}
      </div>

      <p className={`text-xs leading-relaxed ${!canToggle && !isEnabled ? 'text-ink-500' : 'text-ink-600'}`}>
        {feature.description}
      </p>

      {atLimit && (
        <div className="absolute top-2 right-2">
          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-700">
            <AlertCircle className="w-3 h-3 mr-1" /> Upgrade needed
          </span>
        </div>
      )}
    </button>
  );
};

/**
 * Full feature card with detailed info and tooltip
 */
const FeatureCard = ({
  feature,
  featureKey,
  isAvailable,
  isEnabled,
  isLocked,
  isKeyFeature,
  canToggle,
  atLimit,
  onToggle
}) => {
  const [showDetails, setShowDetails] = React.useState(false);

  if (!isAvailable) return null;

  const cardStyle = isEnabled && !isLocked
    ? 'border-green-500 bg-green-50 shadow-sm'
    : isLocked
    ? 'border-ink-200 bg-ink-50/50'
    : atLimit
    ? 'border-amber-200 bg-amber-50 opacity-80'
    : 'border-ink-200 hover:border-ink-300 cursor-pointer bg-white';

  return (
    <div className={`relative p-4 border-2 rounded-xl transition-all ${cardStyle}`}>
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-start gap-3">
          <div className={`flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center ${isEnabled && !isLocked ? 'bg-green-100' : isLocked ? 'bg-ink-100' : atLimit ? 'bg-amber-100' : 'bg-ink-50'}`}>
            <span className={`text-2xl ${!isEnabled && !isLocked ? 'opacity-50' : ''}`}>{feature.icon}</span>
          </div>
          <div className="min-w-0">
            <h5 className={`font-bold text-sm ${isEnabled && !isLocked ? 'text-green-700' : isLocked ? 'text-ink-700' : atLimit ? 'text-amber-700' : 'text-ink-800'}`}>
              {feature.name}
            </h5>
            {(isLocked || isKeyFeature) && (
              <span className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded ml-2 ${isLocked ? 'text-ink-600 bg-ink-100' : 'text-brand-600 bg-brand-100'}`}>
                {isLocked ? 'Included' : 'Main Feature'}
              </span>
            )}
          </div>
        </div>
        {canToggle && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onToggle(); }}
            className={`w-6 h-6 rounded-lg flex items-center justify-center transition-all ${isEnabled ? 'bg-green-500 border-green-500' : 'border-ink-300 bg-white hover:border-brand-400 hover:bg-brand-50'}`}
            aria-pressed={isEnabled}
            aria-label={isEnabled ? `Disable ${feature.name}` : `Enable ${feature.name}`}
          >
            {isEnabled ? (
              <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
            ) : (
              <svg className="w-3.5 h-3.5 text-ink-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
            )}
          </button>
        )}
      </div>

      <p className={`text-xs leading-relaxed mb-3 ${atLimit ? 'text-amber-700' : isLocked ? 'text-ink-600' : 'text-ink-600'}`}>
        {feature.description}
      </p>

      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setShowDetails(!showDetails); }}
        className="flex items-center gap-1 text-xs text-brand-600 hover:text-brand-700 font-medium"
        aria-expanded={showDetails}
      >
        {showDetails ? 'Show less' : 'Why use this?'} <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showDetails ? 'rotate-180' : ''}`} />
      </button>

      {showDetails && (
        <div className="mt-3 p-3 bg-white border border-ink-200 rounded-lg animate-fade-in" role="region" aria-label={`${feature.name} details`}>
          <div className="flex items-start gap-2 text-sm text-ink-600">
            <Info className="w-4 h-4 mt-0.5 text-brand-600 shrink-0" />
            <div>
              <p className="font-medium mb-1">{feature.useCase}</p>
              <p className="text-xs text-ink-500">Category: {feature.category}</p>
            </div>
          </div>
        </div>
      )}

      {atLimit && (
        <div className="mt-3 p-2 bg-amber-50 border border-amber-200 rounded-lg">
          <div className="flex items-center gap-2 text-xs text-amber-700">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>You&rsquo;ve reached the limit for your current plan. Upgrade to add more main features.</span>
          </div>
        </div>
      )}

      {isLocked && (
        <div className="mt-3 p-2 bg-ink-50 border border-ink-200 rounded-lg">
          <div className="flex items-center gap-2 text-xs text-ink-600">
            <CheckCircle className="w-3.5 h-3.5 text-green-600 shrink-0" />
            <span>Automatically included &mdash; no action needed</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default FeatureConfiguration;