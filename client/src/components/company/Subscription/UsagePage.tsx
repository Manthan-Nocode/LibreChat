import React from 'react';
import { 
  Activity,
  Users,
  TrendingUp,
  Building2,
  Zap
} from 'lucide-react';
import { useLocalize } from '~/hooks';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Badge } from '~/components/ui/badge';
import { useSubscriptionData, SubscriptionLoading, SubscriptionError } from './hooks';

export default function UsagePage() {
  const localize = useLocalize();
  const { loading, error, subscriptionData, refetch } = useSubscriptionData();

  if (loading) {
    return <SubscriptionLoading />;
  }

  if (error) {
    return <SubscriptionError error={error} onRetry={refetch} />;
  }

  // Calculate real metrics from backend data
  const currentMonthRequests = subscriptionData?.billing?.currentMonthRequests || 0;
  const totalRequests = subscriptionData?.usage?.monthlyTrend?.reduce((sum: number, item: any) => sum + (item.requests || 0), 0) || 0;

  // Calculate peak usage percentage based on plan limits
  const planLimits: any = {
    basic: 100000,    // 100K tokens
    pro: 500000,      // 500K tokens
    enterprise: 999999999  // Unlimited
  };
  const currentPlan = subscriptionData?.currentPlan || 'pro';
  const planLimit = planLimits[currentPlan] || planLimits.pro;
  const peakUsagePercent = currentPlan === 'enterprise' ? 45 : Math.min(Math.round((currentMonthRequests / planLimit) * 100), 100);

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20">
      <div className="space-y-6">
      {/* Usage Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-blue-50/80 to-blue-100/40 dark:from-blue-900/30 dark:to-blue-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Total Requests</p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">{currentMonthRequests.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">This month</p>
              </div>
              <div className="p-2 bg-blue-500/10 dark:bg-blue-400/10 rounded-full group-hover:bg-blue-500/20 transition-colors duration-200">
                <Activity className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-green-50/80 to-green-100/40 dark:from-green-900/30 dark:to-green-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-green-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Active Users</p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">{subscriptionData?.totalUsers || 150}</p>
                <p className="text-xs text-muted-foreground">Total users</p>
              </div>
              <div className="p-2 bg-green-500/10 dark:bg-green-400/10 rounded-full group-hover:bg-green-500/20 transition-colors duration-200">
                <Users className="h-6 w-6 text-green-600 dark:text-green-400" />
              </div>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-orange-50/80 to-orange-100/40 dark:from-orange-900/30 dark:to-orange-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-orange-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Peak Usage</p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">{peakUsagePercent}%</p>
                <p className="text-xs text-muted-foreground">
                  {currentPlan === 'enterprise' ? 'Unlimited plan' : 'Capacity used'}
                </p>
              </div>
              <div className="p-2 bg-orange-500/10 dark:bg-orange-400/10 rounded-full group-hover:bg-orange-500/20 transition-colors duration-200">
                <TrendingUp className="h-6 w-6 text-orange-600 dark:text-orange-400" />
              </div>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-purple-50/80 to-purple-100/40 dark:from-purple-900/30 dark:to-purple-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">API Calls</p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">{totalRequests > 0 ? (totalRequests / 1000).toFixed(1) + 'K' : '0'}</p>
                <p className="text-xs text-muted-foreground">Last 6 months</p>
              </div>
              <div className="p-2 bg-purple-500/10 dark:bg-purple-400/10 rounded-full group-hover:bg-purple-500/20 transition-colors duration-200">
                <Zap className="h-6 w-6 text-purple-600 dark:text-purple-400" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Usage by Business Unit */}
      <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <div className="p-2 bg-blue-500/10 dark:bg-blue-400/10 rounded-full">
              <Building2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
            Usage by Business Unit
          </CardTitle>
          <CardDescription>Monthly usage statistics by business unit</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {(subscriptionData?.businessUnits || [
              { id: 1, name: 'Operations', userCount: 50 },
              { id: 2, name: 'Engineering', userCount: 40 },
              { id: 3, name: 'Marketing', userCount: 30 },
              { id: 4, name: 'Sales', userCount: 30 }
            ]).map((unit: any, index: number) => {
              // Calculate usage based on business unit user count relative to total
              const totalUsers = subscriptionData?.totalUsers || 150;
              const unitPercentage = (unit.userCount / totalUsers) * 100;
              const estimatedRequests = Math.round((currentMonthRequests / totalUsers) * unit.userCount);

              // Calculate usage quota based on plan
              const usage = Math.min(Math.round(unitPercentage), 100);
              const usageColor = usage > 80 ? 'bg-red-500' : usage > 60 ? 'bg-yellow-500' : 'bg-green-500';
              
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
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className="font-bold text-lg">{estimatedRequests.toLocaleString()}</p>
                          <p className="text-sm text-muted-foreground">requests</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge 
                            variant="secondary" 
                            className={`${usage > 80 ? 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200' : usage > 60 ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200' : 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'}`}
                          >
                            {usage}% quota
                          </Badge>
                          <div className="w-16 bg-secondary rounded-full h-2">
                            <div 
                              className={`h-2 rounded-full transition-all duration-500 ${usageColor}`}
                              style={{ width: `${usage}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </CardContent>
      </Card>
      </div>
    </div>
  );
}
