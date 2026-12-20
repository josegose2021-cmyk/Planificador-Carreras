// Security rules specification test runner for firestore.rules
// Verifies the Dirty Dozen payloads listed in security_spec.md when run against Firebase Rules Unit Testing.
export const dirtyDozenCases = [
  { name: "unauthenticated_read", path: "/users/u1/sessionResults/w1-s1", operation: "get" },
  { name: "unverified_email_create", path: "/users/u1", operation: "create", emailVerified: false },
  { name: "cross_user_pii_read", path: "/users/u1", operation: "get", actor: "u2" },
  {
    name: "cross_user_subcollection_write",
    path: "/users/u1/sessionResults/w1-s1",
    operation: "create",
    actor: "u2",
  },
  {
    name: "identity_spoofing_ownerId",
    path: "/users/u1/sessionResults/w1-s1",
    operation: "create",
    payload: { ownerId: "u2" },
  },
  {
    name: "immutable_createdAt_mutation",
    path: "/users/u1",
    operation: "update",
    payload: { createdAt: "forged" },
  },
  {
    name: "shadow_field_injection",
    path: "/users/u1/sessionResults/w1-s1",
    operation: "update",
    payload: { isAdmin: true },
  },
  {
    name: "timestamp_forgery",
    path: "/users/u1/sessionMoves/w1-s1",
    operation: "create",
    payload: { updatedAt: "2026-01-01T00:00:00Z" },
  },
  {
    name: "id_poisoning_colon",
    path: "/users/u1/sessionResults/bad:id:with:colons",
    operation: "create",
  },
  {
    name: "unbounded_zones_array",
    path: "/users/u1/sessionResults/w1-s1",
    operation: "create",
    payload: { zones: [1, 2, 3, 4, 5, 6] },
  },
  {
    name: "value_poisoning_negative_km",
    path: "/users/u1/sessionResults/w1-s1",
    operation: "update",
    payload: { km: -50 },
  },
  {
    name: "blanket_list_scraping",
    path: "/users/u1/sessionResults",
    operation: "list",
    actor: "u2",
  },
  {
    name: "runner_profile_unbounded_training_days",
    path: "/users/u1/runnerProfiles/current",
    operation: "create",
    payload: { trainingDays: [0, 1, 2, 3, 4, 5, 6, 7] },
  },
  {
    name: "runner_profile_invalid_weeks",
    path: "/users/u1/runnerProfiles/current",
    operation: "update",
    payload: { totalWeeks: 99 },
  },
  {
    name: "session_plan_override_invalid_km",
    path: "/users/u1/sessionPlanOverrides/w1-s1",
    operation: "create",
    payload: { km: -10 },
  },
  {
    name: "activity_detail_unbounded_route",
    path: "/users/u1/activityDetails/w1-s1",
    operation: "create",
    payload: { route: Array.from({ length: 251 }, () => ({ lat: 40.4, lng: -3.7 })) },
  },
  {
    name: "race_day_strategy_invalid_gels",
    path: "/users/u1/raceDayStrategies/current",
    operation: "create",
    payload: { gels: 0, strategy: "constant", targetTime: "04:00:00" },
  },
  {
    name: "session_result_unbounded_notes",
    path: "/users/u1/sessionResults/w1-s1",
    operation: "update",
    payload: { notes: "a".repeat(501) },
  },
  {
    name: "cross_training_unbounded_notes",
    path: "/users/u1/crossTrainings/cross-1",
    operation: "create",
    payload: { notes: "a".repeat(501) },
  },
] as const;
