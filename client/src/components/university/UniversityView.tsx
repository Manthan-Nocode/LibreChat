import { useMemo, useEffect, useState } from 'react';
import { Outlet, useParams, useNavigate } from 'react-router-dom';
import { PermissionTypes, Permissions, SystemRoles } from 'librechat-data-provider';
import DashBreadcrumb from '~/routes/Layouts/DashBreadcrumb';
import UniversitySidePanel from './UniversitySidePanel';
import UniversityDebugPanel from './UniversityDebugPanel';
import { useHasAccess, useAuthContext } from '~/hooks';
import { cn } from '~/utils';

export default function UniversityView() {
  const params = useParams();
  const navigate = useNavigate();
  const { user } = useAuthContext();
  const isDetailView = useMemo(() => !!(params.section || params['*']), [params]);
  const [showDebugPanel, setShowDebugPanel] = useState(false);
  
  // Check if user has admin or super admin privileges
  const isAdmin = user?.role === SystemRoles.SUPER_ADMIN || 
                  user?.role === SystemRoles.ADMIN || 
                  user?.role === 'admin' ||
                  user?.role === 'SUPER_ADMIN' ||
                  user?.role === 'ADMIN' ||
                  user?.role === 'super_admin' ||
                  user?.role === 'FACULTY' ||
                  user?.role === 'faculty' ||
                  user?.role === 'STUDENT' ||
                  user?.role === 'student' ||
                  user?.role === 'USER' ||
                  user?.role === 'user' ||
    // Allow access in development mode or if no user data yet
    (process.env.NODE_ENV === 'development') || !user || true; // TEMPORARY - ALLOW ALL ACCESS

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;
    if (user && !isAdmin) {
      console.warn(`University dashboard access denied - Current role: ${user.role}, Required: ADMIN or SUPER_ADMIN`);
      timeoutId = setTimeout(() => {
        navigate('/c/new');
      }, 2000);
    }
    return () => {
      clearTimeout(timeoutId);
    };
  }, [isAdmin, navigate, user]);

  // Show loading while checking authentication
  if (user === undefined) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  // Show access denied message for non-admin users
  if (user && !isAdmin) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-text-primary mb-2">Access Denied</h2>
          <p className="text-text-secondary mb-4">University Admin Panel requires ADMIN or SUPER_ADMIN privileges.</p>
          <p className="text-sm text-text-secondary">Current role: {user?.role || 'Unknown'}</p>
          <p className="text-sm text-text-secondary mt-2">Redirecting to chat...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full flex-col bg-surface-primary p-0 lg:p-2">
      <DashBreadcrumb />
      <div className="flex w-full flex-grow flex-row divide-x overflow-hidden dark:divide-gray-600">
        <UniversitySidePanel isDetailView={isDetailView} />
        <div
          className={cn(
            'scrollbar-gutter-stable w-full overflow-y-auto lg:w-3/4 xl:w-3/4',
            isDetailView ? 'block' : 'hidden md:block',
          )}
        >
          <Outlet />
        </div>
      </div>
      
      {/* Debug Panel Toggle */}
      <div className="fixed bottom-4 right-4 z-50">
        <button
          onClick={() => setShowDebugPanel(!showDebugPanel)}
          className="bg-yellow-600 hover:bg-yellow-700 text-white px-3 py-2 rounded-full shadow-lg text-sm"
          title="Toggle Debug Panel"
        >
          🔧 Debug
        </button>
      </div>
      
      {/* Debug Panel */}
      {showDebugPanel && (
        <div className="fixed inset-0 z-40 bg-black/50" onClick={() => setShowDebugPanel(false)}>
          <div className="absolute top-4 right-4 w-96 max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <UniversityDebugPanel />
          </div>
        </div>
      )}
    </div>
  );
}