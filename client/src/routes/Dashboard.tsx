import { Navigate } from 'react-router-dom';
import {
  PromptsView,
  PromptForm,
  CreatePromptForm,
  EmptyPromptPreview,
} from '~/components/Prompts';
import { 
  UniversityView, 
  OverviewView, 
  UsersView, 
  AnalyticsView, 
  BudgetsView, 
  SubscriptionView,
  ReportsView, 
  ComplianceView, 
  SettingsView 
} from '~/components/university';
import AuthDebug from '~/components/university/AuthDebug';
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
      path: 'university/*',
      element: <UniversityView />,
      children: [
        {
          index: true,
          element: <Navigate to="/d/university/overview" replace={true} />,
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
          path: 'budgets',
          element: <BudgetsView />,
        },
        {
          path: 'subscription',
          element: isFeatureEnabled('financial') ? <SubscriptionView /> : <MVPAccessDenied featureName="financial" />,
        },
        {
          path: 'reports',
          element: isFeatureEnabled('advancedReports') ? <ReportsView /> : <MVPAccessDenied featureName="advancedReports" />,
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
      index: true,
      element: <Navigate to="/d/university" replace={true} />,
    },
    {
      path: '*',
      element: <Navigate to="/d/university" replace={true} />,
    },
  ],
};

export default dashboardRoutes;
