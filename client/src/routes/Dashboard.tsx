import { Navigate } from 'react-router-dom';
import {
  PromptsView,
  PromptForm,
  CreatePromptForm,
  EmptyPromptPreview,
} from '~/components/Prompts';
import { 
  CompanyView, 
  OverviewView, 
  UsersView, 
  AnalyticsView, 
  ComplianceView, 
  SettingsView 
} from '~/components/company';
import SubscriptionLayout from '~/components/company/Subscription/SubscriptionLayout';
import OverviewPage from '~/components/company/Subscription/OverviewPage';
import PlansPage from '~/components/company/Subscription/PlansPage';
import BudgetPage from '~/components/company/Subscription/BudgetPage';
import BillingPage from '~/components/company/Subscription/BillingPage';
import UsagePage from '~/components/company/Subscription/UsagePage';
import BudgetsLayout from '~/components/company/Budgets/BudgetsLayout';
import BudgetOverviewPage from '~/components/company/Budgets/OverviewPage';
import ManagementPage from '~/components/company/Budgets/ManagementPage';
import AnalyticsPage from '~/components/company/Budgets/AnalyticsPage';
import ExportPage from '~/components/company/Budgets/ExportPage';
import SettingsPage from '~/components/company/Budgets/SettingsPage';
import AuthDebug from '~/components/company/AuthDebug';
import DashboardRoute from './Layouts/Dashboard';
import { isFeatureEnabled, getFeatureMessage } from '~/config/mvp';

// MVP Access Denied Component
const MVPAccessDenied = ({ featureName }: { featureName: string }) => {
  const message = getFeatureMessage(featureName);
  
  return (
    <div className="flex h-full w-full items-center justify-center">
      <div className="text-center">
        <h2 className="text-xl font-semibold text-text-primary mb-2">{message.title}</h2>
        <p className="text-text-secondary mb-4">{message.description}</p>
        <p className="text-sm text-text-secondary">Currently available: Overview, Users, Budget, Compliance</p>
      </div>
    </div>
  );
};

const dashboardRoutes = {
  path: 'd/*',
  element: <DashboardRoute />,
  children: [
    {
      path: 'prompts/*',
      element: <PromptsView />,
      children: [
        {
          index: true,
          element: <EmptyPromptPreview />,
        },
        {
          path: 'new',
          element: <CreatePromptForm />,
        },
        {
          path: ':promptId',
          element: <PromptForm />,
        },
      ],
    },
    {
      path: 'company/*',
      element: <CompanyView />,
      children: [
        {
          index: true,
          element: <Navigate to="/d/company/overview" replace={true} />,
        },
        {
          path: 'overview',
          element: <OverviewView />,
        },
        {
          path: 'users',
          element: <UsersView />,
        },
        {
          path: 'analytics',
          element: isFeatureEnabled('analytics') ? <AnalyticsView /> : <MVPAccessDenied featureName="analytics" />,
        },
        {
          path: 'budgets/*',
          element: <BudgetsLayout />,
          children: [
            {
              index: true,
              element: <Navigate to="overview" replace />,
            },
            {
              path: 'overview',
              element: <BudgetOverviewPage />,
            },
            {
              path: 'management',
              element: <ManagementPage />,
            },
            {
              path: 'analytics',
              element: <AnalyticsPage />,
            },
            {
              path: 'export',
              element: <ExportPage />,
            },
            {
              path: 'settings',
              element: <SettingsPage />,
            },
          ],
        },
        {
          path: 'subscription/*',
          element: isFeatureEnabled('financial') ? <SubscriptionLayout /> : <MVPAccessDenied featureName="financial" />,
          children: [
            {
              index: true,
              element: <Navigate to="overview" replace />,
            },
            {
              path: 'overview',
              element: <OverviewPage />,
            },
            {
              path: 'plans',
              element: <PlansPage />,
            },
            {
              path: 'budget',
              element: <BudgetPage />,
            },
            {
              path: 'billing',
              element: <BillingPage />,
            },
            {
              path: 'usage',
              element: <UsagePage />,
            },
          ],
        },
        {
          path: 'compliance',
          element: <ComplianceView />,
        },
        {
          path: 'settings',
          element: isFeatureEnabled('systemSettings') ? <SettingsView /> : <MVPAccessDenied featureName="systemSettings" />,
        },
        {
          path: 'debug',
          element: <AuthDebug />,
        },
      ],
    },
    {
      path: 'university/*',
      element: <Navigate to="/d/company" replace={true} />,
    },
    {
      index: true,
      element: <Navigate to="/d/company" replace={true} />,
    },
    {
      path: '*',
      element: <Navigate to="/d/company" replace={true} />,
    },
  ],
};

export default dashboardRoutes;
