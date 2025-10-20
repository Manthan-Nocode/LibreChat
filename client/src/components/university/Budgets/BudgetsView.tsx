import { useState, useEffect } from 'react';
import { Calculator, Users, CreditCard, PiggyBank, BarChart3, CheckCircle, AlertTriangle, Building2, Plus, Minus, RefreshCw } from 'lucide-react';
import { useAuthContext } from '~/hooks';
import { useToastContext } from '@librechat/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Button } from '~/components/ui/button';
import { Badge } from '~/components/ui/badge';
import { Alert, AlertDescription } from '~/components/ui/alert';
import { Skeleton } from '~/components/ui/skeleton';
import { PRICING_PLANS, PricingCalculator } from '~/utils/pricingConfig';

export default function BudgetsView() {
  const [calculatorUsers, setCalculatorUsers] = useState(150);
  const [calculatorPlan, setCalculatorPlan] = useState('pro');
  const [calculatorPeriod, setCalculatorPeriod] = useState('monthly');
  const [loading, setLoading] = useState(true);
  const [budgetData, setBudgetData] = useState<any>(null);

  const { token } = useAuthContext();
  const { showToast } = useToastContext();

  useEffect(() => {
    // Only fetch if token exists and has meaningful value (not empty/null)
    if (token && token.trim() && token.length > 10) {
      fetchBudgetData();
    } else {
      console.log('[BudgetsView] Skipping fetch - invalid token:', token ? `${token.substring(0, 10)}...` : 'null');
    }
  }, [token]);

  const fetchBudgetData = async () => {
    try {
      setLoading(true);

      const response = await fetch(`/api/enterprise/admin/budgets?_t=${Date.now()}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache, no-store, must-revalidate'
        }
      });

      let result;
      const contentType = response.headers.get('content-type');

      if (!response.ok || !contentType?.includes('application/json')) {
        const errorText = await response.text();
        console.error(`Budget API error (${response.status}):`, {
          status: response.status,
          statusText: response.statusText,
          contentType: contentType,
          response: errorText.substring(0, 1000)
        });
        throw new Error(`Failed to fetch budget data: ${response.status} - ${response.statusText}`);
      }

      result = await response.json();
      if (result.success && result.data) {
        setBudgetData(result.data);
        // Update calculator with current values
        setCalculatorUsers(result.data.totalUsers);
        setCalculatorPlan(result.data.currentPlan);
        setCalculatorPeriod(result.data.billingPeriod);
      }
    } catch (error: any) {
      console.error('Failed to fetch budget data:', error);
      showToast({ message: error?.message || 'Failed to load budget data', status: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount) => {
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
    return (
      <div className="h-full overflow-y-auto p-6 space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Budget Control</h1>
          <p className="text-muted-foreground mt-1">Loading budget data...</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map(i => (
            <Card key={i}>
              <CardContent className="p-6">
                <Skeleton className="h-20 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-6 space-y-8">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Budget Control</h1>
          <p className="text-muted-foreground mt-1">Simple per-license budget management</p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchBudgetData}>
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
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Current Monthly Cost</p>
                <p className="text-3xl font-bold text-foreground">{formatCurrency(monthlyCost)}</p>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">Pro Plan</Badge>
                  <Badge variant="secondary">{totalUsers} users</Badge>
                </div>
              </div>
              <div className="p-3 bg-primary/10 rounded-lg">
                <CreditCard className="h-8 w-8 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Cost Per User</p>
                <p className="text-3xl font-bold text-foreground">{formatCurrency(currentPlan.price)}</p>
                <p className="text-sm text-muted-foreground">per user/month</p>
              </div>
              <div className="p-3 bg-blue-100 dark:bg-blue-900/20 rounded-lg">
                <Users className="h-8 w-8 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Annual Savings</p>
                <p className="text-3xl font-bold text-green-600">{formatCurrency(annualSavings)}</p>
                <p className="text-sm text-muted-foreground">20% off with annual billing</p>
              </div>
              <div className="p-3 bg-green-100 dark:bg-green-900/20 rounded-lg">
                <PiggyBank className="h-8 w-8 text-green-600 dark:text-green-400" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-primary" />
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

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" />
            Simple Budget Formula
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Alert>
            <CheckCircle className="h-4 w-4" />
            <AlertDescription>
              <strong>Budget Control is Simple:</strong> Your cost is always users  plan price = total cost. No hidden fees!
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    </div>
  );
}
