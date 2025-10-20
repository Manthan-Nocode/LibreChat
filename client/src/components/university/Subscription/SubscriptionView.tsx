import React, { useState, useEffect } from 'react';
import { 
  CreditCard, 
  BarChart3, 
  Settings, 
  Calendar,
  DollarSign,
  Users,
  TrendingUp,
  Building2,
  Calculator,
  UserCheck,
  Check,
  CheckCircle,
  Activity,
  Zap,
  FileText,
  PiggyBank,
  AlertTriangle,
  RefreshCw,
  BarChart
} from 'lucide-react';
import { useAuthContext, useLocalize } from '~/hooks';
import { useToastContext } from '@librechat/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '~/components/ui/card';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Alert, AlertDescription } from '~/components/ui/alert';
import { Skeleton } from '~/components/ui/skeleton';
import { LineChart, BarChart as CustomBarChart, DonutChart } from '~/components/ui/charts';
import {
  LineChart as RechartsLineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '~/components/ui/chart';
import { PRICING_PLANS, PricingCalculator } from '~/utils/pricingConfig';

export default function SubscriptionView() {
  const localize = useLocalize();
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [subscriptionData, setSubscriptionData] = useState<any>(null);

  const { token } = useAuthContext();
  const { showToast } = useToastContext();

  useEffect(() => {
    if (token) {
      fetchSubscriptionData();
    }
  }, [token]);

  const fetchSubscriptionData = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!token) {
        throw new Error('Authentication token not found');
      }

      const response = await fetch(`/api/enterprise/admin/subscription?_t=${Date.now()}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      });

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Authentication expired. Please refresh the page.');
        } else if (response.status === 403) {
          throw new Error('Access denied. Admin privileges required.');
        } else {
          throw new Error(`Server error: ${response.status}`);
        }
      }

      const result = await response.json();
      if (result.success && result.data) {
        setSubscriptionData(result.data);
      } else {
        throw new Error(result.message || 'Failed to fetch subscription data');
      }
    } catch (error: any) {
      console.error('Failed to fetch subscription data:', error);
      setError(error?.message || 'Failed to load subscription data');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadInvoice = async (invoiceId: string) => {
    try {
      if (!token) {
        showToast({ message: 'Authentication required', status: 'error' });
        return;
      }

      const response = await fetch(`/api/enterprise/admin/subscription/invoices/${invoiceId}/download?format=xlsx`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to download invoice');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${invoiceId}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showToast({ message: 'Invoice downloaded successfully', status: 'success' });
    } catch (error: any) {
      showToast({ message: `Download failed: ${error.message}`, status: 'error' });
    }
  };

  const tabs = [
    { id: 'overview', label: localize('com_ui_overview'), icon: BarChart },
    { id: 'plans', label: localize('com_ui_plans'), icon: CreditCard },
    { id: 'budget', label: localize('com_ui_budget'), icon: DollarSign },
    { id: 'billing', label: localize('com_ui_billing'), icon: Calendar },
    { id: 'usage', label: localize('com_ui_usage'), icon: Activity },
    // { id: 'settings', label: localize('com_ui_settings'), icon: Settings }, // Hidden
  ];

  const renderTabContent = () => {
    switch (activeTab) {
      case 'overview':
        return <OverviewTab subscriptionData={subscriptionData} />;
      case 'plans':
        return <PlansTab subscriptionData={subscriptionData} showToast={showToast} />;
      case 'budget':
        return <BudgetTab subscriptionData={subscriptionData} />;
      case 'billing':
        return <BillingTab subscriptionData={subscriptionData} onDownloadInvoice={handleDownloadInvoice} />;
      case 'usage':
        return <UsageTab subscriptionData={subscriptionData} />;
      case 'settings':
        return <SettingsTab subscriptionData={subscriptionData} />;
      default:
        return <OverviewTab subscriptionData={subscriptionData} />;
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <div className="mb-6">
          <Skeleton className="h-8 w-64 mb-2" />
          <Skeleton className="h-4 w-96" />
        </div>
        
        <div className="border-b border-border-light mb-6">
          <div className="flex space-x-8">
            {[1,2,3,4,5,6].map((i) => (
              <div key={i} className="flex items-center gap-2 py-2">
                <Skeleton className="h-4 w-4" />
                <Skeleton className="h-4 w-16" />
              </div>
            ))}
          </div>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1,2,3].map((i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-4 w-16" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-32 mb-2" />
                <Skeleton className="h-4 w-20" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <Alert className="max-w-md mx-auto">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription className="ml-2">
            <div className="flex flex-col gap-3">
              <span>Error loading financial data: {error}</span>
              <Button 
                onClick={fetchSubscriptionData}
                variant="outline"
                size="sm"
                className="w-fit"
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Try Again
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="h-6 w-6 text-primary" />
            {localize('com_ui_financial_management')}
          </CardTitle>
          <CardDescription>
            {localize('com_ui_manage_subscriptions')}
          </CardDescription>
        </CardHeader>
      </Card>

      {/* Tab Navigation */}
      <Card>
        <CardContent className="p-0">
          <nav className="flex border-b">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <Button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  variant="ghost"
                  className={`flex-1 rounded-none border-b-2 transition-colors ${
                    activeTab === tab.id
                      ? 'border-b-primary bg-primary/10 text-primary hover:bg-primary/15'
                      : 'border-b-transparent text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                  }`}
                >
                  <Icon className="h-4 w-4 mr-2" />
                  {tab.label}
                </Button>
              );
            })}
          </nav>
          <div className="p-6">
            {renderTabContent()}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Plans Tab Component
