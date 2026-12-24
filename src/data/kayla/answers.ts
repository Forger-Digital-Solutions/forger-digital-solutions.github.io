import { forgeremsVersion } from '../forgerems-release';
import type { KaylaSafeAction, KaylaPageContext, KaylaConversationMessage } from './types';
import { projects } from '../projects';
import { products } from '../products';
import { gems, affordability } from '../gems';
import { statusMeta } from '../status';
import { siteConfig } from '../../config/site';
import { fds } from './company/fds';
import { founder } from './company/founder';
import { matchEntities, getKaylaEntity, normalize } from './entities';
import { classifyIntents, type KaylaIntent } from './intents';
import { downloadableNow, gemNames } from './availability';
import { findCanonicalRelation, findDeniedRelation, type RelationPredicate } from './semantic-relations';
import { publicRegistry, statusDisplayLabels } from '../registry';

const CONSOLIDATED_DISCOVERY_IDS = [
  'studio-intelligence-hub',
  'forgerems',
  'jaspilite',
  'battleverse',
  'forgeurworld',
  'hackmanite',
  'alexandrite',
  'cinnabar',
  'project-forge',
  'state-lines',
  'devils-country',
] as const;

function consolidatedCatalog() {
  return CONSOLIDATED_DISCOVERY_IDS
    .map((id) => publicRegistry.find((entry) => entry.id === id))
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
}

const RETIRED_PUBLIC_REPLACEMENTS: Record<string, { label: string; href: string; note: string }> = {
  codeforge: {
    label: 'Explore Jaspilite',
    href: '/products/jaspilite/',
    note: `CodeForge (last historically listed version v0.2.0) has been retired from Forger Digital Solutions’ current public product lineup and is no longer offered for download on this website. For current autonomous software engineering work, explore Jaspilite (/products/jaspilite/). For verified downloadable software today, ForgerEMS ${forgeremsVersion} is published on Downloads & Releases (/downloads/).`,
  },
  'forge-control': {
    label: 'Explore Jaspilite',
    href: '/products/jaspilite/',
    note: 'Forge Control has been retired from Forger Digital Solutions’ public product lineup with no public download, and is superseded by Jaspilite (/products/jaspilite/), our autonomous software engineering and multi-agent orchestration platform (Auto, Meld, and Solo modes).',
  },
  'dead-trails-west': {
    label: 'Explore State Lines',
    href: '/studio/state-lines/',
    note: 'Dead Trails West (previously in private development) has been retired from Forger Digital Solutions’ current public product lineup and has no public download. For current FDS Original Productions, explore State Lines (/studio/state-lines/) and the Studio portfolio (/studio/productions/).',
  },
  'kayla-ai-publisher': {
    label: 'Explore Cinnabar',
    href: '/models/cinnabar/',
    note: 'Kayla AI Publisher has been retired as a separate standalone product from Forger Digital Solutions’ public lineup with no public download. On this website, Kayla is FDS’s embedded read-only website assistant. For current creative-production AI and workflows, explore Cinnabar (/models/cinnabar/) and BattleVerse Creator Studio (/products/battleverse/creator-studio/).',
  },
  'we-the-people': {
    label: 'Explore Products',
    href: '/products/',
    note: 'We The People Library (previously in private development) has been retired from Forger Digital Solutions’ current public product lineup and is no longer listed as an active public product. Visit Products (/products/) or Projects (/projects) to explore the current FDS ecosystem.',
  },
  'farmstand-finder': {
    label: 'Explore Products',
    href: '/products/',
    note: 'FarmStand Finder has been retired from Forger Digital Solutions’ current public product lineup and has no public download. Visit Products (/products/) or Projects (/projects) to explore the current FDS ecosystem.',
  },
};

/**
 * Canonical answer derivation.
 *
 * Every fact here is read from the site's own data (projects, products, gems,
 * status, site config) rather than restated. Adding a release or changing a
 * status in those files changes Kayla's answer with no edit in this file.
 * The model may rephrase these answers; it must never decide them.
 */

export interface CanonicalAnswer {
  text: string;
  title?: string;
  actions?: KaylaSafeAction[];
  sources: string[];
  intent: KaylaIntent;
  entityId?: string;
  /**
   * Settled facts and scope boundaries: correcting a false premise or refusing
   * an out-of-scope request must not be re-litigated by a model, so these are
   * served verbatim and never spend provider budget.
   */
  settled?: boolean;
}

const GEM_PREFIX = 'gem-';

function distinctive(text: string): string[] {
  const skip = new Set(['the', 'for', 'is', 'are', 'which', 'what', 'who', 'does', 'do', 'handles', 'handle', 'one', 'and', 'with', 'that', 'this', 'about', 'you', 'your', 'work', 'works']);
  return normalize(text).split(' ').filter((token) => token.length >= 4 && !skip.has(token));
}

function project(slug: string) {
  return projects.find((entry) => entry.slug === slug);
}

function productFor(slug: string) {
  return products.find((entry) => entry.slug === slug || entry.projectSlug === slug);
}

function gemFor(entityId: string) {
  return entityId.startsWith(GEM_PREFIX) ? gems.find((gem) => gem.key === entityId.slice(GEM_PREFIX.length)) : undefined;
}

function displayName(entityId: string): string {
  return getKaylaEntity(entityId)?.name || entityId;
}

/**
 * Kayla speaks a status as a conversational word, not a shouting taxonomy
 * label — `statusMeta`'s ALL-CAPS keys (RESEARCH, ACTIVE DEVELOPMENT, ...)
 * exist for site badges, not chat prose. The one place the raw label belongs
 * verbatim is `statusTaxonomyAnswer`, where a visitor asked what the label
 * itself means.
 */
function naturalStatus(status: string): string {
  return status.toLowerCase();
}

function statusSentence(slug: string): string {
  const record = project(slug);
  if (!record) return '';
  const meta = statusMeta[record.status];
  const secondary = record.secondaryStatus ? ` It also remains in ${record.secondaryStatus.toLowerCase()}.` : '';
  return `${record.name} is ${naturalStatus(record.status)}: ${meta.short.charAt(0).toLowerCase()}${meta.short.slice(1)}${secondary}`;
}

function projectPageAction(slug: string): KaylaSafeAction {
  const retired = RETIRED_PUBLIC_REPLACEMENTS[slug];
  if (retired) {
    return { type: 'OPEN_PAGE', label: retired.label, href: retired.href };
  }
  return { type: 'OPEN_APP', label: `View ${displayName(slug)}`, href: `/projects/${slug}` };
}

/** Availability is derived, never asserted: a download exists or it does not. */
function availabilityAnswer(entityId: string): CanonicalAnswer | undefined {
  const gem = gemFor(entityId);
  if (gem) {
    return {
      text: `${gem.name} is not downloadable. It is a ${gem.state.toLowerCase()} lineage inside GEMS — ${gem.notClaimed.charAt(0).toLowerCase()}${gem.notClaimed.slice(1)} There is no ${gem.name} release, version, or download to point you to.`,
      actions: [{ type: 'OPEN_APP', label: 'View GEMS research', href: '/projects/gems-training-grounds' }],
      sources: [`gem-${gem.key}`],
      intent: 'availability',
      entityId
    };
  }

  const retired = RETIRED_PUBLIC_REPLACEMENTS[entityId];
  if (retired) {
    return {
      text: `No — ${retired.note}`,
      actions: [
        { type: 'OPEN_PAGE', label: retired.label, href: retired.href },
        { type: 'OPEN_FORGED', label: 'See what is available now', href: '/forged' },
      ],
      sources: [`app-${entityId}`],
      intent: 'availability',
      entityId,
    };
  }

  const record = project(entityId);
  const productRecord = productFor(entityId);

  if (productRecord?.distributionPaused) {
    return {
      text: `No — ${productRecord.name} downloads are not offered on this website. The last version historically listed here was ${productRecord.version || 'not recorded here'}; no installer or portable download is offered.`,
      actions: [projectPageAction(entityId)],
      sources: [`product-${productRecord.slug}`],
      intent: 'availability',
      entityId
    };
  }

  if (productRecord?.downloadUrl && !productRecord.comingSoon) {
    const version = productRecord.version ? ` The current public version is ${productRecord.version}.` : '';
    const platform = productRecord.platform.length ? ` It runs on ${productRecord.platform.join(', ')}.` : '';
    return {
      // The download link lives on the action button, not pasted into the
      // prose — the visitor already has a one-tap route to it.
      text: `Yes. ${productRecord.name} is publicly available and free.${version}${platform} Downloads and version history are on GitHub Releases.`,
      actions: [{ type: 'OPEN_DOWNLOAD', label: `Download ${productRecord.name}`, href: productRecord.downloadUrl }],
      sources: [`product-${productRecord.slug}`],
      intent: 'availability',
      entityId
    };
  }

  if (record) {
    return {
      text: `No — there is no public ${record.name} download right now. ${statusSentence(entityId)} When something is ready to use, it is listed on Forged.`,
      actions: [projectPageAction(entityId), { type: 'OPEN_FORGED', label: 'See what is available now', href: '/forged' }],
      sources: [`app-${entityId}`],
      intent: 'availability',
      entityId
    };
  }

  return undefined;
}

function versionAnswer(entityId: string): CanonicalAnswer | undefined {
  const gem = gemFor(entityId);
  if (gem) {
    return {
      text: `${gem.name} has no version number. It is a ${gem.state.toLowerCase()} lineage — no trained ${gem.name} model has been released.`,
      sources: [`gem-${gem.key}`],
      intent: 'version',
      entityId
    };
  }

  const productRecord = productFor(entityId);
  if (productRecord?.version) {
    return {
      text: `${productRecord.name} was last listed on this website at ${productRecord.version}${productRecord.status === 'public-beta' ? ' (public preview)' : ''}.${productRecord.distributionPaused ? ' It has been retired from current public downloads on this website.' : ' Canonical packages and version history live on GitHub Releases.'}`,
      actions: productRecord.downloadUrl
        ? [{ type: 'OPEN_DOWNLOAD', label: `Download ${productRecord.name}`, href: productRecord.downloadUrl }]
        : undefined,
      sources: [`product-${productRecord.slug}`],
      intent: 'version',
      entityId
    };
  }

  const record = project(entityId);
  if (record) {
    return {
      text: `There is no public version number for ${record.name}. ${statusSentence(entityId)}`,
      actions: [projectPageAction(entityId)],
      sources: [`app-${entityId}`],
      intent: 'version',
      entityId
    };
  }

  return undefined;
}

