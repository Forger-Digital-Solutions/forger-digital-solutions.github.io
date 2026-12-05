export interface KaylaApp {
  id: string;
  name: string;
  aliases: string[];
  tagline: string;
  category: string;
  status: string;
  summary: string;
  description: string;
  purpose: string;
  targetUsers?: string[];
  features?: string[];
  platforms?: string[];
  requirements?: string;
  release?: string;
  downloads?: string[];
  docs?: string;
  repository?: string;
  website?: string;
  relatedProducts?: string[];
  roadmap?: string;
  limitations?: string[];
  faq?: { q: string; a: string }[];
  lastUpdated?: string;
  url?: string;
  accentColor?: string;
  download?: string;
  documentation?: string;
}

export interface KaylaFounder {
  name: string;
  role: string;
  publicBio: string;
  foundingStory: string;
  motivation: string;
  technicalInterests: string[];
  fdsVision: string;
  developmentPhilosophy: string;
  publicProjects: string[];
  publicLinks: { label: string; href: string }[];
}

export interface KaylaCompany {
  name: string;
  shortName: string;
  description: string;
  mission: string;
  vision: {
    current: string;
    activeDevelopment: string;
    research: string;
    planned: string;
    aspirational: string;
    longTerm: string;
  };
  philosophy: string[];
  productEcosystem: string[];
  currentProjects: string[];
  futurePlans: string[];
  publicResearchGoals: string[];
  communityGoals: string[];
  technologyReuse: string;
  hardwareDonations: string;
  affordableTechnology: string;
  affordableCommunityConcepts: string;
  communityGardens: string;
  forged: string;
  downloads: string;
  supportContact: string;
  githubUrl: string;
  youtubeUrl: string;
  discordUrl: string;
  linkedinUrl: string;
  tiktokUrl?: string;
  supportUrl: string;
  kofiUrl: string;
  cashAppHandle: string;
  cashAppUrl: string;
  supportEmail: string;
}

export interface KaylaRoadmapItem {
  id: string;
  name: string;
  status: 'released' | 'active' | 'preview' | 'experimental' | 'planned' | 'research' | 'aspirational';
  summary: string;
  category?: string;
}

export interface KaylaCommunity {
  donations: { cashApp: string; kofi: string };
  hardwareDonations: { email: string; examples: string[] };
  affordableCommunities: string;
  gardens: string;
  status: string;
}

export interface KaylaDownload {
  id: string;
  appId: string;
  name: string;
  version?: string;
  platform?: string;
  href: string;
  kind: 'installer' | 'portable' | 'archive' | 'source';
  size?: string;
  checksum?: string;
}

export interface KaylaRelease {
  appId: string;
  version: string;
  status: 'stable' | 'preview' | 'beta' | 'experimental' | 'paused';
  date?: string;
  notes?: string;
  downloads?: string[];
  changelog?: string;
}

export interface KaylaGitHubRepo {
  project: string;
  repositoryName: string;
  url: string;
  description: string;
  public: boolean;
  docs?: string;
  lastUpdated?: string;
}

export interface KaylaFdsSite {
  id: string;
  name: string;
  origin: string;
  authority: number;
  enabled: boolean;
}

export interface KaylaProductRelationship {
  from: string;
  to: string;
  relation: 'relatedTo' | 'companionTo' | 'publishedThrough' | 'partOf' | 'supports';
  description?: string;
}

export interface KaylaVisionTier {
  tier: 'current' | 'active' | 'research' | 'planned' | 'aspirational' | 'longTerm';
  label: string;
  items: string[];
}

export type KaylaSafeActionType =
  | 'OPEN_PAGE'
  | 'OPEN_APP'
  | 'OPEN_DOWNLOAD'
  | 'OPEN_GITHUB'
  | 'OPEN_FORGED'
  | 'OPEN_CONTACT'
  | 'OPEN_DONATE'
  | 'SHOW_APPS'
  | 'SHOW_ROADMAP';

export interface KaylaSafeAction {
  type: KaylaSafeActionType;
  label: string;
  href?: string;
  payload?: Record<string, unknown>;
}

/**
 * Every page type the site actually emits (see getPageType in lib/kayla/context.ts),
 * plus 'other' as the sink for anything a caller sends that the site never
 * produces. validate.ts derives its allowlist from this array, so the accepted
 * values and the type cannot drift apart.
 */
export const KAYLA_PAGE_TYPES = [
  'home', 'projects', 'project', 'about', 'technology', 'lab', 'forged',
  'downloads', 'notes', 'support', 'hardware', 'community', 'faq', 'privacy', 'terms', 'other'
] as const;

export type KaylaPageType = (typeof KAYLA_PAGE_TYPES)[number];

export interface KaylaPageContext {
  route: string;
  pageType: KaylaPageType;
  entity?: string;
}

export interface KaylaKnowledgeResult {
  type: 'app' | 'company' | 'founder' | 'roadmap' | 'community' | 'download' | 'faq' | 'release' | 'github' | 'vision' | 'general';
  title: string;
  snippet: string;
  action?: KaylaSafeAction;
  /** Full action set when an answer offers more than one useful route. */
  actions?: KaylaSafeAction[];
  data?: unknown;
  score?: number;
  id?: string;
  route?: string;
  sourceType?: string;
  /** Set when a canonical (entity + intent) answer produced this result. */
  intent?: string;
  /** A settled fact or scope boundary: serve as-is, never send to a model. */
  settled?: boolean;
  lastUpdated?: string;
}

export interface KaylaKnowledgeProvider {
  search(query: string, context?: KaylaPageContext, history?: KaylaConversationMessage[]): Promise<KaylaKnowledgeResult[]>;
}

