import { useState, useEffect, useCallback } from 'react';
import { useSetRecoilState, useRecoilValue } from 'recoil';
import { useToastContext } from '@librechat/client';
import frontendRealTimeSync, { syncAuthToLocalStorage } from '../services/realTimeSync';
import store from '~/store';

/**
 * Deep integration hook for admin-user real-time synchronization
 * Ensures granular admin changes take immediate effect on user experience
 */

export const useRealTimeAdminSync = () => {
  const [isConnected, setIsConnected] = useState(false);
  const [realTimeStats, setRealTimeStats] = useState({
    budgetUpdates: 0,
    quotaChanges: 0,
    permissionUpdates: 0,
    complianceAlerts: 0
  });

  const setUser = useSetRecoilState(store.user);
  const user = useRecoilValue(store.user);
  const { showToast } = useToastContext();

  // Handle budget updates from service
  const handleBudgetUpdate = useCallback((data) => {
    setUser(prevUser => ({
      ...prevUser,
      budget: {
        ...prevUser.budget,
        ...data.budget
      }
    }));
    setRealTimeStats(prev => ({ ...prev, budgetUpdates: prev.budgetUpdates + 1 }));
  }, [setUser]);

  // Handle quota updates from service
  const handleQuotaUpdate = useCallback((data) => {
    setUser(prevUser => ({
      ...prevUser,
      quota: {
        ...prevUser.quota,
        ...data.quota
      }
    }));
    setRealTimeStats(prev => ({ ...prev, quotaChanges: prev.quotaChanges + 1 }));
  }, [setUser]);

  // Handle permission updates from service
  const handlePermissionsUpdate = useCallback((data) => {
    setUser(prevUser => ({
      ...prevUser,
      role: data.role,
      permissions: data.permissions
    }));
    setRealTimeStats(prev => ({ ...prev, permissionUpdates: prev.permissionUpdates + 1 }));
  }, [setUser]);

  // Initialize real-time connection
  useEffect(() => {
    const initializeRealTimeSync = async () => {
      try {
        // Sync token from auth context to localStorage first
        syncAuthToLocalStorage();

        // Check if already connected
        if (frontendRealTimeSync.isConnectionActive()) {
          setIsConnected(true);
          return;
        }

        // Initialize connection
        const connectionResult = frontendRealTimeSync.initializeConnection();
        if (connectionResult !== false) {
          // Set up event listeners
          frontendRealTimeSync.addListener('budget-updated', handleBudgetUpdate);
          frontendRealTimeSync.addListener('quota-updated', handleQuotaUpdate);
          frontendRealTimeSync.addListener('permissions-updated', handlePermissionsUpdate);
        }

        // Set up connection status monitoring and token sync
        const checkConnection = setInterval(() => {
          setIsConnected(frontendRealTimeSync.isConnectionActive());
          // Periodically sync token
          syncAuthToLocalStorage();
        }, 5000);

        return () => {
          clearInterval(checkConnection);
          // Clean up listeners
          frontendRealTimeSync.removeListener('budget-updated', handleBudgetUpdate);
          frontendRealTimeSync.removeListener('quota-updated', handleQuotaUpdate);
          frontendRealTimeSync.removeListener('permissions-updated', handlePermissionsUpdate);
        };
      } catch (error) {
        console.error('❌ Failed to initialize real-time sync:', error);
      }
    };

    initializeRealTimeSync();
  }, [handleBudgetUpdate, handleQuotaUpdate, handlePermissionsUpdate]);

  // Track user activity automatically
  const trackUserActivity = useCallback((activityType, data = {}) => {
    try {
      if (frontendRealTimeSync.trackActivity) {
        frontendRealTimeSync.trackActivity(activityType, {
          ...data,
          userId: user?.id || user?._id,
          timestamp: Date.now()
        });
      }

      // Update local stats
      setRealTimeStats(prev => ({
        ...prev,
        totalActivities: (prev.totalActivities || 0) + 1
      }));
    } catch (error) {
      console.error('❌ Failed to track activity:', error);
    }
  }, [user]);

  // Admin controls for direct real-time operations
  const adminControls = {
    broadcastBudgetUpdate: (departmentId, budgetData) => {
      if (frontendRealTimeSync.socket) {
        frontendRealTimeSync.socket.emit('admin-budget-update', {
          departmentId,
          ...budgetData,
          adminId: user?.id
        });
      }
    },
    
    broadcastQuotaChange: (userId, quotaData) => {
      if (frontendRealTimeSync.socket) {
        frontendRealTimeSync.socket.emit('admin-quota-change', {
          userId,
          ...quotaData,
          adminId: user?.id
        });
      }
    },
    
    broadcastPermissionChange: (userId, permissionData) => {
      if (frontendRealTimeSync.socket) {
        frontendRealTimeSync.socket.emit('admin-permission-change', {
          userId,
          ...permissionData,
          adminId: user?.id
        });
      }
    }
  };

  return {
    isConnected,
    realTimeStats,
    trackUserActivity,
    adminControls,
    reconnect: () => frontendRealTimeSync.initializeConnection(),
    disconnect: () => frontendRealTimeSync.disconnect()
  };
};