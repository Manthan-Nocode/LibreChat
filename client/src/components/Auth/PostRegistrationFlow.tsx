import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { BusinessUnitSelectionModal } from '~/components/BusinessUnit';
import { useGetBusinessUnitStatusQuery } from '~/data-provider/BusinessUnit';
import { useAuthContext } from '~/hooks/AuthContext';

interface PostRegistrationFlowProps {
  children: React.ReactNode;
}

/**
 * Wrapper component that handles post-registration business unit selection
 * Shows business unit modal if user just registered and doesn't have one assigned
 */
const PostRegistrationFlow: React.FC<PostRegistrationFlowProps> = ({ children }) => {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuthContext();
  const [showBusinessUnitModal, setShowBusinessUnitModal] = useState(false);
  const [hasCheckedStatus, setHasCheckedStatus] = useState(false);

  // Get business unit status for authenticated users
  const { 
    data: businessUnitStatus, 
    isLoading,
    error 
  } = useGetBusinessUnitStatusQuery({
    enabled: isAuthenticated && !!user
  });

  useEffect(() => {
    if (isAuthenticated && user && businessUnitStatus) {
      setHasCheckedStatus(true);
      
      // Use the backend's needsSelection flag - much more reliable
      const needsBusinessUnit = businessUnitStatus.data?.needsSelection === true;
      
      // Show modal if user needs business unit - MANDATORY, cannot be dismissed
      if (needsBusinessUnit && !showBusinessUnitModal) {
        setShowBusinessUnitModal(true);
      }
    }
  }, [isAuthenticated, user, businessUnitStatus, showBusinessUnitModal]);

  const handleBusinessUnitModalClose = () => {
    // Only allow closing if user has completed business unit selection
    // This will be called only when business unit is successfully selected
    setShowBusinessUnitModal(false);
  };

  return (
    <>
      {children}
      
      {/* Business Unit Selection Modal */}
      <BusinessUnitSelectionModal
        isOpen={showBusinessUnitModal}
        onClose={handleBusinessUnitModalClose}
        userId={user?.id}
        isOnboarding={true}
      />
    </>
  );
};

export default PostRegistrationFlow;