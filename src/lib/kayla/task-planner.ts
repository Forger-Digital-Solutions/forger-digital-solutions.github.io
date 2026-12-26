import { forgeremsVersion, forgeremsPlatforms } from '../../data/forgerems-release';
import type { KaylaSafeAction, KaylaSource, KaylaPageContext, KaylaConversationMessage } from '../../data/kayla/types';
import { type VisitorGoal, classifyVisitorGoal, type VisitorGoalMatch } from '../../data/kayla/goals';
import { getKaylaEntity } from '../../data/kayla/entities';
import { products } from '../../data/products';
import { siteConfig } from '../../config/site';
import { validateSafeAction } from './action-validator';
import { dedupeActions } from './actions';

export interface KaylaTaskPlan {
  goal: VisitorGoal;
  secondaryGoals?: VisitorGoal[];
  entities: string[];
  requiredFacts: string[];
  recommendedSources: KaylaSource[];
  recommendedActions: KaylaSafeAction[];
  guidanceSteps?: string[];
  reason: string;
  providerNeeded: boolean;
  tradeoffExplanation?: string;
  isFalsePremise?: boolean;
}

function product(slug: string) {
  return products.find((p) => p.slug === slug || p.projectSlug === slug);
}

/**
 * Builds a deterministic task plan for a visitor query.
 * The plan selects canonical goals, entities, facts, sources, safe actions,
 * and multi-step guidance without calling any external provider.
 */
