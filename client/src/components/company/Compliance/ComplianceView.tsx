import { useState, useEffect } from 'react';
import { 
  Shield, 
  AlertTriangle, 
  CheckCircle, 
  XCircle, 
  Clock, 
  Search,
  Filter,
  Download,
  Eye,
  FileText,
  Lock,
  User,
  Calendar,
  X,
  Activity,
  LogIn,
  LogOut,
  MousePointer,
  Settings,
  Database,
  Globe,
  Smartphone,
  Monitor,
  Trash2,
  Edit,
  Plus,
  BarChart3,
  TrendingUp
} from 'lucide-react';
import { cn } from '~/utils';
import { useAuthContext } from '~/hooks';
import { useToastContext } from '@librechat/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Alert, AlertDescription } from '~/components/ui/alert';
import { Skeleton } from '~/components/ui/skeleton';

interface AuditLog {
  id: string;
  timestamp: string;
  user: string;
  userId: string;
  email: string;
  department: string;
  businessUnit?: string;
  userRole?: string;
  action: string;
  actionType: 'login' | 'logout' | 'navigation' | 'data_access' | 'data_modification' | 'settings_change' | 'file_access' | 'api_call' | 'ai_chat';
  resource: string;
  result: 'success' | 'failure' | 'warning';
  ipAddress: string;
  userAgent: string;
  deviceType: 'desktop' | 'mobile' | 'tablet';
  location: string;
  sessionId: string;
  details: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  model?: string;
  tokens?: number;
  cost?: number;
  metadata?: {
    previousPage?: string;
    targetPage?: string;
    changedFields?: string[];
    accessedData?: string[];
    duration?: number;
    model?: string;
    tokens?: number;
    cost?: number;
  };
}

interface ReportItem {
  id: string;
  name: string;
  type: 'usage' | 'financial' | 'performance' | 'compliance' | 'audit' | 'security' | 'custom';
  description: string;
  status: 'completed' | 'running' | 'scheduled' | 'failed';
  createdDate: string;
  completedDate?: string;
  fileSize?: string;
  downloadUrl?: string;
  schedule?: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'on-demand';
  parameters: {
    dateRange: string;
    departments: string[];
    metrics: string[];
    includeAuditLogs?: boolean;
    includeUserActivities?: boolean;
  };
}

interface PolicyViolation {
  id: string;
  timestamp: string;
  user: string;
  department: string;
  violation: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'investigating' | 'resolved' | 'dismissed';
  description: string;
}

interface ComplianceData {
  summary: {
    totalAuditLogs: number;
    activeViolations: number;
    complianceScore: number;
    lastAuditDate: string;
    totalReports: number;
    activeUsers: number;
    loginEvents: number;
    securityIncidents: number;
  };
  auditLogs: AuditLog[];
  violations: PolicyViolation[];
  reports: ReportItem[];
  policies: {
    id: string;
    name: string;
    status: 'active' | 'draft' | 'deprecated';
    lastUpdated: string;
  }[];
  userActivity: {
    totalSessions: number;
    averageSessionDuration: number;
    topActiveUsers: {
      userId: string;
      userName: string;
      sessionsToday: number;
      totalActions: number;
    }[];
    activityByHour: {
      hour: number;
      userCount: number;
      actionCount: number;
    }[];
  };
}

