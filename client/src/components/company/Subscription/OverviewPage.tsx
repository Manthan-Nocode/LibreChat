import React from 'react';
import { 
  CreditCard, 
  BarChart3,
  Calendar,
  Users,
  Building2,
  Activity,
  CheckCircle,
  AlertTriangle
} from 'lucide-react';
import { useLocalize } from '~/hooks';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Badge } from '~/components/ui/badge';
import { Alert, AlertDescription } from '~/components/ui/alert';
import { useSubscriptionData, SubscriptionLoading, SubscriptionError } from './hooks';

export default function OverviewPage() {
  const localize = useLocalize();
  const { loading, error, subscriptionData, refetch } = useSubscriptionData();

  if (loading) {
    return <SubscriptionLoading />;
  }

  if (error) {
    return <SubscriptionError error={error} onRetry={refetch} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20">
      <div className="space-y-6">
      {/* Current Plan Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-primary" />
              University Subscription Overview
            </CardTitle>
            <Badge variant="secondary" className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
              <CheckCircle className="h-3 w-3 mr-1" />
              Active
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {subscriptionData ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Current Plan</p>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-bold">
                    {subscriptionData.currentPlan === 'pro' ? '💳' : subscriptionData.currentPlan === 'basic' ? '💳' : '💳'}
                  </span>
                  <div>
                    <p className="text-xl font-bold">
                      {subscriptionData.currentPlan === 'pro' ? 'Pro' : subscriptionData.currentPlan === 'basic' ? 'Basic' : 'Enterprise'}
                    </p>
                    <Badge variant="outline">
                      {subscriptionData.currentPlan === 'enterprise' ? 'Unlimited Access' : `${subscriptionData.currentPlan === 'pro' ? '500K' : '100K'} tokens/month`}
                    </Badge>
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Total Users</p>
                <p className="text-2xl font-bold">{subscriptionData.totalUsers}</p>
                <p className="text-xs text-muted-foreground">active accounts</p>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Billing Period</p>
                <p className="text-2xl font-bold text-primary">
                  {subscriptionData.overview?.billingPeriod === 'annual' ? 'Annual' : 'Monthly'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {subscriptionData.overview?.autoRenewal ? 'Auto-renewal enabled' : 'Manual renewal'}
                </p>
              </div>
            </div>
          ) : (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>No subscription data available</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-purple-50/80 to-purple-100/40 dark:from-purple-900/30 dark:to-purple-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Usage This Month</p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">{subscriptionData?.billing?.currentMonthRequests?.toLocaleString() || '0'}</p>
                <p className="text-xs text-muted-foreground">API requests</p>
              </div>
              <div className="p-2 bg-purple-500/10 dark:bg-purple-400/10 rounded-full group-hover:bg-purple-500/20 transition-colors duration-200">
                <Activity className="h-6 w-6 text-purple-600 dark:text-purple-400" />
              </div>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-green-50/80 to-green-100/40 dark:from-green-900/30 dark:to-green-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-green-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Next Renewal</p>
                <p className="text-3xl font-bold text-green-600 dark:text-green-400">
                  {subscriptionData?.overview?.nextBillingDate
                    ? new Date(subscriptionData.overview.nextBillingDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                    : 'N/A'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {subscriptionData?.overview?.billingPeriod === 'annual' ? 'annual billing' : 'monthly billing'}
                </p>
              </div>
              <div className="p-2 bg-green-500/10 dark:bg-green-400/10 rounded-full group-hover:bg-green-500/20 transition-colors duration-200">
                <Calendar className="h-6 w-6 text-green-600 dark:text-green-400" />
              </div>
            </div>
          </div>
        </div>
        
        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-blue-50/80 to-blue-100/40 dark:from-blue-900/30 dark:to-blue-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Total Users</p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">{subscriptionData?.totalUsers || 150}</p>
                <p className="text-xs text-muted-foreground">across all business units</p>
              </div>
              <div className="p-2 bg-blue-500/10 dark:bg-blue-400/10 rounded-full group-hover:bg-blue-500/20 transition-colors duration-200">
                <Users className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
          </div>
        </div>
        
        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-orange-50/80 to-orange-100/40 dark:from-orange-900/30 dark:to-orange-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-orange-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Business Units</p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">{subscriptionData?.businessUnits?.length || 4}</p>
                <p className="text-xs text-muted-foreground">active business units</p>
              </div>
              <div className="p-2 bg-orange-500/10 dark:bg-orange-400/10 rounded-full group-hover:bg-orange-500/20 transition-colors duration-200">
                <Building2 className="h-6 w-6 text-orange-600 dark:text-orange-400" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Business Unit User Distribution */}
      {subscriptionData && subscriptionData.businessUnits && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary" />
              Business Unit User Distribution
            </CardTitle>
            <CardDescription>Active users across business units</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {subscriptionData.businessUnits.map((unit: any) => {
                const percentage = subscriptionData.totalUsers > 0 ? (unit.userCount / subscriptionData.totalUsers) * 100 : 0;

                return (
                  <Card key={unit.id} className="bg-muted/50">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-primary/10 rounded-lg">
                            <Building2 className="h-4 w-4 text-primary" />
                          </div>
                          <div>
                            <p className="font-medium">{unit.name}</p>
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="text-xs">
                                {unit.userCount} users
                              </Badge>
                              <Badge variant="secondary" className="text-xs">
                                {percentage.toFixed(1)}% of total
                              </Badge>
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-lg">{unit.userCount}</p>
                          <p className="text-sm text-muted-foreground">active users</p>
                        </div>
                        <div className="w-32 bg-secondary rounded-full h-2 ml-4">
                          <div
                            className="bg-primary h-2 rounded-full transition-all duration-500"
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
      </div>
    </div>
  );
}
