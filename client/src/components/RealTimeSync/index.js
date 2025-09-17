import React, { useEffect } from 'react';
import { useRealTimeAdminSync } from '../hooks/useRealTimeAdminSync';

/**
 * Higher-Order Component for deep admin-user integration
 * Automatically tracks user activities and responds to admin changes in real-time
 */

export const withRealTimeSync = (WrappedComponent, options = {}) => {
  const {
    trackActivities = true,
    respondToAdminChanges = true,
    activityType = 'COMPONENT_USAGE'
  } = options;

  return function RealTimeSyncWrapper(props) {
    const {
      isConnected,
      realTimeStats,
      adminControls,
      userActivities,
      trackUserActivity
    } = useRealTimeAdminSync();

    // Track component mount/unmount
    useEffect(() => {
      if (trackActivities) {
        trackUserActivity('COMPONENT_MOUNT', {
          component: WrappedComponent.name || 'Anonymous',
          activityType
        });

        return () => {
          trackUserActivity('COMPONENT_UNMOUNT', {
            component: WrappedComponent.name || 'Anonymous',
            activityType
          });
        };
      }
    }, [trackUserActivity]);

    // Enhanced props with real-time capabilities
    const enhancedProps = {
      ...props,
      // Real-time sync data
      realTimeSync: {
        isConnected,
        stats: realTimeStats
      },
      // Admin controls (if user is admin)
      adminControls,
      // User activity tracking functions
      trackActivity: userActivities,
      // Manual activity tracking
      trackUserActivity
    };

    return <WrappedComponent {...enhancedProps} />;
  };
};

/**
 * React Hook for components to access real-time sync without HOC
 */
export { useRealTimeAdminSync };

/**
 * Decorator for automatic activity tracking on function calls
 */
export const trackActivity = (activityType, getData = () => ({})) => {
  return function(target, propertyKey, descriptor) {
    const originalMethod = descriptor.value;

    descriptor.value = function(...args) {
      // Get activity data
      const activityData = typeof getData === 'function' ? getData(...args) : getData;
      
      // Track the activity
      if (window.trackUserActivity) {
        window.trackUserActivity(activityType, {
          method: propertyKey,
          ...activityData
        });
      }

      // Call original method
      return originalMethod.apply(this, args);
    };

    return descriptor;
  };
};

/**
 * Component for displaying real-time sync status
 */
export const RealTimeSyncIndicator = ({ className = '' }) => {
  const { isConnected, realTimeStats } = useRealTimeAdminSync();

  return (
    <div className={`real-time-sync-indicator ${className}`}>
      <div className={`connection-status ${isConnected ? 'connected' : 'disconnected'}`}>
        <div className="status-dot"></div>
        <span>{isConnected ? 'Live Updates Active' : 'Offline'}</span>
      </div>
      
      {isConnected && (
        <div className="sync-stats">
          <span className="stat">
            Budget: {realTimeStats.budgetUpdates || 0}
          </span>
          <span className="stat">
            Quota: {realTimeStats.quotaChanges || 0}
          </span>
          <span className="stat">
            Permissions: {realTimeStats.permissionUpdates || 0}
          </span>
          {realTimeStats.complianceAlerts > 0 && (
            <span className="stat alert">
              Alerts: {realTimeStats.complianceAlerts}
            </span>
          )}
        </div>
      )}
      
      <style jsx>{`
        .real-time-sync-indicator {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 8px 12px;
          background: rgba(0, 0, 0, 0.05);
          border-radius: 8px;
          font-size: 12px;
        }
        
        .connection-status {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        
        .status-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          animation: pulse 2s infinite;
        }
        
        .connected .status-dot {
          background: #22c55e;
        }
        
        .disconnected .status-dot {
          background: #ef4444;
        }
        
        .sync-stats {
          display: flex;
          gap: 8px;
        }
        
        .stat {
          padding: 2px 6px;
          background: rgba(59, 130, 246, 0.1);
          border-radius: 4px;
        }
        
        .stat.alert {
          background: rgba(239, 68, 68, 0.1);
          color: #ef4444;
        }
        
        @keyframes pulse {
          0% { opacity: 1; }
          50% { opacity: 0.5; }
          100% { opacity: 1; }
        }
      `}</style>
    </div>
  );
};

/**
 * Admin Dashboard Component with real-time controls
 */
export const AdminRealTimeControls = () => {
  const { adminControls, isConnected } = useRealTimeAdminSync();

  if (!adminControls || !isConnected) {
    return null;
  }

  const handleBroadcastAnnouncement = async () => {
    const announcement = prompt('Enter announcement to broadcast to all users:');
    if (announcement) {
      await adminControls.broadcastAnnouncement(announcement);
    }
  };

  return (
    <div className="admin-real-time-controls">
      <h3>Real-Time Admin Controls</h3>
      
      <div className="control-group">
        <button 
          onClick={handleBroadcastAnnouncement}
          className="control-button broadcast"
        >
          📢 Broadcast Announcement
        </button>
      </div>
      
      <div className="control-info">
        <p>Changes made through admin panel will instantly affect users</p>
        <ul>
          <li>✅ Budget updates sync in real-time</li>
          <li>✅ Quota changes take immediate effect</li>
          <li>✅ Permission changes don't require logout</li>
          <li>✅ All activities logged for compliance</li>
        </ul>
      </div>
      
      <style jsx>{`
        .admin-real-time-controls {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 8px;
          padding: 16px;
          margin: 16px 0;
        }
        
        .control-group {
          margin: 12px 0;
        }
        
        .control-button {
          padding: 8px 16px;
          border: none;
          border-radius: 6px;
          background: #3b82f6;
          color: white;
          cursor: pointer;
          font-size: 14px;
        }
        
        .control-button:hover {
          background: #2563eb;
        }
        
        .control-info {
          margin-top: 16px;
          font-size: 14px;
          color: #64748b;
        }
        
        .control-info ul {
          margin: 8px 0;
          padding-left: 20px;
        }
        
        .control-info li {
          margin: 4px 0;
        }
      `}</style>
    </div>
  );
};