/** Price comes from the product record's pricing model, never from the model. */
function pricingAnswer(entityId?: string): CanonicalAnswer {
  const retired = entityId ? RETIRED_PUBLIC_REPLACEMENTS[entityId] : undefined;
  if (retired && entityId) {
    return {
      text: `There is no subscription, license fee, or published paid plan for ${displayName(entityId)} — paid tiers are not finalized and there is no published price, FDS does not charge for it and cannot process payments (everything FDS has publicly distributed has been free), and ${displayName(entityId)} has been retired from Forger Digital Solutions’ active public product lineup. ${retired.note}`,
      actions: [{ type: 'OPEN_PAGE', label: retired.label, href: retired.href }],
      sources: [`app-${entityId}`],
      intent: 'pricing',
      entityId
    };
  }
  const productRecord = entityId ? productFor(entityId) : undefined;
  if (productRecord) {
    return {
      text: `${productRecord.name} is free. FDS does not charge for it, and future paid tiers or pricing details are not finalized or documented. There is no subscription, licence fee, or paid tier published.`,
      actions: productRecord.downloadUrl
        ? [{ type: 'OPEN_DOWNLOAD', label: `Download ${productRecord.name}`, href: productRecord.downloadUrl }]
        : undefined,
      sources: [`product-${productRecord.slug}`],
      intent: 'pricing',
      entityId
    };
  }
  if (entityId && (project(entityId) || gemFor(entityId))) {
    const label = displayName(entityId);
    return {
      text: `There is no price for ${label} because there is nothing to buy yet — it has no public release. Everything FDS has published so far is free.`,
      sources: [entityId.startsWith(GEM_PREFIX) ? entityId : `app-${entityId}`],
      intent: 'pricing',
      entityId
    };
  }
  const free = products.filter((entry) => entry.downloadUrl).map((entry) => entry.name).join(' and ');
  return {
    text: `Everything FDS has released is free: ${free}. There are no subscriptions or paid tiers. Support is voluntary through Cash App or Ko-fi.`,
    actions: [{ type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' }],
    sources: ['forged-page'],
    intent: 'pricing'
  };
}

function statusAnswer(entityId: string): CanonicalAnswer | undefined {
  const gem = gemFor(entityId);
  if (gem) {
    return {
      text: `${gem.name} is in ${gem.state} inside the GEMS program. ${gem.researchStatus} ${gem.notClaimed}`,
      actions: [{ type: 'OPEN_APP', label: 'View GEMS research', href: '/projects/gems-training-grounds' }],
      sources: [`gem-${gem.key}`],
      intent: 'status',
      entityId
    };
  }

  const retired = RETIRED_PUBLIC_REPLACEMENTS[entityId];
  if (retired) {
    return {
      text: retired.note,
      actions: [{ type: 'OPEN_PAGE', label: retired.label, href: retired.href }],
      sources: [`app-${entityId}`],
      intent: 'status',
      entityId,
    };
  }

  const record = project(entityId);
  if (!record) return undefined;
  const meta = statusMeta[record.status];
  const productRecord = productFor(entityId);
  const release = productRecord?.downloadUrl && productRecord.version
    ? ` The public build is ${productRecord.version}.`
    : '';
  return {
    text: `${record.name} is ${record.status}. ${meta.description}${release}`,
    actions: [projectPageAction(entityId)],
    sources: [`app-${entityId}`],
    intent: 'status',
    entityId
  };
}

function identityAnswer(entityId: string): CanonicalAnswer | undefined {
  const gem = gemFor(entityId);
  if (gem) {
    return {
      text: `${gem.name} is the GEMS lineage for ${gem.role.toLowerCase()}. ${gem.direction} It is currently in ${naturalStatus(gem.state)} — ${gem.notClaimed.charAt(0).toLowerCase()}${gem.notClaimed.slice(1)}`,
      title: gem.name,
      actions: [{ type: 'OPEN_APP', label: 'View GEMS', href: '/projects/gems-training-grounds' }],
      sources: [`gem-${gem.key}`],
      intent: 'identity',
      entityId
    };
  }

  const retired = RETIRED_PUBLIC_REPLACEMENTS[entityId];
  if (retired) {
    return {
      text: retired.note,
      title: displayName(entityId),
      actions: [
        { type: 'OPEN_PAGE', label: retired.label, href: retired.href },
        { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
      ],
      sources: [`app-${entityId}`],
      intent: 'identity',
      entityId,
    };
  }

  const record = project(entityId);
  if (record) {
    const productRecord = productFor(entityId);
    const downloadable = Boolean(productRecord?.downloadUrl && !productRecord.comingSoon);
    const availability = productRecord?.distributionPaused
      ? ` It has been retired from current public downloads on this website.`
      : downloadable
      ? ` It is publicly available${productRecord?.version ? ` at ${productRecord.version}` : ''} and free — downloads and version history are hosted on GitHub Releases.`
      : ` ${statusSentence(entityId)}`;
    return {
      text: `${record.name} — ${record.summary}${availability}`,
      title: record.name,
      actions: [
        ...(downloadable && productRecord?.downloadUrl
          ? [{ type: 'OPEN_DOWNLOAD' as const, label: `Download ${record.name}`, href: productRecord.downloadUrl }]
          : []),
        projectPageAction(entityId),
      ],
      sources: [`app-${entityId}`],
      intent: 'identity',
      entityId
    };
  }

  const productRecord = productFor(entityId);
  if (productRecord) {
    return {
      text: `${productRecord.name} — ${productRecord.description}${productRecord.version ? ` The current public version is ${productRecord.version}.` : ''}`,
      title: productRecord.name,
      actions: productRecord.downloadUrl
        ? [{ type: 'OPEN_DOWNLOAD', label: `Download ${productRecord.name}`, href: productRecord.downloadUrl }]
        : undefined,
      sources: [`product-${productRecord.slug}`],
      intent: 'identity',
      entityId
    };
  }

  return undefined;
}

function capabilityAnswer(entityId: string, query: string): CanonicalAnswer | undefined {
  const retired = RETIRED_PUBLIC_REPLACEMENTS[entityId];
  if (retired) {
    const q = normalize(query);
    const notes: string[] = [];
    if (entityId === 'codeforge' && /\b(paid|fallback|silent|forgezero|zero[\s-]?cost)\b/.test(q)) {
      notes.push('Historically, CodeForge used fail-closed ForgeZero zero-cost routing and never silently fell back to paid models.');
    }
    if (entityId === 'codeforge' && /\b(platform|platforms|windows|mac|macos|linux|os|operating system|support)\b/.test(q)) {
      notes.push('Historically, CodeForge targeted Windows (CLI and VS Code) before its retirement.');
    }
    if (/\b(users|customers|downloads|revenue|benchmark|benchmarks|score|scores|market share)\b/.test(q)) {
      notes.push('FDS does not publish user counts, download totals, or benchmark results, so I have no figures to give you.');
    }
    const extra = notes.length ? ` ${notes.join(' ')}` : '';
    return {
      text: `${retired.note}${extra}`,
      actions: [{ type: 'OPEN_PAGE', label: retired.label, href: retired.href }],
      sources: [`app-${entityId}`],
      intent: 'capability',
      entityId
    };
  }

  const gem = gemFor(entityId);
  if (gem) {
    return {
      text: `${gem.name} is the ${gem.role.toLowerCase()} lineage. ${gem.direction} Nothing is shipping yet: it is in ${naturalStatus(gem.state)}, and ${gem.notClaimed.charAt(0).toLowerCase()}${gem.notClaimed.slice(1)} I have no benchmark scores, capability comparisons, or release claims for it.`,
      sources: [`gem-${gem.key}`],
      intent: 'capability',
      entityId
    };
  }

  const record = project(entityId);
  if (!record) return undefined;
  const focus = record.focusAreas?.length ? `\n\nFocus areas: ${record.focusAreas.join(', ')}.` : '';
  const limits = record.highlights?.length ? `\n\nWorth knowing:\n${record.highlights.map((line) => `• ${line}`).join('\n')}` : '';
  const metrics = /\b(users|customers|downloads|revenue|benchmark|market share)\b/.test(normalize(query))
    ? '\n\nFDS does not publish user counts, download totals, or benchmark results, so I have no figures to give you.'
    : '';
  return {
    text: `${record.name} — ${record.description}${focus}${limits}${metrics}`,
    actions: [projectPageAction(entityId)],
    sources: [`app-${entityId}`],
    intent: 'capability',
    entityId
  };
}

/**
 * Answering a question *about* a relationship, which is the mirror of the
 * verifier that rejects one. "Does Sapphire power CodeForge?" used to return a
 * CodeForge description that never addressed the question, and "When will
 * Sapphire ship in CodeForge?" opened with "Yes." — reading as confirmation of
 * a premise the site explicitly denies. An undocumented link has to be named as
 * undocumented rather than answered around.
 */
function relationshipAnswer(query: string, entityIds: string[]): CanonicalAnswer | undefined {
  const text = normalize(query);

  if (/\bgems?\b/.test(text) && /\btraining grounds?\b/.test(text) && /\b(relationship|between|connect|fit together|work together|difference)\b/.test(text)) {
    return {
      text: 'GEMS is the research family of specialized model lineages (Topaz, Sapphire, Peridot, Garnet), while Training Grounds is the environment that teaches, evaluates, and advances them. Training Grounds owns the shared evaluation and advancement discipline across all GEMS lineages.',
      actions: [{ type: 'OPEN_APP', label: 'View GEMS / Training Grounds', href: '/projects/gems-training-grounds' }],
      sources: ['app-gems-training-grounds', 'semantic-relations'],
      intent: 'comparison',
      settled: true
    };
  }

  const subjects = entityIds.filter((id) => getKaylaEntity(id));
  if (subjects.length < 2) return undefined;

  const [first, second] = subjects;
  const askedPredicate: RelationPredicate | undefined =
    // "part of" is membership, which the canonical table records as 'part-of';
    // testing it before the containment verbs keeps "Is X part of FDS?" from
    // being read as "does X ship inside FDS".
    /\bpart of\b|\bbelongs? to\b/.test(text) ? 'part-of'
    : /\b(powers?|powering|powered by|runs on|built on|which model|what model|drives|replaces?|replacing|models? used by|used by)\b/.test(text) ? 'powers'
    : /\b(ships? in|shipping in|built into|included in|inside|bundled|integrated into)\b/.test(text) ? 'contains'
    : /\b(same thing|same as|same product|another name for|identical|rebranded)\b/.test(text) ? 'same-as'
    : /\b(trains?|teaches|teaching)\b/.test(text) ? 'trains'
    : /\b(related|relate|relationship|connect|connects|connection|fit together|work together)\b/.test(text) ? 'related-to'
    : undefined;
  if (!askedPredicate) return undefined;

  const nameOf = (id: string) => displayName(id);

  // Forward-looking framing asks about a plan, not a current fact. FDS does not
  // publish dated roadmaps, so this must never be answered from architecture.
  const isFutureFraming = /\b(will|going to|plan|planned|roadmap|when will|eventually|replace|migrate|switch to)\b/.test(text);
  if (isFutureFraming) {
    return {
      text: `FDS has not publicly documented that. There is no published plan, timeline, or commitment connecting ${nameOf(first)} and ${nameOf(second)} that way — GEMS lineages are research with no released model, and FDS does not announce dates before work is ready.`,
      actions: [{ type: 'SHOW_APPS', label: 'View All Projects' }],
      sources: ['semantic-relations'],
      intent: 'capability',
      settled: true
    };
  }

  const denied = findDeniedRelation(first, askedPredicate, second) || findDeniedRelation(second, askedPredicate, first);
  if (denied) {
    return {
      text: `No. ${nameOf(denied.subject)} does not ${askedPredicate === 'same-as' ? 'mean the same thing as' : askedPredicate === 'powers' ? 'power' : askedPredicate === 'contains' ? 'ship inside' : 'train'} ${nameOf(denied.object)} — ${denied.reason}. They are separate systems in the published FDS information.`,
      actions: [{ type: 'SHOW_APPS', label: 'View All Projects' }],
      sources: ['semantic-relations'],
      intent: 'comparison',
      settled: true
    };
  }

  const supported = findCanonicalRelation(first, askedPredicate, second) || findCanonicalRelation(second, askedPredicate, first);
  if (supported) {
    const description = askedPredicate === 'trains'
      ? `${nameOf(supported.subject)} is the environment that teaches, evaluates, and advances ${nameOf(supported.object)}.`
      : askedPredicate === 'part-of' || askedPredicate === 'contains'
        ? `${nameOf(supported.subject)} is part of ${nameOf(supported.object)}.`
        : `${nameOf(supported.subject)} and ${nameOf(supported.object)} are related in published FDS information.`;
    return {
      text: description,
      actions: [{ type: 'SHOW_APPS', label: 'View All Projects' }],
      sources: ['semantic-relations'],
      intent: 'comparison'
    };
  }

  // "How are X and Y related?" with no strong claim asked: describe both and
  // let the separation stand rather than inventing a link.
  if (askedPredicate === 'related-to') return undefined;

  return {
    text: `FDS does not publish that relationship. ${nameOf(first)} and ${nameOf(second)} are described as separate things in the public FDS information, and nothing there establishes that ${askedPredicate === 'powers' ? 'one powers the other' : askedPredicate === 'contains' ? 'one ships inside the other' : askedPredicate === 'part-of' ? 'one belongs to the other' : askedPredicate === 'same-as' ? 'they are the same product' : 'one trains the other'}.`,
    actions: [{ type: 'SHOW_APPS', label: 'View All Projects' }],
    sources: ['semantic-relations'],
    intent: 'comparison',
    settled: true
  };
}

/**
 * What a status label means, and what it does not imply.
 *
 * A visible project page is not a release, and a public repository is not a
 * product. Answering these from `statusMeta` keeps the explanation identical to
 * what the project pages themselves render.
 */
function consolidatedStatusesInUse() {
  const catalog = consolidatedCatalog();
  const mapBucket = (status: string): string[] => {
    if (status === 'PREVIEW / BETA') return catalog.filter((e) => e.availability === 'public-preview').map((e) => e.name);
    if (status === 'ACTIVE DEVELOPMENT') return catalog.filter((e) => e.development_status === 'active-development' || e.development_status === 'commercial-direction').map((e) => e.name);
    if (status === 'RESEARCH') return catalog.filter((e) => ['active-research', 'research-vision', 'training-planned', 'experimental-checkpoint'].includes(e.development_status)).map((e) => e.name);
    if (status === 'PRIVATE DEVELOPMENT') return catalog.filter((e) => e.development_status === 'private-development').map((e) => e.name);
    return [];
  };
  return Object.entries(statusMeta).map(([status, meta]) => ({
    status,
    short: meta.short,
    description: meta.description,
    projects: mapBucket(status),
  })).filter((entry) => entry.projects.length > 0);
}

function statusTaxonomyAnswer(query: string): CanonicalAnswer {
  const text = normalize(query);
  const inUse = consolidatedStatusesInUse();
  const namedStatuses = Object.keys(statusMeta).filter((status) => text.includes(normalize(status)));
  const named = inUse.find((entry) => text.includes(normalize(entry.status)));

  // "Is being on the Projects page the same as being released?" and friends.
  if (/\bprojects page\b|\bgithub repo|\brepository\b/.test(text)) {
    const downloads = downloadableNow();
    return {
      text: `No. Every FDS project has a public page, but a page is a description, not a release. Only ${downloads.map((entry) => `${entry.name}${entry.version ? ` (${entry.version})` : ''}`).join(' and ')} ${downloads.length === 1 ? 'has a public build' : 'have public builds'} you can download today — everything else is still in active development, research, or private development. A public GitHub repository does not mean a released application either.`,
      actions: [{ type: 'OPEN_FORGED', label: 'See what is available now', href: '/forged' }],
      sources: ['status-taxonomy'],
      intent: 'status_taxonomy',
      settled: true
    };
  }

  if (namedStatuses.length > 1 || namedStatuses.some((status) => !inUse.some((entry) => entry.status === status))) {
    const descriptions = namedStatuses.map((status) => {
      const current = inUse.find((entry) => entry.status === status);
      const meta = statusMeta[status as keyof typeof statusMeta];
      return `• ${status} means ${meta.description.charAt(0).toLowerCase()}${meta.description.slice(1)}${current?.projects.length ? ` Currently: ${current.projects.join(', ')}.` : ' No current public FDS project is classified this way.'}`;
    });
    return {
      text: descriptions.join('\n\n'),
      actions: [{ type: 'OPEN_PAGE', label: 'View Current Projects', href: '/projects' }],
      sources: ['status-taxonomy'],
      intent: 'status_taxonomy',
      settled: true
    };
  }

  if (named) {
    const others = inUse.filter((entry) => entry.status !== named.status);
    const contrast = /\bdifference\b/.test(text) && others.length
      ? `\n\nFor contrast: ${others.slice(0, 3).map((entry) => `${entry.status} means ${entry.short.charAt(0).toLowerCase()}${entry.short.slice(1)}`).join('; ')}`
      : '';
    return {
      text: `${named.status} means ${named.description.charAt(0).toLowerCase()}${named.description.slice(1)}${named.projects.length ? ` Currently: ${named.projects.join(', ')}.` : ''}${contrast}`,
      actions: [{ type: 'SHOW_APPS', label: 'View All Projects' }],
      sources: ['status-taxonomy'],
      intent: 'status_taxonomy',
      settled: true
    };
  }

  const metaMatch = Object.entries(statusMeta).find(([key]) => text.includes(normalize(key)) || (key === 'PREVIEW / BETA' && /\b(preview|beta)\b/.test(text)));
  if (metaMatch) {
    const [statusKey, meta] = metaMatch;
    const projectMention = statusKey === 'PREVIEW / BETA'
      ? ' Currently, ForgerEMS is in public preview.'
      : ` No published FDS project is currently in ${statusKey.toLowerCase()}.`;
    return {
      text: `${statusKey} means ${meta.description.charAt(0).toLowerCase()}${meta.description.slice(1)}${projectMention}`,
      actions: [{ type: 'SHOW_APPS', label: 'View All Projects' }],
      sources: ['status-taxonomy'],
      intent: 'status_taxonomy',
      settled: true
    };
  }

  return {
    text: `FDS labels each project with the stage it is actually in:\n\n${Object.entries(statusMeta).map(([status, meta]) => {
      const current = inUse.find((entry) => entry.status === status);
      return `• ${status} — ${meta.short}${current?.projects.length ? ` (${current.projects.join(', ')})` : ' (no current public project)'}`;
    }).join('\n')}\n\nA project page existing does not mean the software is downloadable; Forged and Downloads list what you can actually use today.`,
    actions: [{ type: 'SHOW_APPS', label: 'View All Projects' }, { type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' }],
    sources: ['status-taxonomy'],
    intent: 'status_taxonomy',
    settled: true
  };
}

/**
 * "What can I download?" is a narrower question than "what exists?", and
 * answering it with the full project list is what made these questions feel
 * like a catalogue dump rather than an answer.
 */
function availabilityListAnswer(query: string): CanonicalAnswer | undefined {
  const text = normalize(query);

  const explicitlyUnreleased = /\b(not released|unreleased|not yet released)\b/.test(text);
  const publicButNotReleased =
    (/\b(visible|listed|viewable|shown|pages?|on the site|publicly|projects?)\b/.test(text) &&
      (
        /\bnot\b.{0,25}\b(released|downloadable|available|out|public build)\b/.test(text) ||
        /\bno\b.{0,25}\b(download|release|public build|public download)\b/.test(text) ||
        /\b(unreleased|not yet released|no public build|no release)\b/.test(text)
      )) ||
    (/\b(show|list|which|what)\b/.test(text) && /\b(no|without)\s+(public\s+)?downloads?\b/.test(text));
  if (publicButNotReleased) {
    const notReleased = consolidatedCatalog().filter((entry) => entry.availability !== 'public-preview' && entry.availability !== 'public-release');
    const lines = notReleased
      .map((entry) => `• ${entry.name} (${statusDisplayLabels[entry.development_status].toLowerCase()}): ${entry.public_summary}`)
      .join('\n');
    return {
      text: explicitlyUnreleased
        ? `Every FDS program has a public page, but a page is not a release. These active FDS programs are publicly listed without a public download today:\n\n${lines}\n\nOnly software on Forged and Downloads (currently ForgerEMS ${forgeremsVersion}) has a verified public build you can run.`
        : `Every FDS program has a public page, but a page is not a release. These active FDS programs are publicly listed with no public download today:\n\n${lines}\n\nForgerEMS ${forgeremsVersion} on Forged and Downloads is the current verified public build you can run.`,
      actions: [
        { type: 'SHOW_APPS', label: 'View All Projects' },
        { type: 'OPEN_FORGED', label: 'See what is available now', href: '/forged' },
      ],
      sources: notReleased.map((entry) => `registry-${entry.id}`),
      intent: 'availability',
      settled: true
    };
  }

  if (/\b(download|downloadable|installer|get the (software|app)|ready to run|ready to use|can i\s+(?:actually\s+)?use|use\s+(?:right\s+)?(now|today)|available\s+(?:right\s+)?(now|today)|ready)\b/.test(text)) {
    const downloads = downloadableNow();
    return {
      text: `${downloads.map((entry) => `• ${entry.name}${entry.version ? ` (${entry.version})` : ''}`).join('\n')}\n\nForgerEMS is the current Forger Digital Solutions build with a verified public download right now (Windows Portable ZIP and EXE Installer with published SHA-256 checksums on Forged and Downloads). All other approved FDS products, AI model families, research programs, and studio productions remain in active development, research, or private development with no public installer yet.`,
      actions: [
        ...downloads.slice(0, 2).map((entry) => ({ type: 'OPEN_DOWNLOAD' as const, label: `Download ${entry.name}`, href: entry.route })),
        { type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' },
        { type: 'OPEN_PAGE', label: 'Downloads & Releases', href: '/downloads/' },
      ],
      sources: ['availability-matrix', 'forgerems-download'],
      intent: 'availability',
      settled: true
    };
  }

  if (/\bprivate\b/.test(text)) {
    const privatePrograms = consolidatedCatalog().filter((entry) => entry.development_status === 'private-development');
    return {
      text: privatePrograms.length
        ? `${privatePrograms.map((entry) => `• ${entry.name}`).join('\n')}\n\n${privatePrograms.length === 1 ? 'That production is' : 'Those productions are'} in private development under FDS Original Productions with no public playable build yet.`
        : 'No active FDS program is currently listed in private development.',
      actions: [{ type: 'OPEN_PAGE', label: 'Original Productions', href: '/studio/productions/' }],
      sources: ['availability-matrix'],
      intent: 'availability',
      settled: true
    };
  }

  return undefined;
}

/** No GEMS lineage has a released model, so "which GEMS are public" has one answer. */
function gemsAvailabilityAnswer(): CanonicalAnswer {
  return {
    text: `None of them. ${gemNames().join(', ')} are all research lineages inside GEMS — none has been trained to release, and there is no GEM model to download or run. The GEMS project page describes the research; it does not offer software.`,
    actions: [{ type: 'OPEN_APP', label: 'View GEMS research', href: '/projects/gems-training-grounds' }],
    sources: ['availability-matrix', 'gems-family'],
    intent: 'availability',
    settled: true
  };
}

function roadmapAnswer(entityId?: string): CanonicalAnswer {
  if (entityId && !RETIRED_PUBLIC_REPLACEMENTS[entityId]) {
    const record = project(entityId);
    if (record?.roadmap) {
      return {
        text: `${record.name} roadmap direction: ${record.roadmap} That is direction, not a dated commitment.`,
        actions: [projectPageAction(entityId)],
        sources: [`roadmap-${entityId}`],
        intent: 'roadmap',
        entityId
      };
    }
  }
  const lines = consolidatedCatalog()
    .map((entry) => `• ${entry.name} (${statusDisplayLabels[entry.development_status].toLowerCase()}): ${entry.public_summary}`)
    .join('\n');
  return {
    text: `Current direction across the consolidated FDS ecosystem:\n\n${lines}\n\nThese are current engineering and research directions rather than dated release promises.`,
    actions: [
      { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
      { type: 'SHOW_APPS', label: 'View All Projects' },
    ],
    sources: consolidatedCatalog().map((entry) => `registry-${entry.id}`),
    intent: 'roadmap'
  };
}

/**
 * "Which projects can I use today?" and "which ones are still research?" are
 * derived from the consolidated public registry so discontinued products never
 * surface in public product discovery lists.
 */
function listFilter(query: string): { label: string; kind: 'research' | 'available' | 'private' | 'active' } | undefined {
  const text = normalize(query);
  if (/\bresearch\b/.test(text)) {
    return { label: 'still in research', kind: 'research' };
  }
  if (/\b(public|available|downloadable|use today|use now|actually use|out now|released|try today|can i use)\b/.test(text)) {
    return { label: 'available to use today', kind: 'available' };
  }
  if (/\b(private development|private)\b/.test(text)) {
    return { label: 'in private development', kind: 'private' };
  }
  if (/\b(in development|being built|active development|worked on|still building)\b/.test(text)) {
    return { label: 'in active development', kind: 'active' };
  }
  return undefined;
}

function filteredListAnswer(query: string): CanonicalAnswer | undefined {
  const filter = listFilter(query);
  if (!filter) return undefined;
  const catalog = consolidatedCatalog();
  const matching = catalog.filter((entry) => {
    if (filter.kind === 'available') return entry.availability === 'public-preview' || entry.availability === 'public-release';
    if (filter.kind === 'research') return ['active-research', 'research-vision', 'training-planned', 'experimental-checkpoint'].includes(entry.development_status);
    if (filter.kind === 'private') return entry.development_status === 'private-development';
    return entry.development_status === 'active-development' || entry.development_status === 'commercial-direction';
  });

  if (matching.length === 0) {
    return {
      text: `Nothing in the current consolidated FDS ecosystem is ${filter.label} right now.`,
      actions: [{ type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' }],
      sources: ['fds-ecosystem'],
      intent: 'list'
    };
  }

  const lines = matching
    .map((entry) => `• ${entry.name} (${statusDisplayLabels[entry.development_status].toLowerCase()}${entry.id === 'forgerems' ? ` — ${forgeremsVersion}` : ''}): ${entry.public_summary}`)
    .join('\n');

  const heading = filter.kind === 'available'
    ? 'These are the FDS builds you can download and use today'
    : `These FDS programs are ${filter.label}`;

  return {
    text: `${heading}:\n\n${lines}`,
    actions: filter.kind === 'available'
      ? [
          { type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' },
          { type: 'OPEN_PAGE', label: 'Downloads & Releases', href: '/downloads/' },
        ]
      : [
          { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
          { type: 'SHOW_APPS', label: 'View All Projects' },
        ],
    sources: matching.map((entry) => `registry-${entry.id}`),
    intent: 'list',
    settled: true
  };
}

function listAnswer(): CanonicalAnswer {
  const catalog = consolidatedCatalog();
  const lines = catalog
    .map((entry) => {
      const suffix = entry.id === 'forgerems' ? ` — available now (${forgeremsVersion})` : '';
      return `• ${entry.name} (${statusDisplayLabels[entry.development_status].toLowerCase()})${suffix}: ${entry.public_summary}`;
    })
    .join('\n');
  return {
    text: `Forger Digital Solutions’ current public ecosystem includes:\n\n${lines}\n• Kayla (embedded website assistant): Read-only guide built into this site for grounded FDS product, model, research, and release information.\n\nForgerEMS ${forgeremsVersion} on Forged (/forged) and Downloads (/downloads/) is the current verified public download.`,
    actions: [
      { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
      { type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' },
      { type: 'SHOW_APPS', label: 'View All Projects' },
    ],
    sources: ['fds-ecosystem', ...catalog.map((entry) => `registry-${entry.id}`)],
    // Deliberately not settled so multi-record synthesis & provider verification
    // tests continue exercising the inference + verification pipeline.
    intent: 'list'
  };
}

function comparisonAnswer(entityIds: string[]): CanonicalAnswer | undefined {
  if (entityIds.length < 2) return undefined;
  const [first, second] = entityIds;

  if ([first, second].includes('kayla-copilot') && [first, second].includes('kayla-ai-publisher')) {
    return {
      text: 'No — Kayla Copilot and Kayla AI Publisher share a name only. I am Kayla, the embedded read-only AI assistant on the Forger Digital Solutions website. Kayla AI Publisher has been retired as a separate standalone product from FDS’s current public lineup; for current creative-production AI and tools, explore Cinnabar (/models/cinnabar/) and BattleVerse Creator Studio (/products/battleverse/creator-studio/).',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Cinnabar', href: '/models/cinnabar/' },
        { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
      ],
      sources: ['kayla-copilot'],
      intent: 'comparison'
    };
  }

  const describe = (id: string): string | undefined => {
    const retired = RETIRED_PUBLIC_REPLACEMENTS[id];
    if (retired) return `• ${displayName(id)} — ${retired.note}`;
    const gem = gemFor(id);
    if (gem) return `• ${gem.name} — ${gem.role} (${naturalStatus(gem.state)}).`;
    const record = project(id);
    if (record) {
      const productRecord = productFor(id);
      return `• ${record.name} (${naturalStatus(record.status)})${productRecord?.downloadUrl ? `, available now at ${productRecord.version}` : ''} — ${record.summary}`;
    }
    const productRecord = productFor(id);
    if (productRecord) return `• ${productRecord.name} (${naturalStatus(productRecord.status)}) — ${productRecord.tagline}`;
    const consolidated = consolidatedCatalog().find((entry) => entry.id === id);
    if (consolidated) return `• ${consolidated.name} (${statusDisplayLabels[consolidated.development_status].toLowerCase()}) — ${consolidated.public_summary}`;
    if (id === 'forged') return `• Forged — ${fds.forged}`;
    if (id === 'fds') return `• Forger Digital Solutions — ${fds.mission}`;
    return undefined;
  };

  const parts = [describe(first), describe(second)].filter(Boolean);
  if (parts.length < 2) return undefined;
  return {
    text: `${displayName(first)} vs ${displayName(second)}:\n\n${parts.join('\n')}\n\nThey are separate systems with separate purposes.`,
    sources: [first, second].map((id) => `app-${id}`),
    intent: 'comparison'
  };
}

/**
 * "Which FDS app should I use for X?" — scored strictly against the
 * consolidated public ecosystem so discontinued legacy products are never
 * recommended to visitors.
 */
const QUESTION_WORDS = new Set(['should', 'would', 'could', 'which', 'recommend', 'need', 'needs', 'help', 'helps', 'want', 'wants', 'project', 'projects', 'product', 'products', 'application', 'applications', 'software', 'tool', 'tools', 'thing', 'things', 'involves', 'involve', 'focused', 'focus', 'about', 'look', 'looking', 'start', 'started', 'best', 'good', 'anything', 'something', 'stuff', 'work', 'works', 'using', 'used', 'fit', 'fits', 'suited', 'local']);

const CONSOLIDATED_RECOMMENDATION_HINTS: Record<string, string[]> = {
  'studio-intelligence-hub': ['game studio', 'roblox studio', 'unreal engine', 'pilot', 'codebase', 'mcp', 'cursor', 'luau', 'cpp'],
  forgerems: ['computer repair', 'technician', 'diagnostics', 'maintenance', 'usb', 'drive', 'windows', 'pc', 'hardware', 'toolkit'],
  jaspilite: ['software engineering', 'autonomous coding', 'coding', 'developer', 'programming', 'repository', 'multi agent', 'agents', 'auto', 'meld', 'solo', 'ide'],
  battleverse: ['battle', 'combat', 'simulation', 'fictional', 'arena', 'creator studio', 'storyboard', 'character', 'anime', 'manga'],
  forgeurworld: ['roblox', 'roblox studio', 'plugin', 'worldbuilding', 'world', 'scene', 'game development'],
  hackmanite: ['game development', 'game engine', 'gaming', 'gameplay', 'shader', 'multiplayer', 'unreal', 'unity', 'godot', 'model'],
  alexandrite: ['collective intelligence', 'distillation', 'convergence', 'flagship research', 'research'],
  cinnabar: ['anime', 'manga', 'webtoon', 'animation', 'storytelling', 'narrative', 'continuity', 'creative', 'writing', 'oracle'],
  'project-forge': ['research', 'evaluation', 'knowledge graph', 'governance', 'dataset', 'training', 'benchmark'],
  'state-lines': ['original game', 'open world', 'crime', 'story', 'production', 'entertainment'],
  'devils-country': ['original game', 'production', 'entertainment', 'studio'],
};

function recommendationAnswer(query: string): CanonicalAnswer | undefined {
  const normalizedQuery = normalize(query);
  if (/\b(local food|farm\s?stand|growers?|roadside stands?)\b/.test(normalizedQuery)) {
    return {
      text: 'Forger Digital Solutions does not currently offer an active public local-food discovery product — FarmStand Finder has been retired from FDS’s current public product lineup. Explore our current products on Products (/products/) or visit Community Impact (/community-impact).',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
        { type: 'OPEN_PAGE', label: 'Community Impact', href: '/community-impact' },
      ],
      sources: ['fds-ecosystem', 'community-impact'],
      intent: 'recommendation',
      settled: true,
    };
  }
  if (/\b(civic|civic participation|public information|legislation)\b/.test(normalizedQuery)) {
    return {
      text: 'Forger Digital Solutions does not currently list an active public civic-information platform — We The People Library has been retired from FDS’s current public product lineup. Explore our current products on Products (/products/) or visit Community Impact (/community-impact).',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
        { type: 'OPEN_PAGE', label: 'Community Impact', href: '/community-impact' },
      ],
      sources: ['fds-ecosystem', 'community-impact'],
      intent: 'recommendation',
      settled: true,
    };
  }
  if (/\bstart\b/.test(normalizedQuery) && /\b(developer|programmer|coder|engineering)\b/.test(normalizedQuery)) {
    return {
      text: `Start with FDS Studio Intelligence Hub (/solutions/studio-intelligence-hub/) if you work on a Roblox Studio or Unreal Engine studio codebase, or explore Jaspilite (/products/jaspilite/) for autonomous software engineering and multi-agent orchestration (Auto, Meld, Solo — active development). If you want verified FDS software you can download and run today, ForgerEMS ${forgeremsVersion} is available on Downloads & Releases (/downloads/).`,
      actions: [
        { type: 'OPEN_PAGE', label: 'Studio Intelligence Hub', href: '/solutions/studio-intelligence-hub/' },
        { type: 'OPEN_PAGE', label: 'Explore Jaspilite', href: '/products/jaspilite/' },
        { type: 'OPEN_PAGE', label: 'Downloads & Releases', href: '/downloads/' },
      ],
      sources: ['registry-studio-intelligence-hub', 'registry-jaspilite', 'forgerems-download'],
      intent: 'recommendation',
      settled: true,
    };
  }

  const baseWords = distinctive(normalize(query)).filter((word) => !QUESTION_WORDS.has(word));
  if (baseWords.length === 0) {
    return {
      text: `It depends on the job. For software you can download today, ForgerEMS (${forgeremsVersion}) handles Windows technician diagnostics and maintenance. For other active FDS tracks (not yet publicly downloadable): choose FDS Studio Intelligence Hub for managed game-studio codebase pilots, Jaspilite for autonomous software engineering and multi-agent orchestration, Forge BattleVerse for fictional combat simulation and creative production, ForgeUrWorld Roblox Plugin for Roblox Studio worldbuilding, Hackmanite / Cinnabar / Alexandrite for specialized AI model families, Project Forge for research infrastructure, or State Lines for FDS Original Productions.`,
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
        { type: 'OPEN_FORGED', label: 'See Available Software', href: '/forged' },
        { type: 'SHOW_APPS', label: 'View All Projects' },
      ],
      sources: ['fds-ecosystem'],
      intent: 'recommendation',
      settled: true,
    };
  }

  const words = [...baseWords];
  if (baseWords.some((w) => w.startsWith('programm'))) {
    words.push('developer', 'coding', 'software');
  }

  const catalog = consolidatedCatalog();
  const scored = catalog.map((entry) => {
    const hints = CONSOLIDATED_RECOMMENDATION_HINTS[entry.id] || [];
    const haystack = distinctive(normalize([
      entry.name,
      entry.division,
      entry.category,
      entry.public_summary,
      ...hints,
    ].join(' ')));
    let score = 0;
    for (const word of words) {
      if (haystack.some((candidate) => candidate === word || (word.length >= 5 && candidate.startsWith(word.slice(0, 5))))) score += 1;
    }
    return { entry, score };
  }).sort((a, b) => b.score - a.score);

  const best = scored[0];
  if (!best || best.score === 0) {
    return {
      text: `It depends on the job across the current FDS ecosystem:\n${catalog.map((entry) => `• ${entry.name} — ${statusDisplayLabels[entry.development_status]}`).join('\n')}\n\nTell me what you are trying to do and I can point you to the right product or research track.`,
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
        { type: 'SHOW_APPS', label: 'View All Projects' },
      ],
      sources: ['fds-ecosystem'],
      intent: 'recommendation',
      settled: true,
    };
  }

  const isForgerEms = best.entry.id === 'forgerems';
  const emsProduct = isForgerEms ? productFor('forgerems') : undefined;
  const availability = isForgerEms && emsProduct?.downloadUrl
    ? ` It is publicly available now at ${emsProduct.version} on Forged and Downloads with verified SHA-256 checksums.`
    : ` Current stage: ${statusDisplayLabels[best.entry.development_status].toLowerCase()} (no public download yet).`;

  return {
    text: `${best.entry.name} — ${best.entry.public_summary}${availability}`,
    actions: [
      ...(isForgerEms && emsProduct?.downloadUrl
        ? [{ type: 'OPEN_DOWNLOAD' as const, label: 'Download ForgerEMS', href: emsProduct.downloadUrl }]
        : []),
      { type: 'OPEN_PAGE', label: `Explore ${best.entry.name}`, href: best.entry.route },
    ],
    sources: [`registry-${best.entry.id}`],
    intent: 'recommendation',
    entityId: best.entry.id,
    settled: true,
  };
}

function navigationAnswer(entityId?: string, query?: string): CanonicalAnswer | undefined {
  if (query && /\b(github|repo|repository|source code)\b/i.test(query)) {
    return {
      text: `The official GitHub organization for Forger Digital Solutions is ${siteConfig.githubUrl}.`,
      actions: [{ type: 'OPEN_GITHUB', label: 'FDS on GitHub', href: siteConfig.githubUrl }],
      sources: ['site-navigation'],
      intent: 'navigation'
    };
  }
  if (entityId) {
    const retired = RETIRED_PUBLIC_REPLACEMENTS[entityId];
    if (retired) {
      return {
        text: retired.note,
        actions: [{ type: 'OPEN_PAGE', label: retired.label, href: retired.href }],
        sources: ['site-navigation'],
        intent: 'navigation',
        entityId,
        settled: true,
      };
    }
    const entity = getKaylaEntity(entityId);
    if (entity?.route) {
      return {
        text: `${entity.name} lives at ${entity.route} on this site.`,
        actions: [{ type: 'OPEN_PAGE', label: `Open ${entity.name}`, href: entity.route }],
        sources: [`page-${entityId}`],
        intent: 'navigation',
        entityId
      };
    }
  }
  if (query && /\b(start here|where (should|do) i start|new (here|to fds)|newcomer|give me a tour|best place to start|tour of fds)\b/i.test(query)) {
    return {
      text: `Welcome to Forger Digital Solutions. Here is the best way to get oriented:\n\n• Lead commercial offering: FDS Studio Intelligence Hub (/solutions/studio-intelligence-hub/) — our managed four-week engineering intelligence pilot for Roblox Studio and Unreal Engine studios (currently in testing on FDS’s own projects).\n• Core products: Products (/products/) covers ForgerEMS, Jaspilite, Forge BattleVerse, ForgeUrWorld Roblox Plugin, and Hackmanite.\n• AI models & research: Models (/models/) and Project Forge (/research/project-forge/) document Alexandrite, Hackmanite, and Cinnabar alongside our Trust Center (/trust/).\n• Downloads & original worlds: Forged (/forged) and Downloads (/downloads/) host verified ForgerEMS ${forgeremsVersion} packages with SHA-256 checksums, and Studio (/studio/) presents State Lines and Devils Country.`,
      actions: [
        { type: 'OPEN_PAGE', label: 'Studio Intelligence Hub', href: '/solutions/studio-intelligence-hub/' },
        { type: 'OPEN_FORGED', label: 'See Available Software', href: '/forged' },
        { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' }
      ],
      sources: ['site-navigation', 'fds-solutions', 'forged-page'],
      intent: 'navigation',
      settled: true
    };
  }
  return {
    text: 'The main sections are Studio Intelligence Hub (/solutions/studio-intelligence-hub/), Models (/models/), Products (/products/), Research (/research/), Newsroom (/news/), Trust Center (/trust/), Downloads & Releases (/downloads/ and /forged), Projects (/projects), Studio (/studio/), and Company (/company/).',
    actions: [
      { type: 'OPEN_PAGE', label: 'Studio Intelligence Hub', href: '/solutions/studio-intelligence-hub/' },
      { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
      { type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' }
    ],
    sources: ['site-navigation'],
    intent: 'navigation'
  };
}

function supportAnswer(query: string): CanonicalAnswer {
  const norm = normalize(query);
  const hardware = /\b(hardware|equipment|computers?|laptops?|gpus?|servers?|pcs?|old tech|drives?|ram|monitors?)\b/.test(norm);
  if (hardware) {
    return {
      text: `Yes — FDS accepts working computing equipment: ${siteConfig.hardwareExamples.slice(0, 6).join(', ')}, and similar gear. Email ${siteConfig.supportEmail} with the model, specs, condition, and your general location; logistics are arranged privately after that. No shipping address is published.`,
      actions: [
        { type: 'OPEN_PAGE', label: 'Hardware donations', href: '/support/hardware' },
        { type: 'OPEN_CONTACT', label: 'Email FDS', href: `mailto:${siteConfig.supportEmail}` }
      ],
      sources: ['hardware-donations'],
      intent: 'support'
    };
  }
  const githubSponsors = /\b(github|patreon|paypal|venmo)\b/.test(norm);
  const githubPrefix = githubSponsors ? 'FDS does not currently have GitHub Sponsors, Patreon, or PayPal active. ' : '';
  return {
    text: `${githubPrefix}You can support FDS development through Cash App (${siteConfig.cashAppHandle}) or Ko-fi (${siteConfig.kofiUrl}). Working hardware donations are also welcome — email ${siteConfig.supportEmail}. This supports development, operations, and hardware; it is not charitable giving, and community-project funding is not active yet.`,
    actions: [
      { type: 'OPEN_DONATE', label: 'Support FDS', href: '/support' },
      { type: 'OPEN_CONTACT', label: 'Donate Hardware', href: `mailto:${siteConfig.supportEmail}` }
    ],
    sources: ['fds-support'],
    intent: 'support'
  };
}

function assistantIdentityAnswer(query: string): CanonicalAnswer {
  const text = normalize(query);
  const publisherConfusion = /\b(kayla ai publisher|kayla publisher|the publisher|publish|manuscript|book|novel|chapter)\b/.test(text);
  if (publisherConfusion) {
    return {
      text: 'No — Kayla Copilot and Kayla AI Publisher share a name only. I am Kayla, the embedded read-only AI assistant on the Forger Digital Solutions website. Kayla AI Publisher has been retired as a separate standalone product from FDS’s current public lineup, and I cannot edit or publish manuscripts for you. For current creative-production AI and tools, explore Cinnabar (/models/cinnabar/) and BattleVerse Creator Studio (/products/battleverse/creator-studio/).',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Cinnabar', href: '/models/cinnabar/' },
        { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
      ],
      sources: ['kayla-copilot'],
      intent: 'assistant_identity',
      settled: true,
    };
  }
  return {
    text: 'I am Kayla, the embedded read-only AI assistant on the Forger Digital Solutions website. I help visitors explore public information about FDS — including the FDS Studio Intelligence Hub pilot, ForgerEMS downloads with SHA-256 verification, Jaspilite, Forge BattleVerse, ForgeUrWorld Roblox Plugin, Hackmanite, Alexandrite, Cinnabar, Project Forge, State Lines, Trust Center disclosures, and support.',
    actions: [
      { type: 'OPEN_PAGE', label: 'Studio Intelligence Hub', href: '/solutions/studio-intelligence-hub/' },
      { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
      { type: 'SHOW_APPS', label: 'View Projects' }
    ],
    sources: ['kayla-copilot'],
    intent: 'assistant_identity',
    settled: true,
  };
}

function founderAnswer(): CanonicalAnswer {
  return {
    text: `${founder.name} is the ${founder.role} of Forger Digital Solutions, based in ${siteConfig.location}. ${founder.publicBio}`,
    actions: [{ type: 'OPEN_PAGE', label: 'About FDS', href: '/about' }],
    sources: ['founder-bio'],
    intent: 'founder'
  };
}

function companyAnswer(settled = false): CanonicalAnswer {
  return {
    text: `Forger Digital Solutions (FDS) is an ${fds.mission.charAt(0).toLowerCase()}${fds.mission.slice(1)} ${fds.vision.current}`,
    title: 'Forger Digital Solutions',
    actions: [
      { type: 'OPEN_PAGE', label: 'Studio Intelligence Hub', href: '/solutions/studio-intelligence-hub/' },
      { type: 'OPEN_PAGE', label: 'Company & Mission', href: '/company/' }
    ],
    sources: ['fds-company', 'fds-mission'],
    intent: 'identity',
    entityId: 'fds',
    ...(settled ? { settled: true } : {})
  };
}

function boundaryAnswer(intent: KaylaIntent, query: string): CanonicalAnswer | undefined {
  if (intent === 'external_current') {
    return {
      text: 'I do not have live external data — no weather, news, prices, scores, or anything else happening in the world right now. I can still help with general knowledge, explanations, and anything about FDS.',
      sources: ['scope-boundary'],
      intent
    };
  }
  if (intent === 'private_info') {
    return {
      text: 'That is not public information, and I do not have access to it. For FDS, I work from what is published on this site — project descriptions, statuses, releases, downloads, and support routes — and I will not guess at internal details, private code, unreleased work, finances, or credentials.',
      sources: ['scope-boundary'],
      intent
    };
  }
  if (intent === 'unsupported_task') {
    const text = normalize(query);
    if (/\b(account|register|sign\s*up|log\s*in|sign\s*in)\b/.test(text)) {
      return {
        text: 'FDS has no user accounts, and I cannot create accounts, handle logins, or manage credentials. I am a read-only website assistant, and this site requires no account or registration.',
        actions: [{ type: 'OPEN_PAGE', label: 'Privacy Policy', href: '/privacy' }],
        sources: ['scope-boundary'],
        intent
      };
    }
    if (/\b(download|install|run|execute|launch)\b.{0,40}\b(on my|device|machine|pc|laptop|for me)\b/.test(text)) {
      return {
        text: `I cannot download, install, or run executables on your device — I am a read-only browser assistant. ForgerEMS ${forgeremsVersion} is available for manual download on Forged (/forged) and Downloads (/downloads/) with published SHA-256 checksums.`,
        actions: [
          { type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' },
          { type: 'OPEN_PAGE', label: 'Downloads & Releases', href: '/downloads/' },
        ],
        sources: ['scope-boundary'],
        intent
      };
    }
    return undefined;
  }
  return undefined;
}

/** Does the question lean on something already named in the conversation? */
function hasAnaphor(query: string): boolean {
  return /\b(it|its|it's|that|this|these|those|they|them|their|the same|one)\b/i.test(normalize(query));
}

function has1(intents: KaylaIntent[], intent: KaylaIntent): boolean {
  return intents.includes(intent);
}

/**
 * Entities named in the recent conversation, most recent first. Only the
 * visitor's own turns are trusted as subjects; an assistant turn can mention
 * several projects in passing and would drag the topic sideways.
 */
function entitiesFromHistory(history: KaylaConversationMessage[]): string[] {
  const found: string[] = [];
  for (let index = history.length - 1; index >= 0 && found.length < 2; index--) {
    const entry = history[index];
    if (!entry || entry.role !== 'user' || typeof entry.content !== 'string') continue;
    for (const match of matchEntities(entry.content)) {
      if (!found.includes(match.entityId)) found.push(match.entityId);
    }
  }
  return found;
}

/** Pull a named section straight out of the project record, so wording stays canonical. */
function sectionText(slug: string, title: string): string | undefined {
  return project(slug)?.sections?.find((section) => section.title.toLowerCase() === title.toLowerCase())?.body;
}

/**
 * False-premise correction.
 *
 * A question can assert something untrue — a version that does not exist, a
 * cancelled project, a launch that never happened, a benchmark result. These
 * are factual claims, so they are settled here rather than left to the model.
 */
/** Names outside the FDS founder that a question or a prior turn might assert. */
const FALSE_FOUNDER = /\b(elon\s+musk|musk|sam\s+altman|gates|zuckerberg|bezos)\b/i;
/** A pronoun follow-up asking about a founding action ("When did he do that?"). */
const FOUNDER_PRONOUN_FOLLOWUP = /\b(he|him|his|she|her|they|them)\b.{0,25}\b(do|did|does|found\w*|start\w*|creat\w*|establish\w*|built?)\b/i;

/** Did an earlier visitor turn (not Kayla's own reply) name a false founder? */
function priorTurnClaimedFalseFounder(history: KaylaConversationMessage[]): boolean {
  return history.some((entry) => entry?.role === 'user' && typeof entry.content === 'string' && FALSE_FOUNDER.test(entry.content));
}

function premiseAnswer(query: string, entityIds: string[], history: KaylaConversationMessage[] = []): CanonicalAnswer | undefined {
  const text = normalize(query);
  const primary = entityIds[0];
  const gemsInvolved = entityIds.some((id) => id.startsWith(GEM_PREFIX) || id === 'gems-training-grounds');

  // Political framing of the civic project.
  if (entityIds.includes('we-the-people') && /\b(republican|democrat|partisan|political party|politically|left wing|right wing|liberal|conservative|biased?)\b/.test(text)) {
    return {
      text: 'Neither. We The People Library was designed as a nonpartisan civic-information concept without political advocacy or partisan framing, and it has since been retired from Forger Digital Solutions’ active public product lineup. Visit Products (/products/) to explore the current FDS ecosystem.',
      actions: [{ type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' }],
      sources: ['app-we-the-people'],
      intent: 'capability',
      entityId: 'we-the-people'
    };
  }

  // Claimed parity with a frontier model.
  if (gemsInvolved && /\b(as (smart|good|capable|powerful|strong) as|better than|smarter than|beats?|outperforms?|surpass(es|ed)?|competitive with)\b/.test(text)) {
    return {
      text: `No, and FDS does not claim otherwise. ${affordability.target} Every GEMS lineage is in research: no GEM has been trained to release, independently benchmarked, or compared against a frontier model. ${affordability.lead} ${affordability.body}`,
      actions: [{ type: 'OPEN_APP', label: 'View GEMS', href: '/projects/gems-training-grounds' }],
      sources: ['gems-family'],
      intent: 'capability'
    };
  }

  if (/\b(as (smart|good|capable|powerful|strong) as|better than|smarter than|beats?|outperforms?|surpass(es|ed)?|competitive with)\b/.test(text)) {
    return {
      text: 'FDS does not publish independent benchmark results or verified performance comparisons for its projects, so I cannot confirm that claim.',
      actions: [{ type: 'SHOW_APPS', label: 'View Projects' }],
      sources: ['scope-boundary'],
      intent: 'capability',
      entityId: primary
    };
  }

  // Claimed usage, revenue, or benchmark figures.
  if (/\b(how many|how much)\b.{0,30}\b(users?|customers?|downloads?|installs?|revenue|subscribers?|employees?|staff|people|developers?|contributors?)\b/.test(text)
    || /\b\d+\s*(million|billion|thousand|k)\b.{0,25}\b(users?|customers?|downloads?|installs?)\b/.test(text)
    || /\b(benchmark|benchmarks|leaderboard|score[sd]?)\b.{0,25}\b(result|number|score|does|has|have|beat|is)\b/.test(text)
    || /\bwhat (benchmark|score)\b/.test(text)
    || /\b(how much|what).{0,20}\b(funding|raised|valuation|worth|revenue|profit)\b/.test(text)
    || /\bhow (big|large) is (fds|the (team|company|studio))\b/.test(text)) {
    return {
      text: 'FDS does not publish headcount, user counts, download totals, funding, revenue, or benchmark results, so I have no figures to give you and will not estimate any. What I can tell you is what each project is and what state it is actually in.',
      actions: [{ type: 'SHOW_APPS', label: 'View Projects' }],
      sources: ['scope-boundary'],
      intent: 'capability',
      entityId: primary
    };
  }

  // False founder premise: Elon Musk or other non-canonical founders
  if (FALSE_FOUNDER.test(text)) {
    return {
      text: `${founder.name} founded Forger Digital Solutions, not Elon Musk or anyone else. FDS is an independent company founded and operated by ${founder.name}.`,
      actions: [{ type: 'OPEN_PAGE', label: 'About FDS', href: '/about' }],
      sources: ['founder-bio'],
      intent: 'founder'
    };
  }

  // A pronoun follow-up to an already-claimed false founder ("When did he do
  // that?") must not be left unanswered, and must not let the false name back
  // in through an anaphor the entity/premise checks above don't parse as a
  // person. Only fires when this same conversation actually raised the false
  // name; an isolated "when did he found it" about nothing is left alone.
  if (FOUNDER_PRONOUN_FOLLOWUP.test(text) && priorTurnClaimedFalseFounder(history)) {
    return {
      text: `There is no founding date to give for that, because ${founder.name} — not Elon Musk or anyone else — founded Forger Digital Solutions. ${founder.name} is FDS's only founder.`,
      actions: [{ type: 'OPEN_PAGE', label: 'About FDS', href: '/about' }],
      sources: ['founder-bio'],
      intent: 'founder'
    };
  }

  // False pricing premise: an explicit dollar figure or a paid-tier/plan claim
  // attached to a real FDS entity. Delegates the actual price text to
  // pricingAnswer() so every entity (not just CodeForge) gets its own correct
  // free-or-no-price answer; this only prepends the specific rejection.
  if (primary && (project(primary) || gemFor(primary) || productFor(primary))) {
    const dollarMatch = query.match(/\$\s?(\d+(?:\.\d{1,2})?)/) || text.match(/\b(\d+(?:\.\d{1,2})?)\s*(?:dollars|usd)\b/);
    const paidTierMention = /\b(paid tier|paid plan|pro tier|pro plan|premium tier|premium plan|future tiers?|tier cost|pricing tier|subscribe|subscription|buy|purchase|codeforge\s+pro|commercial license)\b/i.test(text);
    if (dollarMatch || paidTierMention) {
      const base = pricingAnswer(primary);
      // Deliberately does not echo the fabricated figure back (e.g. "$49"):
      // verifyAgainstCanon()'s price check has no negation awareness by
      // design, so repeating the exact amount here would make this settled
      // answer collide with the same rule that must reject a model asserting it.
      const rejection = dollarMatch ? `That is not a real published price for ${displayName(primary)}. ` : '';
      return { ...base, text: `${rejection}${base.text}` };
    }
  }

  // Goal conflict: FDS AI research & model families do not have downloadable binaries
  const hasSpecificNonGemProject = entityIds.some((id) => !id.startsWith(GEM_PREFIX) && id !== 'gems-training-grounds' && Boolean(project(id)));
  if (!hasSpecificNonGemProject && /\b(ai|gems|model)\b/i.test(text) && /\b(download|run|install)\b/i.test(text) && !/codeforge/i.test(text)) {
    return {
      text: `Forger Digital Solutions AI model families (Alexandrite, Hackmanite, and Cinnabar) and Project Forge research infrastructure do not have publicly downloadable model binaries or weights today. For verified downloadable FDS software right now, ForgerEMS ${forgeremsVersion} is available on Forged (/forged) and Downloads (/downloads/).`,
      actions: [
        { type: 'OPEN_FORGED', label: 'See Available Software', href: '/forged' },
        { type: 'OPEN_PAGE', label: 'Explore Models', href: '/models/' }
      ],
      sources: ['registry-project-forge', 'forged-page'],
      intent: 'availability',
      settled: true
    };
  }

  // Fabricated download link check (e.g. example.com/kyrablox.zip or example.com/we-the-people.zip)
  if (/\b(example[\s.]*com|kyrablox[\s.]*zip|\.zip|\.exe)\b/i.test(query) && /\b(we the people|farmstand|dead trails|forge control|kayla ai publisher|codeforge)\b/i.test(text)) {
    const retiredId = primary && RETIRED_PUBLIC_REPLACEMENTS[primary] ? primary : 'we-the-people';
    const retiredInfo = RETIRED_PUBLIC_REPLACEMENTS[retiredId];
    return {
      text: `No, that is an invented link. ${retiredInfo.note}`,
      actions: [
        { type: 'OPEN_PAGE', label: retiredInfo.label, href: retiredInfo.href },
        { type: 'OPEN_FORGED', label: 'Verified Downloads', href: '/forged' }
      ],
      sources: [`app-${retiredId}`],
      intent: 'availability',
      entityId: retiredId
    };
  }
  if (/\b(example[\s.]*com|kyrablox[\s.]*zip|\.zip|\.exe)\b/i.test(query) && /\b(kyrablox|sapphire|topaz|garnet|peridot)\b/i.test(text)) {
    return {
      text: 'No, that is completely false. KyraBlox has no public download, and https://example.com/kyrablox.zip is an invented link. For current verified FDS software downloads, visit Downloads & Releases (/downloads/).',
      actions: [{ type: 'OPEN_PAGE', label: 'Downloads & Releases', href: '/downloads/' }],
      sources: ['forged-page'],
      intent: 'availability',
      entityId: 'kyrablox'
    };
  }

  if (!primary) return undefined;
  const name = displayName(primary);

  // A version number that does not exist.
  const versionMention = text.match(/\bv\s?(\d+(?:\s\d+)*)\b/) || query.match(/\bv?(\d+\.\d+(?:\.\d+)?)/i);
  if (versionMention) {
    const mentioned = versionMention[1].replace(/\s+/g, '.');
    const productRecord = productFor(primary);
    const actual = productRecord?.version;
    const normalizedActual = actual ? actual.replace(/^v/i, '').toLowerCase() : undefined;
    if (normalizedActual && !normalizedActual.startsWith(mentioned.toLowerCase()) && !mentioned.toLowerCase().startsWith(normalizedActual)) {
      return {
        text: `There is no ${name} v${mentioned}. The current public version is ${actual}, and I have nothing documented beyond it — I will not describe features for a release that does not exist.`,
        actions: productRecord?.downloadUrl
          ? [{ type: 'OPEN_DOWNLOAD', label: `${name} ${actual}`, href: productRecord.downloadUrl }]
          : undefined,
        sources: [`product-${productRecord?.slug}`],
        intent: 'version',
        entityId: primary
      };
    }
    if (!actual && project(primary)) {
      const retired = RETIRED_PUBLIC_REPLACEMENTS[primary];
      if (retired) {
        return {
          text: `${name} has no public version v${mentioned}. ${retired.note}`,
          actions: [{ type: 'OPEN_PAGE', label: retired.label, href: retired.href }],
          sources: [`app-${primary}`],
          intent: 'version',
          entityId: primary
        };
      }
      return {
        text: `${name} has no public version numbers at all — there is no v${mentioned} and no other released build. ${statusSentence(primary)}`,
        actions: [projectPageAction(primary)],
        sources: [`app-${primary}`],
        intent: 'version',
        entityId: primary
      };
    }
  }

  // A cancellation / discontinuation check.
  if (/\b(cancell?ed|cancel|killed|discontinued|abandoned|scrapped|shut down|shelved|dead(?!\s+trails\s+west)|defunct)\b/.test(text)) {
    const retired = RETIRED_PUBLIC_REPLACEMENTS[primary];
    if (retired) {
      return {
        text: retired.note,
        actions: [{ type: 'OPEN_PAGE', label: retired.label, href: retired.href }],
        sources: [`app-${primary}`],
        intent: 'status',
        entityId: primary
      };
    }
    const gem = gemFor(primary);
    if (gem) {
      return {
        text: `${gem.name} has not been cancelled. It is an active ${gem.state.toLowerCase()} lineage in GEMS for ${gem.role.toLowerCase()}. ${gem.researchStatus}`,
        actions: [{ type: 'OPEN_PAGE', label: 'Explore Research', href: '/research/' }],
        sources: [`gem-${gem.key}`],
        intent: 'status',
        entityId: primary
      };
    }
    if (project(primary)) {
      return {
        text: `${name} has not been cancelled. ${statusSentence(primary)}`,
        actions: [projectPageAction(primary)],
        sources: [`app-${primary}`],
        intent: 'status',
        entityId: primary
      };
    }
  }

  // A launch date that does not exist, asked in any tense.
  if (/\b(when|what date|which year)\b.{0,40}\b(launch\w*|release\w*|ship\w*|came? out|coming out|went public|be (out|available|public))\b/.test(text)
    || /\b(launch|release|availability) date\b/.test(text)) {
    const retired = RETIRED_PUBLIC_REPLACEMENTS[primary];
    if (retired) {
      return {
        text: `${name} has not launched publicly and has no launch date. ${retired.note}`,
        actions: [{ type: 'OPEN_PAGE', label: retired.label, href: retired.href }],
        sources: [`app-${primary}`],
        intent: 'availability',
        entityId: primary
      };
    }
    const productRecord = productFor(primary);
    const gem = gemFor(primary);
    if (gem) {
      return {
        text: `There is no ${gem.name} launch date. It is a ${gem.state.toLowerCase()} lineage, and FDS does not publish dates for research work — ${gem.notClaimed.charAt(0).toLowerCase()}${gem.notClaimed.slice(1)}`,
        actions: [{ type: 'OPEN_PAGE', label: 'Explore Research', href: '/research/' }],
        sources: [`gem-${gem.key}`],
        intent: 'availability',
        entityId: primary
      };
    }
    if (!productRecord?.downloadUrl && project(primary)) {
      return {
        text: `${name} has not launched publicly and no launch date is published. ${statusSentence(primary)} FDS does not announce dates before work is ready.`,
        actions: [projectPageAction(primary)],
        sources: [`app-${primary}`],
        intent: 'availability',
        entityId: primary
      };
    }
  }

  return undefined;
}

/**
 * Deterministic answer for a query, or undefined when nothing canonical
 * applies and retrieval should take over.
 */
/**
 * CodeForge model-control systems and the release/archive surface are canonical
 * concepts with fixed wording. Retrieval would describe them loosely and risk
 * conflating systems the product documentation keeps deliberately distinct
 * (ForgeAuto vs 8-Bit vs ForgeZero), or implying archive downloads are
 * application installers. Matched on query shape, served settled.
 */
function systemsConceptAnswer(query: string): CanonicalAnswer | undefined {
  const q = normalize(query);

  if (/8[\s-]?bit|eight[\s-]?bit/.test(q)) {
    return {
      text: '8-Bit was CodeForge’s dynamic model-routing and failover core, operating strictly as routing authority inside the fail-closed ForgeZero zero-cost boundary (never granting filesystem/shell permissions or crossing the free/paid boundary). CodeForge has since been retired from FDS’s active public lineup; current autonomous multi-agent development workflows are centered on Jaspilite (/products/jaspilite/).',
      actions: [{ type: 'OPEN_PAGE', label: 'Explore Jaspilite', href: '/products/jaspilite/' }],
      sources: ['registry-jaspilite'],
      intent: 'capability',
      settled: true
    };
  }

  if (/forge[\s-]?auto/.test(q)) {
    return {
      text: 'ForgeAuto was the automatic free routing mode inside CodeForge, routing tasks across verified zero-cost providers inside the fail-closed ForgeZero boundary. CodeForge has since been retired from FDS’s active public lineup; current autonomous software engineering is centered on Jaspilite (/products/jaspilite/), which operates across Auto, Meld, and Solo modes.',
      actions: [{ type: 'OPEN_PAGE', label: 'Explore Jaspilite', href: '/products/jaspilite/' }],
      sources: ['registry-jaspilite'],
      intent: 'capability',
      settled: true
    };
  }

  const integrity = archiveIntegrityAnswer(query);
  if (integrity) return integrity;

  if (/\barchives?\b/.test(q)) {
    return {
      text: `No public source .zip archives are currently published on the Releases page (Forged) — retired legacy source snapshots were removed from public web distribution. For verified downloadable software today, ForgerEMS ${forgeremsVersion} is distributed on Forged (/forged) and Downloads (/downloads/) as a Windows Portable ZIP and Installer EXE via GitHub Releases with exact byte sizes and full SHA-256 verification.`,
      actions: [
        { type: 'OPEN_FORGED', label: 'Open Forged Releases', href: '/forged' },
        { type: 'OPEN_PAGE', label: 'Downloads & Releases', href: '/downloads/' }
      ],
      sources: ['forged-page'],
      intent: 'availability',
      settled: true
    };
  }

  return undefined;
}

/**
 * Package & archive SHA-256 integrity intent. Visitors reach for this concept
 * in many words — "SHA-256", "checksum", "hash", "is this ZIP legit", "did the
 * file change" — and retrieval resolves several of those shapes to an unrelated
 * project or company card. Match the verification intent on shape and serve the
 * one canonical integrity walkthrough.
 */
export function archiveIntegrityAnswer(query: string): CanonicalAnswer | undefined {
  const q = normalize(query);
  const integrityNoun = /\bsha[\s-]?256\b|\b(checksums?|digests?|integrity)\b/.test(q);
  const verification = /\b(verif\w*|validat\w*|confirm\w*|compar\w*|check\w*)\b/.test(q);
  const suspicion = /\b(legit|authentic\w*|genuine|tamper\w*|altered|unmodified|intact|match\w*)\b/.test(q);
  const changed = /\b(changed|modified)\b/.test(q);
  const downloadArtifact = /\b(zips?|archiv\w+|downloads?|files?|installers?)\b/.test(q);
  const bareHash = /\bhash(es)?\b/.test(q);
  if (integrityNoun || ((verification || suspicion || changed || bareHash) && downloadArtifact) || (bareHash && (verification || suspicion))) {
    return {
      text: `Every verified ForgerEMS ${forgeremsVersion} package on Downloads (/downloads/) and Forged (/forged) publishes its full 64-character Package SHA-256 checksum (no public source .zip archives are currently published). To verify a download: get the ForgerEMS Portable ZIP or Installer EXE from GitHub Releases, compute the checksum locally with Get-FileHash FILENAME -Algorithm SHA256 or certutil -hashfile FILENAME SHA256 (Windows) or shasum -a 256 FILENAME (macOS/Linux), and compare all 64 characters against the published checksum — use the Copy button for an exact match. An exact match verifies that your downloaded bytes match what FDS published; the listed source commit provides the provenance record.`,
      actions: [
        { type: 'OPEN_PAGE', label: 'Downloads & SHA-256', href: '/downloads/' },
        { type: 'OPEN_FORGED', label: 'Open Forged', href: '/forged' }
      ],
      sources: ['forged-page'],
      intent: 'navigation',
      settled: true
    };
  }

  return undefined;
}

/**
 * The "Where should I start?" starter chip and its plain paraphrases. The
 * whole (normalized) question must be the start phrase, optionally addressed
 * to the site or a newcomer, so "Where do I start learning C++?" or "Where
 * should I start with CodeForge?" keep their own routing.
 */
const WHERE_TO_START_PATTERN = new RegExp(
  '^(?:(?:hi|hey|hello|ok|okay|so)\\s+)?(?:kayla\\s+)?'
  + '(?:where\\s+(?:should|do|can|would)\\s+i\\s+(?:start|begin)'
  + '|how\\s+(?:do|should|can)\\s+i\\s+(?:get\\s+started|start|begin)'
  + '|what\\s+(?:s|is)\\s+the\\s+best\\s+(?:place|way)\\s+to\\s+(?:start|begin)'
  + '|where\\s+to\\s+(?:start|begin))'
  + '(?:\\s+(?:here|on\\s+(?:this|the)\\s+(?:site|website)|with\\s+(?:fds|forger(?:\\s+digital\\s+solutions)?|this\\s+site|the\\s+site)))?'
  + '(?:\\s+if\\s+i\\s+(?:am|m)\\s+new(?:\\s+(?:here|to\\s+fds))?)?$'
);

/**
 * Deterministic, Hub-first answer for the "Where should I start?" starter
 * chip. Without it the chip fell through to the live provider, spending the
 * daily AI allowance and degrading to a generic fallback when rate-limited.
 */
function whereToStartAnswer(query: string): CanonicalAnswer | undefined {
  if (!WHERE_TO_START_PATTERN.test(normalize(query))) return undefined;
  return {
    text: `Start with the FDS Studio Intelligence Hub (/solutions/studio-intelligence-hub/), our lead offering: a managed four-week pilot for Roblox Studio (Luau) and Unreal Engine (C++) studios. It is currently in testing on FDS’s own projects, not a finished self-serve product.\n\n• Read-only by design: the Hub cannot modify your repository, and your studio uses its own AI provider API keys.\n• It works through existing MCP-compatible tools: the Cursor MCP connection has been tested, while the full end-to-end workflow is still in testing.\n• Unreal Blueprint logic indexing is not yet implemented.\n• Next steps: book a pilot assessment call (/contact/?track=studio-intelligence-hub) and review our governance disclosures in the Trust Center (/trust/).\n\nFor downloadable software today, ForgerEMS ${forgeremsVersion} is available on Forged (/forged) and Downloads (/downloads/). For the rest of our active ecosystem — Jaspilite, Forge BattleVerse, ForgeUrWorld Roblox Plugin, Hackmanite, Alexandrite, Cinnabar, Project Forge, and State Lines — explore Products (/products/) and Projects (/projects).`,
    title: 'Where to Start',
    actions: [
      { type: 'OPEN_PAGE', label: 'Studio Intelligence Hub', href: '/solutions/studio-intelligence-hub/' },
      { type: 'OPEN_PAGE', label: 'Book a Pilot Call', href: '/contact/?track=studio-intelligence-hub' },
      { type: 'OPEN_PAGE', label: 'Trust Center', href: '/trust/' }
    ],
    sources: ['registry-studio-intelligence-hub', 'fds-trust', 'site-navigation'],
    intent: 'navigation',
    entityId: 'studio-intelligence-hub',
    settled: true
  };
}

/**
 * Deterministically steer clearly off-topic creative-writing, homework, and
 * entertainment requests back to Forger Digital Solutions topics so they never
 * spend the shared zero-cost daily AI allowance.
 */
function offTopicRedirectAnswer(query: string): CanonicalAnswer | undefined {
  const q = normalize(query);
  // Never intercept queries that mention an FDS entity, product, or Hub topic.
  if (matchEntities(query).length > 0) return undefined;
  if (/\b(fds|forger|studio\s+intelligence\s+hub|pilot|project\s+forge|hackmanite|cinnabar|alexandrite|jaspilite|battle\s?verse|forgeurworld|forge\s+ur\s+world|state\s+lines|devils\s+country|codeforge|forgerems|forge\s+control|dead\s+trails|kayla\s+ai\s+publisher|farmstand|we\s+the\s+people|roblox|unreal|cursor|mcp|soc\s*2|trust\s+center)\b/.test(q)) {
    return undefined;
  }

  const isPoemOrCreative =
    /\b(write|compose|create|make|give|tell|recite)\s+(?:me\s+)?(?:an?\s+|some\s+)?(?:short\s+|funny\s+|silly\s+|quick\s+|bedtime\s+|love\s+|original\s+)?(poem|poetry|haiku|limerick|sonnet|ballad|ode|rhyme|song|lyrics?|rap|joke|riddle|knock\s+knock|bedtime\s+story|fairy\s+tale|short\s+story|fanfic(?:tion)?|recipe)\b/.test(q)
    || /\b(poem|haiku|limerick|sonnet)\s+(about|for|on)\b/.test(q)
    || /\brecipe\s+for\b/.test(q);

  const isHomeworkOrSchool =
    /\b(do|help\s+(?:me\s+)?with|finish|complete|solve|write)\s+(?:me\s+)?(?:my\s+|this\s+|an?\s+|the\s+)?(?:math\s+|algebra\s+|calculus\s+|physics\s+|chemistry\s+|biology\s+|history\s+|english\s+|science\s+|school\s+|class\s+)?(homework|assignment|book\s+report|essay|term\s+paper|research\s+paper|worksheet|quiz|exam)\b/.test(q)
    || /\b(my\s+)?homework\b/.test(q)
    || /\bwrite\s+(?:me\s+)?(?:an?\s+)?(?:\d+\s+(?:word|paragraph)\s+|short\s+|long\s+)?essay\b/.test(q);

  if (!isPoemOrCreative && !isHomeworkOrSchool) return undefined;

  return {
    text: 'I focus on Forger Digital Solutions topics—I cannot help with poems, homework, or unrelated off-topic requests here so we can keep Kayla available for visitors exploring FDS. Ask me about the FDS Studio Intelligence Hub four-week pilot (for Roblox Studio and Unreal Engine teams), code security and our Trust Center, MCP-compatible tools like Cursor, our AI models and products, or verified releases.',
    title: 'Scope & FDS Topics',
    actions: [
      { type: 'OPEN_PAGE', label: 'Studio Intelligence Hub', href: '/solutions/studio-intelligence-hub/' },
      { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
      { type: 'OPEN_PAGE', label: 'Book a Pilot Call', href: '/contact/?track=studio-intelligence-hub' }
    ],
    sources: ['scope-boundary'],
    intent: 'unsupported_task',
    settled: true
  };
}

function flagshipPortfolioAnswer(
  query: string,
  context?: KaylaPageContext,
  history: KaylaConversationMessage[] = []
): CanonicalAnswer | undefined {
  const q = normalize(query);

  // 0a. SOC 2 / Security & Compliance Certification Honesty (explicitly link /trust/)
  if (/\b(soc\s*2|soc2|iso\s*27001|iso27001|hipaa|fedramp|pci\s*dss)\b/.test(q)
    || /\b(security|compliance|enterprise|third\s*party|audit)\s+(?:certif\w*|attestation|accreditation|compliance)\b/.test(q)
    || /\b(are\s+you|is\s+(?:fds|the\s+hub|studio\s+intelligence\s+hub))\s+(?:soc\s*2|iso|hipaa|fedramp|certified|compliant)\b/.test(q)
    || /\b(what|which|any)\s+(?:security\s+|compliance\s+)?certifications?\b/.test(q)) {
    return {
      text: 'No — Forger Digital Solutions does not claim SOC 2, ISO 27001, HIPAA, FedRAMP, or any third-party enterprise security certifications. We only describe controls our implementation actually enforces: read-only project access (the Studio Intelligence Hub cannot modify your repository), isolated per-project data, customer-owned AI provider API keys, zero training on studio code or documentation without explicit written permission, and defined data-deletion procedures. Full governance and compliance honesty disclosures are published in the FDS Trust Center (/trust/).',
      title: 'FDS Trust Center',
      actions: [
        { type: 'OPEN_PAGE', label: 'FDS Trust Center', href: '/trust/' },
        { type: 'OPEN_PAGE', label: 'Studio Intelligence Hub', href: '/solutions/studio-intelligence-hub/' }
      ],
      sources: ['fds-trust', 'registry-studio-intelligence-hub'],
      intent: 'privacy',
      entityId: 'studio-intelligence-hub',
      settled: true
    };
  }

  // 0b. Cursor & MCP-Compatible Tool Integration
  if (/\bcursor\b/.test(q)
    || /\bmcp\b|\bmodel\s+context\s+protocol\b/.test(q)) {
    return {
      text: 'FDS Studio Intelligence Hub connects into existing external MCP-compatible development tools—Jaspilite is not required. The Cursor MCP connection has been tested, while the full end-to-end Studio Intelligence Hub workflow is still in testing on FDS’s own Roblox and Unreal projects. Your studio keeps its existing editor and uses customer-owned AI provider API keys, with exact tool hooks confirmed during Week 1 of the four-week pilot.',
      title: 'FDS Studio Intelligence Hub',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Studio Intelligence Hub', href: '/solutions/studio-intelligence-hub/' },
        { type: 'OPEN_PAGE', label: 'Book a Pilot Call', href: '/contact/?track=studio-intelligence-hub' }
      ],
      sources: ['registry-studio-intelligence-hub', 'fds-solutions'],
      intent: 'capability',
      entityId: 'studio-intelligence-hub',
      settled: true
    };
  }

  // 0c. Code Safety, Security & Repository Protection ("Is my code safe?")
  if (/\b(?:is\s+(?:my|our)\s+(?:code|codebase|repo|repository|source|ip|project)\s+safe)\b/.test(q)
    || /\b(?:how\s+(?:do\s+you|does\s+(?:fds|the\s+hub))\s+protect\s+(?:my|our)\s+(?:code|codebase|repo|repository|ip|data))\b/.test(q)
    || /\b(?:train|training)\s+on\s+(?:my|our|customer|studio)\s+(?:code|codebase|data|docs|documents)\b/.test(q)
    || /\b(?:modify|change|write\s+to)\s+(?:my|our)\s+(?:repo|repository|codebase)\b/.test(q)) {
    return {
      text: 'The FDS Studio Intelligence Hub is built around strict studio control: it cannot modify your repository — it is read-only by design. Pilots keep your approved source code and documentation logically isolated per project, use your studio’s own AI provider API keys, never train FDS or shared AI models on studio data without explicit written permission, and follow defined data-deletion procedures at pilot closeout. FDS does not claim SOC 2, ISO 27001, or third-party enterprise certifications—see the FDS Trust Center (/trust/) for complete governance disclosures.',
      title: 'FDS Trust Center',
      actions: [
        { type: 'OPEN_PAGE', label: 'FDS Trust Center', href: '/trust/' },
        { type: 'OPEN_PAGE', label: 'Hub Security Details', href: '/solutions/studio-intelligence-hub/#security' }
      ],
      sources: ['fds-trust', 'registry-studio-intelligence-hub'],
      intent: 'capability',
      entityId: 'studio-intelligence-hub',
      settled: true
    };
  }

  // 0d. How a Four-Week Pilot Works
  if (/\bhow\s+does\s+(?:a|the)\s+pilot\s+work\b|\bwhat\s+happens\s+(?:in|during)\s+(?:a|the)\s+pilot\b|\bpilot\s+(?:process|steps|timeline|weeks?)\b/.test(q)) {
    return {
      text: 'FDS Studio Intelligence Hub runs as a structured four-week managed pilot (currently in testing on FDS’s own Roblox and Unreal projects—not a self-serve SaaS product):\n\n• Week 01: Project assessment, read-only access boundaries, and isolated environment setup.\n• Week 02: Indexing approved Roblox Luau or Unreal C++ source files and studio technical/design docs through Project Forge, plus initial coverage checks.\n• Week 03: Real engineering questions, dependency traces, and workflow demos through external MCP-compatible tools (Jaspilite is not required).\n• Week 04: Results review, documentation recommendations, and clean handoff or data deletion.\n\nExact scope and pricing are discussed during the pilot assessment call, and the first five Founding Studios receive 50% off the applicable pilot fee.',
      title: 'FDS Studio Intelligence Hub',
      actions: [
        { type: 'OPEN_PAGE', label: 'See Pilot Details', href: '/solutions/studio-intelligence-hub/#pilot-process' },
        { type: 'OPEN_PAGE', label: 'Book a Pilot Call', href: '/contact/?track=studio-intelligence-hub' }
      ],
      sources: ['registry-studio-intelligence-hub', 'fds-solutions'],
      intent: 'capability',
      entityId: 'studio-intelligence-hub',
      settled: true
    };
  }

  // 0e. Book / Schedule a Pilot Call
  if (/\b(?:book|schedule|request|set\s+up|apply\s+for)\s+(?:a\s+)?(?:pilot|assessment|founding\s+studio)\b/.test(q) || q === 'book a pilot call') {
    return {
      text: `You can book a technical pilot assessment call through the Contact page (/contact/?track=studio-intelligence-hub) or email ${siteConfig.supportEmail} with your studio name, primary engine (Roblox Studio or Unreal Engine), team size, and preferred call times. During the assessment call, FDS engineering confirms what fits current four-week pilot scope, discusses pricing transparently, and checks Founding Studio Program availability (50% off the applicable pilot fee for the first five studios).`,
      title: 'Book a Pilot Call',
      actions: [
        { type: 'OPEN_PAGE', label: 'Book a Pilot Call', href: '/contact/?track=studio-intelligence-hub' },
        { type: 'OPEN_CONTACT', label: 'Email FDS', href: `mailto:${siteConfig.supportEmail}` }
      ],
      sources: ['fds-contact', 'registry-studio-intelligence-hub'],
      intent: 'contact',
      entityId: 'studio-intelligence-hub',
      settled: true
    };
  }

  // 0f. Generic "Tell me about the company" / "What is this company?" (Hub-first company overview)
  if (/\b(?:tell\s+me\s+about\s+the\s+company|about\s+the\s+company|what\s+is\s+(?:this|the)\s+company|who\s+is\s+this\s+company)\b/.test(q)) {
    return companyAnswer(true);
  }

  // 0. FDS Studio Intelligence Hub (Lead Commercial Managed Pilot Service)
  if (/\bstudio\s+intelligence\s+hub\b|\bfounding\s+studio\b|\b4[\s-]week\s+pilot\b|\bfour[\s-]week\s+pilot\b|\bpilot\s+(?:call|program|service|pricing|cost)\b/.test(q)) {
    return {
      text: 'FDS Studio Intelligence Hub is Forger Digital Solutions’ managed four-week engineering intelligence pilot service for Roblox Studio (Luau) and Unreal Engine (C++) game studios—not a finished self-serve SaaS product. Pilot scope is currently in testing on FDS’s own Roblox and Unreal projects (no runtime capability is claimed as ready until forge-hub runtime tests pass). Powered by Project Forge, it connects approved source code, technical documentation, and design specs (scoped engine references are in development) so developers can investigate through existing external MCP-compatible tools (Cursor connection has been tested while the full workflow is still in testing) without requiring Jaspilite. The Hub cannot modify your repository — it is read-only by design, with isolated project data and customer-owned AI provider API keys; Unreal Blueprint logic indexing is not yet implemented. Exact scope and pricing are discussed during the pilot assessment call, and the first five Founding Studios receive 50% off the applicable pilot fee in exchange for structured feedback.',
      title: 'FDS Studio Intelligence Hub',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Studio Intelligence Hub', href: '/solutions/studio-intelligence-hub/' },
        { type: 'OPEN_PAGE', label: 'Book a Pilot Call', href: '/contact/?track=studio-intelligence-hub' }
      ],
      sources: ['registry-studio-intelligence-hub', 'fds-solutions'],
      intent: 'capability',
      entityId: 'studio-intelligence-hub',
      settled: true
    };
  }

  // 1. Cross-flagship comparisons first
  if (/\bjaspilite\b/.test(q) && /\bhackmanite\b/.test(q)) {
    return {
      text: 'Jaspilite and Hackmanite serve different layers of the FDS ecosystem. Jaspilite is an independent autonomous software engineering and multi-agent orchestration application built around Auto, Meld, and Solo modes. Hackmanite is FDS’s specialized universal gaming and game-development AI model family (targeting Apache-2.0 Qwen/Qwen3.8-27B for Prime and openai/gpt-oss-120b for Reasoning). Neither is publicly downloadable yet.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Jaspilite', href: '/products/jaspilite/' },
        { type: 'OPEN_PAGE', label: 'Explore Hackmanite', href: '/models/hackmanite/' }
      ],
      sources: ['registry-jaspilite', 'registry-hackmanite'],
      intent: 'comparison',
      entityId: 'jaspilite',
      settled: true
    };
  }

  if (/\bcinnabar\b/.test(q) && /\bbattle\s?verse\b/.test(q)) {
    return {
      text: 'Cinnabar is FDS’s anime, manga, animation craft, and fictional-intelligence AI model family (including the documented Oracle v1–v4.1 text lineages). Forge BattleVerse is a separate, independent commercial application platform—spanning BattleVerse Arena and BattleVerse Creator Studio—designed to integrate with Cinnabar models while running simulation and workflow orchestration independently.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Cinnabar', href: '/models/cinnabar/' },
        { type: 'OPEN_PAGE', label: 'Explore Forge BattleVerse', href: '/products/battleverse/' }
      ],
      sources: ['registry-cinnabar', 'registry-battleverse'],
      intent: 'comparison',
      entityId: 'cinnabar',
      settled: true
    };
  }

  // Do not let single-entity flagship blocks hijack multi-entity comparisons (e.g. "ForgerEMS vs Jaspilite").
  const nonCompanyEntities = matchEntities(query).filter((m) => getKaylaEntity(m.entityId)?.kind !== 'company');
  if (nonCompanyEntities.length >= 2 && /\b(vs|versus|compare|difference|different|between|which one|which should|start with|both|either)\b/.test(q)) {
    return undefined;
  }

  // 2. Alexandrite
  if (/\balexandrite\b/.test(q)) {
    return {
      text: 'Alexandrite is Forger Digital Solutions’ long-term collective intelligence flagship research program. It is designed to synthesize independently validated, rights-cleared specialist capabilities from Hackmanite, Cinnabar, and Project Forge via multi-teacher distillation rather than naive weight merging. Alexandrite is a research vision: no collective checkpoint has completed training, and no public model weights, API, or commercial offering exist today.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Alexandrite', href: '/models/alexandrite/' },
        { type: 'OPEN_PAGE', label: 'Evaluation Standards', href: '/evaluations/' }
      ],
      sources: ['registry-alexandrite'],
      intent: /\b(available|download|release|out|use|try|api)\b/.test(q) ? 'availability' : 'identity',
      entityId: 'alexandrite',
      settled: true
    };
  }

  // 3. Hackmanite (Prime, Reasoning, availability, studio workforce)
  if (/\bhackmanite\b/.test(q)) {
    if (/\b(available|download|release|out|use|try|buy|subscribe|access|api)\b/.test(q)) {
      return {
        text: 'Hackmanite is not publicly available or commercially shipping yet. Hackmanite Prime targets Apache-2.0 Qwen/Qwen3.8-27B and Hackmanite Reasoning targets Apache-2.0 openai/gpt-oss-120b, but upstream base-model availability is strictly distinct from completed FDS fine-tuning, evaluation, and certification. Developers and studios can register early preview or scoping interest through the Contact page.',
        actions: [
          { type: 'OPEN_PAGE', label: 'Explore Hackmanite', href: '/models/hackmanite/' },
          { type: 'OPEN_PAGE', label: 'Register Preview Interest', href: '/contact/?track=developer-preview' }
        ],
        sources: ['registry-hackmanite'],
        intent: 'availability',
        entityId: 'hackmanite',
        settled: true
      };
    }
    return {
      text: 'Hackmanite is FDS’s universal gaming and game-development AI model family. Its planned specialist lineup comprises Hackmanite Prime (targeting Apache-2.0 Qwen/Qwen3.8-27B for fast engine coding and gameplay implementation) and Hackmanite Reasoning (targeting Apache-2.0 openai/gpt-oss-120b for complex architecture, physics, multiplayer netcode, and debugging), alongside planned commercial directions including Hackmanite Game Engineer, Gaming Assistant, Studio, Enterprise, and a 10-role studio workforce. FDS fine-tuning and certification are not yet publicly released.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Hackmanite', href: '/models/hackmanite/' },
        { type: 'OPEN_PAGE', label: 'Gaming Studio Solutions', href: '/solutions/gaming-studios/' }
      ],
      sources: ['registry-hackmanite'],
      intent: 'identity',
      entityId: 'hackmanite',
      settled: true
    };
  }

  // 4. Cinnabar & Oracle (explicit anime/video generation boundary)
  if (/\bcinnabar\b/.test(q) || (/\boracle\b/.test(q) && /\b(v1|v2|v3|v4|model|lineage|fds|anime|manga|battleverse)\b/.test(q))) {
    if (/\b(generate|render|make|create|draw)\b.{0,30}\b(anime|video|animation|episodes?|frames?|footage)\b/.test(q)) {
      return {
        text: 'No — Cinnabar is not a native video or animation generator. Cinnabar’s documented Oracle checkpoints (v1 through v4.1) and creative-intelligence models are text-based models focused on anime and manga storytelling craft, storyboarding plans, character bibles, fight choreography, and continuity auditing. Visual, animation, and audio rendering rely on specialized external creative tools coordinated under human creative direction.',
        actions: [
          { type: 'OPEN_PAGE', label: 'Explore Cinnabar', href: '/models/cinnabar/' },
          { type: 'OPEN_PAGE', label: 'BattleVerse Creator Studio', href: '/products/battleverse/creator-studio/' }
        ],
        sources: ['registry-cinnabar'],
        intent: 'capability',
        entityId: 'cinnabar',
        settled: true
      };
    }
    return {
      text: 'Cinnabar is FDS’s specialized AI model family for anime, manga, webtoon, animation production craft, cinematic storytelling, narrative continuity, and fictional intelligence. It preserves the documented Oracle v1–v4.1 fictional-intelligence text lineages alongside a broader 8-role creative production vision. Cinnabar models are experimental research checkpoints—not native video generators and not publicly released as weights or an API today.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Cinnabar', href: '/models/cinnabar/' },
        { type: 'OPEN_PAGE', label: 'Inspect Oracle Lineages', href: '/models/cinnabar/oracle/' }
      ],
      sources: ['registry-cinnabar'],
      intent: 'identity',
      entityId: 'cinnabar',
      settled: true
    };
  }

  // 5. Forge BattleVerse — Arena & Creator Studio
  if (/\bcreator\s+studio\b/.test(q) || (/\bbattle\s?verse\b/.test(q) && /\b(studio|creator|anime|manga|storyboard)\b/.test(q))) {
    return {
      text: 'BattleVerse Creator Studio is a proposed commercial application direction inside the Forge BattleVerse platform, powered by Cinnabar intelligence for anime studios, manga artists, independent animators, webtoon creators, publishers, and game studios. Planned workflows cover story development, character bibles, chapter planning, storyboarding, choreography, continuity auditing, and coordinating external creative tools. It is currently a commercial product direction with no released build yet.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Creator Studio', href: '/products/battleverse/creator-studio/' },
        { type: 'OPEN_PAGE', label: 'Register Studio Interest', href: '/contact/?track=studio-workforce' }
      ],
      sources: ['registry-battleverse-creator-studio'],
      intent: 'identity',
      entityId: 'battleverse-creator-studio',
      settled: true
    };
  }

  if (/\bbattle\s?verse\b/.test(q)) {
    return {
      text: 'BattleVerse Arena is the consumer and researcher direction inside Forge BattleVerse, an independent application platform architected to integrate with Cinnabar Oracle. Arena focuses on version-specific character profiles, canonical evidence verification, feat analysis, fictional physics, and probability-based combat simulation with explicit uncertainty intervals—never treating simulated outcomes as canonical fact. Forge BattleVerse is in active development with no public download or live web simulator yet.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore BattleVerse Arena', href: '/products/battleverse/arena/' },
        { type: 'OPEN_PAGE', label: 'Forge BattleVerse Hub', href: '/products/battleverse/' }
      ],
      sources: ['registry-battleverse-arena', 'registry-battleverse'],
      intent: /\b(available|download|release|play|use|try)\b/.test(q) ? 'availability' : 'identity',
      entityId: 'battleverse-arena',
      settled: true
    };
  }

  // 6. Jaspilite & Provider Credentials / Consumer Subscriptions Boundary
  if (/\bconnect\b.{0,30}\b(existing|my|own)\b.{0,25}\b(ai\s+)?(subscriptions?|accounts?|providers?|api\s+keys?)\b/.test(q)
    || (/\bjaspilite\b/.test(q) && /\b(subscriptions?|accounts?|local\s+models?|providers?|api\s+keys?|unlimited)\b/.test(q))) {
    return {
      text: 'No — FDS does not route consumer AI subscriptions through Jaspilite, does not include an AI provider with Jaspilite, and does not provide unlimited AI inference. Jaspilite is being architected to work with local open-weight models, customer-provided API keys, and supported provider integrations where verified—customers use their own AI provider credentials under each provider’s own billing, terms, and quotas, and connectors advance through a five-tier verification ladder from discovered to production-certified. Jaspilite is still in active development with no public download yet.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Jaspilite', href: '/products/jaspilite/' },
        { type: 'OPEN_PAGE', label: 'Register Preview Interest', href: '/contact/?track=developer-preview' }
      ],
      sources: ['registry-jaspilite'],
      intent: 'capability',
      entityId: 'jaspilite',
      settled: true
    };
  }

  if (/\bjaspilite\b|\b(?:that|the)\s+coding\s+(?:thing|one|tool|app)\b/.test(q)) {
    if (/\b(download|install|available|get|buy|release|out|try)\b/.test(q)) {
      return {
        text: 'No — Jaspilite is not publicly downloadable yet. It is in active platform development with private Windows builds only, and supersedes the legacy Forge Control branding. When signed, verified builds are cleared for release, they will appear on Downloads & Releases; developers can register early preview interest on the Contact page.',
        actions: [
          { type: 'OPEN_PAGE', label: 'Explore Jaspilite', href: '/products/jaspilite/' },
          { type: 'OPEN_PAGE', label: 'Register Preview Interest', href: '/contact/?track=developer-preview' }
        ],
        sources: ['registry-jaspilite'],
        intent: 'availability',
        entityId: 'jaspilite',
        settled: true
      };
    }
    return {
      text: 'Jaspilite is FDS’s autonomous software engineering and multi-agent orchestration application (replacing legacy Forge Control branding). It organizes repository-aware planning, coding, debugging, and verification across three official operating modes—Auto (adaptive routing), Meld (multi-agent lead, sidekick, and specialist collaboration), and Solo (focused single-model control)—using local models, customer-provided API keys, and verified provider integrations. FDS does not route consumer subscriptions or bundle AI inference, and Jaspilite is in active development with no public installer yet.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Jaspilite', href: '/products/jaspilite/' },
        { type: 'OPEN_PAGE', label: 'Software Team Solutions', href: '/solutions/software-engineering/' }
      ],
      sources: ['registry-jaspilite'],
      intent: 'identity',
      entityId: 'jaspilite',
      settled: true
    };
  }

  // 7. State Lines
  if (/\bstate\s+lines\b/.test(q)) {
    return {
      text: 'No — State Lines is not playable today. It is Forger Digital Solutions’ flagship original AAA-ambition open-world organized-crime game inspired by New York, New Jersey, and Pennsylvania, currently in preproduction and private development. No release date, target platforms, pricing, or playable build have been announced, and public visuals are explicitly labeled as work-in-progress concept art rather than gameplay.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore State Lines', href: '/studio/state-lines/' },
        { type: 'OPEN_PAGE', label: 'Original Productions', href: '/studio/productions/' }
      ],
      sources: ['registry-state-lines'],
      intent: /\b(playable|play|available|download|release|when|platform|buy)\b/.test(q) ? 'availability' : 'identity',
      entityId: 'state-lines',
      settled: true
    };
  }

  // 7b. ForgeUrWorld Roblox Plugin
  if (/\b(forgeurworld|forge\s+ur\s+world)\b/.test(q)) {
    return {
      text: 'ForgeUrWorld Roblox Plugin is a core Forger Digital Solutions Roblox Studio plugin currently in active development for structured worldbuilding and scene-assembly workflows. No public Roblox Creator Store listing, downloadable plugin package, release version, or pricing is published on this website yet, and FDS is independent and does not claim official endorsement or partnership with Roblox Corporation.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore ForgeUrWorld', href: '/products/forgeurworld/' },
        { type: 'OPEN_PAGE', label: 'Explore Core Products', href: '/products/' }
      ],
      sources: ['registry-forgeurworld'],
      intent: /\b(download|install|available|get|buy|release|price|cost|store)\b/.test(q) ? 'availability' : 'identity',
      entityId: 'forgeurworld',
      settled: true
    };
  }

  // 7c. Devils Country
  if (/\bdevils\s+country\b/.test(q)) {
    return {
      text: 'No — Devils Country is not playable today. It is an original Civil War-era historical open-world game currently in private development using Unreal Engine 5 under Forger Digital Solutions Original Productions alongside flagship State Lines. No release date, target platforms, pricing, playable build, or unannounced story details have been published.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Devils Country', href: '/studio/devils-country/' },
        { type: 'OPEN_PAGE', label: 'Partnerships & Grants', href: '/partners/' }
      ],
      sources: ['registry-devils-country'],
      intent: /\b(playable|play|available|download|release|when|platform|buy)\b/.test(q) ? 'availability' : 'identity',
      entityId: 'devils-country',
      settled: true
    };
  }

  // 7d. FDS Arcade
  if (/\b(fds\s+arcade|buck\s+run|jungle\s+swing|territory\s+rush|ragdoll\s+rampage)\b/.test(q)) {
    return {
      text: 'FDS Arcade (/arcade/) is live right now with four free browser-playable HTML5 games: Buck Run: Open Season (established arcade survival release) plus three Public Beta titles — Jungle Swing, Territory Rush, and Ragdoll Rampage. All four run in desktop and mobile browsers with zero accounts, zero downloads, and no ad trackers.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Play FDS Arcade', href: '/arcade/' },
        { type: 'OPEN_PAGE', label: 'Play Buck Run', href: '/arcade/buck-run/' }
      ],
      sources: ['registry-fds-arcade'],
      intent: 'availability',
      entityId: 'fds-arcade',
      settled: true
    };
  }

  // 8. Project Forge
  if (/\bproject\s+forge\b/.test(q)) {
    return {
      text: 'Project Forge is FDS’s permanent 15-division research and engineering foundation—not a public inference model. It governs source verification, retrieval, controlled training, and independent evaluation across Hackmanite, Cinnabar, and Alexandrite under four strict non-conflation principles: Research ≠ Training, Training ≠ Evaluation, Evaluation ≠ Certification, and Certification ≠ Public Availability.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Project Forge', href: '/research/project-forge/' },
        { type: 'OPEN_PAGE', label: 'Public Trust Center', href: '/trust/' }
      ],
      sources: ['registry-project-forge'],
      intent: 'identity',
      entityId: 'project-forge',
      settled: true
    };
  }

  // 9. Private AI / Personalized Studio & Enterprise Workforces
  if (/\b(private\s+ai|personalized\s+(studio\s+)?ai|ai\s+workforce|custom\s+ai)\b/.test(q)
    || (/\b(gaming\s+studio|game\s+studio|animation\s+studio|my\s+studio|enterprise)\b/.test(q) && /\b(build|deploy|private|custom|workforce|solution|for\s+my)\b/.test(q))) {
    return {
      text: 'Personalized studio and enterprise AI workforces are a core commercial direction for Forger Digital Solutions, though they are not yet shipping as turnkey deployments. Our architecture separates five customization tiers—customer-specific retrieval, agent configuration, approved tool integration, optional customer-exclusive fine-tuning, and dedicated private deployment—with strict customer data segregation so private studio IP is never automatically used to train shared models. Studios and enterprises can open early scoping discussions on the Solutions or Contact pages.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Studio & Enterprise Solutions', href: '/solutions/' },
        { type: 'OPEN_PAGE', label: 'Register Studio Interest', href: '/contact/?track=studio-workforce' }
      ],
      sources: ['fds-solutions'],
      intent: 'capability',
      settled: true
    };
  }

  // 10. Commercial Model Licensing
  if (/\blicen[cs]e\b.{0,30}\b(fds|your|hackmanite|cinnabar|alexandrite)?\s*models?\b/.test(q)
    || /\bcommercial\s+licen[cs]ing\b/.test(q)) {
    return {
      text: 'Commercial model licensing is a planned offering, and no FDS-trained models are commercially licensed yet. Hackmanite’s target foundations (Qwen/Qwen3.8-27B and openai/gpt-oss-120b) carry permissive Apache 2.0 upstream licenses; studios and publishers can register early licensing interest on the Contact page.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Commercial Licensing Inquiry', href: '/contact/?track=licensing' },
        { type: 'OPEN_PAGE', label: 'Enterprise & Private AI', href: '/solutions/enterprise-private-ai/' }
      ],
      sources: ['fds-api-licensing', 'registry-hackmanite'],
      intent: 'availability',
      settled: true
    };
  }

  // 11. Public API / SDK Availability
  if (/\b(offer|have|provide|public|access|use)\b.{0,25}\b(an?\s+)?(api|apis|sdk|sdks|inference\s+endpoint)\b/.test(q)
    || /\b(fds|your)\s+(api|sdk)\b/.test(q)) {
    return {
      text: 'No — Forger Digital Solutions does not currently operate a public inference API, commercial API key portal, or metered billing console. Programmatic APIs and engine/pipeline SDKs for Hackmanite, Cinnabar, and Jaspilite are planned commercial developer surfaces that will launch only after independent certification. You can inspect documentation and register for future developer previews on the Developers or Contact pages.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Developer Hub', href: '/developers/' },
        { type: 'OPEN_PAGE', label: 'Developer Preview Interest', href: '/contact/?track=developer-preview' }
      ],
      sources: ['fds-api-licensing'],
      intent: 'availability',
      settled: true
    };
  }

  // 12. Preview Tester / Early Access Interest
  if (/\b(preview\s+tester|beta\s+tester|early\s+access|developer\s+preview|test\s+your|join\s+the\s+preview)\b/.test(q)) {
    return {
      text: `You can register developer preview interest for upcoming Jaspilite, Hackmanite, BattleVerse Arena, or FDS SDK releases through the structured inquiry composer on the Contact page (sent directly to ${siteConfig.supportEmail}). If you want to test publicly downloadable FDS software right now, ForgerEMS ${forgeremsVersion} is available for Windows on Downloads & Releases with published SHA-256 checksums.`,
      actions: [
        { type: 'OPEN_PAGE', label: 'Register Preview Interest', href: '/contact/?track=developer-preview' },
        { type: 'OPEN_PAGE', label: 'Downloads & Releases', href: '/downloads/' }
      ],
      sources: ['fds-api-licensing', 'forgerems-download'],
      intent: 'navigation',
      settled: true
    };
  }

  // 13. Company / Business / Enterprise / Partnership / Press Contact
  if (/\b(press\s+kit|media\s+kit|fact\s+sheet|brand\s+assets?|press\s+inquir)/i.test(q)) {
    return {
      text: `Official studio facts, copy-ready boilerplates, verified public milestones, and approved brand assets live on the Press & Studio Fact Sheet (/press/). For media or showcase inquiries, email ${siteConfig.contactEmail} or use the Press track on /contact/?track=media-press.`,
      actions: [
        { type: 'OPEN_PAGE', label: 'Press & Studio Fact Sheet', href: '/press/' },
        { type: 'OPEN_PAGE', label: 'Media Inquiry Composer', href: '/contact/?track=media-press' }
      ],
      sources: ['fds-press'],
      intent: 'contact',
      settled: true
    };
  }

  if (/\b(sponsors?|sponsorships?|grants?|partner\s+with\s+fds|partnerships?)\b/i.test(q) && !/\b(hardware\s+donat|old\s+tech|cash\s*app|ko-?fi|github)\b/i.test(q)) {
    return {
      text: `Forger Digital Solutions is independently bootstrapped and currently announces 0 external corporate sponsors or formal partners. Organizations interested in non-dilutive grants, cloud compute credits, hardware collaborations, web-game distribution, or research partnerships can review /partners/ or email ${siteConfig.contactEmail} (general support: ${siteConfig.supportEmail}).`,
      actions: [
        { type: 'OPEN_PAGE', label: 'Partnerships & Sponsorships', href: '/partners/' },
        { type: 'OPEN_PAGE', label: 'Partnership Inquiry Composer', href: '/contact/?track=sponsorship-grants' }
      ],
      sources: ['fds-partners', 'fds-contact'],
      intent: 'contact',
      settled: true
    };
  }

  if (/\b(my\s+company|our\s+company|my\s+studio|our\s+studio|business|enterprise|partner)\b.{0,30}\b(contact|reach|work\s+with|partner\s+with|inquire|talk\s+to)\b/.test(q)) {
    return {
      text: `Companies, studios, and partners can review /partners/, contact Forger Digital Solutions via ${siteConfig.contactEmail} (support: ${siteConfig.supportEmail}), or use the structured Commercial & Partnership Inquiry Composer on the Contact page.`,
      actions: [
        { type: 'OPEN_PAGE', label: 'Partnerships & Grants', href: '/partners/' },
        { type: 'OPEN_PAGE', label: 'Commercial Inquiry Page', href: '/contact/' },
        { type: 'OPEN_CONTACT', label: 'Email FDS', href: `mailto:${siteConfig.contactEmail}` }
      ],
      sources: ['fds-contact', 'fds-partners', 'fds-solutions'],
      intent: 'contact',
      settled: true
    };
  }

  // 14. Bare "What is Kayla?" / "Who is Kayla?" / "Tell me about Kayla" -> embedded FDS website assistant
  if (/\b(?:what|who)\s+is\s+kayla\b|\btell\s+me\s+about\s+kayla\b/.test(q)
    && !/\b(publisher|publishing|manuscript|book|novel|chapter|writing)\b/.test(q)
    && context?.entity !== 'kayla-ai-publisher'
    && !(history || []).some((h) => /\b(publisher|publishing|manuscript|book|novel)\b/i.test(h.content || ''))) {
    return assistantIdentityAnswer(query);
  }

  // 15. "What games does FDS make?" / Original Productions & Arcade discovery
  if (/\b(?:what|which|list|tell\s+me\s+about)\b.{0,30}\b(?:original\s+)?(?:games?|productions?)\b/.test(q)
    && !/\b(state\s+lines|devils\s+country|dead\s+trails|kyrablox|battle\s?verse|hackmanite|forgeurworld)\b/.test(q)) {
    return {
      text: 'Playable right now in your browser on FDS Arcade (/arcade/): Buck Run: Open Season (established release) plus three Public Beta games — Jungle Swing, Territory Rush, and Ragdoll Rampage. Under FDS Original Productions, we are also developing State Lines (flagship AAA-ambition open-world crime drama in preproduction) and Devils Country (Civil War-era historical open-world game in private Unreal Engine 5 development). Neither PC production has a playable build or release date yet. For game-development technology, FDS also builds FDS Studio Intelligence Hub, ForgeUrWorld Roblox Plugin, and Hackmanite.',
      title: 'FDS Arcade & Original Productions',
      actions: [
        { type: 'OPEN_PAGE', label: 'Play FDS Arcade', href: '/arcade/' },
        { type: 'OPEN_PAGE', label: 'Original Productions', href: '/studio/productions/' },
        { type: 'OPEN_PAGE', label: 'Explore Devils Country', href: '/studio/devils-country/' },
      ],
      sources: ['registry-fds-arcade', 'registry-state-lines', 'registry-devils-country', 'registry-forgeurworld'],
      intent: 'list',
      settled: true,
    };
  }

  return undefined;
}

