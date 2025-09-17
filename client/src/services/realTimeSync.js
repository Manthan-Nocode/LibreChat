import { io } from 'socket.io-client';
import store from '~/store';

/**
 * Frontend real-time synchronization system for deep admin-user integration
 * Ensures admin changes instantly affect user experience without requiring page refresh
 */

class FrontendRealTimeSync {
  constructor() {
    this.socket = null;
    this.isConnected = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.userState = null;
    this.listeners = new Map(); // For React component listeners
    
    // Don't auto-initialize - let React components control this
  }

  // Add listener for React components
  addListener(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);
  }

  // Remove listener
  removeListener(event, callback) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).delete(callback);
    }
  }

  // Emit to React component listeners
  emit(event, data) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).forEach(callback => callback(data));
    }
  }

  initializeConnection() {
    // Get token from multiple sources with fallback
    let token = null;

    // Try localStorage first (for backward compatibility)
    token = localStorage.getItem('token');

    // If not in localStorage, try to get from Recoil store
    if (!token) {
      try {
        const storeState = store.getState?.();
        if (storeState?.user && storeState?.token) {
          token = storeState.token;
        }
      } catch (error) {
        console.warn('Failed to get token from store:', error);
      }
    }

    // Try to get from user object in localStorage (alternative storage)
    if (!token) {
      try {
        const userStr = localStorage.getItem('user');
        if (userStr) {
          const user = JSON.parse(userStr);
          if (user.token) {
            token = user.token;
          }
        }
      } catch (error) {
        console.warn('Failed to get token from user object:', error);
      }
    }

    if (!token) {
      console.log('🔄 No token found, skipping real-time sync initialization');
      return false;
    }

    try {
      this.socket = io(import.meta.env.VITE_API_URL || 'http://localhost:3080', {
        auth: { token },
        transports: ['websocket', 'polling'],
        upgrade: true,
        rememberUpgrade: true
      });

      this.setupEventHandlers();
      console.log('🔄 Real-time sync initialized');
      return true;
    } catch (error) {
      console.error('❌ Failed to initialize real-time sync:', error);
      return false;
    }
  }

  setupEventHandlers() {
    if (!this.socket) return;

    // Connection events
    this.socket.on('connect', () => {
      this.isConnected = true;
      this.reconnectAttempts = 0;
      console.log('✅ Real-time sync connected');
      
      // Register user for targeted updates
      this.registerUser();
      
      // Emit connection event to listeners
      this.emit('connected', { isConnected: true });
    });

    this.socket.on('disconnect', () => {
      this.isConnected = false;
      console.log('❌ Real-time sync disconnected');
      
      // Attempt reconnection
      this.attemptReconnection();
    });

    // Real-time admin updates that instantly affect user experience
    this.socket.on('budget-updated', (data) => this.handleBudgetUpdate(data));
    this.socket.on('quota-updated', (data) => this.handleQuotaUpdate(data));
    this.socket.on('permissions-updated', (data) => this.handlePermissionsUpdate(data));
    this.socket.on('department-updated', (data) => this.handleDepartmentUpdate(data));
    this.socket.on('system-announcement', (data) => this.handleSystemAnnouncement(data));
    this.socket.on('force-refresh', (data) => this.handleForceRefresh(data));

    // Compliance and activity tracking
    this.socket.on('compliance-alert', (data) => this.handleComplianceAlert(data));
    this.socket.on('activity-logged', (data) => this.handleActivityLogged(data));

    // Error handling
    this.socket.on('error', (error) => {
      console.error('❌ Real-time sync error:', error);
      this.emit('error', { error });
    });
  }

  // Register user with server for targeted updates
  registerUser() {
    try {
      const user = this.getCurrentUser();
      if (user && this.socket) {
        this.socket.emit('register-user', {
          userId: user.id || user._id,
          userRole: user.role,
          departmentId: user.departmentId,
          isAdmin: ['ADMIN', 'SUPER_ADMIN', 'UNIVERSITY_ADMIN'].includes(user.role)
        });
        
        this.userState = user;
        console.log(`👤 User registered for real-time updates: ${user.email}`);
      }
    } catch (error) {
      console.error('❌ Failed to register user:', error);
    }
  }

  // Handle budget updates that instantly affect user's available credits
  handleBudgetUpdate(data) {
    console.log('💰 Budget update received:', data);
    
    try {
      // Update user's budget state immediately
      if (data.userId === this.getCurrentUser()?.id) {
        // Emit to React component listeners instead of direct state update
        this.emit('budget-updated', {
          budget: {
            available: data.newBudget.available,
            used: data.newBudget.used,
            limit: data.newBudget.limit
          }
        });

        // Emit notification event for React components to handle
        this.emit('notification', {
          message: `Budget updated: $${data.newBudget.available} remaining`,
          type: 'success',
          icon: '💰'
        });

        // If budget is low, emit warning
        if (data.newBudget.available < 5) {
          this.emit('budget-warning', { 
            available: data.newBudget.available 
          });
          this.emit('notification', {
            message: '⚠️ Low budget warning: Consider reducing API usage',
            type: 'warning'
          });
        }

        // Update UI components that show budget
        this.triggerBudgetUIUpdate(data.newBudget);
      }
    } catch (error) {
      console.error('❌ Failed to handle budget update:', error);
    }
  }

  // Handle quota updates that instantly affect user's access limits
  handleQuotaUpdate(data) {
    console.log('📊 Quota update received:', data);
    
    try {
      if (data.userId === this.getCurrentUser()?.id) {
        // Emit to React component listeners instead of direct state update
        this.emit('quota-updated', {
          quota: {
            [data.quotaType]: data.newQuota
          }
        });

        // Emit notification event for React components to handle
        this.emit('notification', {
          message: `${data.quotaType} quota updated: ${data.newQuota}`,
          type: 'info',
          icon: '📊'
        });

        // Update UI components
        this.triggerQuotaUIUpdate(data);
      }
    } catch (error) {
      console.error('❌ Failed to handle quota update:', error);
    }
  }

  // Handle permission changes that instantly affect user's capabilities
  handlePermissionsUpdate(data) {
    console.log('🔐 Permissions update received:', data);
    
    try {
      if (data.userId === this.getCurrentUser()?.id) {
        // Emit to React component listeners instead of direct state update
        this.emit('permissions-updated', {
          role: data.newRole,
          permissions: data.newPermissions
        });

        // Emit notification event for React components to handle
        this.emit('notification', {
          message: `Role updated to: ${data.newRole}`,
          type: 'success',
          icon: '🔐'
        });

        // Update user role in our tracking
        const userConnection = this.userState;
        if (userConnection) {
          userConnection.role = data.newRole;
        }

        // If UI refresh is required, emit event
        if (data.requiresUIRefresh) {
          this.emit('ui-refresh-required', {
            reason: 'Permission changes require interface update'
          });
          setTimeout(() => {
            this.refreshUserInterface();
          }, 2000);
        }
      }
    } catch (error) {
      console.error('❌ Failed to handle permissions update:', error);
    }
  }

  // Handle department updates
  handleDepartmentUpdate(data) {
    console.log('🏢 Department update received:', data);
    this.emit('department-updated', data);
    this.emit('notification', {
      message: 'Department settings updated',
      type: 'info',
      icon: '🏢'
    });
  }

  // Handle system announcements
  handleSystemAnnouncement(data) {
    console.log('📢 System announcement:', data);
    this.emit('system-announcement', data);
    this.emit('notification', {
      message: data.announcement,
      type: 'success',
      icon: '📢'
    });
  }

  // Handle force refresh requests
  handleForceRefresh(data) {
    console.log('🔄 Force refresh requested:', data);
    this.emit('force-refresh', data);
    this.emit('notification', {
      message: `Updating application: ${data.reason}`,
      type: 'loading',
      icon: '🔄'
    });
    setTimeout(() => {
      window.location.reload();
    }, 3000);
  }

  // Handle compliance alerts
  handleComplianceAlert(data) {
    console.log('⚠️ Compliance alert:', data);
    this.emit('compliance-alert', data);
    if (data.activity) {
      this.emit('notification', {
        message: `Compliance Alert: ${data.activity.activityType}`,
        type: 'error',
        icon: '⚠️'
      });
    }
  }

  // Handle activity logging
  handleActivityLogged(data) {
    console.log('📝 Activity logged:', data);
    this.emit('activity-logged', data);
  }

  // Get current user from store or localStorage
  getCurrentUser() {
    try {
      // Try to get from Recoil store first
      const storeState = store.getState?.();
      if (storeState?.user) {
        return storeState.user;
      }

      // Fallback to localStorage
      const userStr = localStorage.getItem('user');
      if (userStr) {
        return JSON.parse(userStr);
      }

      // Try to get from other localStorage keys
      const userKeys = ['currentUser', 'authUser', 'userData'];
      for (const key of userKeys) {
        const userData = localStorage.getItem(key);
        if (userData) {
          try {
            return JSON.parse(userData);
          } catch (e) {
            continue;
          }
        }
      }

      return null;
    } catch (error) {
      console.error('❌ Failed to get current user:', error);
      return null;
    }
  }

  // Track user activity for compliance
  trackActivity(activityType, activityData) {
    try {
      if (this.socket) {
        this.socket.emit('user-activity', {
          activityType,
          activityData,
          userId: this.getCurrentUser()?.id,
          timestamp: Date.now()
        });
      }
    } catch (error) {
      console.error('❌ Failed to track activity:', error);
    }
  }

  // UI update methods (placeholders)
  triggerBudgetUIUpdate(budgetData) {
    // This can be expanded to update specific UI components
    this.emit('ui-budget-update', budgetData);
  }

  triggerQuotaUIUpdate(quotaData) {
    // This can be expanded to update specific UI components
    this.emit('ui-quota-update', quotaData);
  }

  // Refresh user interface with new permissions
  refreshUserInterface() {
    this.emit('notification', {
      message: 'Interface updated with new permissions',
      type: 'info'
    });
    
    // Force refresh navigation and other permission-dependent components
    setTimeout(() => {
      window.location.reload();
    }, 1000);
  }

  // Reconnection logic
  attemptReconnection() {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      const delay = Math.pow(2, this.reconnectAttempts) * 1000; // Exponential backoff
      
      console.log(`🔄 Attempting to reconnect (${this.reconnectAttempts}/${this.maxReconnectAttempts}) in ${delay}ms`);
      
      setTimeout(() => {
        if (!this.isConnected) {
          this.initializeConnection();
        }
      }, delay);
    } else {
      console.error('❌ Max reconnection attempts reached');
      this.emit('notification', {
        message: 'Lost connection to real-time updates. Please refresh the page.',
        type: 'error'
      });
      this.emit('max-reconnections-reached', {
        attempts: this.reconnectAttempts
      });
    }
  }

  // Clean up connection
  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.isConnected = false;
      console.log('🔄 Real-time sync disconnected');
    }
  }

  // Get connection status
  isConnectionActive() {
    return this.isConnected && this.socket?.connected;
  }
}

// Create singleton instance
const frontendRealTimeSync = new FrontendRealTimeSync();

// Helper function to sync token from auth context to localStorage
export const syncAuthToLocalStorage = () => {
  try {
    const storeState = store.getState?.();
    if (storeState?.token) {
      localStorage.setItem('token', storeState.token);
      console.log('🔄 Token synced to localStorage for real-time sync');
    }
  } catch (error) {
    console.warn('Failed to sync token to localStorage:', error);
  }
};

// Initialize token sync on module load
if (typeof window !== 'undefined') {
  // Try to sync immediately
  syncAuthToLocalStorage();

  // Set up periodic sync for dynamic auth changes
  setInterval(syncAuthToLocalStorage, 5000);

  // Listen for storage events (for cross-tab sync)
  window.addEventListener('storage', (event) => {
    if (event.key === 'user' || event.key === 'token') {
      syncAuthToLocalStorage();
    }
  });
}

export default frontendRealTimeSync;