function PlansTab({ subscriptionData, showToast }: { subscriptionData: any; showToast: any }) {
  const localize = useLocalize();
  const [changingPlan, setChangingPlan] = useState<string | null>(null);
  
  const plans = Object.entries(PRICING_PLANS).map(([key, plan]) => ({
    name: plan.name,
    price: plan.price,
    color: plan.color,
    features: plan.features,
    popular: key === 'pro', // Mark Pro as popular
    planKey: key
  }));

  const changePlan = async (planKey: string, planName: string) => {
    try {
      setChangingPlan(planKey);
      
      const response = await fetch('/api/enterprise/admin/subscription/change-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          newPlan: planKey,
          billingPeriod: 'monthly' // Default to monthly
        })
      });

      if (!response.ok) {
        throw new Error('Failed to change plan');
      }

      const result = await response.json();
      showToast({ 
        message: `Successfully upgraded to ${planName}!`, 
        status: 'success' 
      });
      
      // Refresh subscription data
      window.location.reload();
    } catch (error: any) {
      showToast({ 
        message: `Failed to change plan: ${error.message}`, 
        status: 'error' 
      });
    } finally {
      setChangingPlan(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        <h3 className="text-2xl font-bold">{localize('com_ui_choose_plan')}</h3>
        <p className="text-muted-foreground">{localize('com_ui_select_perfect_plan')}</p>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map((plan) => (
          <Card key={plan.name} className={`relative ${plan.popular ? 'border-2 border-primary shadow-lg scale-105' : ''}`}>
            {plan.popular && (
              <div className="absolute -top-4 left-1/2 transform -translate-x-1/2">
                <Badge className="bg-primary text-primary-foreground px-4 py-1">
                  <Zap className="h-3 w-3 mr-1" />
                  {localize('com_ui_most_popular')}
                </Badge>
              </div>
            )}
            <CardHeader className="text-center pb-2">
              <div className="space-y-2">
                <CardTitle className="text-2xl">{plan.name}</CardTitle>
                <div className="space-y-1">
                  <div className="text-4xl font-bold">${plan.price}</div>
                  <CardDescription>{localize('com_ui_per_user_month')}</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                {plan.features.map((feature) => (
                  <div key={feature} className="flex items-center gap-2 text-sm">
                    <div className="p-1 bg-green-100 dark:bg-green-900/20 rounded-full">
                      <Check className="h-3 w-3 text-green-600 dark:text-green-400" />
                    </div>
                    <span>{feature}</span>
                  </div>
                ))}
              </div>
              <Button
                className={`w-full ${plan.popular ? 'bg-primary hover:bg-primary/90' : ''}`}
                variant={plan.popular ? 'default' : 'outline'}
                onClick={() => subscriptionData?.currentPlan !== plan.name.toLowerCase() && changePlan(plan.planKey, plan.name)}
                disabled={subscriptionData?.currentPlan === plan.name.toLowerCase() || changingPlan === plan.planKey}
              >
                {changingPlan === plan.planKey ? (
                  <><RefreshCw className="h-4 w-4 mr-2 animate-spin" /> {localize('com_ui_changing')}</>
                ) : subscriptionData?.currentPlan === plan.name.toLowerCase() ? (
                  <><CheckCircle className="h-4 w-4 mr-2" /> {localize('com_ui_current_plan')}</>
                ) : (
                  <>{localize('com_ui_upgrade_to')} {plan.name}</>
                )}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
      
      <Card className="bg-muted/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <PiggyBank className="h-5 w-5 text-primary" />
            {localize('com_ui_save_annual')}
          </CardTitle>
          <CardDescription>{localize('com_ui_annual_discount')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {plans.map((plan) => {
              const originalPlan = PRICING_PLANS[plan.planKey];
              const annualPrice = Math.round(plan.price * 12 * (1 - originalPlan.annualDiscount));
              const savings = Math.round(plan.price * 12 * originalPlan.annualDiscount);

              return (
                <div key={plan.name} className="text-center space-y-2">
                  <h4 className="font-medium">{plan.name} {localize('com_ui_annual')}</h4>
                  <div className="space-y-1">
                    <p className="text-2xl font-bold text-primary">${annualPrice}</p>
                    <p className="text-sm text-muted-foreground">{localize('com_ui_per_user_year')}</p>
                    <Badge variant="secondary" className="text-xs">{localize('com_ui_save')} ${savings}</Badge>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Budget Tab Component
function BudgetTab({ subscriptionData }: { subscriptionData: any }) {
  const localize = useLocalize();
  const currentPlan = subscriptionData?.currentPlan || 'pro'; // Default to pro if not specified
  
  const totalUsers = subscriptionData?.totalUsers || 150;
  const currentMonthCost = PricingCalculator.calculateMonthlyCost(currentPlan, totalUsers);
  const annualCost = PricingCalculator.calculateAnnualCost(currentPlan, totalUsers);
  const annualSavings = PricingCalculator.calculateSavings(currentPlan, totalUsers);

  // Budget breakdown chart data using centralized pricing
  const businessUnitCosts = subscriptionData?.businessUnits?.map((unit: any) => ({
    name: unit.name,
    value: PricingCalculator.calculateMonthlyCost(currentPlan, unit.userCount),
    percentage: (unit.userCount / totalUsers) * 100
  })) || [
    { name: 'Computer Science', value: PricingCalculator.calculateMonthlyCost(currentPlan, 50), percentage: 33.3 },
    { name: 'Engineering', value: PricingCalculator.calculateMonthlyCost(currentPlan, 40), percentage: 26.7 },
    { name: 'Business', value: PricingCalculator.calculateMonthlyCost(currentPlan, 30), percentage: 20.0 },
    { name: 'Liberal Arts', value: PricingCalculator.calculateMonthlyCost(currentPlan, 30), percentage: 20.0 }
  ];

  // Use real monthly trend data from backend
  const monthlyTrends = subscriptionData?.usage?.monthlyTrend?.length > 0
    ? subscriptionData.usage.monthlyTrend.map((item: any) => ({
        name: item.month.split(' ')[0], // Get month abbreviation (e.g., "Jan" from "Jan 2024")
        cost: item.cost || 0,
        budget: currentMonthCost * 1.1, // Set budget as 110% of current cost
        date: item.month
      }))
    : [
        // Fallback data only if backend returns empty
        { name: 'Jan', cost: 6200, budget: 7000, date: '2024-01-01' },
        { name: 'Feb', cost: 6450, budget: 7000, date: '2024-02-01' },
        { name: 'Mar', cost: 6750, budget: 7000, date: '2024-03-01' },
        { name: 'Apr', cost: 6600, budget: 7000, date: '2024-04-01' },
        { name: 'May', cost: 6800, budget: 7000, date: '2024-05-01' },
        { name: 'Jun', cost: currentMonthCost, budget: 7000, date: '2024-06-01' }
      ];

  // Calculate statistics for cards (like analytics)
  const totalSpent = monthlyTrends.reduce((sum, item) => sum + item.cost, 0);
  const avgMonthlyCost = Math.round(totalSpent / monthlyTrends.length);
  const peakMonth = Math.max(...monthlyTrends.map(item => item.cost));
  const growthRate = monthlyTrends.length > 1 
    ? Math.round(((monthlyTrends[monthlyTrends.length - 1].cost - monthlyTrends[0].cost) / monthlyTrends[0].cost) * 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Budget Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">{localize('com_ui_monthly_budget')}</p>
                <p className="text-3xl font-bold text-primary">${currentMonthCost.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">{localize('com_ui_current_month_spending')}</p>
              </div>
              <div className="p-3 bg-green-100 dark:bg-green-900/20 rounded-lg">
                <TrendingUp className="h-8 w-8 text-green-600 dark:text-green-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">{localize('com_ui_annual_projection')}</p>
                <p className="text-3xl font-bold">${annualCost.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">{localize('com_ui_12_month_projection')}</p>
              </div>
              <div className="p-3 bg-blue-100 dark:bg-blue-900/20 rounded-lg">
                <Calendar className="h-8 w-8 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">{localize('com_ui_potential_savings')}</p>
                <p className="text-3xl font-bold text-green-600">${annualSavings.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">{localize('com_ui_annual_billing_discount')}</p>
              </div>
              <div className="p-3 bg-purple-100 dark:bg-purple-900/20 rounded-lg">
                <PiggyBank className="h-8 w-8 text-purple-600 dark:text-purple-400" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Budget Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Trends Chart - Professional Implementation */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary" />
              Monthly Cost Trends
            </CardTitle>
            <CardDescription>January - June 2024</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer className="bg-gradient-to-b from-white via-gray-50/80 to-white dark:from-gray-900/80 dark:via-gray-800/60 dark:to-gray-900/80 p-6 rounded-xl border-2 border-gray-200/60 dark:border-gray-700/60 backdrop-blur-sm shadow-lg">
              <ResponsiveContainer width="100%" height={280}>
                <RechartsLineChart
                  data={monthlyTrends}
                  margin={{ top: 20, right: 30, left: 20, bottom: 20 }}
                >
                  <CartesianGrid 
                    strokeDasharray="3 3" 
                    stroke="hsl(var(--muted-foreground))" 
                    opacity={0.3}
                  />
                  <XAxis 
                    dataKey="name" 
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                  />
                  <YAxis 
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                    tickFormatter={(value) => `�${value}`}
                  />
                  <Tooltip 
                    content={({ active, payload, label }) => {
                      if (active && payload && payload.length) {
                        return (
                          <div className="rounded-lg border bg-background px-3 py-1.5 text-sm shadow-md w-[150px]">
                            <div className="grid grid-cols-2 gap-2">
                              <div className="flex flex-col">
                                <span className="text-[0.70rem] uppercase text-muted-foreground">
                                  Month
                                </span>
                                <span className="font-bold text-muted-foreground">
                                  {label}
                                </span>
                              </div>
                              <div className="flex flex-col">
                                <span className="text-[0.70rem] uppercase text-muted-foreground">
                                  Cost
                                </span>
                                <span className="font-bold">
                                  ${payload[0].value?.toLocaleString()}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="cost" 
                    stroke="#ff8c00" 
                    strokeWidth={3}
                    dot={{ fill: '#ff8c00', strokeWidth: 2, r: 6 }}
                    activeDot={{ r: 8, stroke: '#ff8c00', strokeWidth: 2, fill: 'hsl(var(--background))' }}
                  />
                </RechartsLineChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
          <CardFooter className="flex-col items-start gap-2 text-sm">
            <div className="flex gap-2 font-medium leading-none">
              Trending up by {growthRate > 0 ? '+' : ''}{growthRate}% this month <TrendingUp className="h-4 w-4" />
            </div>
            <div className="leading-none text-muted-foreground">
              Showing monthly subscription costs for the last 6 months
            </div>
          </CardFooter>
        </Card>

        {/* Business Unit Cost Distribution */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              Cost by Business Unit
            </CardTitle>
            <CardDescription>Budget allocation across business units</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <DonutChart
                data={businessUnitCosts}
                size={240}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Business Unit Breakdown Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-primary" />
            Detailed Budget Breakdown
          </CardTitle>
          <CardDescription>Cost breakdown by business unit with progress indicators</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {businessUnitCosts.map((unit, index) => (
              <div key={unit.name} className="space-y-3">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-primary/10 rounded-lg">
                      <Building2 className="h-4 w-4 text-primary" />
                    </div>
                    <div>
                      <p className="font-medium">{unit.name}</p>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs">
                          {Math.round(unit.value / 45)} users
                        </Badge>
                        <Badge variant="secondary" className="text-xs">
                          {unit.percentage.toFixed(1)}% of total
                        </Badge>
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold">${unit.value.toLocaleString()}</p>
                    <p className="text-sm text-muted-foreground">monthly cost</p>
                  </div>
                </div>
                <div className="w-full bg-secondary rounded-full h-2">
                  <div 
                    className="bg-primary h-2 rounded-full transition-all duration-500" 
                    style={{ width: `${unit.percentage}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Billing Tab Component
function BillingTab({ subscriptionData, onDownloadInvoice }: { subscriptionData: any; onDownloadInvoice: (invoiceId: string) => Promise<void>; }) {
  const localize = useLocalize();
  // Use real invoices from backend
  const recentInvoices = subscriptionData?.invoices || [
    // Fallback only if backend returns no invoices
    { id: 'INV-2024-001', date: '2024-01-01', amount: 6750, status: 'paid' },
    { id: 'INV-2023-012', date: '2023-12-01', amount: 6750, status: 'paid' },
    { id: 'INV-2023-011', date: '2023-11-01', amount: 6750, status: 'paid' },
  ];

  return (
    <div className="space-y-6">
      {/* Billing Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Next Billing</p>
                <p className="text-2xl font-bold">
                  {subscriptionData?.overview?.nextBillingDate
                    ? new Date(subscriptionData.overview.nextBillingDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                    : 'Feb 1, 2024'}
                </p>
                <p className="text-xs text-muted-foreground">${subscriptionData?.totalUsers ? PricingCalculator.calculateMonthlyCost(subscriptionData.currentPlan || 'pro', subscriptionData.totalUsers) : 6750} due</p>
              </div>
              <div className="p-3 bg-blue-100 dark:bg-blue-900/20 rounded-lg">
                <Calendar className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Payment Method</p>
                <p className="text-lg font-bold">{subscriptionData?.overview?.paymentMethod?.last4 ? `💳 ${subscriptionData.overview.paymentMethod.last4}` : '💳 4242'}</p>
                <p className="text-xs text-muted-foreground">
                  {subscriptionData?.overview?.paymentMethod?.brand || 'Visa'} ending in {subscriptionData?.overview?.paymentMethod?.last4 || '4242'}
                </p>
              </div>
              <div className="p-3 bg-green-100 dark:bg-green-900/20 rounded-lg">
                <CreditCard className="h-6 w-6 text-green-600 dark:text-green-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Billing Status</p>
                <div className="flex items-center gap-2">
                  <p className="text-lg font-bold text-green-600">Current</p>
                  <Badge variant="secondary" className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                    <CheckCircle className="h-3 w-3 mr-1" />
                    Active
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">All payments up to date</p>
              </div>
              <div className="p-3 bg-green-100 dark:bg-green-900/20 rounded-lg">
                <CheckCircle className="h-6 w-6 text-green-600 dark:text-green-400" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Invoices */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                Recent Invoices
              </CardTitle>
              <CardDescription>Your latest billing history</CardDescription>
            </div>
            <Button variant="outline" size="sm">
              View All
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {recentInvoices.map((invoice) => (
              <Card key={invoice.id} className="bg-muted/50">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="p-2 bg-primary/10 rounded-lg">
                        <FileText className="h-4 w-4 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium">{invoice.id}</p>
                        <p className="text-sm text-muted-foreground">{new Date(invoice.date).toLocaleDateString()}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="font-bold text-lg">${invoice.amount.toLocaleString()}</span>
                      <Badge 
                        variant={invoice.status === 'paid' ? 'secondary' : 'destructive'}
                        className={invoice.status === 'paid' ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' : ''}
                      >
                        {invoice.status === 'paid' && <CheckCircle className="h-3 w-3 mr-1" />}
                        {invoice.status}
                      </Badge>
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => onDownloadInvoice(invoice.id)}
                      >
                        Download
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Usage Tab Component
function UsageTab({ subscriptionData }: { subscriptionData: any }) {
  const localize = useLocalize();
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
    <div className="space-y-6">
      {/* Usage Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Total Requests</p>
                <p className="text-3xl font-bold">{currentMonthRequests.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">This month</p>
              </div>
              <div className="p-3 bg-blue-100 dark:bg-blue-900/20 rounded-lg">
                <Activity className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Active Users</p>
                <p className="text-3xl font-bold">{subscriptionData?.totalUsers || 150}</p>
                <p className="text-xs text-muted-foreground">Total users</p>
              </div>
              <div className="p-3 bg-green-100 dark:bg-green-900/20 rounded-lg">
                <Users className="h-6 w-6 text-green-600 dark:text-green-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Peak Usage</p>
                <p className="text-3xl font-bold">{peakUsagePercent}%</p>
                <p className="text-xs text-muted-foreground">
                  {currentPlan === 'enterprise' ? 'Unlimited plan' : 'Capacity used'}
                </p>
              </div>
              <div className="p-3 bg-orange-100 dark:bg-orange-900/20 rounded-lg">
                <TrendingUp className="h-6 w-6 text-orange-600 dark:text-orange-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">API Calls</p>
                <p className="text-3xl font-bold">{totalRequests > 0 ? (totalRequests / 1000).toFixed(1) + 'K' : '0'}</p>
                <p className="text-xs text-muted-foreground">Last 6 months</p>
              </div>
              <div className="p-3 bg-purple-100 dark:bg-purple-900/20 rounded-lg">
                <Zap className="h-6 w-6 text-purple-600 dark:text-purple-400" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Usage by Business Unit */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            Usage by Business Unit
          </CardTitle>
          <CardDescription>Monthly usage statistics by business unit</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {(subscriptionData?.businessUnits || [
              { id: 1, name: 'Computer Science', userCount: 50 },
              { id: 2, name: 'Engineering', userCount: 40 },
              { id: 3, name: 'Business', userCount: 30 },
              { id: 4, name: 'Liberal Arts', userCount: 30 }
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
  );
}

// Settings Tab Component
function SettingsTab({ subscriptionData }: { subscriptionData: any }) {
  const localize = useLocalize();
  return (
    <div className="space-y-6">
      {/* Billing Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-primary" />
            Billing Settings
          </CardTitle>
          <CardDescription>Manage your billing preferences and notifications</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between py-3">
            <div className="space-y-1">
              <p className="font-medium">Billing Frequency</p>
              <p className="text-sm text-muted-foreground">How often you're billed</p>
            </div>
            <select className="w-48 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <option value="monthly">Monthly</option>
              <option value="annual">Annual (20% discount)</option>
            </select>
          </div>

          <div className="flex items-center justify-between py-3">
            <div className="space-y-1">
              <p className="font-medium">Auto-renewal</p>
              <p className="text-sm text-muted-foreground">Automatically renew subscription</p>
            </div>
            <Button variant="outline" className="w-24">
              <CheckCircle className="h-4 w-4 mr-2" />
              Enabled
            </Button>
          </div>

          <div className="flex items-center justify-between py-3">
            <div className="space-y-1">
              <p className="font-medium">Billing Notifications</p>
              <p className="text-sm text-muted-foreground">Email notifications for billing</p>
            </div>
            <Button variant="outline" className="w-24">
              <CheckCircle className="h-4 w-4 mr-2" />
              Enabled
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Usage Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            Usage Settings
          </CardTitle>
          <CardDescription>Configure usage alerts and monitoring</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between py-3">
            <div className="space-y-1">
              <p className="font-medium">Usage Alerts</p>
              <p className="text-sm text-muted-foreground">Alert when reaching usage limits</p>
            </div>
            <Button variant="outline" className="w-24">
              <CheckCircle className="h-4 w-4 mr-2" />
              Enabled
            </Button>
          </div>

          <div className="flex items-center justify-between py-3">
            <div className="space-y-1">
              <p className="font-medium">Alert Threshold</p>
              <p className="text-sm text-muted-foreground">Percentage of quota to trigger alerts</p>
            </div>
            <select className="w-48 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <option value="80">80%</option>
              <option value="90">90%</option>
              <option value="95">95%</option>
            </select>
          </div>

          <div className="flex items-center justify-between py-3">
            <div className="space-y-1">
              <p className="font-medium">Business Unit Notifications</p>
              <p className="text-sm text-muted-foreground">Notify business unit heads of usage</p>
            </div>
            <Button variant="outline" className="w-24">
              <CheckCircle className="h-4 w-4 mr-2" />
              Enabled
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Account Management */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-primary" />
            Account Management
          </CardTitle>
          <CardDescription>Manage your subscription and account settings</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between py-3">
            <div className="space-y-1">
              <p className="font-medium">Export Usage Data</p>
              <p className="text-sm text-muted-foreground">Download usage reports and analytics</p>
            </div>
            <Button variant="outline">
              <FileText className="h-4 w-4 mr-2" />
              Export Data
            </Button>
          </div>

          <div className="flex items-center justify-between py-3">
            <div className="space-y-1">
              <p className="font-medium">Update Payment Method</p>
              <p className="text-sm text-muted-foreground">Change your billing payment method</p>
            </div>
            <Button variant="outline">
              <CreditCard className="h-4 w-4 mr-2" />
              Update Card
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Danger Zone */}
      <Card className="border-destructive/20 bg-destructive/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" />
            Danger Zone
          </CardTitle>
          <CardDescription>Irreversible actions for your subscription</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between py-3">
            <div className="space-y-1">
              <p className="font-medium text-destructive">Cancel Subscription</p>
              <p className="text-sm text-muted-foreground">Permanently cancel your university subscription</p>
            </div>
            <Button variant="destructive">
              <AlertTriangle className="h-4 w-4 mr-2" />
              Cancel Plan
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Overview Tab Component
function OverviewTab({ subscriptionData }: { subscriptionData: any }) {
  const localize = useLocalize();
  return (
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
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Usage This Month</p>
                <p className="text-2xl font-bold">{subscriptionData?.billing?.currentMonthRequests?.toLocaleString() || '0'}</p>
                <p className="text-xs text-muted-foreground">API requests</p>
              </div>
              <div className="p-2 bg-purple-100 dark:bg-purple-900/20 rounded-lg">
                <Activity className="h-6 w-6 text-purple-600 dark:text-purple-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Next Renewal</p>
                <p className="text-2xl font-bold text-green-600">
                  {subscriptionData?.overview?.nextBillingDate
                    ? new Date(subscriptionData.overview.nextBillingDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                    : 'N/A'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {subscriptionData?.overview?.billingPeriod === 'annual' ? 'annual billing' : 'monthly billing'}
                </p>
              </div>
              <div className="p-2 bg-green-100 dark:bg-green-900/20 rounded-lg">
                <Calendar className="h-6 w-6 text-green-600 dark:text-green-400" />
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Total Users</p>
                <p className="text-2xl font-bold">{subscriptionData?.totalUsers || 150}</p>
                <p className="text-xs text-muted-foreground">across all business units</p>
              </div>
              <div className="p-2 bg-blue-100 dark:bg-blue-900/20 rounded-lg">
                <Users className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Business Units</p>
                <p className="text-2xl font-bold">{subscriptionData?.businessUnits?.length || 4}</p>
                <p className="text-xs text-muted-foreground">active business units</p>
              </div>
              <div className="p-2 bg-orange-100 dark:bg-orange-900/20 rounded-lg">
                <Building2 className="h-6 w-6 text-orange-600 dark:text-orange-400" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Business Unit User Distribution */}
      {subscriptionData && subscriptionData.businessUnits && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary" />
              Department User Distribution
            </CardTitle>
            <CardDescription>Active users across university departments</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {subscriptionData.departments.map((dept: any) => {
                const percentage = subscriptionData.totalUsers > 0 ? (dept.userCount / subscriptionData.totalUsers) * 100 : 0;

                return (
                  <Card key={dept.id} className="bg-muted/50">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-primary/10 rounded-lg">
                            <Building2 className="h-4 w-4 text-primary" />
                          </div>
                          <div>
                            <p className="font-medium">{dept.name}</p>
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="text-xs">
                                {dept.userCount} users
                              </Badge>
                              <Badge variant="secondary" className="text-xs">
                                {percentage.toFixed(1)}% of total
                              </Badge>
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-lg">{dept.userCount}</p>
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
  );
}
