import React from 'react';
import { useAuthContext } from '~/hooks/AuthContext';
import { useLogoutManager } from '~/hooks/useLogoutManager';
import { useLocalize } from '~/hooks';

/**
 * Aggressive Logout Button Component
 * This component provides a comprehensive logout that clears all browser storage
 */
const AggressiveLogoutButton: React.FC = () => {
  const { isAuthenticated } = useAuthContext();
  const { aggressiveLogout } = useLogoutManager();
  const localize = useLocalize();

  const handleAggressiveLogout = () => {
    if (confirm('Are you sure you want to logout? This will clear all browser data.')) {
      aggressiveLogout('/login');
    }
  };

  if (!isAuthenticated) {
    return null;
  }

  return (
    <button
      onClick={handleAggressiveLogout}
      className="text-sm text-red-600 hover:text-red-800 px-3 py-1 rounded hover:bg-red-50 transition-colors"
      title="Logout and clear all browser data"
    >
      {localize('com_auth_logout') || 'Logout (Aggressive)'}
    </button>
  );
};

export default AggressiveLogoutButton;