export interface KaylaConversationMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface KaylaSourceReference {
  id: string;
  title: string;
  type: string;
  route?: string;
}

/**
 * Where a fact came from, for visitors who want to check it themselves.
 * 'canonical' means the fact is represented only by internal FDS knowledge
 * with no single page to point to — it is not a placeholder used to give
 * every answer a link.
 */
export type KaylaSourceKind = 'page' | 'project' | 'github' | 'release' | 'canonical';

export interface KaylaSource {
  label: string;
  route?: string;
  url?: string;
  kind: KaylaSourceKind;
}

export type KaylaChatMode = 'ai' | 'local' | 'unavailable';

/**
 * Which lane actually produced an answer. Distinct from KaylaChatMode
 * ('ai'/'local'/'unavailable'), which only describes what the visitor sees:
 * a 'local' mode can be a settled fact, a retrieved document, or a provider
 * answer that verification rejected and replaced. This field exists so tests
 * and live smoke checks can prove which lane fired instead of inferring it
 * from prose.
 */
export type KaylaRouteMode =
  | 'deterministic'
  | 'retrieval'
  | 'provider_accepted'
  | 'provider_replaced'
  | 'provider_failed_fallback'
  | 'no_results';

export type KaylaErrorType =
  | 'NO_PROVIDER'
  | 'INVALID_CONFIGURATION'
  | 'AUTH_FAILURE'
  | 'RATE_LIMITED'
  | 'QUOTA_EXHAUSTED'
  | 'TIMEOUT'
  | 'NETWORK_FAILURE'
  | 'PROVIDER_FAILURE'
  | 'MALFORMED_RESPONSE'
  | 'RETRIEVAL_FAILURE'
  | 'SERVICE_UNAVAILABLE'
  | 'VALIDATION_ERROR';

/**
 * Kayla 2.0 — which intelligence lane a request took. Server-side routing
 * metadata only: it must never reach the public browser response.
 *
 *   deterministic - a settled canonical/local answer; no provider consulted
 *   fds           - FDS question served by the provider with grounding context
 *   mixed         - FDS facts + general reasoning in one answer
 *   general       - a question unrelated to FDS, answered as a normal assistant
 */
export type KaylaLane = 'deterministic' | 'fds' | 'mixed' | 'general';

/**
 * One admitted free inference route, resolved server-side from environment
 * configuration. `apiKey` is populated from the route's key environment
 * variable; it never appears in responses or client-visible data.
 */
export interface KaylaRouteSpec {
  /** Stable internal id for logs/circuit-breaking, e.g. "groq:qwen/qwen3.8-27b". */
  id: string;
  provider: string;
  model: string;
  apiKey?: string;
  endpoint?: string;
}

export interface KaylaAIRequest {
  message: string;
  history: KaylaConversationMessage[];
  context?: KaylaPageContext;
  sources: KaylaKnowledgeResult[];
  /**
   * Kayla 2.0 lane for this request. 'general' builds the general-assistant
   * prompt (no FDS grounding block); 'mixed' adds the general-synthesis note
   * to the grounded prompt; 'fds'/absent uses the standard grounded prompt.
   */
  lane?: KaylaLane;
}

export interface KaylaAIResponse {
  content: string;
  actions?: KaylaSafeAction[];
  resolvedModel?: string;
}

export interface KaylaAIChunk {
  type: 'content' | 'done' | 'error';
  content?: string;
  error?: string;
}

export interface KaylaAIProvider {
  id: string;
  name: string;
  isAvailable(): Promise<boolean>;
  chat(request: KaylaAIRequest): Promise<KaylaAIResponse>;
  stream?(request: KaylaAIRequest): AsyncIterable<KaylaAIChunk>;
}

export interface KaylaChatRequest {
  message: string;
  history?: KaylaConversationMessage[];
  context?: KaylaPageContext;
}

export interface KaylaChatResponse {
  answer: string;
  actions?: KaylaSafeAction[];
  sources?: KaylaSourceReference[];
  /** Structured, visitor-facing source links derived from `sources`. */
  sourceLinks?: KaylaSource[];
  mode: KaylaChatMode;
  routeMode?: KaylaRouteMode;
}

export interface KaylaConfig {
  enabled: boolean;
  provider: string;
  model: string;
  apiKey: string;
  endpoint: string;
  maxMessageLength: number;
  maxHistoryMessages: number;
  rateLimitPerMinute: number;
  rateLimitPerHour: number;
  aiDailyRequestLimit: number;
  maxPayloadBytes: number;
  maxObjectDepth: number;
  requestTimeoutMs: number;
  maxRetries: number;
}

export interface KaylaEnv {
  KAYLA_ENABLED?: string;
  KAYLA_PROVIDER?: string;
  KAYLA_MODEL?: string;
  KAYLA_API_KEY?: string;
  KAYLA_ENDPOINT?: string;
  KAYLA_MAX_MESSAGE_LENGTH?: string;
  KAYLA_MAX_HISTORY_MESSAGES?: string;
  KAYLA_RATE_LIMIT_PER_MINUTE?: string;
  KAYLA_RATE_LIMIT_PER_HOUR?: string;
  KAYLA_AI_DAILY_REQUEST_LIMIT?: string;
  KAYLA_MAX_PAYLOAD_BYTES?: string;
  KAYLA_MAX_OBJECT_DEPTH?: string;
  KAYLA_PROVIDER_TIMEOUT_MS?: string;
  KAYLA_RATE_LIMIT_SALT?: string;
  KAYLA_REQUEST_TIMEOUT_MS?: string;
  KAYLA_MAX_RETRIES?: string;
  KAYLA_ALLOWED_ORIGINS?: string;
}
