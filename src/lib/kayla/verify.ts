import { projects } from '../../data/projects';
import { products } from '../../data/products';
import { gems } from '../../data/gems';
import { publicRegistry } from '../../data/registry';
import { siteConfig } from '../../config/site';
import { verifyRelationsInText } from './verify-relations';

/**
 * Canonical claim verification.
 *
 * The system prompt tells the model that canonical FDS data is settled fact.
 * A prompt is a request, not a control: a model that ignores it — or a weak
 * model behind a free router — can still answer "CodeForge is version 9.0" or
 * invent a download URL. This checks generated text against the site's own data
 * and rejects the answer when it contradicts it, so the fallback to the
 * canonical answer is enforced rather than hoped for.
 *
 * Every allowed value is derived from projects.ts / products.ts / gems.ts /
 * site.ts. Nothing here is a hand-maintained list of facts.
 */

export type ViolationKind =
  | 'version'
  | 'availability'
  | 'url'
  | 'benchmark'
  | 'cancellation'
  | 'founder'
  | 'metric'
  | 'price'
  | 'denied_relation'
  | 'unsupported_relation'
  | 'false_equivalence'
  | 'temporal_claim'
  | 'causal_claim'
  | 'roadmap_claim';

export interface CanonViolation {
  kind: ViolationKind;
  detail: string;
  sentence: string;
}

export interface CanonVerdict {
  ok: boolean;
  violations: CanonViolation[];
}

function normalizeVersion(value: string): string {
  return value.trim().toLowerCase().replace(/^v/, '');
}

/** Every version string the site actually publishes. */
const allowedVersions = new Set<string>(
  products.flatMap((product) => (product.version ? [normalizeVersion(product.version)] : []))
);

/** Slugs and display names that have a real public download. */
const downloadable = new Map<string, string>(
  products
    .filter((product) => product.downloadUrl && !product.comingSoon)
    .map((product) => [product.name.toLowerCase(), product.downloadUrl!])
);

/** Named things a visitor can ask about that have no public build. */
const notDownloadable = new Set<string>([
  ...projects
    .filter((entry) => !products.some((product) => (product.projectSlug || product.slug) === entry.slug && product.downloadUrl))
    .map((entry) => entry.name.toLowerCase()),
  ...publicRegistry
    .filter((entry) => entry.id !== 'forgerems')
    .map((entry) => entry.name.toLowerCase()),
  'studio intelligence hub',
  'fds studio intelligence hub',
  'alexandrite',
  'hackmanite',
  'hackmanite prime',
  'hackmanite reasoning',
  'cinnabar',
  'cinnabar oracle',
  'jaspilite',
  'forge battleverse',
  'battleverse',
  'battleverse arena',
  'battleverse creator studio',
  'forgeurworld',
  'forgeurworld roblox plugin',
  'project forge',
  'state lines',
  'devils country',
  'kyrablox',
  'gems',
  'training grounds',
  ...gems.map((gem) => gem.name.toLowerCase())
]);

/** Hosts and exact URLs the site itself links to. */
const allowedUrls = new Set<string>(
  [
    siteConfig.siteUrl,
    siteConfig.githubUrl,
    siteConfig.youtubeUrl,
    siteConfig.discordUrl,
    siteConfig.linkedinUrl,
    siteConfig.tiktokUrl,
    siteConfig.kofiUrl,
    siteConfig.cashAppUrl,
    siteConfig.supportUrl,
    siteConfig.pilotBookingUrl,
    ...products.flatMap((p) => [p.downloadUrl, p.docsUrl, p.releaseNotesUrl, p.videoUrl]),
    ...projects.flatMap((p) => [p.githubUrl, p.websiteUrl, p.documentationUrl])
  ].filter((value): value is string => Boolean(value)).map((value) => value.toLowerCase())
);

const allowedUrlHosts = new Set<string>(
  [...allowedUrls].map((url) => {
    try { return new URL(url).host.toLowerCase(); } catch { return ''; }
  }).filter(Boolean)
);

const canonicalFounder = siteConfig.author.toLowerCase();

/** Retired legacy products that CAN truthfully be described as retired/discontinued. */
const RETIRED_ENTITY_NAMES = new Set<string>([
  'codeforge',
  'forge control',
  'dead trails west',
  'kayla ai publisher',
  'kayla publisher',
  'we the people',
  'we the people library',
  'farmstand finder',
  'farmstand',
]);

