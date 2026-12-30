// AUTO-GENERATED from packages/shared/constants.yaml — do not edit manually.
const SHARED_CONSTANTS = {
  "roles": {
    "ADMIN": "ADMIN",
    "CLIENT": "CLIENT",
    "TALENT": "TALENT"
  },
  "registrable_roles": [
    "CLIENT",
    "TALENT"
  ],
  "frontend_routes": {
    "public": {
      "home": "/",
      "login": "/login",
      "register": "/register",
      "forgot_password": "/forgot-password",
      "reset_password": "/reset-password",
      "auth_callback": "/auth/callback"
    },
    "protected": {
      "dashboard_root": "/dashboard",
      "client_dashboard": "/dashboard/client",
      "talent_dashboard": "/dashboard/talent",
      "admin_dashboard": "/dashboard/admin"
    },
    "role_dashboard_map": {
      "CLIENT": "/dashboard/client",
      "TALENT": "/dashboard/talent",
      "ADMIN": "/dashboard/admin"
    }
  },
  "api_endpoints": {
    "health": "/health",
    "pilots": {
      "base": "/api/pilots",
      "by_id": "/api/pilots/:id",
      "assign": "/api/pilots/:id/assign",
      "transition": "/api/pilots/:id/status",
      "sla": "/api/pilots/:id/sla",
      "assignments": "/api/pilots/:id/assignments",
      "milestones": "/api/pilots/:id/milestones",
      "hours_summary": "/api/pilots/:id/hours-summary"
    },
    "users": {
      "me": "/api/users/me"
    },
    "matching": {
      "rank": "/api/matching/rank",
      "recommendations": "/api/matching/pilot/:id/recommendations"
    },
    "milestones": {
      "base": "/api/milestones",
      "by_id": "/api/milestones/:id",
      "start": "/api/milestones/:id/start",
      "submit": "/api/milestones/:id/submit",
      "review": "/api/milestones/:id/review",
      "hours": "/api/milestones/:id/hours"
    },
    "audit_logs": "/api/audit-logs"
  },
  "permissions": {
    "system_admin_all": "system.admin_all",
    "milestones_read": "milestones.read",
    "milestones_update": "milestones.update",
    "milestones_review": "milestones.review"
  },
  "audit_entity_types": {
    "pilot_request": "PilotRequest",
    "pilot_assignment": "PilotAssignment",
    "milestone": "Milestone",
    "milestone_activity_log": "MilestoneActivityLog"
  },
  "audit_actions": {
    "pilot_created": "PILOT_CREATED",
    "pilot_status_changed": "PILOT_STATUS_CHANGED",
    "talent_assigned": "TALENT_ASSIGNED",
    "sla_breach_warning": "SLA_BREACH_WARNING",
    "milestone_created": "MILESTONE_CREATED",
    "milestone_status_changed": "MILESTONE_STATUS_CHANGED",
    "milestone_activity_logged": "MILESTONE_ACTIVITY_LOGGED",
    "milestone_hours_logged": "MILESTONE_HOURS_LOGGED"
  },
  "milestone_statuses": {
    "PENDING": "PENDING",
    "IN_PROGRESS": "IN_PROGRESS",
    "SUBMITTED": "SUBMITTED",
    "REVISION": "REVISION",
    "APPROVED": "APPROVED",
    "COMPLETED": "COMPLETED"
  },
  "pilot_statuses": {
    "DRAFT": "DRAFT",
    "CURATING": "CURATING",
    "ACTIVE_PILOT": "ACTIVE_PILOT",
    "COMPLETED": "COMPLETED",
    "CANCELLED": "CANCELLED"
  },
  "error_codes": {
    "check_constraint_violation": "CHECK_CONSTRAINT_VIOLATION",
    "over_cap_note_required": "OVER_CAP_NOTE_REQUIRED",
    "pilot_hours_cap_exceeded": "PILOT_HOURS_CAP_EXCEEDED",
    "pilot_hours_cap_below_logged": "PILOT_HOURS_CAP_BELOW_LOGGED"
  },
  "milestone_activity_entry_types": {
    "WORKFLOW": "WORKFLOW",
    "BILLABLE": "BILLABLE",
    "NON_BILLABLE": "NON_BILLABLE",
    "OVER_CAP_PENDING": "OVER_CAP_PENDING"
  },
  "milestone_hours_categories": {
    "BILLABLE": "BILLABLE",
    "NON_BILLABLE": "NON_BILLABLE"
  },
  "budget_cap_warning_levels": {
    "OK": "OK",
    "WARNING_80": "WARNING_80",
    "CAP_REACHED": "CAP_REACHED",
    "OVER_CAP": "OVER_CAP"
  }
};
function buildApiPath(template, params) {
  return template.replace(/:([a-zA-Z0-9_]+)/g, (_m, key) => {
    const value = params[key];
    if (value === undefined || value === null) {
      throw new Error(`Missing required path parameter "${key}" for template "${template}"`);
    }
    return encodeURIComponent(String(value));
  });
}
module.exports = {
  ROLES: SHARED_CONSTANTS.roles,
  REGISTRABLE_ROLES: SHARED_CONSTANTS.registrable_roles,
  FRONTEND_ROUTES: SHARED_CONSTANTS.frontend_routes,
  API_ENDPOINTS: SHARED_CONSTANTS.api_endpoints,
  buildApiPath,
};
