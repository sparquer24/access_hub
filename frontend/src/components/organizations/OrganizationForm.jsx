import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { message } from 'antd';
import { organizationsService, ORGANIZATION_TYPES } from '../../services/organizationsService';
import FeatureConfiguration from './FeatureConfiguration';
import { getTimezoneOptionsWith, getBrowserTimezone } from '../../utils/timezones';
import { useTheme } from '../../contexts/ThemeContext';
import { Plus, X, Check, Building2, Clock, Settings, Layers, ChevronDown, Mail, AlertCircle } from 'lucide-react';

// Helper component to render dynamic icons
const SectionIcon = ({ icon: Icon }) => <Icon className="w-5 h-5 text-brand-600" />;

const OrganizationForm = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: orgId } = useParams();
  const { isDarkMode } = useTheme();
  const isEditMode = Boolean(orgId);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(isEditMode);
  const [activeSection, setActiveSection] = useState(0);
  const [showPlanDetails, setShowPlanDetails] = useState(false);

  // Helper function to determine navigation context
  const getNavigationPaths = useCallback(() => {
    const isAdminPanel = location.pathname.includes('/admin-panel/');

    if (isAdminPanel) {
      return {
        listPath: '/admin-panel/dashboard',
        detailPath: (id) => `/admin-panel/organizations/${id}`
      };
    } else {
      return {
        listPath: '/super-admin/organizations',
        detailPath: (id) => `/super-admin/organizations/${id}`
      };
    }
  }, [location.pathname]);

  const [formData, setFormData] = useState({
    name: '',
    code: '',
    address: '',
    contact_email: '',
    contact_phone: '',
    organization_type: ORGANIZATION_TYPES.OFFICE,
    timezone: getBrowserTimezone(),
    working_hours: {
      start: '09:00',
      end: '18:00',
      days: [1, 2, 3, 4, 5]
    },
    settings: {},
    enabled_features: {
      visitor_management: false,
      employee_attendance: true,
      advanced_analytics: true,
      camera_integration: true,
      multi_location: true,
      security_alerts: true,
      access_control: false,
      lpr_integration: false,
      video_search: false
    },
    subscription_plan: 'free'
  });

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  // Section definitions for progressive disclosure
  const sections = useMemo(() => [
    {
      id: 'basic',
      title: 'Basic Information',
      description: 'Your organization&rsquo;s name, code, and type',
      icon: Building2,
      required: true,
      fields: ['name', 'code', 'organization_type']
    },
    {
      id: 'contact',
      title: 'Contact Details',
      description: 'Where people can reach you',
      icon: Mail,
      required: false,
      fields: ['address', 'contact_email', 'contact_phone', 'website']
    },
    {
      id: 'schedule',
      title: 'Working Hours',
      description: 'When your organization is open',
      icon: Clock,
      required: false,
      fields: ['timezone', 'working_hours']
    },
    {
      id: 'features',
      title: 'Features & Plan',
      description: 'Choose what you need — add more anytime',
      icon: Settings,
      required: true,
      fields: ['subscription_plan', 'enabled_features']
    }
  ], []);

  // Auto-detect subscription plan based on enabled features
  const detectPlanFromFeatures = (enabledFeatures) => {
    if (!enabledFeatures || typeof enabledFeatures !== 'object') return 'free';

    const keyFeatures = ['employee_attendance', 'visitor_management', 'access_control', 'lpr_integration'];
    const selectedKeyCount = keyFeatures.filter(k => enabledFeatures[k]).length;
    const hasEnterprise = enabledFeatures.video_search;

    if (hasEnterprise) return 'enterprise';
    if (selectedKeyCount > 2) return 'professional';
    if (selectedKeyCount === 2) return 'starter';
    return 'free';
  };

  // Load existing organization data for edit mode
  useEffect(() => {
    if (isEditMode && orgId) {
      const fetchOrganization = async () => {
        try {
          setInitialLoading(true);
          const response = await organizationsService.getById(orgId);
          if (response.success) {
            const org = response.data;
            const detectedPlan = org.subscription_plan || detectPlanFromFeatures(org.enabled_features || {});

            setFormData({
              name: org.name || '',
              code: org.code || '',
              address: org.address || '',
              contact_email: org.contact_email || '',
              contact_phone: org.contact_phone || '',
              website: org.website || '',
              organization_type: org.organization_type || ORGANIZATION_TYPES.OFFICE,
              timezone: org.timezone || 'Asia/Kolkata',
              working_hours: {
                start: '09:00',
                end: '18:00',
                days: [1, 2, 3, 4, 5],
                ...(org.working_hours || {})
              },
              settings: org.settings || {},
              enabled_features: {
                visitor_management: false,
                employee_attendance: true,
                advanced_analytics: true,
                camera_integration: true,
                multi_location: true,
                security_alerts: true,
                access_control: false,
                lpr_integration: false,
                video_search: false,
                ...(org.enabled_features || {})
              },
              subscription_plan: detectedPlan
            });
          }
        } catch (error) {
          console.error('Error fetching organization:', error);
          message.error('Failed to load organization data');
          const { listPath } = getNavigationPaths();
          navigate(listPath);
        } finally {
          setInitialLoading(false);
        }
      };
      fetchOrganization();
    }
  }, [isEditMode, orgId, navigate, getNavigationPaths]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const handleWorkingHoursChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      working_hours: { ...prev.working_hours, [field]: value }
    }));
  };

  const handleDayToggle = (dayValue) => {
    setFormData(prev => {
      const currentDays = prev.working_hours?.days || [];
      const isChecked = currentDays.includes(dayValue);
      return {
        ...prev,
        working_hours: {
          ...prev.working_hours,
          days: isChecked
            ? currentDays.filter(d => d !== dayValue)
            : [...currentDays, dayValue].sort()
        }
      };
    });
  };

  const handleSubscriptionPlanChange = (planId) => {
    const MODULE_KEYS = ['employee_attendance', 'visitor_management', 'access_control', 'lpr_integration'];
    const INCLUDED = ['advanced_analytics', 'camera_integration', 'multi_location', 'security_alerts'];
    const PLAN_FEATURES = {
      free: [...MODULE_KEYS, ...INCLUDED],
      starter: [...MODULE_KEYS, ...INCLUDED],
      professional: [...MODULE_KEYS, ...INCLUDED],
      enterprise: [...MODULE_KEYS, ...INCLUDED, 'video_search']
    };
    const LOCKED_FEATURES = ['advanced_analytics', 'camera_integration', 'multi_location', 'security_alerts', 'video_search'];

    const availableFeatures = PLAN_FEATURES[planId] || [];
    const allKeys = Array.from(new Set([...Object.keys(formData.enabled_features || {}), ...MODULE_KEYS]));
    const newEnabledFeatures = allKeys.reduce((acc, key) => {
      if (availableFeatures.includes(key)) {
        if (LOCKED_FEATURES.includes(key)) {
          acc[key] = true;
        } else {
          acc[key] = formData.enabled_features[key] !== undefined ? formData.enabled_features[key] : false;
        }
      } else {
        acc[key] = false;
      }
      return acc;
    }, {});

    const KEY_FEATURES = MODULE_KEYS;
    const activeKeyFeatures = KEY_FEATURES.filter(k => newEnabledFeatures[k]);
    let limit = 1;
    if (planId === 'starter') limit = 2;
    if (planId === 'professional' || planId === 'enterprise') limit = KEY_FEATURES.length;

    if (activeKeyFeatures.length > limit) {
      const featuresToKeep = activeKeyFeatures.slice(0, limit);
      KEY_FEATURES.forEach(k => {
        newEnabledFeatures[k] = featuresToKeep.includes(k);
      });
    }

    setFormData(prev => ({
      ...prev,
      subscription_plan: planId,
      enabled_features: newEnabledFeatures
    }));
  };

  const handleFeatureToggle = (featureName) => {
    const currentFeatures = formData.enabled_features || {};
    const newEnabledFeatures = { ...currentFeatures, [featureName]: !currentFeatures[featureName] };
    const detectedPlan = detectPlanFromFeatures(newEnabledFeatures);

    setFormData(prev => ({
      ...prev,
      enabled_features: newEnabledFeatures,
      subscription_plan: detectedPlan
    }));
  };

  const validateForm = () => {
    const newErrors = {};

    if (!formData.name.trim()) {
      newErrors.name = 'Organization name is required';
    } else if (formData.name.length < 2 || formData.name.length > 255) {
      newErrors.name = 'Organization name must be between 2-255 characters';
    }

    if (!formData.code.trim()) {
      newErrors.code = 'Organization code is required';
    } else if (formData.code.length < 2 || formData.code.length > 50) {
      newErrors.code = 'Organization code must be between 2-50 characters';
    }

    if (formData.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.contact_email)) {
      newErrors.contact_email = 'Invalid email format';
    }

    setErrors(newErrors);
    // Mark all fields as touched to show errors
    setTouched(Object.keys(newErrors).reduce((acc, key) => ({ ...acc, [key]: true }), {}));
    return Object.keys(newErrors).length === 0;
  };

  const validateSection = (sectionId) => {
    const section = sections.find(s => s.id === sectionId);
    if (!section) return true;
    const newErrors = {};
    section.fields.forEach(field => {
      if (field === 'name' && !formData.name.trim()) newErrors.name = 'Organization name is required';
      if (field === 'code' && !formData.code.trim()) newErrors.code = 'Organization code is required';
      if (field === 'contact_email' && formData.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.contact_email)) {
        newErrors.contact_email = 'Invalid email format';
      }
    });
    setErrors(prev => ({ ...prev, ...newErrors }));
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) {
      message.error('Please fix the errors in the form');
      // Scroll to first error
      const firstErrorField = document.querySelector('[aria-invalid="true"]');
      firstErrorField?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    try {
      setLoading(true);
      let response;
      if (isEditMode) {
        response = await organizationsService.update(orgId, formData);
        if (response.success) {
          message.success('Organization updated successfully');
          const { detailPath } = getNavigationPaths();
          navigate(detailPath(orgId));
        }
      } else {
        response = await organizationsService.create(formData);
        if (response.success) {
          message.success('Organization created successfully');
          const { listPath, detailPath } = getNavigationPaths();
          const newOrgId = response.data?.id;
          if (newOrgId) navigate(detailPath(newOrgId));
          else navigate(listPath);
        }
      }
    } catch (error) {
      console.error(`Error ${isEditMode ? 'updating' : 'creating'} organization:`, error);
      message.error(error.response?.data?.message || `Failed to ${isEditMode ? 'update' : 'create'} organization`);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    const { listPath } = getNavigationPaths();
    navigate(listPath);
  };

  const renderField = (fieldName, label, input, helpText, error, isRequired = false) => (
    <div className="mb-5">
      <label htmlFor={fieldName} className="ah-label flex items-center gap-1.5">
        {label}
        {isRequired && <span className="text-red-500" aria-hidden="true">*</span>}
      </label>
      <div className="relative">
        {React.cloneElement(input, {
          id: fieldName,
          name: fieldName,
          'aria-invalid': error ? 'true' : 'false',
          'aria-describedby': error ? `${fieldName}-error` : helpText ? `${fieldName}-help` : undefined,
          className: `ah-input ${error ? 'border-red-400 focus:border-red-500 focus:ring-red-500/15' : ''} ${touched[fieldName] && error ? '' : ''}`
        })}
        {error && touched[fieldName] && (
          <p id={`${fieldName}-error`} className="ah-error" role="alert">
            <AlertCircle className="w-3.5 h-3.5 inline-block mr-1" />
            {error}
          </p>
        )}
        {helpText && !error && (
          <p id={`${fieldName}-help`} className="ah-help">{helpText}</p>
        )}
      </div>
    </div>
  );

  if (initialLoading) {
    return (
      <div className="bg-canvas py-16 min-h-screen flex items-center justify-center">
        <div className="ah-card p-12 text-center max-w-md mx-auto">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-brand-100 rounded-full mb-4">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-brand-600"></div>
          </div>
          <h3 className="text-lg font-semibold text-ink-900 mb-2">Loading Organization</h3>
          <p className="text-ink-600">Please wait while we fetch the organization details&hellip;</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-canvas min-h-screen">
      {/* Progress Header */}
      <header className={`sticky top-0 z-40 border-b shadow-sm ${isDarkMode ? 'bg-ink-900/90 border-ink-700' : 'bg-white border-ink-200/60'}`}>
        <div className="w-full lg:px-8 px-4 py-4">
          {/* Progress Steps */}
          <nav className="mb-4" aria-label="Form progress">
            <ol className="flex items-center gap-0 overflow-x-auto pb-2 no-scrollbar">
              {sections.map((section, index) => {
                const stepBaseClass = `flex items-center gap-2 px-3 py-2 rounded-xl transition-all duration-300 ${
                  index < activeSection
                    ? 'bg-green-100 text-green-700'
                    : index === activeSection
                    ? 'bg-brand-100 text-brand-700 shadow-sm'
                    : index === activeSection + 1
                    ? 'bg-ink-100 text-ink-700 hover:bg-ink-200'
                    : 'bg-ink-50 text-ink-400 cursor-not-allowed'
                }`;
                const stepDarkClass = isDarkMode ? 'dark:bg-ink-800' : '';
                const stepClass = `${stepBaseClass} ${stepDarkClass}`.trim();

                const indicatorBaseClass = `flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold flex-shrink-0 ${
                  index < activeSection
                    ? 'bg-green-600 text-white'
                    : index === activeSection
                    ? 'bg-brand-600 text-white'
                    : 'bg-ink-200 text-ink-500'
                }`;

                return (
                  <li key={section.id} className="flex items-center shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (index <= activeSection + 1) setActiveSection(index);
                      }}
                      disabled={index > activeSection + 1}
                      className={stepClass}
                      aria-current={index === activeSection ? 'step' : undefined}
                    >
                      <span className={indicatorBaseClass}>
                        {index < activeSection ? <Check className="w-4 h-4" /> : index + 1}
                      </span>
                      <span className="hidden sm:inline font-semibold whitespace-nowrap">{section.title}</span>
                    </button>
                    {index < sections.length - 1 && (
                      <div className={`h-1.5 w-12 mx-2 flex-shrink-0 ${index < activeSection ? 'bg-green-200' : 'bg-ink-200'} rounded-full`} />
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>

          {/* Title & Description */}
          <div className="text-center mb-6">
            <h1 className="font-display text-2xl font-bold text-ink-900 mb-1">
              {isEditMode ? 'Edit Organization' : 'Create New Organization'}
            </h1>
            <p className="text-ink-600">
              {isEditMode ? 'Update your organization&rsquo;s details and features' : 'Set up a new organization in a few quick steps'}
            </p>
          </div>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="w-full lg:px-8 px-4 py-6">
        <div className="max-w-3xl mx-auto">
          {/* Current Section Content */}
          <section className="ah-card animate-fade-in" aria-labelledby={`section-${sections[activeSection].id}`}>
            <div className="p-6 lg:p-8">
              <header className="mb-6">
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex items-center justify-center w-10 h-10 bg-brand-100 rounded-xl">
                    <SectionIcon icon={sections[activeSection].icon} />
                  </div>
                  <div>
                    <h2 id={`section-${sections[activeSection].id}`} className="font-display text-xl font-bold text-ink-900">
                      {sections[activeSection].title}
                    </h2>
                    <p className="text-sm text-ink-600 mt-0.5">{sections[activeSection].description}</p>
                  </div>
                </div>
              </header>

              {/* Section Fields */}
              {activeSection === 0 && (
                // Basic Information
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {renderField('name', 'Organization Name', (
                    <input
                      type="text"
                      value={formData.name}
                      onChange={handleChange}
                      onBlur={() => setTouched(prev => ({ ...prev, name: true }))}
                      placeholder="e.g., Acme Corporation"
                      maxLength={255}
                    />
                  ), 'This is how your organization will appear everywhere in the system', errors.name, true)}

                  {renderField('code', 'Organization Code', (
                    <input
                      type="text"
                      value={formData.code}
                      onChange={handleChange}
                      onBlur={() => setTouched(prev => ({ ...prev, code: true }))}
                      placeholder="e.g., ACME001"
                      maxLength={50}
                    />
                  ), 'A short code used internally (2-50 characters, letters and numbers)', errors.code, true)}

                  <div className="md:col-span-2">
                    {renderField('organization_type', 'Organization Type', (
                      <select
                        value={formData.organization_type}
                        onChange={handleChange}
                        className="ah-input"
                      >
                        <option value={ORGANIZATION_TYPES.OFFICE}>Office</option>
                        <option value={ORGANIZATION_TYPES.SCHOOL}>School</option>
                        <option value={ORGANIZATION_TYPES.APARTMENT}>Apartment Complex</option>
                        <option value={ORGANIZATION_TYPES.HOME}>Home</option>
                      </select>
                    ), 'Helps us suggest the right default settings', errors.organization_type)}
                  </div>
                </div>
              )}

              {activeSection === 1 && (
                // Contact Details
                <div className="space-y-5">
                  {renderField('address', 'Address', (
                    <textarea
                      value={formData.address}
                      onChange={handleChange}
                      onBlur={() => setTouched(prev => ({ ...prev, address: true }))}
                      rows="3"
                      placeholder="Enter the full street address, city, state, ZIP"
                      className="ah-input resize-none"
                    />
                  ), 'Where your organization is physically located', errors.address)}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {renderField('contact_email', 'Contact Email', (
                      <input
                        type="email"
                        value={formData.contact_email}
                        onChange={handleChange}
                        onBlur={() => setTouched(prev => ({ ...prev, contact_email: true }))}
                        placeholder="contact@organization.com"
                      />
                    ), 'Main email for notifications and visitor communications', errors.contact_email)}

                    {renderField('contact_phone', 'Contact Phone', (
                      <input
                        type="tel"
                        value={formData.contact_phone}
                        onChange={handleChange}
                        placeholder="+91 1234567890"
                      />
                    ), 'Main phone number for the organization', errors.contact_phone)}

                    {renderField('website', 'Website', (
                      <input
                        type="url"
                        value={formData.website || ''}
                        onChange={(e) => handleChange({ ...e, target: { ...e.target, name: 'website' } })}
                        placeholder="https://example.com"
                      />
                    ), 'Your organization&rsquo;s website (optional)', errors.website)}
                  </div>
                </div>
              )}

              {activeSection === 2 && (
                // Working Hours
                <div className="space-y-5">
                  {renderField('timezone', 'Time Zone', (
                    <select
                      value={formData.timezone}
                      onChange={handleChange}
                      className="ah-input"
                    >
                      {getTimezoneOptionsWith(formData.timezone).map((tz) => (
                        <option key={tz.value} value={tz.value}>{tz.label}</option>
                      ))}
                    </select>
                  ), 'All schedules and reports use this time zone', errors.timezone)}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {renderField('start_time', 'Opening Time', (
                      <input
                        type="time"
                        value={formData.working_hours.start}
                        onChange={(e) => handleWorkingHoursChange('start', e.target.value)}
                        className="ah-input"
                      />
                    ), 'When your organization opens for the day', errors['working_hours.start'])}

                    {renderField('end_time', 'Closing Time', (
                      <input
                        type="time"
                        value={formData.working_hours.end}
                        onChange={(e) => handleWorkingHoursChange('end', e.target.value)}
                        className="ah-input"
                      />
                    ), 'When your organization closes for the day', errors['working_hours.end'])}
                  </div>

                  <div className="mb-5">
                    <label className="ah-label">Working Days</label>
                    <p className="ah-help mb-3">Select which days your organization is open</p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {[
                        { value: 1, label: 'Mon' }, { value: 2, label: 'Tue' },
                        { value: 3, label: 'Wed' }, { value: 4, label: 'Thu' },
                        { value: 5, label: 'Fri' }, { value: 6, label: 'Sat' },
                        { value: 0, label: 'Sun' }
                      ].map(day => (
                        <label
                          key={day.value}
                          className={`flex items-center gap-2 cursor-pointer p-3 rounded-xl border-2 transition-all ${
                            formData.working_hours?.days?.includes(day.value)
                              ? 'border-brand-500 bg-brand-50 text-brand-700'
                              : 'border-ink-200 hover:border-ink-300 text-ink-700'
                          } ${isDarkMode ? 'dark:border-ink-700 dark:hover:border-brand-900' : ''}`}
                        >
                          <input
                            type="checkbox"
                            checked={formData.working_hours?.days?.includes(day.value) || false}
                            onChange={() => handleDayToggle(day.value)}
                            className="w-4 h-4 rounded border-2 border-ink-300 accent-brand-600 cursor-pointer"
                          />
                          <span className="font-medium">{day.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeSection === 3 && (
                // Features & Plan
                <div className="space-y-6">
                  {/* Subscription Plan */}
                  <div className="p-4 bg-ink-50 border border-ink-200 rounded-xl">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-semibold text-ink-800 flex items-center gap-2">
                        <Layers className="w-5 h-5 text-brand-600" />
                        Subscription Plan
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowPlanDetails(!showPlanDetails)}
                        className="text-sm font-medium text-brand-600 hover:text-brand-700 flex items-center gap-1"
                      >
                        {showPlanDetails ? 'Show less' : 'Compare plans'} <ChevronDown className={`w-4 h-4 transition-transform ${showPlanDetails ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                    <p className="text-sm text-ink-600 mb-4">
                      Choose a plan that fits your organization&rsquo;s size. You can change this anytime.
                    </p>
                    <FeatureConfiguration
                      subscriptionPlan={formData.subscription_plan}
                      enabledFeatures={formData.enabled_features}
                      onPlanChange={handleSubscriptionPlanChange}
                      onFeatureToggle={handleFeatureToggle}
                      compact={!showPlanDetails}
                    />
                  </div>

                  {/* Feature Selection */}
                  <div>
                    <h3 className="font-semibold text-ink-800 mb-2 flex items-center gap-2">
                      <Settings className="w-5 h-5 text-brand-600" />
                      Enabled Features
                    </h3>
                    <p className="text-sm text-ink-600 mb-4">
                      Turn on the features you need. Each works on its own or together with others.
                      <br />
                      <strong>Free:</strong> 1 main feature &middot; <strong>Starter:</strong> 2 &middot; <strong>Professional/Enterprise:</strong> all
                      <br />
                      <span className="text-ink-500">(Analytics, cameras, locations & security alerts are included with every feature)</span>
                    </p>
                    <FeatureConfiguration
                      subscriptionPlan={formData.subscription_plan}
                      enabledFeatures={formData.enabled_features}
                      onPlanChange={handleSubscriptionPlanChange}
                      onFeatureToggle={handleFeatureToggle}
                      showPlanSelector={false}
                    />
                  </div>
                </div>
              )}

              {/* Navigation Buttons */}
              <div className="flex flex-col sm:flex-row justify-end gap-3 mt-8 pt-6 border-t border-ink-200">
                {activeSection > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      validateSection(sections[activeSection].id);
                      setActiveSection(prev => prev - 1);
                    }}
                    className="px-6 py-3 rounded-xl border-2 border-ink-300 bg-white text-ink-700 font-semibold hover:bg-ink-50 hover:border-ink-400 transition-all shadow-sm hover:shadow-md"
                  >
                    <X className="w-4 h-4 mr-1" /> Back
                  </button>
                )}
                {activeSection < sections.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (validateSection(sections[activeSection].id)) {
                        setActiveSection(prev => prev + 1);
                      }
                    }}
                    className="px-8 py-3 rounded-xl bg-brand-600 text-white font-semibold hover:shadow-lg hover:shadow-brand-400/30 transition-all flex items-center gap-2 justify-center"
                  >
                    Next <Plus className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-8 py-3 rounded-xl bg-brand-600 text-white font-semibold hover:shadow-lg hover:shadow-brand-400/30 transition-all flex items-center gap-2 justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <>
                        <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                        {isEditMode ? 'Saving&hellip;' : 'Creating&hellip;'}
                      </>
                    ) : (
                      <>
                        <Check className="w-5 h-5" />
                        {isEditMode ? 'Save Changes' : 'Create Organization'}
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Cancel Link */}
          <div className="text-center mt-6">
            <button
              type="button"
              onClick={handleCancel}
              disabled={loading}
              className="text-sm font-medium text-ink-600 hover:text-ink-900 hover:underline disabled:opacity-50"
            >
              Cancel &mdash; go back to the organization list
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default OrganizationForm;