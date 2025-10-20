import { useQuery } from '@tanstack/react-query';
import { useRecoilValue } from 'recoil';
import type { QueryObserverResult, UseQueryOptions } from '@tanstack/react-query';
import { QueryKeys, dataService } from 'librechat-data-provider';
import store from '~/store';

export interface BusinessUnit {
  id: string;
  name: string;
  isActive: boolean;
}

export interface AvailableBusinessUnitsResponse {
  success: boolean;
  data: {
    businessUnits: BusinessUnit[];
    approvalRequired: boolean;
    allowCustom: boolean;
  };
}

export interface BusinessUnitStatusResponse {
  success: boolean;
  data: {
    businessUnit: string | null;
    status: string | null;
    requestedAt: string | null;
    approvedAt: string | null;
    needsSelection: boolean;
  };
}

/**
 * Hook to get available business units for the user's company
 */
export const useGetAvailableBusinessUnitsQuery = (
  config?: UseQueryOptions<AvailableBusinessUnitsResponse>,
): QueryObserverResult<AvailableBusinessUnitsResponse> => {
  const queriesEnabled = useRecoilValue<boolean>(store.queriesEnabled);
  
  return useQuery<AvailableBusinessUnitsResponse>(
    [QueryKeys.businessUnits, 'available'],
    () => dataService.getAvailableBusinessUnits(),
    {
      staleTime: 5 * 60 * 1000, // 5 minutes
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
      ...config,
      enabled: (config?.enabled ?? true) === true && queriesEnabled,
    },
  );
};

/**
 * Hook to get current business unit status for the user
 */
export const useGetBusinessUnitStatusQuery = (
  config?: UseQueryOptions<BusinessUnitStatusResponse>,
): QueryObserverResult<BusinessUnitStatusResponse> => {
  const queriesEnabled = useRecoilValue<boolean>(store.queriesEnabled);
  
  return useQuery<BusinessUnitStatusResponse>(
    [QueryKeys.businessUnits, 'status'],
    () => dataService.getBusinessUnitStatus(),
    {
      staleTime: 2 * 60 * 1000, // 2 minutes
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      refetchOnMount: true,
      ...config,
      enabled: (config?.enabled ?? true) === true && queriesEnabled,
    },
  );
};