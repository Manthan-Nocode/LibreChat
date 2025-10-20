import React from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { BarChart, CreditCard, TrendingUp, Calendar, Settings } from 'lucide-react';
import { useLocalize } from '~/hooks';

export default function BudgetsLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const localize = useLocalize();

  const tabs = [
    { id: 'overview', label: 'Overview', icon: BarChart, path: '/d/company/budgets/overview', description: 'Budget overview and summary' },
    { id: 'management', label: 'Management', icon: CreditCard, path: '/d/company/budgets/management', description: 'Create, edit, and manage budgets' },
    { id: 'analytics', label: 'Analytics', icon: TrendingUp, path: '/d/company/budgets/analytics', description: 'Budget analytics and insights' },
    { id: 'export', label: 'Export', icon: Calendar, path: '/d/company/budgets/export', description: 'Export budgets and generate reports' },
    { id: 'settings', label: 'Settings', icon: Settings, path: '/d/company/budgets/settings', description: 'Budget system settings' },
  ];

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-text-primary mb-2">
          Budget Control
        </h1>
        <p className="text-text-secondary">
          Manage budgets and spending across business units
        </p>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-border-light mb-6">
        <div className="flex space-x-8">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = location.pathname === tab.path || 
                            (tab.id === 'overview' && location.pathname === '/d/company/budgets');
            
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

      {/* Page Content */}
      <Outlet />
    </div>
  );
}
