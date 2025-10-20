import { useState, useEffect } from 'react';
import { 
  FileText, 
  Download, 
  Calendar, 
  Filter, 
  Plus,
  Eye,
  Trash2,
  Clock,
  CheckCircle,
  AlertCircle
} from 'lucide-react';
import { cn } from '~/utils';
import { useExtensionLabsAPI } from '~/hooks/useUniversityAuth';
import { useToastContext } from '@librechat/client';

interface ReportItem {
  id: string;
  name: string;
  type: 'usage' | 'financial' | 'performance' | 'compliance' | 'custom';
  description: string;
  status: 'completed' | 'running' | 'scheduled' | 'failed';
  createdDate: string;
  completedDate?: string;
  fileSize?: string;
  downloadUrl?: string;
  schedule?: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'on-demand';
  parameters: {
    dateRange: string;
    businessUnits: string[];
    metrics: string[];
  };
}

interface ReportsData {
  reports: ReportItem[];
  templates: {
    id: string;
    name: string;
    description: string;
    type: string;
  }[];
  pagination?: {
    current: number;
    total: number;
    count: number;
    totalRecords: number;
  };
}

export default function ReportsView() {
  const [data, setData] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedType, setSelectedType] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const { apiCall, isReady, authState } = useExtensionLabsAPI();
  const { showToast } = useToastContext();

  useEffect(() => {
    if (isReady) {
      fetchReportsData();
    }
  }, [isReady]);

  const handleDownloadReport = async (reportId: string, reportName: string) => {
    try {
      if (!authState.isAuthenticated || !authState.token) {
        throw new Error('Authentication required');
      }

      showToast({ message: 'Generating Excel report...', status: 'info' });

      const response = await fetch(`/api/enterprise/admin/reports/${reportId}/generate?format=xlsx`, {
        headers: {
          'Authorization': `Bearer ${authState.token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`Download failed: ${response.status} ${response.statusText}`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${reportName.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showToast({ message: 'Excel report downloaded successfully', status: 'success' });
    } catch (error) {
      console.error('Failed to download report:', error);
      showToast({ message: `Download failed: ${error.message}`, status: 'error' });
    }
  };

  const handleBulkExport = async () => {
    try {
      if (!authState.isAuthenticated || !authState.token) {
        throw new Error('Authentication required');
      }

      showToast({ message: 'Generating bulk Excel export...', status: 'info' });

      const response = await fetch('/api/enterprise/admin/reports/bulk-export?format=xlsx', {
        headers: {
          'Authorization': `Bearer ${authState.token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`Bulk export failed: ${response.status} ${response.statusText}`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bulk_reports_export_${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showToast({ message: 'Bulk Excel export completed', status: 'success' });
    } catch (error) {
      console.error('Failed to bulk export:', error);
      showToast({ message: `Bulk export failed: ${error.message}`, status: 'error' });
    }
  };

  const fetchReportsData = async () => {
    try {
      setLoading(true);
      
      if (!authState.isAuthenticated || !authState.token) {
        throw new Error('Authentication token not found');
      }
      
      if (!authState.hasAdminAccess) {
        throw new Error('Insufficient permissions');
      }
      
      // Use the real reports endpoint
      const response = await fetch(`/api/enterprise/admin/reports?type=${selectedType}&search=${searchTerm}&_t=${Date.now()}`, {
        headers: {
          'Authorization': `Bearer ${authState.token}`,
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
          throw new Error('Access denied. Insufficient permissions.');
        } else {
          throw new Error(`Server error: ${response.status} ${response.statusText}`);
        }
      }
      
      const result = await response.json();
      
      if (result.success && result.data) {
        // Use real backend data directly
        setData(result.data);
      } else {
        throw new Error(result.message || 'Failed to fetch reports data');
      }
    } catch (error) {
      console.error('Failed to fetch reports:', error);
      
      // Show error to user instead of fallback data
      setData({
        reports: [],
        templates: [],
        pagination: { current: 1, total: 0, count: 0, totalRecords: 0 }
      });
    } finally {
      setLoading(false);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'running':
        return <Clock className="h-4 w-4 text-blue-500 animate-spin" />;
      case 'scheduled':
        return <Calendar className="h-4 w-4 text-yellow-500" />;
      case 'failed':
        return <AlertCircle className="h-4 w-4 text-red-500" />;
      default:
        return <FileText className="h-4 w-4 text-text-secondary" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'text-green-600 bg-green-100 dark:bg-green-900';
      case 'running': return 'text-blue-600 bg-blue-100 dark:bg-blue-900';
      case 'scheduled': return 'text-yellow-600 bg-yellow-100 dark:bg-yellow-900';
      case 'failed': return 'text-red-600 bg-red-100 dark:bg-red-900';
      default: return 'text-gray-600 bg-gray-100 dark:bg-gray-900';
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'usage': return 'text-blue-600 bg-blue-100 dark:bg-blue-900';
      case 'financial': return 'text-green-600 bg-green-100 dark:bg-green-900';
      case 'performance': return 'text-purple-600 bg-purple-100 dark:bg-purple-900';
      case 'compliance': return 'text-orange-600 bg-orange-100 dark:bg-orange-900';
      case 'custom': return 'text-gray-600 bg-gray-100 dark:bg-gray-900';
      default: return 'text-gray-600 bg-gray-100 dark:bg-gray-900';
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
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
          <FileText className="mx-auto h-12 w-12 text-text-secondary mb-4" />
          <p className="text-text-primary">Failed to load reports data</p>
        </div>
      </div>
    );
  }

  const filteredReports = data.reports.filter(report => {
    const matchesSearch = report.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         report.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = selectedType === 'all' || report.type === selectedType;
    return matchesSearch && matchesType;
  });

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">Reports</h1>
          <p className="text-text-secondary">Generate and manage comprehensive analytics reports</p>
        </div>
        
        <div className="flex items-center gap-3">
          <button
            onClick={handleBulkExport}
            className="flex items-center gap-2 rounded-lg border border-border-light bg-surface-primary px-4 py-2 text-text-primary hover:bg-surface-hover"
          >
            <Download className="h-4 w-4" />
            Bulk Export (Excel)
          </button>
          <button 
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" />
            Create Report
          </button>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="mb-6 grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-surface-primary border border-border-light rounded-lg p-4">
          <div className="text-2xl font-bold text-text-primary">{data.reports.length}</div>
          <p className="text-sm text-text-secondary">Total Reports</p>
        </div>
        <div className="bg-surface-primary border border-border-light rounded-lg p-4">
          <div className="text-2xl font-bold text-green-600">
            {data.reports.filter(r => r.status === 'completed').length}
          </div>
          <p className="text-sm text-text-secondary">Completed</p>
        </div>
        <div className="bg-surface-primary border border-border-light rounded-lg p-4">
          <div className="text-2xl font-bold text-blue-600">
            {data.reports.filter(r => r.status === 'running').length}
          </div>
          <p className="text-sm text-text-secondary">Running</p>
        </div>
        <div className="bg-surface-primary border border-border-light rounded-lg p-4">
          <div className="text-2xl font-bold text-yellow-600">
            {data.reports.filter(r => r.status === 'scheduled').length}
          </div>
          <p className="text-sm text-text-secondary">Scheduled</p>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 items-center gap-4">
          <div className="relative flex-1 max-w-md">
            <input
              type="text"
              placeholder="Search reports..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-lg border border-border-light bg-surface-primary pl-4 pr-4 py-2 text-text-primary placeholder-text-secondary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none"
          >
            <option value="all">All Types</option>
            <option value="usage">Usage</option>
            <option value="financial">Financial</option>
            <option value="performance">Performance</option>
            <option value="compliance">Compliance</option>
            <option value="custom">Custom</option>
          </select>
        </div>
      </div>

      {/* Reports List */}
      <div className="bg-surface-primary border border-border-light rounded-lg">
        <div className="p-4 border-b border-border-light">
          <h3 className="text-text-primary font-medium">Recent Reports</h3>
        </div>
        <div className="divide-y divide-border-light">
          {filteredReports.map((report) => (
            <div key={report.id} className="p-4 hover:bg-surface-hover">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    {getStatusIcon(report.status)}
                    <h4 className="font-medium text-text-primary">{report.name}</h4>
                    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getTypeColor(report.type)}`}>
                      {report.type}
                    </span>
                    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(report.status)}`}>
                      {report.status}
                    </span>
                  </div>
                  <p className="text-text-secondary text-sm mb-3">{report.description}</p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-text-secondary">
                    <div>
                      <span className="font-medium">Date Range:</span> {report.parameters.dateRange}
                    </div>
                    <div>
                      <span className="font-medium">Business Units:</span> {report.parameters.businessUnits.join(', ')}
                    </div>
                    <div>
                      <span className="font-medium">Schedule:</span> {report.schedule}
                    </div>
                  </div>
                  <div className="flex items-center gap-4 mt-2 text-xs text-text-secondary">
                    <span>Created: {formatDate(report.createdDate)}</span>
                    {report.completedDate && (
                      <span>Completed: {formatDate(report.completedDate)}</span>
                    )}
                    {report.fileSize && (
                      <span>Size: {report.fileSize}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 ml-4">
                  {report.status === 'completed' && (
                    <button
                      onClick={() => handleDownloadReport(report.id, report.name)}
                      className="p-2 rounded text-text-secondary hover:text-text-primary hover:bg-surface-hover"
                      title="Download Excel Report"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  )}
                  <button className="p-2 rounded text-text-secondary hover:text-text-primary hover:bg-surface-hover">
                    <Eye className="h-4 w-4" />
                  </button>
                  <button className="p-2 rounded text-text-secondary hover:text-red-600 hover:bg-surface-hover">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Create Report Modal Placeholder */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-surface-primary border border-border-light rounded-lg p-6 w-full max-w-2xl max-h-[80vh] overflow-y-auto">
            <h3 className="text-lg font-medium text-text-primary mb-4">Create New Report</h3>
            
            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-medium text-text-primary mb-2">Report Template</label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {data.templates.map((template) => (
                    <div key={template.id} className="border border-border-light rounded-lg p-3 hover:bg-surface-hover cursor-pointer">
                      <h4 className="font-medium text-text-primary">{template.name}</h4>
                      <p className="text-sm text-text-secondary">{template.description}</p>
                      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium mt-2 ${getTypeColor(template.type)}`}>
                        {template.type}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            
            <div className="flex justify-end gap-2">
              <button 
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-text-secondary hover:text-text-primary"
              >
                Cancel
              </button>
              <button className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90">
                Create Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}