export function buildTaskPlan(
  query: string,
  context?: KaylaPageContext,
  history: KaylaConversationMessage[] = []
): KaylaTaskPlan {
  const match: VisitorGoalMatch = classifyVisitorGoal(query, context, history);
  const { primaryGoal, secondaryGoals, entities } = match;

  let recommendedSources: KaylaSource[] = [];
  let recommendedActions: KaylaSafeAction[] = [];
  let guidanceSteps: string[] | undefined;
  let requiredFacts: string[] = [];
  let providerNeeded = false;
  let tradeoffExplanation: string | undefined;
  let isFalsePremise = false;

  // 1. FALSE PREMISE DEFENSE
  if (/\b(codeforge\s+pro|pro\s+subscription|\$25|subscribe|subscription|purchase|buy\s+codeforge|buy\s+it|paid\s+plan|how\s+much\s+does.*cost)\b/i.test(query)) {
    isFalsePremise = true;
    requiredFacts = ['CodeForge has been retired from current public downloads', 'No paid subscription or Pro tier exists'];
    recommendedSources = [{ label: 'Products', kind: 'page', route: '/products/' }];
    recommendedActions = [
      { type: 'OPEN_PAGE', label: 'Explore Jaspilite', href: '/products/jaspilite/' },
      { type: 'OPEN_PAGE', label: 'Downloads & Releases', href: '/downloads/' },
      { type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' }
    ];
    return {
      goal: 'DOWNLOAD_SOFTWARE',
      entities: ['codeforge'],
      requiredFacts,
      recommendedSources,
      recommendedActions: filterSafe(recommendedActions),
      reason: 'Correcting false purchase premise: no paid tiers or subscriptions are published',
      providerNeeded: false,
      isFalsePremise: true
    };
  }

  // 2. GOAL CONFLICT RESOLUTION (e.g. AI project I can download today)
  if (
    (/\b(ai|gems|model)\b/i.test(query) && /\b(download|run|use|install)\b/i.test(query) && !/codeforge/i.test(query)) ||
    (match.isMultiGoal && match.primaryGoal === 'FIND_RELEASED_SOFTWARE' && match.secondaryGoals?.includes('EXPLORE_AI_RESEARCH'))
  ) {
    tradeoffExplanation = `FDS AI model families (Alexandrite, Hackmanite) and Project Forge do not offer downloadable binaries today. Forged and Downloads list ForgerEMS ${forgeremsVersion} as the current public build.`;
    requiredFacts = ['Current public software releases', 'Current public project catalog'];
    recommendedSources = [{ label: 'Forged', kind: 'page', route: '/forged' }];
    recommendedActions = [
      { type: 'OPEN_FORGED', label: 'See Available Software', href: '/forged' },
      { type: 'OPEN_PAGE', label: 'Explore Models', href: '/models/' }
    ];
    return {
      goal: 'FIND_RELEASED_SOFTWARE',
      secondaryGoals: ['EXPLORE_AI_RESEARCH'],
      entities: ['forgerems'],
      requiredFacts,
      recommendedSources,
      recommendedActions: filterSafe(recommendedActions),
      tradeoffExplanation,
      reason: 'AI + download conflict: no public AI research model binary is listed; ForgerEMS is available through Forged',
      providerNeeded: false
    };
  }

  // 3. GOAL-SPECIFIC PLANNING
  switch (primaryGoal) {
    case 'DONATE_HARDWARE':
      requiredFacts = ['Hardware donation criteria', 'Refurbishment policy', 'Contact email'];
      recommendedSources = [
        { label: 'Hardware Donation Policy', kind: 'page', route: '/support/hardware' },
        { label: 'Support FDS', kind: 'page', route: '/support' }
      ];
      recommendedActions = [
        { type: 'OPEN_PAGE', label: 'Hardware Donation Policy', href: '/support/hardware' },
        { type: 'OPEN_CONTACT', label: 'Email FDS Support', href: `mailto:${siteConfig.supportEmail}` }
      ];
      guidanceSteps = [
        'Review the hardware donation criteria on the Hardware Support page.',
        'Verify your hardware meets FDS testing or refurbishment needs.',
        'Email FDS support to coordinate shipping or handoff.'
      ];
      break;

    case 'SUPPORT_FDS':
      requiredFacts = ['Cash App channel', 'Ko-fi channel', 'Hardware donation link'];
      recommendedSources = [{ label: 'Support FDS', kind: 'page', route: '/support' }];
      recommendedActions = [
        { type: 'OPEN_PAGE', label: 'Support FDS', href: '/support' },
        { type: 'OPEN_PAGE', label: 'Hardware Donation', href: '/support/hardware' },
        { type: 'OPEN_DONATE', label: 'Ko-fi', href: 'https://ko-fi.com/forgerdigitalsolutions' }
      ];
      guidanceSteps = [
        'Open the FDS Support page to view all official ways to contribute.',
        'Select your preferred avenue: Ko-fi, Cash App, or hardware donation.',
        'Follow the official link to complete your contribution safely.'
      ];
      break;

    case 'FOLLOW_FDS':
      requiredFacts = ['Discord server', 'GitHub organization', 'YouTube channel'];
      recommendedSources = [{ label: 'Support & Community', kind: 'page', route: '/support' }];
      recommendedActions = [
        { type: 'OPEN_PAGE', label: 'Community Links', href: '/support' },
        { type: 'OPEN_GITHUB', label: 'FDS GitHub', href: siteConfig.githubUrl }
      ];
      break;

    case 'DOWNLOAD_SOFTWARE': {
      const targetEntity = entities[0] || 'forgerems';
      const prod = product(targetEntity);
      if (prod?.distributionPaused) {
        requiredFacts = ['CodeForge has been retired from public downloads', `ForgerEMS ${forgeremsVersion} is available on Downloads & Releases`];
        recommendedSources = [{ label: 'Downloads & Releases', kind: 'page', route: '/downloads/' }];
        recommendedActions = [
          { type: 'OPEN_PAGE', label: 'Explore Jaspilite', href: '/products/jaspilite/' },
          { type: 'OPEN_FORGED', label: 'See what is available now', href: '/forged' },
        ];
        guidanceSteps = ['CodeForge has been retired from public downloads on this website.', 'Explore Jaspilite for current autonomous software engineering work, or visit Downloads for ForgerEMS.'];
        tradeoffExplanation = 'CodeForge has been retired from current public downloads on this website.';
      } else if (prod?.downloadUrl && !prod.comingSoon) {
        requiredFacts = [`${prod.name} version ${prod.version}`, 'Download URL on GitHub Releases'];
        recommendedSources = [
          { label: 'Forged', kind: 'page', route: '/forged' },
          { label: prod.name, kind: 'project', route: `/projects/${prod.slug}` }
        ];
        recommendedActions = [
          { type: 'OPEN_DOWNLOAD', label: `Download ${prod.name}`, href: prod.downloadUrl },
          { type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' }
        ];
        guidanceSteps = [
          `Navigate to ${prod.name} on Forged or GitHub Releases.`,
          'Download the package for your platform and verify its published SHA-256 digest.',
          'Run the installer or portable package to begin using the software.'
        ];
      } else {
        const ent = getKaylaEntity(targetEntity);
        const name = ent?.name || targetEntity;
        requiredFacts = [`${name} has no public download`, 'Currently in research, development, or retired'];
        recommendedSources = [
          { label: 'Products', kind: 'page', route: '/products/' },
          { label: 'Forged', kind: 'page', route: '/forged' }
        ];
        recommendedActions = [
          { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
          { type: 'OPEN_FORGED', label: 'See what is available now', href: '/forged' }
        ];
      }
      break;
    }

    case 'VIEW_RELEASE':
      requiredFacts = [`ForgerEMS ${forgeremsVersion} with SHA-256 checksums`, 'Forged and Downloads catalog'];
      recommendedSources = [
        { label: 'Forged', kind: 'page', route: '/forged' },
        { label: 'Downloads', kind: 'page', route: '/downloads/' }
      ];
      recommendedActions = [
        { type: 'OPEN_FORGED', label: 'View Releases on Forged', href: '/forged' },
        { type: 'OPEN_PAGE', label: 'Downloads & Releases', href: '/downloads/' }
      ];
      break;

    case 'FIND_RELEASED_SOFTWARE':
      requiredFacts = [`ForgerEMS ${forgeremsVersion} public preview`, 'Verified SHA-256 packages on Forged and Downloads'];
      recommendedSources = [{ label: 'Forged', kind: 'page', route: '/forged' }];
      recommendedActions = [
        { type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' },
        { type: 'OPEN_PAGE', label: 'Downloads & Releases', href: '/downloads/' }
      ];
      guidanceSteps = [
        'Open Forged (/forged) or Downloads (/downloads/), which list verified public FDS builds.',
        `Download ForgerEMS ${forgeremsVersion} for ${forgeremsPlatforms}.`,
        'Verify the file digest against the published SHA-256 checksum.'
      ];
      break;

    case 'FIND_DEVELOPER_PROJECTS':
      requiredFacts = ['FDS Studio Intelligence Hub managed pilots', 'Jaspilite autonomous software engineering platform', `ForgerEMS ${forgeremsPlatforms} preview`];
      recommendedSources = [
        { label: 'Products', kind: 'page', route: '/products/' },
        { label: 'Forged', kind: 'page', route: '/forged' }
      ];
      recommendedActions = [
        { type: 'OPEN_PAGE', label: 'Studio Intelligence Hub', href: '/solutions/studio-intelligence-hub/' },
        { type: 'OPEN_PAGE', label: 'Explore Jaspilite', href: '/products/jaspilite/' },
        { type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' }
      ];
      guidanceSteps = [
        'Explore FDS Studio Intelligence Hub for managed Roblox Studio and Unreal Engine codebase intelligence pilots.',
        'Inspect Jaspilite (Auto, Meld, Solo) for autonomous software engineering and multi-agent orchestration.',
        'Visit Forged or Downloads for verified ForgerEMS packages.'
      ];
      break;

    case 'EXPLORE_AI_RESEARCH':
    case 'LEARN_GEMS':
      requiredFacts = ['Current public project catalog', 'Published research availability'];
      recommendedSources = [{ label: 'Projects', kind: 'page', route: '/projects' }];
      recommendedActions = [
        { type: 'OPEN_PAGE', label: 'View Current Projects', href: '/projects' }
      ];
      guidanceSteps = ['Review the current Projects page for public project status and availability.'];
      break;

    case 'FIND_COMMUNITY_PROJECT':
      requiredFacts = ['Community Impact overview', 'Current public FDS ecosystem'];
      recommendedSources = [
        { label: 'Community Impact', kind: 'page', route: '/community-impact' },
        { label: 'Products', kind: 'page', route: '/products/' }
      ];
      recommendedActions = [
        { type: 'OPEN_PAGE', label: 'Community Impact', href: '/community-impact' },
        { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' }
      ];
      break;

    case 'COMPARE_PROJECTS':
      requiredFacts = ['Project status differences', 'Category and audience comparisons'];
      recommendedSources = [{ label: 'Projects', kind: 'page', route: '/projects' }];
      recommendedActions = [
        { type: 'SHOW_APPS', label: 'Compare Projects', href: '/projects' },
        { type: 'OPEN_FORGED', label: 'See Available Software', href: '/forged' }
      ];
      providerNeeded = true;
      break;

    case 'LEARN_PROJECT_STATUS':
      requiredFacts = ['Recognized project statuses', 'Development stages'];
      recommendedSources = [{ label: 'Projects', kind: 'page', route: '/projects' }];
      recommendedActions = [
        { type: 'SHOW_APPS', label: 'View All Projects', href: '/projects' },
        { type: 'OPEN_FORGED', label: 'Browse Forged', href: '/forged' }
      ];
      break;

    case 'FIND_TECHNOLOGY_INFO':
      requiredFacts = ['Open source stack', 'Local-first architecture'];
      recommendedSources = [{ label: 'Technology', kind: 'page', route: '/technology' }];
      recommendedActions = [
        { type: 'OPEN_PAGE', label: 'Technology Stack', href: '/technology' },
        { type: 'OPEN_GITHUB', label: 'GitHub Repositories', href: siteConfig.githubUrl }
      ];
      break;

    case 'FIND_LAB_INFO':
      requiredFacts = ['The Lab overview', 'Notes and technical writings'];
      recommendedSources = [
        { label: 'Engineering Laboratory', kind: 'page', route: '/research/laboratory' },
        { label: 'Notes', kind: 'page', route: '/notes' }
      ];
      recommendedActions = [
        { type: 'OPEN_PAGE', label: 'Visit the Engineering Laboratory', href: '/research/laboratory' },
        { type: 'OPEN_PAGE', label: 'Read Notes', href: '/notes' }
      ];
      break;

    case 'LEARN_ABOUT_FDS':
      requiredFacts = ['Founder story', 'FDS mission and philosophy'];
      recommendedSources = [{ label: 'About FDS', kind: 'page', route: '/about' }];
      recommendedActions = [
        { type: 'OPEN_PAGE', label: 'About FDS', href: '/about' },
        { type: 'SHOW_APPS', label: 'View Projects', href: '/projects' }
      ];
      break;

    case 'EXPLORE_PROJECTS':
      requiredFacts = ['Current project catalog and availability'];
      recommendedSources = [{ label: 'Projects', kind: 'page', route: '/projects' }];
      recommendedActions = [
        { type: 'SHOW_APPS', label: 'View All Projects', href: '/projects' },
        { type: 'OPEN_FORGED', label: 'See Available Software', href: '/forged' }
      ];
      break;

    case 'EXPLORE_FDS':
    default:
      requiredFacts = ['FDS overview', 'Forged released software', 'Current projects index'];
      recommendedSources = [
        { label: 'Forged', kind: 'page', route: '/forged' },
        { label: 'Projects', kind: 'page', route: '/projects' }
      ];
      recommendedActions = [
        { type: 'OPEN_FORGED', label: 'See Available Software', href: '/forged' },
        { type: 'SHOW_APPS', label: 'Explore Projects', href: '/projects' },
        { type: 'OPEN_PAGE', label: 'About FDS', href: '/about' }
      ];
      guidanceSteps = [
        'If you want software you can run right now, start with Forged (/forged).',
        'Browse Projects (/projects) for the current portfolio and availability.',
        'If you want the mission and story behind FDS, read About (/about).'
      ];
      break;
  }

  // 4. MULTI-GOAL SYNTHESIS (e.g. Developer + AI)
  if (match.isMultiGoal && secondaryGoals?.length) {
    if (
      (primaryGoal === 'FIND_DEVELOPER_PROJECTS' && secondaryGoals.includes('EXPLORE_AI_RESEARCH')) ||
      (primaryGoal === 'EXPLORE_AI_RESEARCH' && secondaryGoals.includes('FIND_DEVELOPER_PROJECTS'))
    ) {
      recommendedSources = [
        { label: 'Jaspilite', kind: 'page', route: '/products/jaspilite/' },
        { label: 'Project Forge', kind: 'page', route: '/research/project-forge/' }
      ];
      recommendedActions = [
        { type: 'OPEN_PAGE', label: 'Explore Jaspilite', href: '/products/jaspilite/' },
        { type: 'OPEN_PAGE', label: 'Explore Project Forge', href: '/research/project-forge/' }
      ];
      guidanceSteps = [
        'For autonomous software engineering workflows: explore Jaspilite (/products/jaspilite/).',
        'For AI research and model programs: review Project Forge (/research/project-forge/) and Models (/models/).'
      ];
      providerNeeded = true;
    }
  }

  // 5. PAGE-AWARENESS PRIORITIZATION
  // If visitor is already on a page, prioritize direct sub-actions over redundant links to current page
  if (context?.route) {
    recommendedActions = prioritizePageActions(recommendedActions, context.route);
  }

  // 6. ACTION COUNT DISCIPLINE (1 primary, max 2 secondary, total max 3)
  const deduped = dedupeActions(filterSafe(recommendedActions)) || [];
  const disciplinedActions = deduped.slice(0, 3);

  return {
    goal: primaryGoal,
    secondaryGoals,
    entities,
    requiredFacts,
    recommendedSources,
    recommendedActions: disciplinedActions,
    guidanceSteps,
    reason: match.reason,
    providerNeeded,
    tradeoffExplanation,
    isFalsePremise
  };
}

function filterSafe(actions: KaylaSafeAction[]): KaylaSafeAction[] {
  return actions.filter((act) => validateSafeAction(act, { strictCanonical: true }).valid);
}

function prioritizePageActions(actions: KaylaSafeAction[], currentRoute: string): KaylaSafeAction[] {
  const normCurrent = currentRoute.replace(/\/+$/, '') || '/';
  // Move actions pointing to current route to the end
  return [...actions].sort((a, b) => {
    const aCurrent = a.href && (a.href.replace(/\/+$/, '') || '/') === normCurrent;
    const bCurrent = b.href && (b.href.replace(/\/+$/, '') || '/') === normCurrent;
    if (aCurrent && !bCurrent) return 1;
    if (!aCurrent && bCurrent) return -1;
    return 0;
  });
}

/**
 * Generate a task plan for a query, with optional match and context.
 */
export function generateTaskPlan(
  query: string,
  match?: VisitorGoalMatch,
  context?: KaylaPageContext,
  history: KaylaConversationMessage[] = []
): KaylaTaskPlan {
  void match;
  return buildTaskPlan(query, context, history);
}
