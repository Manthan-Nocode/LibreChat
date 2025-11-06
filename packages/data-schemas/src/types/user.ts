import { Document, Types } from 'mongoose';

/**
 * Enterprise Corporate Role Enum
 */
export enum UserRole {
  EMPLOYEE = 'employee',     // Individual contributor, analyst, associate, specialist
  MANAGER = 'manager',       // Team lead, department head, director, senior manager
  C_LEVEL = 'c_level',       // C-suite executive, VP, senior executive, partner
  ADMIN = 'admin'            // IT administrator, system administrator
}

/**
 * Role descriptions for enterprise users
 */
export const ROLE_DESCRIPTIONS = {
  employee: 'Individual contributor, analyst, associate, specialist',
  manager: 'Team lead, department head, director, senior manager',
  c_level: 'C-suite executive, VP, senior executive, partner',
  admin: 'IT administrator, system administrator'
};

/**
 * Role permissions mapping for enterprise access control
 */
export const ROLE_PERMISSIONS = {
  employee: ['view_own_data', 'basic_ai_usage', 'team_collaboration'],
  manager: ['view_team_data', 'manage_team', 'advanced_ai_features', 'budget_overview'],
  c_level: ['view_all_data', 'company_analytics', 'strategic_insights', 'executive_reports'],
  admin: ['system_config', 'user_management', 'security_settings', 'audit_logs']
};

/**
 * Enterprise business units for corporate organizations
 */
export const ENTERPRISE_BUSINESS_UNITS = [
  'Technology Business Unit',
  'Strategy Business Unit',
  'Digital Business Unit',
  'Operations Business Unit',
  'Finance Business Unit',
  'Marketing Business Unit',
  'Human Resources Business Unit',
  'Risk & Compliance Business Unit',
  'Customer Experience Business Unit',
  'Data & Analytics Business Unit'
] as const;

/**
 * Validate business unit selection
 */
export const validateBusinessUnit = (unit: string): boolean => {
  return ENTERPRISE_BUSINESS_UNITS.includes(unit as any);
};

export interface IUser extends Document {
  name?: string;
  username?: string;
  email: string;
  emailVerified: boolean;
  password?: string;
  avatar?: string;
  provider: string;
  role?: string;
  businessUnit?: string;
  companyId?: Types.ObjectId;
  isSuperAdmin?: boolean;
  isSupportAccount?: boolean;
  excludeFromBilling?: boolean;
  costCenter?: string;
  googleId?: string;
  facebookId?: string;
  openidId?: string;
  samlId?: string;
  ldapId?: string;
  githubId?: string;
  discordId?: string;
  appleId?: string;
  plugins?: unknown[];
  twoFactorEnabled?: boolean;
  totpSecret?: string;
  backupCodes?: Array<{
    codeHash: string;
    used: boolean;
    usedAt?: Date | null;
  }>;
  refreshToken?: Array<{
    refreshToken: string;
  }>;
  expiresAt?: Date;
  termsAccepted?: boolean;
  personalization?: {
    memories?: boolean;
  };
  createdAt?: Date;
  updatedAt?: Date;
  /** Field for external source identification (for consistency with TPrincipal schema) */
  idOnTheSource?: string;
}

export interface BalanceConfig {
  enabled?: boolean;
  startBalance?: number;
  autoRefillEnabled?: boolean;
  refillIntervalValue?: number;
  refillIntervalUnit?: string;
  refillAmount?: number;
}

export interface UserCreateData extends Partial<IUser> {
  email: string;
}

export interface UserUpdateResult {
  deletedCount: number;
  message: string;
}

export interface UserSearchCriteria {
  email?: string;
  username?: string;
  googleId?: string;
  facebookId?: string;
  openidId?: string;
  samlId?: string;
  ldapId?: string;
  githubId?: string;
  discordId?: string;
  appleId?: string;
  _id?: Types.ObjectId | string;
}

export interface UserQueryOptions {
  fieldsToSelect?: string | string[] | null;
  lean?: boolean;
}