export default function ComplianceView() {
  const [data, setData] = useState<ComplianceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'audit'>('audit');
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('today');
  const [actionFilter, setActionFilter] = useState('all');
  const [riskFilter, setRiskFilter] = useState('all');
  const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLog | null>(null);
  const [selectedViolation, setSelectedViolation] = useState<PolicyViolation | null>(null);
  const [selectedPolicy, setSelectedPolicy] = useState<any | null>(null);
  const [selectedReport, setSelectedReport] = useState<ReportItem | null>(null);
  
  const { token } = useAuthContext();
  const { showToast } = useToastContext();

  useEffect(() => {
    fetchComplianceData();
  }, []);

  const fetchComplianceData = async () => {
    try {
      setLoading(true);
      
      if (!token) {
        throw new Error('Authentication token not found');
      }
      
      const response = await fetch(`/api/enterprise/admin/compliance?_t=${Date.now()}`, {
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
        // Ensure all required fields are defined with fallbacks
        const safeData = {
          ...result.data,
          summary: {
            totalAuditLogs: result.data.summary?.totalAuditLogs || 0,
            activeViolations: result.data.summary?.activeViolations || 0,
            complianceScore: result.data.summary?.complianceScore || 0,
            lastAuditDate: result.data.summary?.lastAuditDate || new Date().toISOString(),
            totalReports: result.data.summary?.totalReports || 0,
            activeUsers: result.data.summary?.activeUsers || 0,
            loginEvents: result.data.summary?.loginEvents || 0,
            securityIncidents: result.data.summary?.securityIncidents || 0,
          },
          auditLogs: result.data.auditLogs || [],
          violations: result.data.violations || [],
          reports: result.data.reports || [],
          policies: result.data.policies || [],
          userActivity: {
            totalSessions: result.data.userActivity?.totalSessions || 0,
            averageSessionDuration: result.data.userActivity?.averageSessionDuration || 0,
            topActiveUsers: result.data.userActivity?.topActiveUsers || [],
            activityByHour: result.data.userActivity?.activityByHour || []
          }
        };
        setData(safeData);
      } else {
        throw new Error(result.message || 'Failed to fetch compliance data');
      }
    } catch (error) {
      console.error('[ComplianceView] Failed to fetch compliance data:', error);
      console.error('[ComplianceView] Full error details:', {
        message: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });
      showToast({
        message: `Failed to load compliance data: ${error instanceof Error ? error.message : 'Unknown error'}`,
        status: 'error'
      });
      
      // REMOVED FALLBACK DATA - Use empty data to see real errors
      setData({
        summary: {
          totalAuditLogs: 0,
          activeViolations: 0,
          complianceScore: 0,
          lastAuditDate: new Date().toISOString(),
          totalReports: 0,
          activeUsers: 0,
          loginEvents: 0,
          securityIncidents: 0
        },
        auditLogs: [],
        violations: [],
        reports: [],
        policies: [],
        userActivity: {
          totalSessions: 0,
          averageSessionDuration: 0,
          topActiveUsers: [],
          activityByHour: []
        }
      });
    } finally {
      setLoading(false);
    }
  };

  const handleExportLogs = async () => {
    try {
      if (!token) {
        showToast({ message: 'Authentication required', status: 'error' });
        return;
      }

      showToast({ message: 'Exporting audit logs to Excel...', status: 'info' });

      const response = await fetch('/api/enterprise/admin/compliance/export?format=xlsx', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`Export failed: ${response.status} ${response.statusText}`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `compliance-logs-${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showToast({ message: 'Compliance logs exported successfully', status: 'success' });
    } catch (error) {
      console.error('Failed to export logs:', error);
      showToast({ message: `Export failed: ${error instanceof Error ? error.message : 'Unknown error'}`, status: 'error' });
    }
  };

  const handleExportCompliance = async () => {
    try {
      if (!token) {
        showToast({ message: 'Authentication required', status: 'error' });
        return;
      }

      showToast({ message: 'Generating comprehensive compliance Excel export...', status: 'info' });

      const response = await fetch('/api/enterprise/admin/compliance/export-all?format=xlsx', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          includeAuditLogs: true,
          includeUserActivity: true,
          includeViolations: true,
          includeReports: true,
          includePolicies: true,
          dateRange: '30d'
        })
      });

      if (!response.ok) {
        throw new Error(`Export failed: ${response.status} ${response.statusText}`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `compliance-complete-export-${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showToast({ message: 'Complete compliance data exported successfully', status: 'success' });
    } catch (error) {
      console.error('Failed to export compliance data:', error);
      showToast({ message: `Export failed: ${error instanceof Error ? error.message : 'Unknown error'}`, status: 'error' });
    }
  };

  const handleViewAuditLog = (log: AuditLog) => {
    setSelectedAuditLog(log);
  };

  const handleViewViolation = (violation: PolicyViolation) => {
    setSelectedViolation(violation);
  };

  const handleViewPolicy = (policy: any) => {
    setSelectedPolicy(policy);
  };

  const getResultIcon = (result: string) => {
    switch (result) {
      case 'success':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'failure':
        return <XCircle className="h-4 w-4 text-red-500" />;
      case 'warning':
        return <AlertTriangle className="h-4 w-4 text-yellow-500" />;
      default:
        return <Clock className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getActionIcon = (actionType: string) => {
    switch (actionType) {
      case 'login':
        return <LogIn className="h-4 w-4 text-green-500" />;
      case 'logout':
        return <LogOut className="h-4 w-4 text-gray-500" />;
      case 'navigation':
        return <MousePointer className="h-4 w-4 text-blue-500" />;
      case 'data_access':
        return <Database className="h-4 w-4 text-purple-500" />;
      case 'data_modification':
        return <Edit className="h-4 w-4 text-orange-500" />;
      case 'settings_change':
        return <Settings className="h-4 w-4 text-red-500" />;
      default:
        return <Activity className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'low': return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200';
      case 'medium': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
      case 'high': return 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200';
      case 'critical': return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
      default: return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open': return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
      case 'investigating': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
      case 'resolved': return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
      case 'dismissed': return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
      default: return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const renderTabContent = () => {
    if (!data) return null;

    switch (activeTab) {
      case 'audit':
        return <AuditLogsTab data={data} onViewLog={handleViewAuditLog} />;
      case 'activity':
        return <UserActivityTab data={data} />;
      case 'violations':
        return <ViolationsTab data={data} onViewViolation={handleViewViolation} />;
      case 'reports':
        return <ReportsTab data={data} />;
      case 'policies':
        return <PoliciesTab data={data} onViewPolicy={handleViewPolicy} />;
      default:
        return null;
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <div className="mb-6">
          <Skeleton className="h-8 w-64 mb-2" />
          <Skeleton className="h-4 w-96" />
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1,2,3,4].map((i) => (
            <Card key={i}>
              <CardContent className="p-6">
                <Skeleton className="h-4 w-20 mb-2" />
                <Skeleton className="h-8 w-16" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6">
        <Alert className="max-w-md mx-auto">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            Failed to load compliance data. Please try again.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20">
      <div className="p-6 space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-6 w-6 text-primary" />
                Compliance & Reports
              </CardTitle>
              <CardDescription>
                Monitor audit logs, user activities, policy violations, and generate comprehensive reports
              </CardDescription>
            </div>
            
            <div className="flex items-center gap-3">
              <Button variant="outline" onClick={handleExportLogs} className="shadow-sm hover:shadow-md transition-all duration-200">
                <Download className="h-4 w-4 mr-2" />
                Export Logs
              </Button>
              <Button onClick={handleExportCompliance} className="shadow-sm hover:shadow-md transition-all duration-200">
                <FileText className="h-4 w-4 mr-2" />
                Export All Compliance Data
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Enhanced Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-green-50/80 to-green-100/40 dark:from-green-900/30 dark:to-green-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-green-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Compliance Score</p>
                <p className="text-3xl font-bold text-green-600 dark:text-green-400">{data.summary.complianceScore}%</p>
                <p className="text-xs text-muted-foreground">Excellent standing</p>
              </div>
              <div className="p-3 bg-green-500/10 dark:bg-green-400/10 rounded-full group-hover:bg-green-500/20 transition-colors duration-200">
                <Shield className="h-6 w-6 text-green-600 dark:text-green-400" />
              </div>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-blue-50/80 to-blue-100/40 dark:from-blue-900/30 dark:to-blue-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Total Audit Logs</p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">{data.summary.totalAuditLogs.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">All-time records</p>
              </div>
              <div className="p-3 bg-blue-500/10 dark:bg-blue-400/10 rounded-full group-hover:bg-blue-500/20 transition-colors duration-200">
                <FileText className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-red-50/80 to-red-100/40 dark:from-red-900/30 dark:to-red-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-red-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Active Violations</p>
                <p className="text-3xl font-bold text-red-600 dark:text-red-400">{data.summary.activeViolations}</p>
                <p className="text-xs text-muted-foreground">Require attention</p>
              </div>
              <div className="p-3 bg-red-500/10 dark:bg-red-400/10 rounded-full group-hover:bg-red-500/20 transition-colors duration-200">
                <AlertTriangle className="h-6 w-6 text-red-600 dark:text-red-400" />
              </div>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-purple-50/80 to-purple-100/40 dark:from-purple-900/30 dark:to-purple-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Active Users</p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">{data.summary.activeUsers}</p>
                <p className="text-xs text-muted-foreground">Currently online</p>
              </div>
              <div className="p-3 bg-purple-500/10 dark:bg-purple-400/10 rounded-full group-hover:bg-purple-500/20 transition-colors duration-200">
                <User className="h-6 w-6 text-purple-600 dark:text-purple-400" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Enhanced Tabs */}
      <Card>
        <CardContent className="p-0">
          <nav className="flex border-b">
            {[
              { id: 'audit', label: 'Audit Logs', icon: FileText }
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <Button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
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
    </div>
  );
}

// Enhanced Audit Logs Tab Component
function AuditLogsTab({ data, onViewLog }: { data: ComplianceData; onViewLog: (log: AuditLog) => void }) {
  const auditLogs = data.auditLogs || [];
  
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 mb-6">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search audit logs..."
            className="w-full rounded-lg border border-input bg-background pl-10 pr-4 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <Button variant="outline">
          <Filter className="h-4 w-4 mr-2" />
          Filter
        </Button>
      </div>

      {/* Table with horizontal scroll */}
      <div className="rounded-lg border border-border">
        <div className="overflow-x-scroll">
          <table className="w-full" style={{ tableLayout: 'fixed', width: '1400px' }}>
            <thead className="bg-muted/50">
              <tr>
                <th className="px-2 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider" style={{ width: '140px' }}>
                  TIME
                </th>
                <th className="px-2 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider" style={{ width: '200px' }}>
                  USER
                </th>
                <th className="px-2 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider" style={{ width: '120px' }}>
                  UNIT
                </th>
                <th className="px-2 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider" style={{ width: '100px' }}>
                  ROLE
                </th>
                <th className="px-2 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider" style={{ width: '200px' }}>
                  ACTION
                </th>
                <th className="px-2 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider" style={{ width: '180px' }}>
                  MODEL
                </th>
                <th className="px-2 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider" style={{ width: '100px' }}>
                  TOKENS
                </th>
                <th className="px-2 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider" style={{ width: '100px' }}>
                  COST
                </th>
                <th className="px-2 py-3 text-center text-xs font-medium text-muted-foreground uppercase tracking-wider" style={{ width: '80px' }}>
                  STATUS
                </th>
              </tr>
            </thead>
            <tbody className="bg-background divide-y divide-border">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-muted/30 transition-colors">
                  <td className="px-2 py-3 text-xs whitespace-nowrap" style={{ width: '140px' }}>
                    {new Date(log.timestamp).toLocaleString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                      hour12: true
                    })}
                  </td>
                  <td className="px-2 py-3 text-xs truncate" style={{ width: '200px' }} title={log.email || log.user}>
                    {log.email || log.user}
                  </td>
                  <td className="px-2 py-3 text-xs truncate" style={{ width: '120px' }} title={log.businessUnit || log.department || '-'}>
                    {log.businessUnit || log.department || '-'}
                  </td>
                  <td className="px-2 py-3 text-xs" style={{ width: '100px' }}>
                    <Badge variant="secondary" className="capitalize text-xs">
                      {log.userRole || 'User'}
                    </Badge>
                  </td>
                  <td className="px-2 py-3 text-xs" style={{ width: '200px' }}>
                    <div className="flex items-center gap-1">
                      {getActionIcon(log.actionType)}
                      <span className="truncate">{log.action}</span>
                    </div>
                  </td>
                  <td className="px-2 py-3 text-xs truncate" style={{ width: '180px' }} title={log.model || log.metadata?.model || '-'}>
                    {log.model || log.metadata?.model ? (
                      <Badge variant="outline" className="font-mono text-xs">
                        {log.model || log.metadata?.model}
                      </Badge>
                    ) : '-'}
                  </td>
                  <td className="px-2 py-3 text-xs text-right whitespace-nowrap" style={{ width: '100px' }}>
                    {log.tokens || log.metadata?.tokens ? (log.tokens || log.metadata?.tokens).toLocaleString() : '-'}
                  </td>
                  <td className="px-2 py-3 text-xs text-right font-mono whitespace-nowrap" style={{ width: '100px' }}>
                    {log.cost !== undefined || log.metadata?.cost !== undefined
                      ? `$${(log.cost || log.metadata?.cost || 0).toFixed(5)}`
                      : '-'}
                  </td>
                  <td className="px-2 py-3 text-center" style={{ width: '80px' }}>
                    {log.result === 'success' ? (
                      <CheckCircle className="h-4 w-4 text-green-500 inline-block" />
                    ) : log.result === 'failure' ? (
                      <XCircle className="h-4 w-4 text-red-500 inline-block" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-yellow-500 inline-block" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {auditLogs.length === 0 && (
        <div className="text-center py-12 text-muted-foreground">
          <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
          <p>No audit logs found</p>
        </div>
      )}
    </div>
  );
}

function getActionIcon(actionType: string) {
  switch (actionType) {
    case 'login':
      return <LogIn className="h-4 w-4 text-green-500" />;
    case 'logout':
      return <LogOut className="h-4 w-4 text-gray-500" />;
    case 'navigation':
      return <MousePointer className="h-4 w-4 text-blue-500" />;
    case 'data_access':
      return <Database className="h-4 w-4 text-purple-500" />;
    case 'data_modification':
      return <Edit className="h-4 w-4 text-orange-500" />;
    case 'settings_change':
      return <Settings className="h-4 w-4 text-red-500" />;
    default:
      return <Activity className="h-4 w-4 text-muted-foreground" />;
  }
}

// User Activity Tab Component
function UserActivityTab({ data }: { data: ComplianceData }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Total Sessions</p>
                <p className="text-2xl font-bold">{data.userActivity.totalSessions}</p>
                <p className="text-xs text-muted-foreground">Today</p>
              </div>
              <Activity className="h-8 w-8 text-blue-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Avg Session Duration</p>
                <p className="text-2xl font-bold">{data.userActivity.averageSessionDuration}m</p>
                <p className="text-xs text-muted-foreground">Per session</p>
              </div>
              <Clock className="h-8 w-8 text-green-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Login Events</p>
                <p className="text-2xl font-bold">{data.summary.loginEvents}</p>
                <p className="text-xs text-muted-foreground">Last 24 hours</p>
              </div>
              <LogIn className="h-8 w-8 text-purple-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Top Active Users</CardTitle>
          <CardDescription>Most active users today</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {(data.userActivity?.topActiveUsers || []).map((user, index) => (
              <div key={user.userId} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center">
                    <span className="text-sm font-medium text-primary">{index + 1}</span>
                  </div>
                  <div>
                    <p className="font-medium">{user.userName}</p>
                    <p className="text-sm text-muted-foreground">@{user.userId}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-medium">{user.sessionsToday} sessions</p>
                  <p className="text-sm text-muted-foreground">{user.totalActions} actions</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Violations Tab Component
function ViolationsTab({ data, onViewViolation }: { data: ComplianceData; onViewViolation: (violation: PolicyViolation) => void }) {
  const violations = data.violations || [];
  
  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'low': return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200';
      case 'medium': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
      case 'high': return 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200';
      case 'critical': return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
      default: return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open': return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
      case 'investigating': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
      case 'resolved': return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
      case 'dismissed': return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
      default: return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
    }
  };

  return (
    <div className="space-y-4">
      {violations.map((violation) => (
        <Card key={violation.id}>
          <CardContent className="p-4">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <h4 className="font-medium">{violation.violation}</h4>
                  <Badge className={getSeverityColor(violation.severity)}>
                    {violation.severity}
                  </Badge>
                  <Badge className={getStatusColor(violation.status)}>
                    {violation.status}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground mb-2">{violation.description}</p>
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span><User className="h-3 w-3 inline mr-1" />{violation.user}</span>
                  <span>{violation.department}</span>
                  <span>{new Date(violation.timestamp).toLocaleString()}</span>
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onViewViolation(violation)}>
                <Eye className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// Reports Tab Component
function ReportsTab({ data }: { data: ComplianceData }) {
  const [selectedType, setSelectedType] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'running':
        return <Clock className="h-4 w-4 text-blue-500 animate-spin" />;
      case 'scheduled':
        return <Calendar className="h-4 w-4 text-yellow-500" />;
      case 'failed':
        return <AlertTriangle className="h-4 w-4 text-red-500" />;
      default:
        return <FileText className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
      case 'running': return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200';
      case 'scheduled': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
      case 'failed': return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
      default: return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'usage': return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200';
      case 'financial': return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
      case 'performance': return 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200';
      case 'compliance': return 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200';
      case 'audit': return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200';
      case 'security': return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
      case 'custom': return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
      default: return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
    }
  };

  const reports = data.reports || [];
  const filteredReports = reports.filter(report => {
    const matchesSearch = report.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         report.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = selectedType === 'all' || report.type === selectedType;
    return matchesSearch && matchesType;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="mb-6">
        <h3 className="text-lg font-medium">Reports & Analytics</h3>
        <p className="text-sm text-muted-foreground">View and download available reports</p>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">{reports.length}</div>
            <p className="text-sm text-muted-foreground">Total Reports</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-green-600">
              {reports.filter(r => r.status === 'completed').length}
            </div>
            <p className="text-sm text-muted-foreground">Completed</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-blue-600">
              {reports.filter(r => r.status === 'running').length}
            </div>
            <p className="text-sm text-muted-foreground">Running</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-yellow-600">
              {reports.filter(r => r.status === 'scheduled').length}
            </div>
            <p className="text-sm text-muted-foreground">Scheduled</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-4">
        <div className="flex-1">
          <input
            type="text"
            placeholder="Search reports..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
        </div>
        <select
          value={selectedType}
          onChange={(e) => setSelectedType(e.target.value)}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          <option value="all">All Types</option>
          <option value="usage">Usage</option>
          <option value="financial">Financial</option>
          <option value="performance">Performance</option>
          <option value="compliance">Compliance</option>
          <option value="audit">Audit</option>
          <option value="security">Security</option>
          <option value="custom">Custom</option>
        </select>
      </div>

      {/* Reports List */}
      <div className="space-y-4">
        {filteredReports.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-center">
              <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <h4 className="font-medium mb-2">No Reports Available</h4>
              <p className="text-sm text-muted-foreground">
                {searchTerm || selectedType !== 'all' 
                  ? 'No reports match your current filters' 
                  : 'No reports are currently available'
                }
              </p>
            </CardContent>
          </Card>
        ) : (
          filteredReports.map((report) => (
            <Card key={report.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      {getStatusIcon(report.status)}
                      <h4 className="font-medium">{report.name}</h4>
                      <Badge variant="outline" className={getStatusColor(report.status)}>
                        {report.status}
                      </Badge>
                      <Badge variant="outline" className={getTypeColor(report.type)}>
                        {report.type}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mb-2">{report.description}</p>
                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      <span>
                        <Calendar className="h-3 w-3 inline mr-1" />
                        Created: {new Date(report.createdDate).toLocaleDateString()}
                      </span>
                      {report.completedDate && (
                        <span>
                          <CheckCircle className="h-3 w-3 inline mr-1" />
                          Completed: {new Date(report.completedDate).toLocaleDateString()}
                        </span>
                      )}
                      {report.fileSize && (
                        <span>Size: {report.fileSize}</span>
                      )}
                      {report.schedule && report.schedule !== 'on-demand' && (
                        <span>Schedule: {report.schedule}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm">
                      <Eye className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

// Policies Tab Component
function PoliciesTab({ data, onViewPolicy }: { data: ComplianceData; onViewPolicy: (policy: any) => void }) {
  const policies = data.policies || [];
  
  return (
    <div className="space-y-4">
      {policies.map((policy) => (
        <Card key={policy.id}>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <h4 className="font-medium">{policy.name}</h4>
                  <Badge variant={policy.status === 'active' ? 'secondary' : 'outline'}>
                    {policy.status}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">Last updated: {new Date(policy.lastUpdated).toLocaleDateString()}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onViewPolicy(policy)}>
                <Eye className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}