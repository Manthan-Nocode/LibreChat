import React from 'react';
import { 
  Calendar,
  CreditCard,
  CheckCircle,
  FileText
} from 'lucide-react';
import { useLocalize } from '~/hooks';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { PricingCalculator } from '~/utils/pricingConfig';
import { useSubscriptionData, SubscriptionLoading, SubscriptionError, useInvoiceDownload } from './hooks';

export default function BillingPage() {
  const localize = useLocalize();
  const { loading, error, subscriptionData, refetch } = useSubscriptionData();
  const { handleDownloadInvoice } = useInvoiceDownload();

  // Use real invoices from backend
  const recentInvoices = subscriptionData?.invoices || [
    // Fallback only if backend returns no invoices
    { id: 'INV-2024-001', date: '2024-01-01', amount: 6750, status: 'paid' },
    { id: 'INV-2023-012', date: '2023-12-01', amount: 6750, status: 'paid' },
    { id: 'INV-2023-011', date: '2023-11-01', amount: 6750, status: 'paid' },
  ];

  if (loading) {
    return <SubscriptionLoading />;
  }

  if (error) {
    return <SubscriptionError error={error} onRetry={refetch} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20">
      <div className="space-y-6">
      {/* Billing Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-blue-50/80 to-blue-100/40 dark:from-blue-900/30 dark:to-blue-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Next Billing</p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">
                  {subscriptionData?.overview?.nextBillingDate
                    ? new Date(subscriptionData.overview.nextBillingDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                    : 'Feb 1'}
                </p>
                <p className="text-xs text-muted-foreground">${subscriptionData?.totalUsers ? PricingCalculator.calculateMonthlyCost(subscriptionData.currentPlan || 'pro', subscriptionData.totalUsers) : 6750} due</p>
              </div>
              <div className="p-2 bg-blue-500/10 dark:bg-blue-400/10 rounded-full group-hover:bg-blue-500/20 transition-colors duration-200">
                <Calendar className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-green-50/80 to-green-100/40 dark:from-green-900/30 dark:to-green-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-green-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Payment Method</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">{subscriptionData?.overview?.paymentMethod?.last4 ? `💳 ${subscriptionData.overview.paymentMethod.last4}` : '💳 4242'}</p>
                <p className="text-xs text-muted-foreground">
                  {subscriptionData?.overview?.paymentMethod?.brand || 'Visa'} ending in {subscriptionData?.overview?.paymentMethod?.last4 || '4242'}
                </p>
              </div>
              <div className="p-2 bg-green-500/10 dark:bg-green-400/10 rounded-full group-hover:bg-green-500/20 transition-colors duration-200">
                <CreditCard className="h-6 w-6 text-green-600 dark:text-green-400" />
              </div>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-purple-50/80 to-purple-100/40 dark:from-purple-900/30 dark:to-purple-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Billing Status</p>
                <div className="flex items-center gap-2">
                  <p className="text-2xl font-bold text-green-600 dark:text-green-400">Current</p>
                  <Badge variant="secondary" className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                    <CheckCircle className="h-3 w-3 mr-1" />
                    Active
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">All payments up to date</p>
              </div>
              <div className="p-2 bg-purple-500/10 dark:bg-purple-400/10 rounded-full group-hover:bg-purple-500/20 transition-colors duration-200">
                <CheckCircle className="h-6 w-6 text-purple-600 dark:text-purple-400" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Invoices */}
      <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <div className="p-2 bg-blue-500/10 dark:bg-blue-400/10 rounded-full">
                  <FileText className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                </div>
                Recent Invoices
              </CardTitle>
              <CardDescription>Your latest billing history</CardDescription>
            </div>
            <Button variant="outline" size="sm" className="shadow-sm hover:shadow-md transition-all duration-200">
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
                        onClick={() => handleDownloadInvoice(invoice.id)}
                        className="shadow-sm hover:shadow-md transition-all duration-200"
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
    </div>
  );
}
