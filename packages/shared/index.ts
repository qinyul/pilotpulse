import { SHARED_CONSTANTS } from './generated/constants';
import type { PathParams, RegistrableRole, UserRole } from './types';

export type {
  PathParams,
  PilotDurationWeeks,
  PilotIntakeInput,
  PilotIntakeOutput,
  PilotIntakePayload,
  RegistrableRole,
  UserRole,
} from './types';

export type {
  AssignTalentResponse,
  CuratingPilot,
  PilotRecommendationsResponse,
  PilotSlaSnapshot,
  ScoreBreakdown,
  SlaStatus,
  TalentRecommendation,
} from './src/types/curation';

export type { AuditActorRole, AuditLogItem } from './src/types/audit';

export {
  PILOT_DURATION_WEEKS,
  PILOT_MIN_REQUIRED_SKILLS,
  PILOT_TITLE_MAX_LENGTH,
  PILOT_TITLE_MIN_LENGTH,
  PilotIntakeSchema,
  isValidIsoDateString,
} from './src/schemas/pilot-intake';

export {
  HOURS_CAP_REACHED_RATIO,
  HOURS_CAP_WARNING_RATIO,
  MILESTONE_HOURS_MAX_PER_ENTRY,
  MILESTONE_HOURS_MIN,
  MILESTONE_NOTE_MAX_LENGTH,
  MILESTONE_REVISION_NOTE_MIN_LENGTH,
  MILESTONE_TRANSITIONS_BY_ROLE,
  calculateBudgetCapSummary,
  canTransitionMilestone,
  deliverableUrlSchema,
  getAllowedMilestoneTransitions,
  logMilestoneHoursSchema,
  reviewMilestoneSchema,
  startMilestoneSchema,
  submitMilestoneSchema,
} from './src/milestones';

export type {
  BudgetCapWarningLevel,
  LogMilestoneHoursInput,
  MilestoneActivityEntryType,
  MilestoneActivityLogItem,
  MilestoneCapSummary,
  MilestoneDetail,
  MilestoneHoursCategory,
  MilestoneReviewDecision,
  MilestoneStatus,
  PilotHoursLedgerSummary,
  PilotMilestoneCapSummary,
  ReviewMilestoneInput,
  StartMilestoneInput,
  SubmitMilestoneInput,
} from './src/milestones';

export const ROLES: Readonly<Record<UserRole, UserRole>> = SHARED_CONSTANTS.roles;

export const REGISTRABLE_ROLES: readonly RegistrableRole[] = SHARED_CONSTANTS.registrable_roles;

export const FRONTEND_ROUTES = SHARED_CONSTANTS.frontend_routes;

export const API_ENDPOINTS = SHARED_CONSTANTS.api_endpoints;

export const AUDIT_ENTITY_TYPES = SHARED_CONSTANTS.audit_entity_types;

export const AUDIT_ACTIONS = SHARED_CONSTANTS.audit_actions;

export const MILESTONE_STATUSES = SHARED_CONSTANTS.milestone_statuses;

export const PILOT_STATUSES = SHARED_CONSTANTS.pilot_statuses;

export const ERROR_CODES = SHARED_CONSTANTS.error_codes;

export const MILESTONE_ACTIVITY_ENTRY_TYPES = SHARED_CONSTANTS.milestone_activity_entry_types;

export const MILESTONE_HOURS_CATEGORIES = SHARED_CONSTANTS.milestone_hours_categories;

export const BUDGET_CAP_WARNING_LEVELS = SHARED_CONSTANTS.budget_cap_warning_levels;

export const PERMISSIONS = SHARED_CONSTANTS.permissions;

/**
 * Replaces `:param` placeholders in an API endpoint template with URL-encoded values.
 */
export function buildApiPath(template: string, params: PathParams): string {
  return template.replace(/:([a-zA-Z0-9_]+)/g, (_match, key: string) => {
    const value = params[key];
    if (value === undefined || value === null) {
      throw new Error(`Missing required path parameter "${key}" for template "${template}"`);
    }
    return encodeURIComponent(String(value));
  });
}
