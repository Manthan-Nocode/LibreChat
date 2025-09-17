import React, { createContext, useContext, useReducer, useEffect } from 'react';
import { useAuthContext } from '~/hooks';
import { SystemRoles } from 'librechat-data-provider';

interface UniversityState {
  // User permissions and access
  hasUniversityAccess: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  userRole: string | null;
  userDepartment: string | null;
  
  // Feature flags for MVP
  features: {
    analytics: boolean;
    advancedReports: boolean;
    systemSettings: boolean;
    departmentManagement: boolean;
    budgetManagement: boolean;
    userManagement: boolean;
    apiMonitoring: boolean;
    compliance: boolean;
  };
  
  // Loading states
  loading: boolean;
  error: string | null;
}

type UniversityAction =
  | { type: 'SET_ACCESS'; payload: { hasAccess: boolean; role: string; department?: string } }
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'UPDATE_FEATURES'; payload: Partial<UniversityState['features']> }
  | { type: 'RESET' };

const initialState: UniversityState = {
  hasUniversityAccess: false,
  isAdmin: false,
  isSuperAdmin: false,
  userRole: null,
  userDepartment: null,
  features: {
    analytics: false,
    advancedReports: false,
    systemSettings: false,
    departmentManagement: true,
    budgetManagement: true,
    userManagement: true,
    apiMonitoring: true,
    compliance: true,
  },
  loading: true,
  error: null,
};

function universityReducer(state: UniversityState, action: UniversityAction): UniversityState {
  switch (action.type) {
    case 'SET_ACCESS':
      const { hasAccess, role, department } = action.payload;
      const isAdmin = role === SystemRoles.ADMIN || role === SystemRoles.SUPER_ADMIN;
      const isSuperAdmin = role === SystemRoles.SUPER_ADMIN;
      
      return {
        ...state,
        hasUniversityAccess: hasAccess,
        isAdmin,
        isSuperAdmin,
        userRole: role,
        userDepartment: department || null,
        loading: false,
      };
      
    case 'SET_LOADING':
      return {
        ...state,
        loading: action.payload,
      };
      
    case 'SET_ERROR':
      return {
        ...state,
        error: action.payload,
        loading: false,
      };
      
    case 'UPDATE_FEATURES':
      return {
        ...state,
        features: {
          ...state.features,
          ...action.payload,
        },
      };
      
    case 'RESET':
      return initialState;
      
    default:
      return state;
  }
}

const UniversityContext = createContext<UniversityState | undefined>(undefined);

interface UniversityProviderProps {
  children: React.ReactNode;
}

export function UniversityProvider({ children }: UniversityProviderProps) {
  const [state, dispatch] = useReducer(universityReducer, initialState);
  const { user } = useAuthContext();

  useEffect(() => {
    // Check user's university access when user changes
    const checkUniversityAccess = async () => {
      if (!user) {
        dispatch({ type: 'SET_ACCESS', payload: { hasAccess: false, role: '' } });
        return;
      }

      dispatch({ type: 'SET_LOADING', payload: true });

      try {
        // Check if user has university role or admin role
        const hasUniversityRole = user.role?.includes('UNIVERSITY') || false;
        const isAdmin = user.role === SystemRoles.ADMIN || user.role === SystemRoles.SUPER_ADMIN;
        
        if (hasUniversityRole || isAdmin) {
          // Verify access with backend
          const response = await fetch('/api/university/admin/verify-access', {
            headers: {
              'Authorization': `Bearer ${localStorage.getItem('token')}`,
            },
          });
          
          if (response.ok) {
            dispatch({ 
              type: 'SET_ACCESS', 
              payload: { 
                hasAccess: true, 
                role: user.role,
                department: user.department,
              } 
            });
          } else {
            dispatch({ 
              type: 'SET_ACCESS', 
              payload: { hasAccess: false, role: user.role } 
            });
          }
        } else {
          dispatch({ 
            type: 'SET_ACCESS', 
            payload: { hasAccess: false, role: user.role } 
          });
        }
      } catch (error) {
        console.error('Error checking university access:', error);
        dispatch({ type: 'SET_ERROR', payload: 'Failed to verify access' });
        
        // Fallback: Allow access if user has appropriate role
        const hasAccess = user.role === SystemRoles.SUPER_ADMIN || 
                         user.role === SystemRoles.ADMIN ||
                         (user.role && user.role.includes('UNIVERSITY'));
        
        dispatch({ 
          type: 'SET_ACCESS', 
          payload: { hasAccess, role: user.role, department: user.department } 
        });
      }
    };

    checkUniversityAccess();
  }, [user]);

  // Update features based on environment or user role
  useEffect(() => {
    if (state.isSuperAdmin) {
      // Super admins have access to all features
      dispatch({
        type: 'UPDATE_FEATURES',
        payload: {
          analytics: true,
          advancedReports: true,
          systemSettings: true,
        },
      });
    } else if (state.isAdmin) {
      // Regular admins have limited features
      dispatch({
        type: 'UPDATE_FEATURES',
        payload: {
          analytics: true,
          advancedReports: false,
          systemSettings: false,
        },
      });
    }
  }, [state.isSuperAdmin, state.isAdmin]);

  const value: UniversityState = {
    ...state,
  };

  return (
    <UniversityContext.Provider value={value}>
      {children}
    </UniversityContext.Provider>
  );
}

export function useUniversityContext() {
  const context = useContext(UniversityContext);
  if (context === undefined) {
    throw new Error('useUniversityContext must be used within a UniversityProvider');
  }
  return context;
}

export default UniversityContext;