export type TechLiteracy = "low" | "medium" | "high";
export type DeviceContext = "desktop" | "mobile";
export type PainSeverity = "critical" | "high" | "medium" | "low";
export type PainCategory =
  | "navigation"
  | "copy"
  | "trust"
  | "form_ux"
  | "performance"
  | "accessibility"
  | "pricing"
  | "visual_hierarchy"
  | "other";

export interface UserPersona {
  id: string;
  name: string;
  segment_label: string;
  demographics: string;
  tech_literacy: TechLiteracy;
  device_context: DeviceContext;
  objective: string;
  success_criteria: string;
  potential_barriers: string[];
}

export interface PersonaSuite {
  target_url: string;
  site_summary: string;
  personas: UserPersona[];
}

export interface PainPoint {
  title: string;
  severity: PainSeverity;
  category: PainCategory;
  page_url: string;
  description: string;
  evidence: string;
}

export interface PersonaSessionResult {
  persona_id: string;
  goal_achieved: boolean;
  steps_taken: number;
  journey_summary: string;
  pain_points: PainPoint[];
  positive_highlights: string[];
  feedback_markdown_path: string;
}

export interface ABTestSuggestion {
  test_id: string;
  title: string;
  target_flow_or_page: string;
  problem_statement: string;
  hypothesis: string;
  control_variant: string;
  treatment_variant: string;
  primary_metric: string;
  secondary_metrics: string[];
  impacted_persona_ids: string[];
  priority_score: number;
}

export interface ConsolidatedABReport {
  target_url: string;
  overall_ux_score: number;
  executive_summary: string;
  key_learnings: string[];
  recurring_pain_points: PainPoint[];
  persona_outcomes: PersonaSessionResult[];
  ab_test_suggestions: ABTestSuggestion[];
  report_markdown_path: string;
}

export type RunStatus = "completed" | "running" | "partial" | "failed";

export interface RunSummary {
  runId: string;
  targetUrl: string;
  createdAt: string;
  status: RunStatus;
  personaCount: number;
  feedbackCount: number;
  overallUxScore: number | null;
  abTestCount: number;
}

export interface FeedbackFile {
  personaId: string;
  filename: string;
  content: string;
}

export type StepStatus = "pending" | "active" | "done" | "error";

export interface FriendlyStep {
  id: "personas" | "browsing" | "report";
  title: string;
  subtitle: string;
  status: StepStatus;
}

export interface VisitorProgress {
  id: string;
  displayName: string;
  status: "active" | "achieved" | "blocked" | "ended";
}

export interface LiveJobState {
  runId: string;
  targetUrl: string;
  status: "running" | "completed" | "failed";
  stage: string;
  progressPercent: number;
  startedAt: string;
  finishedAt: string | null;
  exitCode: number | null;
  steps: FriendlyStep[];
  visitors: VisitorProgress[];
}

export interface RunDetail {
  summary: RunSummary;
  personas: PersonaSuite | null;
  personasMarkdown: string | null;
  report: ConsolidatedABReport | null;
  reportMarkdown: string | null;
  feedbackFiles: FeedbackFile[];
  liveJob: LiveJobState | null;
}
