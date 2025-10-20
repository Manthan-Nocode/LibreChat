import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';
import { QueryKeys, MutationKeys, dataService } from 'librechat-data-provider';

export interface SelectBusinessUnitRequest {
  businessUnit: string;
  isCustom?: boolean;
}

export interface SelectBusinessUnitResponse {
  success: boolean;
  message: string;
  data?: {
    businessUnit: string;
    status: 'active' | 'pending';
  };
}

/**
 * Hook for selecting a business unit
 */
export const useSelectBusinessUnitMutation = (
  options?: {
    onSuccess?: (data: SelectBusinessUnitResponse) => void;
    onError?: (error: unknown) => void;
  }
): UseMutationResult<
  SelectBusinessUnitResponse,
  unknown,
  SelectBusinessUnitRequest,
  unknown
> => {
  const queryClient = useQueryClient();
  
  return useMutation([MutationKeys.selectBusinessUnit], {
    mutationFn: (payload: SelectBusinessUnitRequest) => 
      dataService.selectBusinessUnit(payload),
    onSuccess: (data, variables, context) => {
      // Invalidate business unit related queries to refetch fresh data
      queryClient.invalidateQueries([QueryKeys.businessUnits]);
      queryClient.invalidateQueries([QueryKeys.user]);
      
      options?.onSuccess?.(data);
    },
    onError: (error, variables, context) => {
      options?.onError?.(error);
    },
  });
};