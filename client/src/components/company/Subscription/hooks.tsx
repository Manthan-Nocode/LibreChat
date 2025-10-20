import React, { useState, useEffect } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useAuthContext } from '~/hooks';
import { useToastContext } from '@librechat/client';
import { Alert, AlertDescription } from '~/components/ui/alert';
import { Button } from '~/components/ui/button';
import { Skeleton } from '~/components/ui/skeleton';
import { Card, CardContent, CardHeader } from '~/components/ui/card';

// Shared hook for fetching subscription data
export function useSubscriptionData(selectedPeriod = '30d') {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [subscriptionData, setSubscriptionData] = useState<any>(null);
  const { token } = useAuthContext();

  const fetchSubscriptionData = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!token) {
        throw new Error('Authentication token not found');
      }

      const response = await fetch(`/api/enterprise/admin/subscription?period=${selectedPeriod}&_t=${Date.now()}`, {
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

  useEffect(() => {
    if (token) {
      fetchSubscriptionData();
    }
  }, [token, selectedPeriod]);

  return { loading, error, subscriptionData, refetch: fetchSubscriptionData };
}

// Shared Loading Component
export function SubscriptionLoading() {
  return (
    <div className="space-y-6">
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

// Shared Error Component
export function SubscriptionError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="p-6">
      <Alert className="max-w-md mx-auto">
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription className="ml-2">
          <div className="flex flex-col gap-3">
            <span>Error loading financial data: {error}</span>
            <Button 
              onClick={onRetry}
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

// Shared Invoice Download Handler
export function useInvoiceDownload() {
  const { token } = useAuthContext();
  const { showToast } = useToastContext();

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

  return { handleDownloadInvoice };
}
