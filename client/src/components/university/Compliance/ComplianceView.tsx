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
  X
} from 'lucide-react';
import { cn } from '~/utils';
import { useAuthContext } from '~/hooks';
import { useToastContext } from '@librechat/client';

interface AuditLog {
  id: string;
  timestamp: string;
  user: string;
  action: string;
  resource: string;
  result: 'success' | 'failure' | 'warning';
  ipAddress: string;
  userAgent: string;
  details: string;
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
  };
  auditLogs: AuditLog[];
  violations: PolicyViolation[];
  policies: {
    id: string;
    name: string;
    status: 'active' | 'draft' | 'deprecated';
    lastUpdated: string;
  }[];
}

export default function ComplianceView() {
  const [data, setData] = useState<ComplianceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'audit' | 'violations' | 'policies'>('audit');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLog | null>(null);
  const [selectedViolation, setSelectedViolation] = useState<PolicyViolation | null>(null);
  const [selectedPolicy, setSelectedPolicy] = useState<any | null>(null);
  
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
      showToast({ message: `Export failed: ${error.message}`, status: 'error' });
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
      showToast({ message: `Report generation failed: ${error.message}`, status: 'error' });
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
        message: `Failed to load compliance data: ${error.message}`,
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
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <Shield className="mx-auto h-12 w-12 text-text-secondary mb-4" />
          <p className="text-text-primary">Failed to load compliance data</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">Compliance & Security</h1>
          <p className="text-text-secondary">Monitor audit logs, policy violations, and compliance status</p>
        </div>
        
        <div className="flex items-center gap-3">
          <button
            onClick={handleExportLogs}
            className="flex items-center gap-2 rounded-lg border border-border-light bg-surface-primary px-4 py-2 text-text-primary hover:bg-surface-hover"
          >
            <Download className="h-4 w-4" />
            Export Logs (Excel)
          </button>
          <button 
            onClick={handleGenerateReport}
            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90"
          >
            <FileText className="h-4 w-4" />
            Generate Report
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="mb-6 grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-surface-primary border border-border-light rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-text-secondary">Compliance Score</h3>
            <Shield className="h-4 w-4 text-text-secondary" />
          </div>
          <div className="text-2xl font-bold text-green-600">{data.summary.complianceScore}%</div>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-text-secondary">Total Audit Logs</h3>
            <FileText className="h-4 w-4 text-text-secondary" />
          </div>
          <div className="text-2xl font-bold text-text-primary">{data.summary.totalAuditLogs.toLocaleString()}</div>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-text-secondary">Active Violations</h3>
            <AlertTriangle className="h-4 w-4 text-text-secondary" />
          </div>
          <div className="text-2xl font-bold text-red-600">{data.summary.activeViolations}</div>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-text-secondary">Last Audit</h3>
            <Calendar className="h-4 w-4 text-text-secondary" />
          </div>
          <div className="text-sm font-medium text-text-primary">{formatDate(data.summary.lastAuditDate)}</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-6">
        <div className="border-b border-border-light">
          <nav className="-mb-px flex space-x-8">
            {[
              { id: 'audit', label: 'Audit Logs', icon: FileText },
              { id: 'violations', label: 'Policy Violations', icon: AlertTriangle },
              { id: 'policies', label: 'Policies', icon: Lock }
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={cn(
                    'flex items-center gap-2 border-b-2 py-2 px-1 text-sm font-medium',
                    activeTab === tab.id
                      ? 'border-primary text-primary'
                      : 'border-transparent text-text-secondary hover:text-text-primary hover:border-border-light'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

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