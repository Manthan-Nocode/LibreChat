import React from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { 
  CreditCard, 
  BarChart, 
  DollarSign, 
  Calendar, 
  Activity 
} from 'lucide-react';
import { useLocalize } from '~/hooks';

export default function SubscriptionLayout() {
  const localize = useLocalize();
  const navigate = useNavigate();
  const location = useLocation();

  const tabs = [
    { id: 'overview', label: localize('com_ui_overview'), icon: BarChart, path: '/d/company/subscription/overview' },
    { id: 'plans', label: localize('com_ui_plans'), icon: CreditCard, path: '/d/company/subscription/plans' },
    { id: 'budget', label: localize('com_ui_budget'), icon: DollarSign, path: '/d/company/subscription/budget' },
    { id: 'billing', label: localize('com_ui_billing'), icon: Calendar, path: '/d/company/subscription/billing' },
    { id: 'usage', label: localize('com_ui_usage'), icon: Activity, path: '/d/company/subscription/usage' },
  ];

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-text-primary mb-2">
          Subscription Management
        </h1>
        <p className="text-text-secondary">
          Manage your subscription and billing
        </p>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-border-light mb-6">
        <div className="flex space-x-8">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = location.pathname === tab.path || 
                            (tab.id === 'overview' && location.pathname === '/d/company/subscription');
            
            return (
              <button
                key={tab.id}
                onClick={() => navigate(tab.path)}
                className={`flex items-center gap-2 py-3 px-1 transition-colors border-b-2 ${
                  isActive
                    ? 'border-primary text-primary font-medium'
                    : 'border-transparent text-text-secondary hover:text-text-primary hover:border-border-medium'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      <Outlet />
    </div>
  );
}