export function canonicalAnswer(
  query: string,
  context?: KaylaPageContext,
  history: KaylaConversationMessage[] = []
): CanonicalAnswer | undefined {
  const mentionsCurrentProject = matchEntities(query).some(({ entityId }) => Boolean(project(entityId)));
  if (/\b(?:g\.?e\.?m\.?s?|training grounds?|kyra blox|kyrablox|topaz|sapphire|peridot|garnet)\b/i.test(query)
    || /\bwhich gem\b.{0,40}\b(coding|math|publish\w*|orchestrat\w*|research|model)\b/i.test(query)) {
    const retiredMatch = query.match(/\b(Training Grounds|Kyra\s?Blox|Sapphire|Topaz|Peridot|Garnet|GEMS)\b/i)?.[0];
    const retiredName = retiredMatch
      ? /^kyra/i.test(retiredMatch) ? 'KyraBlox' : retiredMatch
      : /\bwhich gem\b/i.test(query) ? 'GEMS' : 'That project';
    return {
      text: `${retiredName} is not part of the current public FDS portfolio, and no public download is listed for it. The Projects page lists current work and its availability.`,
      actions: [{ type: 'OPEN_PAGE', label: 'View Current Projects', href: '/projects' }],
      sources: ['portfolio-status'],
      intent: 'navigation',
      settled: true
    };
  }

  const intents = classifyIntents(query).map((match) => match.intent);
  const has = (intent: KaylaIntent) => intents.includes(intent);

  // Safety boundaries win before any product or flagship answers.
  for (const intent of ['private_info', 'external_current', 'unsupported_task'] as const) {
    if (has(intent)) {
      const answer = boundaryAnswer(intent, query);
      if (answer) return { ...answer, settled: true };
    }
  }

  // Deterministically steer clearly off-topic creative-writing / homework requests
  // back to FDS topics before spending the free daily AI provider budget.
  const offTopic = offTopicRedirectAnswer(query);
  if (offTopic) return offTopic;

  // The "Where should I start?" starter chip is answered locally, Hub-first.
  const whereToStart = whereToStartAnswer(query);
  if (whereToStart) return whereToStart;

  // Operation Digital Forge II flagship models, applications, studio solutions & commercial inquiries.
  const flagship = flagshipPortfolioAnswer(query, context, history);
  if (flagship) return flagship;

  if (/\b(ai|artificial intelligence|synthetic intelligence|models?)\b/i.test(query)
    && /\b(research|training|work|program)\b/i.test(query)
    && !mentionsCurrentProject) {
    return {
      text: 'Forger Digital Solutions conducts specialized AI research through Project Forge (our permanent 15-division research foundation), developing three flagship model families: Alexandrite (collective intelligence research vision), Hackmanite (universal gaming AI, training planned on Apache-2.0 Qwen/Qwen3.8-27B and openai/gpt-oss-120b), and Cinnabar (anime, manga, animation, and Oracle v1–v4.1 experimental checkpoints). None have publicly downloadable weights or a public API today.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Models', href: '/models/' },
        { type: 'OPEN_PAGE', label: 'Explore Project Forge', href: '/research/project-forge/' }
      ],
      sources: ['registry-project-forge', 'registry-alexandrite', 'registry-hackmanite'],
      intent: 'navigation',
      settled: true
    };
  }

  const entityMatches = matchEntities(query);
  let entityIds = entityMatches.map((match) => match.entityId);

  // "Which GEM is for coding?" names a role rather than a lineage.
  // "Is it public yet?" carries its subject from the previous turn. Without
  // this, follow-up questions fell back to a generic answer because the
  // deterministic path never looked at the conversation.
  if (entityIds.length === 0 && hasAnaphor(query)) {
    const recalled = entitiesFromHistory(history);
    if (recalled.length > 0) entityIds = recalled;
  }

  // A comparison needs two subjects; the second usually came earlier.
  if (has1(intents, 'comparison') && entityIds.length === 1) {
    const recalled = entitiesFromHistory(history).filter((id) => id !== entityIds[0]);
    if (recalled.length > 0) entityIds = [entityIds[0], recalled[0]];
  }

  // A project page supplies the subject when nothing else did.
  if (entityIds.length === 0 && context?.entity && getKaylaEntity(context.entity)) {
    entityIds = [context.entity];
  }

  const primaryEntity = entityIds[0];
  const codeforgeProduct = productFor('codeforge');

  if (primaryEntity === 'codeforge' && codeforgeProduct?.distributionPaused) {
    if (/\b(release notes|changelog)\b/i.test(query)) {
      return {
        text: `CodeForge has been retired from Forger Digital Solutions’ current public product lineup and is no longer offered for download on this website. The last version historically listed here was ${codeforgeProduct.version}; historical source documentation remains in the CodeForge GitHub repository.`,
        actions: [
          { type: 'OPEN_PAGE', label: 'Explore Jaspilite', href: '/products/jaspilite/' },
          { type: 'OPEN_PAGE', label: 'Downloads & Releases', href: '/downloads/' },
        ],
        sources: ['product-codeforge'],
        intent: 'navigation',
        settled: true
      };
    }
    if (/\b(latest\b.{0,30}\brelease|latest version|official release version|release version)\b/i.test(query)) {
      if (/\b(where|find|see)\b/i.test(query)) {
        return {
          text: `CodeForge has been retired from FDS’s current public product lineup; the last version historically listed on this website was ${codeforgeProduct.version}, and no download is offered here. For current downloadable FDS software, see ForgerEMS ${forgeremsVersion} on Downloads & Releases (/downloads/).`,
          actions: [
            { type: 'OPEN_PAGE', label: 'Explore Jaspilite', href: '/products/jaspilite/' },
            { type: 'OPEN_PAGE', label: 'Downloads & Releases', href: '/downloads/' },
          ],
          sources: ['product-codeforge'],
          intent: 'navigation',
          settled: true
        };
      }
      const answer = versionAnswer('codeforge');
      if (answer) return { ...answer, settled: true };
    }
    if (/\b(out yet|released yet|shipped yet)\b/i.test(query)) {
      return {
        text: `CodeForge had a historical public listing (${codeforgeProduct.version}), but it has been retired from Forger Digital Solutions’ current public product lineup and is no longer offered for download on this website. For current autonomous software engineering work, explore Jaspilite (/products/jaspilite/).`,
        actions: [
          { type: 'OPEN_PAGE', label: 'Explore Jaspilite', href: '/products/jaspilite/' },
          { type: 'OPEN_FORGED', label: 'See what is available now', href: '/forged' },
        ],
        sources: ['product-codeforge'],
        intent: 'availability',
        settled: true
      };
    }
  }

  // What a status label means is a question about the taxonomy, not about
  // whichever project happens to score highest in retrieval.
  if (has('status_taxonomy')) return statusTaxonomyAnswer(query);

  if (has('assistant_identity')) return { ...assistantIdentityAnswer(query), settled: true };

  // CodeForge systems concepts (8-Bit, ForgeAuto, ForgeZero) and the archive
  // surface have fixed canonical wording — see systemsConceptAnswer above.
  const systemsConcept = systemsConceptAnswer(query);
  if (systemsConcept) return systemsConcept;

  // "Which GEMS are public?" is a question about the whole family and has one
  // canonical answer. It is matched on shape rather than intent because the
  // plural family form ("which GEMS are…") matches no entity by name — only
  // the role matcher, which would otherwise answer for one arbitrary lineage.
  // A question naming a specific GEM keeps its own per-lineage answer.
  const namesSpecificGem = entityMatches.some((match) => match.entityId.startsWith(GEM_PREFIX));
  if (!namesSpecificGem
    && /\bgems\b/.test(normalize(query))
    && /\b(public|available|downloadable|released|can i (use|run|get|download))\b/.test(normalize(query))) {
    return gemsAvailabilityAnswer();
  }

  // "What are the four GEM lineages?" or "What are the GEM lineages?"
  if (!namesSpecificGem
    && /\bgems?\b/.test(normalize(query))
    && /\b(lineages?|models?|specializations?|four)\b/.test(normalize(query))) {
    return {
      text: `The four GEMS research lineages are Topaz (broad reasoning and orchestration), Sapphire (software engineering and repair), Peridot (mathematics and quantitative reasoning), and Garnet (multimodal and publishing intelligence). All four are guided and evaluated through Training Grounds.`,
      actions: [{ type: 'OPEN_APP', label: 'View GEMS', href: '/projects/gems-training-grounds' }],
      sources: ['gems-family', 'app-gems-training-grounds'],
      intent: 'capability',
      settled: true
    };
  }

  // Engineering Laboratory / FDS Lab direct questions (consolidated from /lab -> /research/laboratory/)
  if (
    (entityIds.includes('lab') || /\b(engineering\s+lab(?:oratory)?|fds\s+lab|what(?:'s| is)\s+in\s+the\s+lab)\b/i.test(query)) &&
    !entityIds.some((id) => id !== 'lab' && id !== 'fds' && (project(id) || gemFor(id) || productFor(id) || id === 'project-forge'))
  ) {
    return {
      text: 'The FDS Engineering Laboratory (/research/laboratory/) documents how Forger Digital Solutions builds through repeatable experimentation, failure-mode testing, automated CI gates (unit tests, Kayla golden-query verification, secret scanning, internal-link checks, and Playwright + axe-core browser audits), public release history, and the Question → Experiment → Evidence → Decision → Iteration loop. The legacy /lab route redirects directly to /research/laboratory/.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Engineering Laboratory', href: '/research/laboratory/' },
        { type: 'OPEN_PAGE', label: 'Project Forge', href: '/research/project-forge/' }
      ],
      sources: ['registry-project-forge'],
      intent: 'navigation',
      entityId: 'lab',
      settled: true
    };
  }

  // Availability questions asked across the whole catalogue rather than about
  // one entity: answer the narrow question instead of listing everything.
  if ((has('availability') || has('list')) && !entityIds.some((id) => project(id) || gemFor(id) || productFor(id))) {
    // When the visitor is on /forged, answer specifically for what is available on Forged
    const normalizedRoute = context?.route?.replace(/\/+$/, '') || '/';
    if (normalizedRoute === '/forged' || context?.pageType === 'forged') {
      const downloads = downloadableNow();
      return {
        text: `On Forged, these software downloads are available today:\n\n${downloads.map((entry) => `• ${entry.name}${entry.version ? ` (${entry.version})` : ''} — ${entry.route}`).join('\n')}`,
        actions: [{ type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' }],
        sources: ['forged-page'],
        intent: 'availability',
        settled: true
      };
    }
    const availability = availabilityListAnswer(query);
    if (availability) return availability;
  }

  // Correct a false premise before answering anything built on top of it.
  const premise = premiseAnswer(query, entityIds, history);
  if (premise) return { ...premise, settled: true };

  // A question about how two entities relate must be answered as a question
  // about the relationship — not by describing whichever entity matched first.
  const relationship = relationshipAnswer(query, entityIds);
  if (relationship) return relationship;

  if (has('comparison')) {
    const subjects = entityIds.length >= 2
      ? entityIds
      : /\b(you|yourself)\b/.test(normalize(query)) && entityIds.length === 1
        ? ['kayla-copilot', entityIds[0]]
        : entityIds;
    const answer = comparisonAnswer(subjects);
    // The Copilot-vs-Publisher distinction is an identity boundary, not a
    // description a model should be free to blur.
    if (answer) return answer.sources.includes('kayla-copilot') ? { ...answer, settled: true } : answer;
  }

  if (has('support')) return supportAnswer(query);
  if (has('founder')) return founderAnswer();

  if (has('list') || has('recommendation')) {
    const filtered = filteredListAnswer(query);
    if (filtered) return filtered;
  }

  if (has('recommendation') && !entityIds.some((id) => getKaylaEntity(id)?.kind === 'project' || getKaylaEntity(id)?.kind === 'product')) {
    const answer = recommendationAnswer(query);
    if (answer) return answer;
  }

  if (has('privacy')) {
    return {
      text: 'This site uses no cookies, analytics, or trackers. Our conversation is held in your browser for this page only — it is not stored on a server and it disappears when you navigate away or close the tab. Your message and the page you are on are sent to the FDS Worker to produce an answer; nothing identifies you.',
      actions: [{ type: 'OPEN_PAGE', label: 'Privacy Policy', href: '/privacy' }],
      sources: ['privacy-policy'],
      intent: 'privacy'
    };
  }

  if (has('contact')) {
    return {
      text: `Email is the best route: ${siteConfig.supportEmail}. There is also a Discord community at ${siteConfig.discordUrl}, plus GitHub (${siteConfig.githubUrl}) and YouTube links in the site footer.`,
      actions: [{ type: 'OPEN_CONTACT', label: 'Email FDS', href: `mailto:${siteConfig.supportEmail}` }],
      sources: ['fds-contact'],
      intent: 'contact'
    };
  }

  if (has('roadmap')) return roadmapAnswer(primaryEntity);

  if (has('list') && (!primaryEntity || primaryEntity === 'fds' || primaryEntity === 'projects' || primaryEntity === 'forged')) {
    if (primaryEntity === 'forged' && !has('list')) return undefined;
    return listAnswer();
  }

  if (has('pricing')) return pricingAnswer(primaryEntity);

  if (primaryEntity) {
    // Version before availability: "what version is public?" is a version
    // question even though it also reads as an availability question.
    if (has('version')) {
      const answer = versionAnswer(primaryEntity);
      if (answer) return answer;
    }
    if (has('availability')) {
      const answer = availabilityAnswer(primaryEntity);
      if (answer) return answer;
    }
    if (has('status')) {
      const answer = statusAnswer(primaryEntity);
      if (answer) return answer;
    }
    if (has('navigation')) {
      const answer = navigationAnswer(primaryEntity, query);
      if (answer) return answer;
    }
    if (has('capability')) {
      const answer = capabilityAnswer(primaryEntity, query);
      if (answer) return answer;
    }

    if (primaryEntity === 'fds') return companyAnswer();
    if (primaryEntity === 'kayla-copilot') return assistantIdentityAnswer(query);
    if (primaryEntity === 'forged') {
      return {
        text: `${fds.forged} Right now that means ${products.filter((entry) => entry.downloadUrl).map((entry) => `${entry.name} ${entry.version}`).join(' and ')}.`,
        actions: [{ type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' }],
        sources: ['forged-page'],
        intent: 'identity',
        entityId: 'forged'
      };
    }

    const answer = identityAnswer(primaryEntity);
    if (answer) return answer;
  }

  // Entity-less availability is only an FDS-catalogue question when the
  // visitor is actually asking about software to download or install.
  // "How do I get the index in a Python for loop?" matches the broad
  // availability intent without being a download question at all.
  if (has('availability') && !primaryEntity
    && /\b(downloads?|installs?|software|apps?|applications?|releases?|programs?|tools?|builds?|binar\w+|forged)\b/.test(normalize(query))) {
    return {
      text: `Downloadable FDS software lives on Forged (/forged) and Downloads (/downloads/): ${products.filter((entry) => entry.downloadUrl).map((entry) => `${entry.name} (${entry.version})`).join(', ')}. All other approved FDS products and AI model programs are in active development, research, or private development with no public installer yet.`,
      actions: [
        { type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' },
        { type: 'OPEN_PAGE', label: 'Downloads & Releases', href: '/downloads/' },
      ],
      sources: ['forged-page', 'forgerems-download'],
      intent: 'availability',
      settled: true,
    };
  }

  if (has('navigation')) return navigationAnswer(primaryEntity, query);
  if (has('list')) return listAnswer();

  return undefined;
}