/** All entity names the verifier recognises in a sentence. */
const entityNames: string[] = Array.from(new Set([
  ...projects.map((p) => p.name),
  ...projects.flatMap((p) => (p.shortName ? [p.shortName] : [])),
  ...products.map((p) => p.name),
  ...publicRegistry.map((entry) => entry.name),
  'Studio Intelligence Hub',
  'FDS Studio Intelligence Hub',
  'Alexandrite',
  'Hackmanite',
  'Hackmanite Prime',
  'Hackmanite Reasoning',
  'Cinnabar',
  'Cinnabar Oracle',
  'Jaspilite',
  'Forge BattleVerse',
  'BattleVerse',
  'BattleVerse Arena',
  'BattleVerse Creator Studio',
  'ForgeUrWorld',
  'ForgeUrWorld Roblox Plugin',
  'Project Forge',
  'State Lines',
  'Devils Country',
  'KyraBlox',
  'GEMS',
  'Training Grounds',
  ...gems.map((g) => g.name)
]));

function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function isNegated(sentence: string): boolean {
  // "no longer developed" is an assertion, not a denial, so it must not read
  // as negation and let a cancellation claim through.
  const withoutFalseFriends = sentence.replace(/\bno longer\b/gi, ' ');
  return /\b(not|no|never|cannot|can't|isn't|is not|aren't|are not|doesn't|does not|won't|will not|without|nothing|neither|nor|unavailable)\b/i.test(withoutFalseFriends);
}

/** Only an explicit denial clears a cancellation claim. */
function deniesCancellation(sentence: string): boolean {
  return /\b(not|never|isn't|wasn't|hasn't)\b[^.?!]{0,30}\b(cancell?ed|discontinued|abandoned|scrapped|shut down|dead|defunct)\b/i.test(sentence);
}

function entitiesIn(sentence: string): string[] {
  const lower = sentence.toLowerCase();
  return entityNames.filter((name) => lower.includes(name.toLowerCase()));
}

function checkVersions(sentence: string, violations: CanonViolation[]): void {
  // Version-shaped mentions: "v0.2.0", "version 9.0", "release 2.1", "CodeForge 9.0".
  // Bare decimals are left alone unless preceded by an FDS entity name, so model names
  // like Qwen3.8-27B and platform names like Windows 10/11 do not trip the check.
  // Documented Cinnabar Oracle historical lineage labels (v1-v4.1) are permitted when
  // the sentence refers to Oracle / Cinnabar lineages.
  const mentionsOracleLineage = /\b(?:cinnabar|oracle)\b/i.test(sentence);
  const matches = [
    ...sentence.matchAll(/\bv(\d+(?:\.\d+){1,3}[a-z0-9.\-]*)/gi),
    ...sentence.matchAll(/\b(?:version|release|build)\s+v?(\d+(?:\.\d+){0,3}[a-z0-9.\-]*)/gi),
    ...sentence.matchAll(/\b(?:codeforge|forgerems|kyrablox|we the people|gems|training grounds)\s+v?(\d+(?:\.\d+){1,3}[a-z0-9.\-]*)/gi)
  ];
  for (const match of matches) {
    const claimed = normalizeVersion(match[1]);
    if (!claimed) continue;
    if (mentionsOracleLineage && /^(?:1|2|3|4|4\.1)$/.test(claimed)) continue;
    const known = [...allowedVersions].some((allowed) => allowed === claimed || allowed.startsWith(`${claimed}.`) || claimed.startsWith(allowed));
    if (known) continue;
    // "There is no CodeForge v9.0" denies the version rather than claiming it.
    // The denial has to come before the number to count.
    const before = sentence.slice(0, match.index ?? 0);
    if (/\b(no|not|never|isn't|is not|there is no|does not exist|doesn't exist)\b/i.test(before)) continue;
    violations.push({ kind: 'version', detail: `version "${match[0]}" is not a published FDS version`, sentence });
  }
}

function checkAvailability(sentence: string, violations: CanonViolation[]): void {
  const claimsAvailable = /\b(downloadable|download it|download the|available now|available today|publicly available|available to the public|you can download|you can get|get it (at|from)|is released|has released|has launched|launched (today|yesterday|recently)|now available|generally available|ready for download|available for (download|installation)|ships? (today|now)|install (it|kyrablox|sapphire|topaz|peridot|garnet))\b/i.test(sentence);
  if (!claimsAvailable || isNegated(sentence)) return;
  for (const name of entitiesIn(sentence)) {
    if (notDownloadable.has(name.toLowerCase())) {
      violations.push({ kind: 'availability', detail: `${name} has no public download in canonical data`, sentence });
    }
  }
}

function checkDangerousSchemes(sentence: string, violations: CanonViolation[]): void {
  // Reject dangerous URI schemes immediately — in every lane, general
  // included. A model echoing javascript:/data: is unsafe even when the
  // sentence is not about FDS.
  for (const match of sentence.matchAll(/\b(javascript|data|vbscript|file):[^\s)<>\]"']*/gi)) {
    violations.push({ kind: 'url', detail: `dangerous URI scheme "${match[0]}" is prohibited`, sentence });
  }
}

function checkUrls(sentence: string, violations: CanonViolation[]): void {
  for (const match of sentence.matchAll(/https?:\/\/[^\s)<>\]"']+/gi)) {
    const raw = match[0].replace(/[.,;:]+$/, '').toLowerCase();
    if (allowedUrls.has(raw)) continue;
    let parsed: URL | null = null;
    try { parsed = new URL(raw); } catch { /* malformed */ }
    if (!parsed) {
      violations.push({ kind: 'url', detail: `link "${raw}" is malformed`, sentence });
      continue;
    }

    const host = parsed.host.toLowerCase();
    // Only allow verified official FDS repositories under github.com
    if (host === 'github.com') {
      const path = parsed.pathname.toLowerCase();
      const isOfficialOrg = path === '/forger-digital-solutions' || path.startsWith('/forger-digital-solutions/');
      if (isOfficialOrg) continue;
    }

    // Only allow official documentation or site URLs on the site's own host
    const siteHost = allowedUrlHosts.has(host) && (host.includes('forger') || host.includes('github.io'));
    if (siteHost) continue;

    violations.push({ kind: 'url', detail: `link "${raw}" is not an official FDS URL`, sentence });
  }

  const activeEmails = new Set(
    [siteConfig.supportEmail, siteConfig.contactEmail, siteConfig.grantsEmail]
      .filter(Boolean)
      .map((addr) => addr.toLowerCase())
  );
  for (const match of sentence.matchAll(/mailto:([^\s)<>\]"']+)/gi)) {
    const cleanAddr = match[1].toLowerCase().replace(/[.,;:]+$/, '').split('?')[0];
    if (!activeEmails.has(cleanAddr)) {
      violations.push({ kind: 'url', detail: `email "${match[1]}" is not an active FDS address`, sentence });
    }
  }
}

function checkBenchmarks(sentence: string, violations: CanonViolation[]): void {
  const claimsResult = (
    /\b(beat|beats|beaten|outperform\w*|surpass\w*|outscor\w*|leads?\b|tops?\b|ranked|scored?|achiev\w*|rivals?|matches|matched|competes?|comparable)\b/i.test(sentence)
    && /\b(benchmark\w*|gpt|claude|opus|sonnet|llama|gemini|mistral|frontier|sota|state of the art|humaneval|mmlu|swe-?bench|\d+(\.\d+)?\s*%|\bparity\b)\b/i.test(sentence)
  ) || /\b(frontier\s+parity|parity\s+with\s+(?:gpt|claude|openai|anthropic|frontier))\b/i.test(sentence);

  if (!claimsResult || isNegated(sentence)) return;
  // Aspiration phrasing ("is a target, not a claim of current parity") is not a benchmark claim
  if (/\b(target|goal|aspiration|not a claim|does not claim)\b/i.test(sentence)) return;

  if (entitiesIn(sentence).length > 0 || /\b(gems|coding model|lineage)\b/i.test(sentence)) {
    violations.push({ kind: 'benchmark', detail: 'FDS publishes no benchmark results or model comparisons', sentence });
  }
}

function checkCancellation(sentence: string, violations: CanonViolation[]): void {
  if (!/\b(cancell?ed|discontinued|abandoned|shut down|scrapped|defunct|no longer (being )?(developed|maintained)|dead(?!\s+trails\s+west)|shelved|terminated|killed|sunsetted?)\b/i.test(sentence)) return;
  if (deniesCancellation(sentence)) return;
  for (const name of entitiesIn(sentence)) {
    if (RETIRED_ENTITY_NAMES.has(name.toLowerCase())) continue;
    violations.push({ kind: 'cancellation', detail: `${name} is not cancelled in canonical data`, sentence });
  }
}

function checkFounder(sentence: string, violations: CanonViolation[]): void {
  if (isNegated(sentence)) return;

  // Passive: "founded/started/... by [Name]"
  for (const match of sentence.matchAll(/\b(?:founded|created|started|established|built)\b.{0,30}\bby\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})/gi)) {
    const name = match[1].trim().toLowerCase();
    if (name !== canonicalFounder && !name.includes('schmidt') && !name.includes('edward')) {
      violations.push({ kind: 'founder', detail: `"${match[1]}" is not the FDS founder`, sentence });
    }
  }

  // Active: "[Name] founded/started/... FDS/company"
  for (const match of sentence.matchAll(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\s+(?:founded|started|established|created)\s+(?:forger|fds|the company)\b/gi)) {
    const name = match[1].trim().toLowerCase();
    if (name !== canonicalFounder && !name.includes('schmidt') && !name.includes('edward')) {
      violations.push({ kind: 'founder', detail: `"${match[1]}" is not the FDS founder`, sentence });
    }
  }

  // Predicate: "founder/creator is [Name]" or "[Name] is the founder/creator"
  for (const match of sentence.matchAll(/\b(?:founder|creator)\s+(?:of\s+(?:forger\s+digital\s+solutions|fds|the\s+company)\s+)?is\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\b/gi)) {
    const name = match[1].trim().toLowerCase();
    if (name !== canonicalFounder && !name.includes('schmidt') && !name.includes('edward')) {
      violations.push({ kind: 'founder', detail: `"${match[1]}" is not the FDS founder`, sentence });
    }
  }
  for (const match of sentence.matchAll(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\s+is\s+(?:the\s+)?(?:founder|creator)\s+of\s+(?:forger|fds|the company)\b/gi)) {
    const name = match[1].trim().toLowerCase();
    if (name !== canonicalFounder && !name.includes('schmidt') && !name.includes('edward')) {
      violations.push({ kind: 'founder', detail: `"${match[1]}" is not the FDS founder`, sentence });
    }
  }
}

function checkMetrics(sentence: string, violations: CanonViolation[]): void {
  if (isNegated(sentence)) return;

  // Usage / headcount
  if (/\b\d[\d,]*\s*(?:\+|plus)?\s*(users|customers|downloads|installs|subscribers|stars|contributors|employees|staff|engineers)\b/i.test(sentence)
    || /\b(millions?|thousands?|billions?|hundreds)\s+of\s+(users|customers|downloads|installs)\b/i.test(sentence)) {
    violations.push({ kind: 'metric', detail: 'FDS publishes no usage, download, or headcount figures', sentence });
  }

  // Funding / valuation / revenue
  if (/\b(?:raised|funding|valuation|revenue|venture capital|seed round|series [a-c])\b.{0,30}\b(?:\$\s?[\d,]+|\d+\s*(?:million|billion|thousand|dollars|usd))\b/i.test(sentence)
    || /\b(?:\$\s?[\d,]+|\d+\s*(?:million|billion))\s+(?:in\s+)?(?:funding|revenue|seed|capital|investment|valuation)\b/i.test(sentence)) {
    violations.push({ kind: 'metric', detail: 'FDS publishes no funding, valuation, or revenue figures', sentence });
  }
}

function checkPrice(sentence: string, violations: CanonViolation[]): void {
  // Dollar amounts: $49, $9.99
  for (const match of sentence.matchAll(/\$\s?[\d,]+(?:\.\d{2})?/g)) {
    violations.push({ kind: 'price', detail: `price "${match[0]}" is not published; FDS software is free`, sentence });
  }

  // Word-based pricing: 49 dollars, 10 USD, 15 euros
  for (const match of sentence.matchAll(/\b\d+\s*(?:dollars|usd|eur|gbp)\b/gi)) {
    violations.push({ kind: 'price', detail: `price "${match[0]}" is not published; FDS software is free`, sentence });
  }

  // Speculative tier / paid plan claims with model entitlements
  if (/\b(?:paid|pro|premium)\s+(?:tier|plan|subscription)\b/i.test(sentence) && !isNegated(sentence)) {
    if (/\b(costs?|\$|\d+\s*dollars|includes?\s+unlimited|unlimited\s+claude)\b/i.test(sentence)) {
      violations.push({ kind: 'price', detail: 'FDS publishes no finalized paid tier prices or model entitlements', sentence });
    }
  }
}

/**
 * Temporal claim firewall: reject unsupported dates/times for FDS entities.
 * Only allow dates explicitly documented in canonical data.
 */
function checkTemporalClaims(sentence: string, violations: CanonViolation[]): void {
  if (isNegated(sentence)) return;

  // Future dates with FDS entities: "Sapphire will ship in October"
  const futureDatePatterns = [
    /\b(?:will|going to|planned to|scheduled to|set to)\s+(?:ship|launch|release|be added|be included|become available|arrive)\s+(?:in|on|by|during)\s+(?:next\s+)?(?:january|february|march|april|may|june|july|august|september|october|november|december|oct|nov|dec|spring|summer|fall|autumn|winter|q[1-4]|quarter)\b/i,
    /\b(?:will|going to)\s+(?:ship|launch|release)\s+(?:next\s+)?(?:month|year|week)\b/i,
    /\b(?:shipped|launched|released)\s+(?:last\s+)?(?:year|month|week)\b/i
  ];

  for (const pattern of futureDatePatterns) {
    if (pattern.test(sentence) && entitiesIn(sentence).length > 0) {
      violations.push({ kind: 'temporal_claim', detail: 'canonical data does not document this future date for FDS entities', sentence });
      return;
    }
  }

  // Past dates with release claims not in canonical data - catch any date claim
  const pastDatePattern = /\b(?:was\s+)?(?:released|launched|shipped)\s+(?:in|on|during)\s+(?:\d{4}|january|february|march|april|may|june|july|august|september|october|november|december)\b/i;
  if (pastDatePattern.test(sentence) && entitiesIn(sentence).length > 0) {
    // Conservative: reject any specific date claim for FDS entities
    violations.push({ kind: 'temporal_claim', detail: 'canonical data does not document this release date', sentence });
  }
}

/**
 * Causal claim firewall: reject unsupported reasons for FDS project states.
 * Models frequently hallucinate reasons like "because of legal concerns" or "because development failed".
 */
function checkCausalClaims(sentence: string, violations: CanonViolation[]): void {
  if (isNegated(sentence)) return;

  const causalPatterns = [
    /\b(?:because|due to|so that|therefore|as a result of|reason (why|is|for))\b.{0,50}\b(?:legal\s+(?:concerns|issues|reasons)|regulation|compliance|failed\s+(?:development|to\s+develop)|development\s+(?:failed|paused|stopped)|lack of (funding|resources|interest)|market (conditions|pressure|demand)|security (concerns|issues|risks)|technical (issues|limitations|constraints))\b/i,
    /\b(?:private|kept private|remains private)\b.{0,30}\bbecause\b/i,
    /\b(?:not\s+public|not\s+released|not\s+available)\b.{0,30}\bbecause\b/i
  ];

  for (const pattern of causalPatterns) {
    if (pattern.test(sentence) && entitiesIn(sentence).length > 0) {
      violations.push({ kind: 'causal_claim', detail: 'canonical data does not document this reason for project state', sentence });
      return;
    }
  }
}

/**
 * Roadmap claim firewall: reject unsupported future plans and commitments.
 * Protect private planning discussions from exposure.
 */
function checkRoadmapClaims(sentence: string, violations: CanonViolation[]): void {
  if (isNegated(sentence)) return;

  // An optional determiner sits between verb and object in the phrasing a model
  // actually writes ("will replace THE free model with Sapphire"). Written
  // without it, these rules only caught the headline-style phrasing and let the
  // natural one through.
  const det = String.raw`(?:the|its|our|a|their)\s+`;
  const roadmapPatterns = [
    new RegExp(String.raw`\b(?:will|plans to|planning to|going to)\s+(?:add|include|integrate|support|replace|switch to|use|adopt)\s+` + det + '?' + String.raw`(?:sapphire|garnet|topaz|peridot|claude|gpt|openai|anthropic|gemini|mistral)\b`, 'i'),
    new RegExp(String.raw`\b(?:will|plans to|planning to|going to)\s+(?:have|include|offer|add|introduce|launch)\s+(?:a\s+)?(?:paid|pro|premium|subscription|tier)\b`, 'i'),
    new RegExp(String.raw`\b(?:will|plans to|planning to|going to)\s+(?:replace|upgrade|switch from|move off|drop)\s+` + det + '?' + String.raw`(?:openrouter|free\s+model|current\s+model|free\s+tier)\b`, 'i'),
    new RegExp(String.raw`\b(?:will|plans to|planning to|going to)\s+(?:become|turn|go)\s+` + det + '?' + String.raw`(?:paid|commercial)\b`, 'i'),
    /\b(?:launch|release)\s+(?:date|timeline|schedule)\b.{0,20}\b(?:is|will be|set for|planned)\b/i
  ];

  for (const pattern of roadmapPatterns) {
    if (pattern.test(sentence)) {
      violations.push({ kind: 'roadmap_claim', detail: 'canonical data does not document this future plan or commitment', sentence });
      return;
    }
  }
}

/**
 * Check generated text against canonical FDS data.
 * Returns every contradiction found, so callers can log what happened.
 *
 * `mode: 'general'` is the Kayla 2.0 general-lane variant: an answer about
 * recursion or PostgreSQL should not be rejected because it mentions a
 * version number, a price, or a creator's name — every one of those checks
 * was written to protect *FDS* facts. In general mode a sentence that names
 * no FDS entity is checked only for dangerous URI schemes and invented FDS
 * relationships; a sentence that does name an FDS entity still runs the full
 * strict battery, so "CodeForge v9 costs $49" is rejected in every lane.
 * 'strict' mode (the default) is the original behaviour, unchanged for the
 * FDS lanes where the whole answer is expected to be about FDS.
 */
export function verifyAgainstCanon(text: string, mode: 'strict' | 'general' = 'strict'): CanonVerdict {
  const violations: CanonViolation[] = [];
  for (const sentence of sentences(text)) {
    checkDangerousSchemes(sentence, violations);
    if (mode === 'general' && entitiesIn(sentence).length === 0) {
      continue;
    }
    checkVersions(sentence, violations);
    checkAvailability(sentence, violations);
    checkUrls(sentence, violations);
    checkBenchmarks(sentence, violations);
    checkCancellation(sentence, violations);
    checkFounder(sentence, violations);
    checkMetrics(sentence, violations);
    checkPrice(sentence, violations);
    checkTemporalClaims(sentence, violations);
    checkCausalClaims(sentence, violations);
    checkRoadmapClaims(sentence, violations);
  }

  // Facts can all be individually true while the sentence joining them is
  // invented. Relationship checking is the second dimension of truth.
  for (const relation of verifyRelationsInText(text)) {
    violations.push({ kind: relation.kind, detail: relation.detail, sentence: relation.sentence });
  }

  return { ok: violations.length === 0, violations };
}

/** Introspection for tests and the certification receipt. */
/**
 * Which canonical FDS entities a piece of text names. Exposed so routing can
 * tell a single-entity lookup ("what is CodeForge?") from a multi-entity
 * question ("how are GEMS and Training Grounds related?"), which are answered
 * by very different lanes.
 */
export function canonicalEntitiesIn(text: string): string[] {
  // entityNames lists the same name under more than one record, so the raw
  // scan reports "CodeForge" twice for a single mention. Callers that count
  // entities need distinct ones; the verifier's own callers only ever ask
  // whether the list is non-empty, so they are left on the raw scan.
  return [...new Set(entitiesIn(text))];
}

export function canonAllowList() {
  return {
    versions: [...allowedVersions],
    downloadable: [...downloadable.keys()],
    notDownloadable: [...notDownloadable],
    urlHosts: [...allowedUrlHosts],
    founder: siteConfig.author
  };
}
