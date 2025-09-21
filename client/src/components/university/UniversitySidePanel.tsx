import { useState, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { 
  Users, 
  BarChart3, 
  DollarSign, 
  Settings, 
  FileText,
  TrendingUp,
  Shield,
  Database,
  CreditCard
} from 'lucide-react';
import { cn } from '~/utils';
import { MVP_CONFIG, isFeatureEnabled } from '~/config/mvp';

interface UniversitySidePanelProps {
  isDetailView: boolean;
  children?: React.ReactNode;
}

const menuItems = [
  {
    id: 'overview',
    label: 'Overview',
    icon: BarChart3,
    path: '/d/university/overview',
    feature: 'overview' as const
  },
  {
    id: 'users',
    label: 'User Management',
    icon: Users,
    path: '/d/university/users',
    feature: 'userManagement' as const
  },
  {
    id: 'analytics',
    label: 'Analytics',
    icon: TrendingUp,
    path: '/d/university/analytics',
    feature: 'analytics' as const
  },
  {
    id: 'budgets',
    label: 'Budget Control',
    icon: DollarSign,
    path: '/d/university/budgets',
    feature: 'budgetControl' as const
  },
  {
    id: 'subscription',
    label: 'Financial Management',
    icon: CreditCard,
    path: '/d/university/subscription',
    feature: 'financial' as const
  },
  {
    id: 'reports',
    label: 'Reports',
    icon: FileText,
    path: '/d/university/reports',
    feature: 'advancedReports' as const
  },
  {
    id: 'compliance',
    label: 'Compliance',
    icon: Shield,
    path: '/d/university/compliance',
    feature: 'compliance' as const
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    path: '/d/university/settings',
    feature: 'systemSettings' as const
  }
];

export default function UniversitySidePanel({ isDetailView, children }: UniversitySidePanelProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [activeItem, setActiveItem] = useState('overview');

  // Filter menu items based on MVP configuration
  const visibleMenuItems = useMemo(() => {
    return menuItems.filter(item => isFeatureEnabled(item.feature));
  }, []);

  const currentPath = location.pathname;
  const activeMenuItem = useMemo(() => {
    return visibleMenuItems.find(item => currentPath.includes(item.id)) || visibleMenuItems[0];
  }, [currentPath, visibleMenuItems]);

  const handleMenuClick = (item: typeof menuItems[0]) => {
    setActiveItem(item.id);
    navigate(item.path);
  };

  return (
    <div
      className={cn(
        'flex h-full flex-col bg-surface-primary lg:w-1/4 xl:w-1/4',
        isDetailView ? 'hidden md:flex' : 'flex',
      )}
    >
      {/* Header */}
      <div className="border-b border-border-light p-4 dark:border-gray-600">
        <div className="flex items-center gap-3">
          <Database className="h-6 w-6 text-text-primary" />
          <div>
            <h2 className="text-lg font-semibold text-text-primary">University AI</h2>
            <p className="text-sm text-text-secondary">Admin Dashboard</p>
          </div>
        </div>
      </div>

      {/* Menu Items */}
      <div className="flex-1 overflow-y-auto p-2">
        <nav className="space-y-1">
          {visibleMenuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeMenuItem?.id === item.id;
            
            return (
              <button
                key={item.id}
                onClick={() => handleMenuClick(item)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-surface-hover text-text-primary'
                    : 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Children (filters, etc.) */}
      {children && (
        <div className="border-t border-border-light p-4 dark:border-gray-600">
          {children}
        </div>
      )}

      {/* Footer */}
      <div className="border-t border-border-light p-4 dark:border-gray-600">
        <div className="text-xs text-text-secondary">
          <p>University AI v1.0 {MVP_CONFIG.MVP_MODE ? '(MVP)' : '(Full)'}</p>
          <p>Extension Labs Integration</p>
          {MVP_CONFIG.development.showFeatureFlags && process.env.NODE_ENV === 'development' && (
            <p className="text-xs text-blue-500 mt-1">
              Dev: {visibleMenuItems.length}/{menuItems.length} features
            </p>
          )}
        </div>
      </div>
    </div>
  );
}