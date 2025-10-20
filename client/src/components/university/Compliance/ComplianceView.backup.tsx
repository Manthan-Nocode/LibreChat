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
  action: string;
  actionType: 'login' | 'logout' | 'navigation' | 'data_access' | 'data_modification' | 'settings_change' | 'file_access' | 'api_call';
  resource: string;
  result: 'success' | 'failure' | 'warning';
  ipAddress: string;
  userAgent: string;
  deviceType: 'desktop' | 'mobile' | 'tablet';
  location: string;
  sessionId: string;
  details: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  metadata?: {
    previousPage?: string;
    targetPage?: string;
    changedFields?: string[];
    accessedData?: string[];
    duration?: number;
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
  const [activeTab, setActiveTab] = useState<'audit' | 'violations' | 'reports' | 'policies' | 'activity'>('audit');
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

  const handleExportLogs = async () => {
    try {
      if (!token) {
        showToast({ message: 'Authentication required', status: 'error' });
        return;
      }

      showToast({ message: 'Exporting audit logs to Excel...', status: 'info' });

      // Call real export API endpoint
      const response = await fetch('/api/university/admin/compliance/export?format=xlsx', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`Export failed: ${response.status} ${response.statusText}`);
      }

      // Download the Excel file
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit-logs-${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showToast({ message: 'Audit logs exported to Excel successfully', status: 'success' });
    } catch (error) {
      showToast({ message: `Export failed: ${error instanceof Error ? error.message : 'Unknown error'}`, status: 'error' });
    }
  };

  const handleGenerateReport = async () => {
    try {
      if (!token) {
        showToast({ message: 'Authentication required', status: 'error' });
        return;
      }

      showToast({ message: 'Generating compliance Excel report...', status: 'info' });

      // Call real report generation API
      const response = await fetch('/api/university/admin/compliance/report?format=xlsx', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          reportType: 'summary',
          includeDetails: true,
          startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(), // Last 30 days
          endDate: new Date().toISOString()
        })
      });

      if (!response.ok) {
        throw new Error(`Report generation failed: ${response.status} ${response.statusText}`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `compliance-report-${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showToast({ message: 'Compliance Excel report generated successfully', status: 'success' });
    } catch (error) {
      showToast({ message: `Report generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`, status: 'error' });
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

  useEffect(() => {
    fetchComplianceData();
  }, []);

  const fetchComplianceData = async () => {
    try {
      setLoading(true);
      
      if (!token) {
        throw new Error('Authentication token not found');
      }
      
      const response = await fetch(`/api/university/admin/compliance?_t=${Date.now()}`, {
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
          throw new Error('Unauthorized access. Admin privileges required.');
        } else if (response.status === 403) {
          throw new Error('Forbidden. Insufficient permissions.');
        } else {
          throw new Error(`Server error: ${response.status}`);
        }
      }
      
      const result = await response.json();
      
      if (result.success && result.data) {
        setData(result.data);
      } else {
        throw new Error(result.message || 'Failed to fetch compliance data');
      }
    } catch (error) {
      console.error('Failed to fetch compliance data:', error);
      showToast({
        message: `Failed to load compliance data: ${error instanceof Error ? error.message : 'Unknown error'}`,
        status: 'error'
      });
      
      // No fallback data - use real database data only
    } finally {
      setLoading(false);
    }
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
        return <Clock className="h-4 w-4 text-text-secondary" />;
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'low': return 'text-blue-600 bg-blue-100 dark:bg-blue-900';
      case 'medium': return 'text-yellow-600 bg-yellow-100 dark:bg-yellow-900';
      case 'high': return 'text-orange-600 bg-orange-100 dark:bg-orange-900';
      case 'critical': return 'text-red-600 bg-red-100 dark:bg-red-900';
      default: return 'text-gray-600 bg-gray-100 dark:bg-gray-900';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open': return 'text-red-600 bg-red-100 dark:bg-red-900';
      case 'investigating': return 'text-yellow-600 bg-yellow-100 dark:bg-yellow-900';
      case 'resolved': return 'text-green-600 bg-green-100 dark:bg-green-900';
      case 'dismissed': return 'text-gray-600 bg-gray-100 dark:bg-gray-900';
      default: return 'text-gray-600 bg-gray-100 dark:bg-gray-900';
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
    <div className="p-6 space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-6 w-6 text-primary" />
                Compliance & Security
              </CardTitle>
              <CardDescription>
                Monitor audit logs, user activities, policy violations, and generate compliance reports
              </CardDescription>
            </div>
            
            <div className="flex items-center gap-3">
              <Button variant="outline" onClick={handleExportLogs}>
                <Download className="h-4 w-4 mr-2" />
                Export Logs
              </Button>
              <Button onClick={handleGenerateReport}>
                <FileText className="h-4 w-4 mr-2" />
                Generate Report
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Enhanced Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Compliance Score</p>
                <p className="text-3xl font-bold text-green-600">{data.summary.complianceScore}%</p>
                <p className="text-xs text-muted-foreground">Excellent standing</p>
              </div>
              <div className="p-3 bg-green-100 dark:bg-green-900/20 rounded-lg">
                <Shield className="h-6 w-6 text-green-600 dark:text-green-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Total Audit Logs</p>
                <p className="text-3xl font-bold">{data.summary.totalAuditLogs.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">All-time records</p>
              </div>
              <div className="p-3 bg-blue-100 dark:bg-blue-900/20 rounded-lg">
                <FileText className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Active Violations</p>
                <p className="text-3xl font-bold text-red-600">{data.summary.activeViolations}</p>
                <p className="text-xs text-muted-foreground">Require attention</p>
              </div>
              <div className="p-3 bg-red-100 dark:bg-red-900/20 rounded-lg">
                <AlertTriangle className="h-6 w-6 text-red-600 dark:text-red-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Active Users</p>
                <p className="text-3xl font-bold">{data.summary.activeUsers || 0}</p>
                <p className="text-xs text-muted-foreground">Currently online</p>
              </div>
              <div className="p-3 bg-purple-100 dark:bg-purple-900/20 rounded-lg">
                <User className="h-6 w-6 text-purple-600 dark:text-purple-400" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Enhanced Tabs */}
      <Card>
        <CardContent className="p-0">
          <nav className="flex border-b">
            {[
              { id: 'audit', label: 'Audit Logs', icon: FileText },
              { id: 'activity', label: 'User Activity', icon: Activity },
              { id: 'violations', label: 'Policy Violations', icon: AlertTriangle },
              { id: 'reports', label: 'Reports', icon: BarChart3 },
              { id: 'policies', label: 'Policies', icon: Lock }
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <Button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  variant={activeTab === tab.id ? "default" : "ghost"}
                  className={`flex-1 rounded-none border-b-2 border-transparent data-[state=active]:border-primary ${
                    activeTab === tab.id
                      ? 'border-b-primary bg-primary/5'
                      : 'hover:bg-muted/50'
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

      {/* Search */}
      <div className="mb-6 flex items-center gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" />
          <input
            type="text"
            placeholder="Search..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-lg border border-border-light bg-surface-primary pl-10 pr-4 py-2 text-text-primary placeholder-text-secondary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
        <button 
          onClick={() => showToast({ message: 'Compliance filters coming soon!', status: 'info' })}
          className="flex items-center gap-2 rounded-lg border border-border-light bg-surface-primary px-4 py-2 text-text-primary hover:bg-surface-hover"
        >
          <Filter className="h-4 w-4" />
          Filter
        </button>
      </div>

      {/* Content based on active tab */}
      {activeTab === 'audit' && (
        <div className="bg-surface-primary border border-border-light rounded-lg">
          <div className="p-4 border-b border-border-light">
            <h3 className="text-text-primary font-medium">Recent Audit Logs</h3>
          </div>
          <div className="divide-y divide-border-light">
            {data.auditLogs.map((log) => (
              <div key={log.id} className="p-4 hover:bg-surface-hover">
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3">
                    {getResultIcon(log.result)}
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium text-text-primary">{log.action}</span>
                        <span className="text-text-secondary">•</span>
                        <span className="text-text-secondary">{log.user}</span>
                      </div>
                      <p className="text-sm text-text-secondary mb-2">{log.resource}</p>
                      <p className="text-sm text-text-primary">{log.details}</p>
                      <div className="flex items-center gap-4 mt-2 text-xs text-text-secondary">
                        <span>{formatDate(log.timestamp)}</span>
                        <span>IP: {log.ipAddress}</span>
                      </div>
                    </div>
                  </div>
                  <button 
                    onClick={() => handleViewAuditLog(log)}
                    className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-surface-hover"
                    title="View Audit Log Details"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'violations' && (
        <div className="bg-surface-primary border border-border-light rounded-lg">
          <div className="p-4 border-b border-border-light">
            <h3 className="text-text-primary font-medium">Policy Violations</h3>
          </div>
          <div className="divide-y divide-border-light">
            {data.violations.map((violation) => (
              <div key={violation.id} className="p-4 hover:bg-surface-hover">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <h4 className="font-medium text-text-primary">{violation.violation}</h4>
                      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getSeverityColor(violation.severity)}`}>
                        {violation.severity}
                      </span>
                      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(violation.status)}`}>
                        {violation.status}
                      </span>
                    </div>
                    <p className="text-sm text-text-secondary mb-2">{violation.description}</p>
                    <div className="flex items-center gap-4 text-xs text-text-secondary">
                      <span><User className="h-3 w-3 inline mr-1" />{violation.user}</span>
                      <span>{violation.department}</span>
                      <span>{formatDate(violation.timestamp)}</span>
                    </div>
                  </div>
                  <button 
                    onClick={() => handleViewViolation(violation)}
                    className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-surface-hover"
                    title="View Violation Details"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'policies' && (
        <div className="bg-surface-primary border border-border-light rounded-lg">
          <div className="p-4 border-b border-border-light">
            <h3 className="text-text-primary font-medium">Security Policies</h3>
          </div>
          <div className="divide-y divide-border-light">
            {data.policies.map((policy) => (
              <div key={policy.id} className="p-4 hover:bg-surface-hover">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <h4 className="font-medium text-text-primary">{policy.name}</h4>
                      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                        policy.status === 'active' ? 'text-green-600 bg-green-100 dark:bg-green-900' :
                        policy.status === 'draft' ? 'text-yellow-600 bg-yellow-100 dark:bg-yellow-900' :
                        'text-gray-600 bg-gray-100 dark:bg-gray-900'
                      }`}>
                        {policy.status}
                      </span>
                    </div>
                    <p className="text-xs text-text-secondary">Last updated: {formatDate(policy.lastUpdated)}</p>
                  </div>
                  <button 
                    onClick={() => handleViewPolicy(policy)}
                    className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-surface-hover"
                    title="View Policy Details"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Audit Log Detail Modal */}
      {selectedAuditLog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-surface-primary border border-border-light rounded-lg w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-border-light">
              <div>
                <h3 className="text-lg font-semibold text-text-primary">Audit Log Details</h3>
                <p className="text-sm text-text-secondary">{selectedAuditLog.action} - {selectedAuditLog.user}</p>
              </div>
              <button
                onClick={() => setSelectedAuditLog(null)}
                className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-hover"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <h4 className="font-medium text-text-primary">Basic Information</h4>
                  <div className="space-y-2">
                    <div><span className="text-text-secondary">Timestamp:</span> <span className="text-text-primary">{formatDate(selectedAuditLog.timestamp)}</span></div>
                    <div><span className="text-text-secondary">User:</span> <span className="text-text-primary">{selectedAuditLog.user}</span></div>
                    <div><span className="text-text-secondary">Action:</span> <span className="text-text-primary">{selectedAuditLog.action}</span></div>
                    <div><span className="text-text-secondary">Resource:</span> <span className="text-text-primary">{selectedAuditLog.resource}</span></div>
                    <div><span className="text-text-secondary">Result:</span> <span className={`px-2 py-1 rounded text-xs ${
                      selectedAuditLog.result === 'success' ? 'bg-green-100 text-green-800' :
                      selectedAuditLog.result === 'failure' ? 'bg-red-100 text-red-800' :
                      'bg-yellow-100 text-yellow-800'
                    }`}>{selectedAuditLog.result}</span></div>
                  </div>
                </div>
                <div className="space-y-4">
                  <h4 className="font-medium text-text-primary">Technical Details</h4>
                  <div className="space-y-2">
                    <div><span className="text-text-secondary">IP Address:</span> <span className="text-text-primary">{selectedAuditLog.ipAddress}</span></div>
                    <div><span className="text-text-secondary">User Agent:</span> <span className="text-text-primary text-xs">{selectedAuditLog.userAgent}</span></div>
                  </div>
                </div>
              </div>
              <div className="space-y-4">
                <h4 className="font-medium text-text-primary">Details</h4>
                <div className="bg-surface-hover rounded-lg p-4">
                  <p className="text-text-primary text-sm">{selectedAuditLog.details}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Violation Detail Modal */}
      {selectedViolation && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-surface-primary border border-border-light rounded-lg w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-border-light">
              <div>
                <h3 className="text-lg font-semibold text-text-primary">Policy Violation Details</h3>
                <p className="text-sm text-text-secondary">{selectedViolation.violation} - {selectedViolation.user}</p>
              </div>
              <button
                onClick={() => setSelectedViolation(null)}
                className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-hover"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <h4 className="font-medium text-text-primary">Violation Information</h4>
                  <div className="space-y-2">
                    <div><span className="text-text-secondary">Timestamp:</span> <span className="text-text-primary">{formatDate(selectedViolation.timestamp)}</span></div>
                    <div><span className="text-text-secondary">User:</span> <span className="text-text-primary">{selectedViolation.user}</span></div>
                    <div><span className="text-text-secondary">Department:</span> <span className="text-text-primary">{selectedViolation.department}</span></div>
                    <div><span className="text-text-secondary">Violation Type:</span> <span className="text-text-primary">{selectedViolation.violation}</span></div>
                  </div>
                </div>
                <div className="space-y-4">
                  <h4 className="font-medium text-text-primary">Status & Severity</h4>
                  <div className="space-y-2">
                    <div><span className="text-text-secondary">Severity:</span> <span className={`px-2 py-1 rounded text-xs ${getSeverityColor(selectedViolation.severity)}`}>{selectedViolation.severity}</span></div>
                    <div><span className="text-text-secondary">Status:</span> <span className={`px-2 py-1 rounded text-xs ${getStatusColor(selectedViolation.status)}`}>{selectedViolation.status}</span></div>
                  </div>
                </div>
              </div>
              <div className="space-y-4">
                <h4 className="font-medium text-text-primary">Description</h4>
                <div className="bg-surface-hover rounded-lg p-4">
                  <p className="text-text-primary text-sm">{selectedViolation.description}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Policy Detail Modal */}
      {selectedPolicy && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-surface-primary border border-border-light rounded-lg w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-border-light">
              <div>
                <h3 className="text-lg font-semibold text-text-primary">Security Policy Details</h3>
                <p className="text-sm text-text-secondary">{selectedPolicy.name}</p>
              </div>
              <button
                onClick={() => setSelectedPolicy(null)}
                className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-hover"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <h4 className="font-medium text-text-primary">Policy Information</h4>
                  <div className="space-y-2">
                    <div><span className="text-text-secondary">Name:</span> <span className="text-text-primary">{selectedPolicy.name}</span></div>
                    <div><span className="text-text-secondary">Status:</span> <span className={`px-2 py-1 rounded text-xs ${
                      selectedPolicy.status === 'active' ? 'text-green-600 bg-green-100' :
                      selectedPolicy.status === 'draft' ? 'text-yellow-600 bg-yellow-100' :
                      'text-gray-600 bg-gray-100'
                    }`}>{selectedPolicy.status}</span></div>
                    <div><span className="text-text-secondary">Last Updated:</span> <span className="text-text-primary">{formatDate(selectedPolicy.lastUpdated)}</span></div>
                  </div>
                </div>
              </div>
              <div className="space-y-4">
                <h4 className="font-medium text-text-primary">Policy Content</h4>
                <div className="bg-surface-hover rounded-lg p-4">
                  <p className="text-text-primary text-sm">Policy content and detailed regulations would be displayed here. This would include the full policy text, compliance requirements, and enforcement procedures.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}