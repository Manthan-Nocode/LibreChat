import React, { useState, useEffect } from 'react';
import { cn } from '~/utils';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { format } from 'date-fns';
import {
  FileText,
  Download,
  Plus,
  Calendar as CalendarIcon,
  MoreHorizontal,
  Play,
  Pause,
  Trash2
} from 'lucide-react';
import { useUniversityData } from '~/hooks/useUniversityData';

const reportFormSchema = z.object({
  name: z.string().min(1, 'Report name is required'),
  type: z.enum(['usage', 'cost', 'compliance', 'performance', 'audit']),
  dateRange: z.object({
    start: z.date(),
    end: z.date()
  }),
  schedule: z.object({
    frequency: z.enum(['once', 'daily', 'weekly', 'monthly']),
    enabled: z.boolean().default(false)
  }),
  format: z.enum(['json', 'csv', 'xlsx']).default('xlsx'),
  filters: z.object({
    businessUnits: z.array(z.string()).optional(),
    models: z.array(z.string()).optional(),
    users: z.array(z.string()).optional()
  }).optional()
});

type ReportFormData = z.infer<typeof reportFormSchema>;

export default function ReportsViewReal() {
  const {
    data,
    loading,
    errors,
    fetchReports,
    createReport,
    generateReport
  } = useUniversityData();

  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [generatingReportId, setGeneratingReportId] = useState<string | null>(null);

  const form = useForm<ReportFormData>({
    resolver: zodResolver(reportFormSchema),
    defaultValues: {
      name: '',
      type: 'usage',
      dateRange: {
        start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // 30 days ago
        end: new Date()
      },
      schedule: {
        frequency: 'once',
        enabled: false
      },
      format: 'xlsx'
    }
  });

  // Load reports on component mount
  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const handleCreateReport = async (formData: ReportFormData) => {
    try {
      await createReport({
        name: formData.name,
        type: formData.type,
        parameters: {
          dateRange: formData.dateRange,
          filters: formData.filters || {}
        },
        schedule: formData.schedule,
        output: {
          format: formData.format,
          destination: 'download'
        }
      });

      setIsCreateDialogOpen(false);
      form.reset();
    } catch (error) {
      console.error('Failed to create report:', error);
    }
  };

  const handleGenerateReport = async (reportId: string, format: string = 'json') => {
    setGeneratingReportId(reportId);

    try {
      const reportData = await generateReport(reportId, format);

      if (format === 'json') {
        // For JSON, open in new window or download
        const blob = new Blob([JSON.stringify(reportData, null, 2)],
          { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `report-${reportId}.json`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        // For CSV/Excel, browser should handle download automatically
        const url = URL.createObjectURL(reportData);
        const a = document.createElement('a');
        a.href = url;
        a.download = `report-${reportId}.${format}`;
        a.click();
        URL.revokeObjectURL(url);
      }

    } catch (error) {
      console.error('Failed to generate report:', error);
    } finally {
      setGeneratingReportId(null);
    }
  };

  const getStatusBadge = (report: any) => {
    if (report.schedule.frequency === 'once' && report.lastRun) {
      return <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-green-100 text-green-800">Completed</span>;
    } else if (report.schedule.enabled) {
      return <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">Scheduled</span>;
    } else {
      return <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-800">Draft</span>;
    }
  };

  const getTypeBadge = (type: string) => {
    const colors = {
      usage: 'bg-blue-100 text-blue-800',
      cost: 'bg-green-100 text-green-800',
      compliance: 'bg-purple-100 text-purple-800',
      performance: 'bg-orange-100 text-orange-800',
      audit: 'bg-red-100 text-red-800'
    };

    const colorClass = colors[type as keyof typeof colors] || 'bg-gray-100 text-gray-800';

    return (
      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${colorClass}`}>
        {type.charAt(0).toUpperCase() + type.slice(1)}
      </span>
    );
  };

  if (loading.reports) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p>Loading reports...</p>
        </div>
      </div>
    );
  }

  if (errors.reports) {
    return (
      <div className="text-center py-8">
        <p className="text-red-600 mb-4">Error loading reports: {errors.reports}</p>
        <button
          onClick={fetchReports}
          className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
        >
          Try Again
        </button>
      </div>
    );
  }

  const reports = data.reports || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Reports</h1>
          <p className="text-muted-foreground">
            Generate and manage comprehensive reports on university AI usage
          </p>
        </div>

        <button
          onClick={() => setIsCreateDialogOpen(true)}
          className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
        >
          <Plus className="mr-2 h-4 w-4" />
          Create Report
        </button>

        {isCreateDialogOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
              <div className="p-6 border-b">
                <h2 className="text-xl font-semibold">Create New Report</h2>
              </div>
              <div className="p-6">

            <form onSubmit={form.handleSubmit(handleCreateReport)} className="space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Report Name</label>
                    <input
                      {...form.register('name')}
                      placeholder="Enter report name"
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    {form.formState.errors.name && (
                      <p className="text-red-500 text-sm mt-1">{form.formState.errors.name.message}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">Report Type</label>
                    <select
                      {...form.register('type')}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="usage">Usage Summary</option>
                      <option value="cost">Cost Analysis</option>
                      <option value="compliance">Compliance Audit</option>
                      <option value="performance">Performance Metrics</option>
                      <option value="audit">User Activity</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Start Date</label>
                    <input
                      type="date"
                      {...form.register('dateRange.start', { valueAsDate: true })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">End Date</label>
                    <input
                      type="date"
                      {...form.register('dateRange.end', { valueAsDate: true })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Schedule</label>
                    <select
                      {...form.register('schedule.frequency')}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="once">Once</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">Format</label>
                    <select
                      {...form.register('format')}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="json">JSON</option>
                      <option value="csv">CSV</option>
                      <option value="xlsx">Excel</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end space-x-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateDialogOpen(false)}
                    className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                  >
                    Create Report
                  </button>
                </div>
              </form>
              </div>
              <div className="p-6 border-t flex justify-end">
                <button
                  onClick={() => setIsCreateDialogOpen(false)}
                  className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Reports Table */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b">
          <h3 className="text-lg font-semibold">Generated Reports</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Schedule</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Last Run</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {reports.map((report) => (
                <tr key={report._id}>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div>
                      <div className="font-medium text-gray-900">{report.name}</div>
                      <div className="text-sm text-gray-500">
                        {report.parameters.dateRange.start} to {report.parameters.dateRange.end}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">{getTypeBadge(report.type)}</td>
                  <td className="px-6 py-4 whitespace-nowrap">{getStatusBadge(report)}</td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-800">
                      {report.schedule.frequency}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {report.lastRun ? (
                      <div className="text-sm">
                        <div className="text-gray-900">{new Date(report.lastRun.timestamp).toLocaleDateString()}</div>
                        <div className="text-gray-500">
                          {report.lastRun.duration}ms
                        </div>
                      </div>
                    ) : (
                      <span className="text-gray-500">Never</span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex space-x-2">
                      <button
                        onClick={() => handleGenerateReport(report._id, 'xlsx')}
                        disabled={generatingReportId === report._id}
                        className="p-2 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50"
                        title="Download Excel Report"
                      >
                        {generatingReportId === report._id ? (
                          <div className="animate-spin h-4 w-4 border-2 border-blue-600 border-t-transparent rounded-full" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        onClick={() => handleGenerateReport(report._id, 'csv')}
                        disabled={generatingReportId === report._id}
                        className="px-3 py-1 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 text-sm"
                      >
                        CSV
                      </button>
                      <button
                        onClick={() => handleGenerateReport(report._id, 'json')}
                        disabled={generatingReportId === report._id}
                        className="px-3 py-1 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 text-sm"
                      >
                        JSON
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {reports.length === 0 && (
            <div className="text-center py-12">
              <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-500 mb-4">No reports generated yet</p>
              <button
                onClick={() => setIsCreateDialogOpen(true)}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                Create Your First Report
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}