import React, { useState } from 'react';
import { 
  Check,
  CheckCircle,
  Zap,
  PiggyBank,
  RefreshCw
} from 'lucide-react';
import { useLocalize } from '~/hooks';
import { useToastContext } from '@librechat/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { PRICING_PLANS } from '~/utils/pricingConfig';
import { useSubscriptionData, SubscriptionLoading, SubscriptionError } from './hooks';

export default function PlansPage() {
  const localize = useLocalize();
  const { showToast } = useToastContext();
  const { loading, error, subscriptionData, refetch } = useSubscriptionData();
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
      refetch();
    } catch (error: any) {
      showToast({ 
        message: `Failed to change plan: ${error.message}`, 
        status: 'error' 
      });
    } finally {
      setChangingPlan(null);
    }
  };

  if (loading) {
    return <SubscriptionLoading />;
  }

  if (error) {
    return <SubscriptionError error={error} onRetry={refetch} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20">
      <div className="space-y-6">
        <div className="text-center space-y-2">
          <h3 className="text-2xl font-bold">{localize('com_ui_choose_plan')}</h3>
          <p className="text-muted-foreground">{localize('com_ui_select_perfect_plan')}</p>
        </div>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map((plan) => (
          <Card key={plan.name} className={`relative overflow-hidden border-0 bg-gradient-to-br from-${plan.color}-50/80 to-${plan.color}-100/40 dark:from-${plan.color}-900/30 dark:to-${plan.color}-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 ${plan.popular ? 'ring-2 ring-primary ring-offset-2' : ''}`}>
            <div className={`absolute inset-0 bg-gradient-to-br from-${plan.color}-500/5 to-transparent`} />
            {plan.popular && (
              <div className="absolute -top-4 left-1/2 transform -translate-x-1/2 z-10">
                <Badge className="bg-primary text-primary-foreground px-4 py-1 shadow-md">
                  <Zap className="h-3 w-3 mr-1" />
                  {localize('com_ui_most_popular')}
                </Badge>
              </div>
            )}
            <CardHeader className="text-center pb-2 relative">
              <div className="space-y-2">
                <CardTitle className="text-2xl">{plan.name}</CardTitle>
                <div className="space-y-1">
                  <div className="text-4xl font-bold">${plan.price}</div>
                  <CardDescription>{localize('com_ui_per_user_month')}</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 relative">
              <div className="space-y-3">
                {plan.features.map((feature) => (
                  <div key={feature} className="flex items-center gap-2 text-sm">
                    <div className={`p-1 bg-${plan.color}-500/10 dark:bg-${plan.color}-400/10 rounded-full`}>
                      <Check className={`h-3 w-3 text-${plan.color}-600 dark:text-${plan.color}-400`} />
                    </div>
                    <span>{feature}</span>
                  </div>
                ))}
              </div>
              <Button
                className={`w-full shadow-sm hover:shadow-md transition-all duration-200 ${plan.popular ? 'bg-primary hover:bg-primary/90' : ''}`}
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
      
      <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <div className="p-2 bg-green-500/10 dark:bg-green-400/10 rounded-full">
              <PiggyBank className="h-5 w-5 text-green-600 dark:text-green-400" />
            </div>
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
    </div>
  );
}
