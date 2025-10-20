import React, { useState, useEffect } from 'react';
import { 
  Calculator,
  CreditCard,
  Users,
  BarChart3,
  PiggyBank,
  Plus,
  Minus,
  CheckCircle,
  RefreshCw
} from 'lucide-react';
import { useAuthContext } from '~/hooks';
import { useToastContext } from '@librechat/client';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Alert, AlertDescription } from '~/components/ui/alert';
import { Skeleton } from '~/components/ui/skeleton';
import { PRICING_PLANS, PricingCalculator } from '~/utils/pricingConfig';
import { useSubscriptionData, SubscriptionLoading, SubscriptionError } from './hooks';

export default function BudgetPage() {
  const [calculatorUsers, setCalculatorUsers] = useState(150);
  const [calculatorPlan, setCalculatorPlan] = useState('pro');
  const [calculatorPeriod, setCalculatorPeriod] = useState('monthly');
  const [budgetData, setBudgetData] = useState<any>(null);

  const { token } = useAuthContext();
  const { showToast } = useToastContext();
  const { loading, error, subscriptionData, refetch } = useSubscriptionData();

  useEffect(() => {
    if (subscriptionData) {
      setBudgetData(subscriptionData);
      setCalculatorUsers(subscriptionData.totalUsers || 150);
      setCalculatorPlan(subscriptionData.currentPlan || 'pro');
    }
  }, [subscriptionData]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-EU', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  };

  // Use real data from backend or fallback to defaults
  const currentPlan = budgetData ? PRICING_PLANS[budgetData.currentPlan] : PRICING_PLANS['pro'];
  const totalUsers = budgetData?.totalUsers || 150;
  const monthlyCost = budgetData?.monthlyCost || PricingCalculator.calculateMonthlyCost('pro', totalUsers);
  const annualSavings = budgetData?.annualSavings || PricingCalculator.calculateSavings('pro', totalUsers);

  const calcMonthlyCost = PricingCalculator.calculateMonthlyCost(calculatorPlan, calculatorUsers);
  const calcAnnualCost = PricingCalculator.calculateAnnualCost(calculatorPlan, calculatorUsers);
  const calcSavings = PricingCalculator.calculateSavings(calculatorPlan, calculatorUsers);
  const calcDisplayCost = calculatorPeriod === 'annual' ? calcAnnualCost : calcMonthlyCost;

  if (loading) {
    return <SubscriptionLoading />;
  }

  if (error) {
    return <SubscriptionError error={error} onRetry={refetch} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20">
      <div className="space-y-8">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Budget Control</h1>
            <p className="text-muted-foreground mt-1">Simple per-license budget management</p>
          </div>
          <Button onClick={refetch} variant="outline" size="sm" className="shadow-sm hover:shadow-md transition-all duration-200">
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
        </div>

      {/* Annual Discount Banner */}
      <Alert className="border-green-200 bg-green-50 dark:bg-green-900/20">
        <PiggyBank className="h-4 w-4 text-green-600" />
        <AlertDescription className="text-green-800 dark:text-green-200">
          <strong>Save 20% with Annual Billing!</strong> Switch to annual billing and get 2 months free on all plans.
        </AlertDescription>
      </Alert>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-purple-50/80 to-purple-100/40 dark:from-purple-900/30 dark:to-purple-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Current Monthly Cost</p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">{formatCurrency(monthlyCost)}</p>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">Pro Plan</Badge>
                  <Badge variant="secondary">{totalUsers} users</Badge>
                </div>
              </div>
              <div className="p-2 bg-purple-500/10 dark:bg-purple-400/10 rounded-full group-hover:bg-purple-500/20 transition-colors duration-200">
                <CreditCard className="h-6 w-6 text-purple-600 dark:text-purple-400" />
              </div>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-blue-50/80 to-blue-100/40 dark:from-blue-900/30 dark:to-blue-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Cost Per User</p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">{formatCurrency(currentPlan.price)}</p>
                <p className="text-xs text-muted-foreground">per user/month</p>
              </div>
              <div className="p-2 bg-blue-500/10 dark:bg-blue-400/10 rounded-full group-hover:bg-blue-500/20 transition-colors duration-200">
                <Users className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-green-50/80 to-green-100/40 dark:from-green-900/30 dark:to-green-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-green-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Annual Savings</p>
                <p className="text-3xl font-bold text-green-600 dark:text-green-400">{formatCurrency(annualSavings)}</p>
                <p className="text-xs text-muted-foreground">20% off with annual billing</p>
              </div>
              <div className="p-2 bg-green-500/10 dark:bg-green-400/10 rounded-full group-hover:bg-green-500/20 transition-colors duration-200">
                <PiggyBank className="h-6 w-6 text-green-600 dark:text-green-400" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <div className="p-2 bg-orange-500/10 dark:bg-orange-400/10 rounded-full">
              <Calculator className="h-5 w-5 text-orange-600 dark:text-orange-400" />
            </div>
            Budget Calculator
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-3">
              <label className="text-sm font-medium">Number of Users</label>
              <div className="flex items-center space-x-2">
                <Button variant="outline" size="sm" onClick={() => setCalculatorUsers(Math.max(1, calculatorUsers - 10))}>
                  <Minus className="h-4 w-4" />
                </Button>
                <input
                  type="number"
                  value={calculatorUsers}
                  onChange={(e) => setCalculatorUsers(Math.max(1, parseInt(e.target.value) || 1))}
                  className="flex-1 text-center border rounded-md px-3 py-2"
                />
                <Button variant="outline" size="sm" onClick={() => setCalculatorUsers(calculatorUsers + 10)}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="space-y-3">
              <label className="text-sm font-medium">Plan</label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-muted rounded-lg">
                {Object.entries(PRICING_PLANS).map(([key, plan]) => (
                  <Button
                    key={key}
                    variant={calculatorPlan === key ? "default" : "ghost"}
                    size="sm"
                    onClick={() => setCalculatorPlan(key)}
                    className="text-xs"
                  >
                    {plan.name}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <label className="text-sm font-medium">Billing</label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-muted rounded-lg">
                <Button
                  variant={calculatorPeriod === 'monthly' ? "default" : "ghost"}
                  size="sm"
                  onClick={() => setCalculatorPeriod('monthly')}
                >
                  Monthly
                </Button>
                <Button
                  variant={calculatorPeriod === 'annual' ? "default" : "ghost"}
                  size="sm"
                  onClick={() => setCalculatorPeriod('annual')}
                >
                  Annual (20% off)
                </Button>
              </div>
            </div>
          </div>

          <div className="p-6 bg-muted/50 rounded-lg text-center space-y-2">
            <p className="text-4xl font-bold text-primary">
              {formatCurrency(calcDisplayCost)}
              <span className="text-lg font-normal text-muted-foreground">
                /{calculatorPeriod === 'annual' ? 'year' : 'month'}
              </span>
            </p>
            <p className="text-sm text-muted-foreground">
              {formatCurrency(PRICING_PLANS[calculatorPlan].price)} × {calculatorUsers} users
              {calculatorPeriod === 'annual' && (
                <span className="text-green-600 font-medium"> (20% discount applied)</span>
              )}
            </p>
            {calculatorPeriod === 'annual' && (
              <p className="text-sm text-green-600 font-medium">
                Annual saves {formatCurrency(calcSavings)} compared to monthly billing
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <div className="p-2 bg-blue-500/10 dark:bg-blue-400/10 rounded-full">
              <BarChart3 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
            Simple Budget Formula
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Alert>
            <CheckCircle className="h-4 w-4" />
            <AlertDescription>
              <strong>Budget Control is Simple:</strong> Your cost is always users × plan price = total cost. No hidden fees!
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
      </div>
    </div>
  );
}
