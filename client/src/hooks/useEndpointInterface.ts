import { useMemo } from 'react';
import { useGetEndpointsQuery } from '~/data-provider';
import { useRecoilValue } from 'recoil';
import { useChatContext } from '~/Providers';
import store from '~/store';

/**
 * Hook to check endpoint-specific interface settings
 * This allows hiding UI elements based on endpoint configuration
 */
export const useEndpointInterface = () => {
  const { data: endpoints = {} } = useGetEndpointsQuery();
  const submission = useRecoilValue(store.submission);
  const { conversation } = useChatContext();
  
  // Try multiple sources for current endpoint
  const currentEndpoint = conversation?.endpoint || submission?.conversation?.endpoint;
  
  // Debug the conversation object (disabled to prevent flashing)
  // if (conversation) {
  //   console.log('🔍 DEBUG - Full conversation:', {
  //     endpoint: conversation.endpoint,
  //     endpointType: conversation.endpointType,
  //     title: conversation.title,
  //     agent_id: conversation.agent_id,
  //     agentName: conversation.agentName,
  //     assistantName: conversation.assistantName
  //   });
  // }
  
  const endpointInterfaceConfig = useMemo(() => {
    if (!currentEndpoint || !endpoints[currentEndpoint]) {
      return {};
    }
    
    // Check if this is a custom endpoint with interface config
    const endpointData = endpoints[currentEndpoint];
    if (endpointData.type === 'custom' && endpointData.interface) {
      return endpointData.interface;
    }
    
    return {};
  }, [currentEndpoint, endpoints]);
  
  const shouldHideFeature = (featureName: string) => {
    // Debug logging disabled to prevent render loops and flashing
    // console.log('🔍 DEBUG - Current endpoint:', currentEndpoint, 'Feature:', featureName);
    // console.log('🔍 DEBUG - Agent info:', {
    //   agentName: conversation?.agentName,
    //   assistantName: conversation?.assistantName,
    //   agent_id: conversation?.agent_id
    // });
    
    // If endpoint has explicit interface config for this feature, use it
    if (endpointInterfaceConfig.hasOwnProperty(featureName)) {
      return endpointInterfaceConfig[featureName] === false;
    }
    
    // Check if this is an agents endpoint and look for specific agent names
    if (currentEndpoint === 'agents' && conversation) {
      const agentName = conversation.agentName || conversation.assistantName;
      
      // Special case for Coding Agent - hide all features except sidePanel and artifacts
      if (agentName === 'Coding Agent') {
        console.log('🎯 CODING AGENT DETECTED - Hiding feature:', featureName);
        return !['sidePanel', 'artifacts'].includes(featureName);
      }
    }
    
    return false;
  };
  
  return {
    currentEndpoint,
    endpointInterfaceConfig,
    shouldHideFeature,
  };
};