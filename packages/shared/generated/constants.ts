// AUTO-GENERATED from packages/shared/constants.yaml — do not edit manually.
export const SHARED_CONSTANTS = {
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
      "milestones": "/api/pilots/:id/milestones"
    },
    "users": {
      "me": "/api/users/me"
    },
    "matching": {
      "rank": "/api/matching/rank",
      "recommendations": "/api/matching/pilot/:id/recommendations"
    }
  },
  "audit_entity_types": {
    "pilot_request": "PilotRequest"
  },
  "audit_actions": {
    "pilot_created": "PILOT_CREATED",
    "pilot_status_changed": "PILOT_STATUS_CHANGED",
    "talent_assigned": "TALENT_ASSIGNED",
    "sla_breach_warning": "SLA_BREACH_WARNING"
  }
} as const;
