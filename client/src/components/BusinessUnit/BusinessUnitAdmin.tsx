import React, { useState, useEffect } from 'react';
import { Plus, Edit, Trash2, Users, Building, CheckCircle, XCircle, Clock } from 'lucide-react';
import { useToastContext } from '@librechat/client';
import { useGetAvailableBusinessUnitsQuery, useSelectBusinessUnitMutation } from '~/data-provider/BusinessUnit';
import { cn } from '~/utils';

interface BusinessUnitAdminData {
  id: string;
  name: string;
  isActive: boolean;
  userCount: number;
  createdAt: string;
  updatedAt: string;
}

interface PendingRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  businessUnit: string;
  requestedAt: string;
  status: 'pending';
}

const BusinessUnitAdmin: React.FC = () => {
  const { showToast } = useToastContext();
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitAdminData[]>([]);
  const [pendingRequests, setPendingRequests] = useState<PendingRequest[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newUnitName, setNewUnitName] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Get available business units (this will need to be enhanced for admin view)
  const { data: unitsData, refetch: refetchUnits } = useGetAvailableBusinessUnitsQuery();

  // Load admin data on component mount
  useEffect(() => {
    loadAdminData();
  }, []);

  const loadAdminData = async () => {
    try {
      setIsLoading(true);
      
      // For now, we'll simulate the data structure
      // In production, you'd call an admin-specific API endpoint
      const simulatedUnits: BusinessUnitAdminData[] = [
        {
          id: '1',
          name: 'Operations',
          isActive: true,
          userCount: 15,
          createdAt: '2024-01-01',
          updatedAt: '2024-01-01'
        },
        {
          id: '2', 
          name: 'Engineering',
          isActive: true,
          userCount: 12,
          createdAt: '2024-01-15',
          updatedAt: '2024-01-15'
        },
        {
          id: '3',
          name: 'Marketing',
          isActive: true,
          userCount: 8,
          createdAt: '2024-02-01',
          updatedAt: '2024-02-01'
        }
      ];

      const simulatedPendingRequests: PendingRequest[] = [
        {
          id: '1',
          userId: 'user1',
          userName: 'John Doe',
          userEmail: 'john@extensionlabs.ai',
          businessUnit: 'Research & Development',
          requestedAt: '2024-10-18T10:30:00Z',
          status: 'pending'
        },
        {
          id: '2',
          userId: 'user2',
          userName: 'Jane Smith',
          userEmail: 'jane@extensionlabs.ai',
          businessUnit: 'Product Management',
          requestedAt: '2024-10-18T14:15:00Z',
          status: 'pending'
        }
      ];

      setBusinessUnits(simulatedUnits);
      setPendingRequests(simulatedPendingRequests);
      
    } catch (error) {
      console.error('Failed to load business unit admin data:', error);
      showToast({
        message: 'Failed to load business unit data',
        status: 'error'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddBusinessUnit = async () => {
    if (!newUnitName.trim()) {
      showToast({
        message: 'Please enter a business unit name',
        status: 'error'
      });
      return;
    }

    try {
      setIsSubmitting(true);
      
      // TODO: Replace with actual API call
      const newUnit: BusinessUnitAdminData = {
        id: Date.now().toString(),
        name: newUnitName.trim(),
        isActive: true,
        userCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      setBusinessUnits(prev => [...prev, newUnit]);
      setNewUnitName('');
      setShowAddModal(false);
      
      showToast({
        message: 'Business unit created successfully',
        status: 'success'
      });
      
    } catch (error) {
      console.error('Failed to create business unit:', error);
      showToast({
        message: 'Failed to create business unit',
        status: 'error'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleUnitStatus = async (unitId: string, currentStatus: boolean) => {
    try {
      setBusinessUnits(prev => 
        prev.map(unit => 
          unit.id === unitId 
            ? { ...unit, isActive: !currentStatus, updatedAt: new Date().toISOString() }
            : unit
        )
      );

      showToast({
        message: `Business unit ${!currentStatus ? 'activated' : 'deactivated'} successfully`,
        status: 'success'
      });
      
    } catch (error) {
      console.error('Failed to toggle business unit status:', error);
      showToast({
        message: 'Failed to update business unit status',
        status: 'error'
      });
    }
  };

  const handleApproveRequest = async (requestId: string) => {
    try {
      const request = pendingRequests.find(r => r.id === requestId);
      if (!request) return;

      // TODO: Replace with actual API call to approve the request
      setPendingRequests(prev => prev.filter(r => r.id !== requestId));
      
      showToast({
        message: `Approved ${request.userName}'s request for ${request.businessUnit}`,
        status: 'success'
      });
      
    } catch (error) {
      console.error('Failed to approve request:', error);
      showToast({
        message: 'Failed to approve request',
        status: 'error'
      });
    }
  };

  const handleRejectRequest = async (requestId: string) => {
    try {
      const request = pendingRequests.find(r => r.id === requestId);
      if (!request) return;

      // TODO: Replace with actual API call to reject the request
      setPendingRequests(prev => prev.filter(r => r.id !== requestId));
      
      showToast({
        message: `Rejected ${request.userName}'s request for ${request.businessUnit}`,
        status: 'info'
      });
      
    } catch (error) {
      console.error('Failed to reject request:', error);
      showToast({
        message: 'Failed to reject request',
        status: 'error'
      });
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium text-text-primary">Business Unit Management</h2>
        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          <Plus className="h-4 w-4" />
          Add Business Unit
        </button>
      </div>

      {/* Pending Requests Section */}
      {pendingRequests.length > 0 && (
        <div className="rounded-lg border border-border-light bg-surface-primary p-4">
          <h3 className="text-md font-medium text-text-primary mb-4 flex items-center gap-2">
            <Clock className="h-4 w-4" />
            Pending Approval Requests ({pendingRequests.length})
          </h3>
          
          <div className="space-y-3">
            {pendingRequests.map((request) => (
              <div 
                key={request.id}
                className="flex items-center justify-between p-3 bg-surface-hover rounded-lg"
              >
                <div className="flex-1">
                  <p className="font-medium text-text-primary">{request.userName}</p>
                  <p className="text-sm text-text-secondary">{request.userEmail}</p>
                  <p className="text-sm text-text-secondary">
                    Requested: <span className="font-medium">{request.businessUnit}</span>
                  </p>
                  <p className="text-xs text-text-secondary">
                    {new Date(request.requestedAt).toLocaleString()}
                  </p>
                </div>
                
                <div className="flex gap-2">
                  <button
                    onClick={() => handleApproveRequest(request.id)}
                    className="flex items-center gap-1 px-3 py-1 bg-green-100 text-green-700 rounded-md hover:bg-green-200 text-sm"
                  >
                    <CheckCircle className="h-3 w-3" />
                    Approve
                  </button>
                  <button
                    onClick={() => handleRejectRequest(request.id)}
                    className="flex items-center gap-1 px-3 py-1 bg-red-100 text-red-700 rounded-md hover:bg-red-200 text-sm"
                  >
                    <XCircle className="h-3 w-3" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Business Units Table */}
      <div className="rounded-lg border border-border-light bg-surface-primary">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-border-light">
              <tr>
                <th className="text-left p-4 font-medium text-text-primary">Business Unit</th>
                <th className="text-left p-4 font-medium text-text-primary">Users</th>
                <th className="text-left p-4 font-medium text-text-primary">Status</th>
                <th className="text-left p-4 font-medium text-text-primary">Created</th>
                <th className="text-center p-4 font-medium text-text-primary">Actions</th>
              </tr>
            </thead>
            <tbody>
              {businessUnits.map((unit) => (
                <tr key={unit.id} className="border-b border-border-light">
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <Building className="h-4 w-4 text-text-secondary" />
                      <span className="font-medium text-text-primary">{unit.name}</span>
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-1 text-text-secondary">
                      <Users className="h-4 w-4" />
                      <span>{unit.userCount}</span>
                    </div>
                  </td>
                  <td className="p-4">
                    <span 
                      className={cn(
                        'inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium',
                        unit.isActive 
                          ? 'bg-green-100 text-green-700' 
                          : 'bg-red-100 text-red-700'
                      )}
                    >
                      {unit.isActive ? (
                        <>
                          <CheckCircle className="h-3 w-3" />
                          Active
                        </>
                      ) : (
                        <>
                          <XCircle className="h-3 w-3" />
                          Inactive
                        </>
                      )}
                    </span>
                  </td>
                  <td className="p-4 text-text-secondary text-sm">
                    {new Date(unit.createdAt).toLocaleDateString()}
                  </td>
                  <td className="p-4">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        onClick={() => handleToggleUnitStatus(unit.id, unit.isActive)}
                        className={cn(
                          'px-3 py-1 rounded-md text-xs font-medium',
                          unit.isActive
                            ? 'bg-red-100 text-red-700 hover:bg-red-200'
                            : 'bg-green-100 text-green-700 hover:bg-green-200'
                        )}
                      >
                        {unit.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Business Unit Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-surface-primary rounded-lg p-6 w-full max-w-md mx-4">
            <h3 className="text-lg font-medium text-text-primary mb-4">Add New Business Unit</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-text-primary mb-2">
                  Business Unit Name
                </label>
                <input
                  type="text"
                  value={newUnitName}
                  onChange={(e) => setNewUnitName(e.target.value)}
                  placeholder="e.g., Research & Development"
                  className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none"
                  maxLength={50}
                />
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  onClick={() => {
                    setShowAddModal(false);
                    setNewUnitName('');
                  }}
                  disabled={isSubmitting}
                  className="flex-1 px-4 py-2 text-sm font-medium text-text-secondary border border-border-light rounded-lg hover:bg-surface-hover"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddBusinessUnit}
                  disabled={isSubmitting || !newUnitName.trim()}
                  className="flex-1 px-4 py-2 text-sm font-medium text-primary-foreground bg-primary rounded-lg hover:bg-primary/90 disabled:opacity-50"
                >
                  {isSubmitting ? 'Creating...' : 'Create'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BusinessUnitAdmin;