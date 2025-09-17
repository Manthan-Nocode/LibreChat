import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Re-export ALL utilities from utils/index for comprehensive compatibility
export * from './utils/index';

// Re-export specific commonly used utilities for explicit access
export { default as logger } from './utils/logger';
export { default as createChatSearchParams } from './utils/createChatSearchParams';
export { default as buildTree } from './utils/buildTree';
export { default as getLoginError } from './utils/getLoginError';
export { default as cleanupPreset } from './utils/cleanupPreset';
export { default as buildDefaultConvo } from './utils/buildDefaultConvo';
export { default as getDefaultEndpoint } from './utils/getDefaultEndpoint';
export { getThemeFromEnv } from './utils/getThemeFromEnv';