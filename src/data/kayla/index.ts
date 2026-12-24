import { forgeremsVersion } from '../forgerems-release';
import type { KaylaKnowledgeResult, KaylaSafeAction, KaylaPageContext, KaylaConversationMessage } from './types';
import { forgerems, getForgerEMSDownload } from './apps/forgerems';
import { founder } from './company/founder';
import { fds } from './company/fds';
import { apps } from './apps';
import { roadmap } from './roadmap';
import { downloads } from './downloads';
import { forged } from './ecosystem/forged';
import { releases } from './releases';
import { githubRepos } from './github';
import { officialSites } from './sites';
import { productRelationships } from './relationships';
import { retrieveKnowledge, toKnowledgeResult, resolveEntity } from './retrieval';
import { canonicalAnswer } from './answers';

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function knownAnswer(query: string, _context?: KaylaPageContext): { text: string; title?: string; actions?: KaylaSafeAction[]; sources: string[] } | undefined {
  const q = normalize(query);

  if (q === 'what is fds' || q.includes('what is forger digital solutions') || q === 'forger digital solutions') {
    return {
      text: `${fds.name} (FDS) is an ${fds.mission.charAt(0).toLowerCase()}${fds.mission.slice(1)} ${fds.vision.current}`,
      actions: [
        { type: 'OPEN_PAGE', label: 'Studio Intelligence Hub', href: '/solutions/studio-intelligence-hub/' },
        { type: 'OPEN_PAGE', label: 'Company & Mission', href: '/company/' }
      ],
      sources: ['fds-company', 'fds-mission']
    };
  }

  if (q.includes('what is forgerems') || q === 'forgerems') {
    return {
      text: 'ForgerEMS is ' + forgerems.description.replace(/^Forger Engineering Maintenance Suite\s*/i, 'the Forger Engineering Maintenance Suite ').replace(/^ForgerEMS\s*/i, '') + ' It is currently in public preview and available for free on Windows.',
      actions: [
        { type: 'OPEN_DOWNLOAD', label: 'Download ForgerEMS', href: forgerems.download! },
        { type: 'OPEN_GITHUB', label: 'View on GitHub', href: 'https://github.com/forger-digital-solutions/ForgerEMS' }
      ],
      sources: ['forgerems-product']
    };
  }

  if ((q.includes('kayla copilot') && q.includes('publisher')) || q.includes('difference between kayla')) {
    return {
      text: 'Kayla is the embedded read-only AI assistant on the Forger Digital Solutions website. Kayla AI Publisher has been retired as a separate standalone public product from the FDS lineup; for current creative-production AI research, explore Cinnabar (/models/cinnabar/).',
      actions: [{ type: 'OPEN_PAGE', label: 'Explore Cinnabar', href: '/models/cinnabar/' }],
      sources: ['fds-company', 'registry-cinnabar']
    };
  }

  if (q.includes('what is codeforge') || q === 'codeforge') {
    return {
      text: `CodeForge has been retired from Forger Digital Solutions’ current public product lineup and is no longer offered for download on this website. For current autonomous software engineering work, explore Jaspilite (/products/jaspilite/). For verified downloadable FDS software today, see ForgerEMS ${forgeremsVersion} on Downloads & Releases (/downloads/).`,
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Jaspilite', href: '/products/jaspilite/' },
        { type: 'OPEN_FORGED', label: 'See Available Software', href: '/forged' }
      ],
      sources: ['fds-ecosystem', 'registry-jaspilite']
    };
  }

  if (q.includes('where can i download forgerems') || q.includes('download forgerems')) {
    const dl = getForgerEMSDownload();
    return {
      text: `ForgerEMS is in ${dl.version}. Canonical ${dl.platform} packages and version history are on GitHub Releases: ${dl.href}`,
      actions: [{ type: 'OPEN_DOWNLOAD', label: 'Download ForgerEMS', href: dl.href }],
      sources: ['forgerems-download']
    };
  }

  if (q.includes('how do i install forgerems') || q.includes('install forgerems')) {
    return {
      text: 'ForgerEMS offers portable and installer paths through GitHub Releases. Follow the release instructions, verify the published checksums, and review the preview notices before running it on Windows.',
      actions: [{ type: 'OPEN_GITHUB', label: 'View Docs on GitHub', href: 'https://github.com/forger-digital-solutions/ForgerEMS' }],
      sources: ['forgerems-download']
    };
  }

  if (q.includes('what platform is forgerems') || q.includes('forgerems platform')) {
    return {
      text: `ForgerEMS is built for Windows.`,
      actions: [{ type: 'OPEN_DOWNLOAD', label: 'Download ForgerEMS', href: forgerems.download! }],
      sources: ['forgerems-product']
    };
  }

  if (q.includes('where can i learn more about forgerems') || q.includes('learn more about forgerems')) {
    return {
      text: 'You can learn more about ForgerEMS on its GitHub repository, which includes documentation and usage details.',
      actions: [{ type: 'OPEN_GITHUB', label: 'View on GitHub', href: 'https://github.com/forger-digital-solutions/ForgerEMS' }],
      sources: ['forgerems-product']
    };
  }

  if (q.includes('show me all apps') || q.includes('list all apps') || q.includes('what apps') || q.includes('all apps')) {
    return {
      text: `FDS’s current public ecosystem covers:\n\n${fds.productEcosystem.map(item => `• ${item}`).join('\n')}\n\nForged and Downloads currently feature ForgerEMS ${forgeremsVersion} as the verified public build for Windows.`,
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
        { type: 'SHOW_APPS', label: 'View All Projects' }
      ],
      sources: ['fds-ecosystem', 'forged-page']
    };
  }

  if (q.includes('who founded fds') || q.includes('who is the founder') || q.includes('who created fds')) {
    return {
      text: `${founder.name} is the Founder & Developer of Forger Digital Solutions, based in New Jersey, United States. ${founder.publicBio}`,
      actions: [{ type: 'OPEN_PAGE', label: 'About FDS', href: '/about' }],
      sources: ['founder-bio']
    };
  }

  if (q.includes('why was fds created') || q.includes('why does fds exist') || q.includes('fds motivation')) {
    return {
      text: founder.motivation,
      actions: [{ type: 'OPEN_PAGE', label: 'About FDS', href: '/about' }],
      sources: ['founder-vision']
    };
  }

  if (q.includes('what is fds trying to build') || q.includes('what is fds building') || q.includes('what does fds build')) {
    return {
      text: fds.mission + ' ' + fds.vision.current,
      actions: [{ type: 'OPEN_PAGE', label: 'Explore Projects', href: '/projects' }],
      sources: ['fds-mission', 'fds-vision']
    };
  }

  if (q.includes('what is on the roadmap') || q.includes('roadmap') || q.includes('what is ahead')) {
    return {
      text: `Here is the current direction across the consolidated FDS ecosystem:\n\n${fds.productEcosystem.map(item => `• ${item}`).join('\n')}`,
      actions: [{ type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' }],
      sources: ['fds-ecosystem']
    };
  }

  // Hardware-donation intent, not bare hardware vocabulary: "diagnose my
  // computer" or "what is a GPU" is not a donation question.
  const hasDonateIntent = /\b(donat\w*|give|giving|contribut\w*|ship|send|spare|old|used)\b/.test(q) || q.includes('hardware donation');
  if (hasDonateIntent && /\b(hardware|laptops?|computers?|gpus?|servers?|equipment|workstations?|tech)\b/.test(q)) {
    return {
      text: `Yes! FDS accepts donations of laptops, workstations, GPUs, servers, storage, and other usable computing equipment. Logistics are coordinated privately after initial contact. Email ${fds.supportEmail} with details about what you have available.`,
      actions: [{ type: 'OPEN_CONTACT', label: 'Donate Hardware', href: `mailto:${fds.supportEmail}` }],
      sources: ['hardware-donations']
    };
  }

  if (q.includes('how can i support fds') || q.includes('support fds') || q.includes('donate')) {
    return {
      text: `You can support FDS development through Cash App (${fds.cashAppHandle}) or Ko-fi. You can also donate hardware by emailing ${fds.supportEmail}. Community-impact funding is not yet active.`,
      actions: [
        { type: 'OPEN_DONATE', label: 'Support FDS', href: '/support' },
        { type: 'OPEN_CONTACT', label: 'Donate Hardware', href: `mailto:${fds.supportEmail}` }
      ],
      sources: ['fds-support', 'hardware-donations']
    };
  }

  if ((q.includes('which') && q.includes('app')) || q.includes('which project') || q.includes('recommend')) {
    return recommendApp(query);
  }

  if (q.includes('explain all of fds') || q.includes('explain fds ecosystem') || q.includes('how do all the apps fit together')) {
    return synthesizeEcosystem();
  }

  if (q.includes('what is the difference between') || q.includes('compare') || q.includes('how is .* different')) {
    return compareApps(query);
  }

  if (q.includes('how do the apps fit together') || q.includes('ecosystem')) {
    return {
      text: `FDS builds a consolidated AI research, software engineering, and original studio ecosystem:\n\n` +
        fds.productEcosystem.map(item => `• ${item}`).join('\n') +
        `\n\nForged and Downloads host verified software you can download and run today — currently ForgerEMS ${forgeremsVersion} for Windows.`,
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
        { type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' }
      ],
      sources: ['fds-ecosystem', 'fds-forged']
    };
  }

  if (q.includes('what is forged') || q.includes('forged store') || q.includes('forged app')) {
    return {
      text: fds.forged,
      actions: [{ type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' }],
      sources: ['forged-page']
    };
  }

  if (q.includes('what version is this') || q.includes('current version') || q.includes('latest version') || q.includes('what version')) {
    const release = releases.find(r => r.appId === 'forgerems');
    if (release) {
      const download = release.downloads?.[0];
      return {
        text: `ForgerEMS is currently at ${release.version} (${release.status}).`,
        actions: download
          ? [{ type: 'OPEN_DOWNLOAD', label: 'Download ForgerEMS', href: download }]
          : [{ type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' }],
        sources: [`release-${release.appId}`]
      };
    }
  }

  return undefined;
}

function recommendApp(query: string): { text: string; title?: string; actions?: KaylaSafeAction[]; sources: string[] } {
  const q = normalize(query);

  if (q.includes('game') || q.includes('unreal') || q.includes('unity') || q.includes('roblox')) {
    return {
      text: 'For game studios, FDS leads with the FDS Studio Intelligence Hub (managed four-week engineering intelligence pilot for Roblox Studio and Unreal Engine teams), alongside Hackmanite (specialized game-development AI model family), ForgeUrWorld Roblox Plugin (Roblox Studio worldbuilding), and Original Productions State Lines and Devils Country.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Studio Intelligence Hub', href: '/solutions/studio-intelligence-hub/' },
        { type: 'OPEN_PAGE', label: 'Explore Hackmanite', href: '/models/hackmanite/' }
      ],
      sources: ['fds-solutions', 'registry-hackmanite']
    };
  }

  if (q.includes('anime') || q.includes('manga') || q.includes('writing') || q.includes('editing') || q.includes('story') || q.includes('creative')) {
    return {
      text: 'For anime, manga, and visual storytelling AI research, explore Cinnabar (/models/cinnabar/), or Forge BattleVerse Creator Studio (/products/battleverse/) for structured character-combat simulation and creative production.',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Cinnabar', href: '/models/cinnabar/' },
        { type: 'OPEN_PAGE', label: 'Explore BattleVerse', href: '/products/battleverse/' }
      ],
      sources: ['registry-cinnabar', 'registry-battleverse']
    };
  }

  if (q.includes('research') || q.includes('training') || q.includes('evaluation') || q.includes('ai model') || q.includes('adaptive compute')) {
    return {
      text: 'Explore Project Forge (/research/project-forge/) for FDS research methodology, evaluation governance, and structured knowledge graphs, alongside our model families Alexandrite, Hackmanite, and Cinnabar on Models (/models/).',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Project Forge', href: '/research/project-forge/' },
        { type: 'OPEN_PAGE', label: 'Explore Models', href: '/models/' }
      ],
      sources: ['registry-project-forge', 'registry-alexandrite']
    };
  }

  if (q.includes('local food') || q.includes('farm stand') || q.includes('grower') || q.includes('market') || q.includes('civic')) {
    return {
      text: 'FarmStand Finder and We The People Library have been retired from Forger Digital Solutions’ current public product lineup. You can review our current ecosystem on Products (/products/) or visit Community Impact (/community-impact).',
      actions: [
        { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
        { type: 'OPEN_PAGE', label: 'Community Impact', href: '/community-impact' }
      ],
      sources: ['fds-ecosystem', 'community-impact']
    };
  }

  if (q.includes('toolkit') || q.includes('utility') || q.includes('bootable') || q.includes('download') || q.includes('windows')) {
    const dl = getForgerEMSDownload();
    return {
      text: `For Windows technician work, ForgerEMS covers system information, drive validation, USB intelligence, toolkit creation, driver guidance, and local-first assistance. Releases: ${dl.href}`,
      actions: [{ type: 'OPEN_DOWNLOAD', label: 'Download ForgerEMS', href: dl.href }],
      sources: ['forgerems-product']
    };
  }

  return {
    text: `It depends on the job. For software you can download today, ForgerEMS (${forgeremsVersion}) handles Windows technician diagnostics and maintenance. For other active FDS tracks, explore FDS Studio Intelligence Hub, Jaspilite, Forge BattleVerse, ForgeUrWorld Roblox Plugin, Hackmanite, Alexandrite, Cinnabar, Project Forge, and State Lines on Products (/products/) and Projects (/projects).`,
    actions: [
      { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
      { type: 'OPEN_PAGE', label: 'View Projects', href: '/projects' }
    ],
    sources: ['fds-ecosystem']
  };
}

function compareApps(query: string): { text: string; title?: string; actions?: KaylaSafeAction[]; sources: string[] } {
  const q = normalize(query);

  if (q.includes('forgerems') && q.includes('forged')) {
    return {
      text: `ForgerEMS is a specific product available through Forged:\n\n` +
        `• ForgerEMS is a Windows technician workbench for diagnostics, USB systems, drive validation, driver guidance, and maintenance.\n` +
        `• Forged is the public shelf for verified FDS software that can be downloaded and run today — currently featuring ForgerEMS ${forgeremsVersion}.`,
      sources: ['forgerems-product', 'forged-page']
    };
  }

  return {
    text: 'FDS’s current public ecosystem covers distinct layers: FDS Studio Intelligence Hub (managed pilots for game studios), ForgerEMS (downloadable Windows technician workbench), Jaspilite (autonomous software engineering), Forge BattleVerse (combat simulation & creative studio), ForgeUrWorld Roblox Plugin (Roblox Studio worldbuilding), Alexandrite / Hackmanite / Cinnabar (AI model families), Project Forge (research infrastructure), and State Lines / Devils Country (original studio productions).',
    sources: ['fds-ecosystem']
  };
}

function synthesizeEcosystem(): { text: string; title?: string; actions?: KaylaSafeAction[]; sources: string[] } {
  return {
    text: `Forger Digital Solutions (FDS) is an independent AI research lab, specialized model developer, autonomous software engineering company, and original entertainment studio.\n\n` +
      `Current public ecosystem:\n` +
      fds.productEcosystem.map(item => `• ${item}`).join('\n') +
      `\n\nForged and Downloads host verified FDS software ready to run today — currently ForgerEMS ${forgeremsVersion} for Windows with published SHA-256 checksums.`,
    actions: [
      { type: 'OPEN_PAGE', label: 'Explore Products', href: '/products/' },
      { type: 'OPEN_FORGED', label: 'Visit Forged', href: '/forged' }
    ],
    sources: ['fds-company', 'fds-vision', 'fds-forged', 'fds-ecosystem']
  };
}

const RETIRED_PUBLIC_ENTITY_IDS = new Set([
  'codeforge',
  'forge-control',
  'dead-trails-west',
  'kayla-ai-publisher',
  'we-the-people',
  'farmstand-finder',
]);

export class LocalKaylaProvider {
  /**
   * Answer routing, strongest authority first:
   *   1. canonical facts derived from site data (entity + intent)
   *   2. remaining hand-written explanations
   *   3. retrieved FDS documents
   *   4. an honest "not documented" rather than a confident irrelevant answer
   */
  async search(query: string, context?: KaylaPageContext, history: KaylaConversationMessage[] = []): Promise<KaylaKnowledgeResult[]> {
    const canonical = canonicalAnswer(query, context, history);
    if (canonical) {
      return [{
        type: 'general',
        title: canonical.title || 'Answer',
        snippet: canonical.text,
        action: canonical.actions?.[0],
        actions: canonical.actions,
        score: 100,
        id: canonical.sources[0],
        sourceType: 'canonical',
        intent: canonical.intent,
        settled: canonical.settled
      }];
    }

    const known = knownAnswer(query, context);
    if (known) {
      const result: KaylaKnowledgeResult = {
        type: 'general',
        title: known.title || 'Answer',
        snippet: known.text,
        action: known.actions?.[0],
        actions: known.actions,
        score: 95,
        sourceType: 'known-answer'
      };
      return [result];
    }

    const entityId = resolveEntity(query);
    if (entityId && !RETIRED_PUBLIC_ENTITY_IDS.has(entityId)) {
      const app = apps.find(a => a.id === entityId);
      if (app) {
        const action: KaylaSafeAction = app.url
          ? { type: 'OPEN_APP', label: `Open ${app.name}`, href: app.url }
          : { type: 'OPEN_PAGE', label: `View ${app.name}`, href: '/projects' };
        return [{
          type: 'app',
          title: app.name,
          snippet: `${app.name}: ${app.tagline || app.description}`,
          action,
          score: 90,
          id: `app-${app.id}`,
          route: app.url,
          sourceType: 'entity-match'
        }];
      }
    }

    const retrieved = retrieveKnowledge(query, context, 5);

    if (retrieved.length === 0) {
      return [{
        type: 'general',
        title: 'No results',
        snippet: "I don't have that documented in the current public FDS knowledge base. I can help with FDS projects, their real status, what is downloadable today, releases, navigation, and support routes.",
        score: 0,
        sourceType: 'none'
      }];
    }

    return retrieved.map(toKnowledgeResult);
  }
}

export const kaylaKnowledge = {
  company: fds,
  founder,
  apps,
  roadmap,
  downloads,
  forged,
  releases,
  github: githubRepos,
  sites: officialSites,
  relationships: productRelationships,
  support: { email: fds.supportEmail, cashApp: fds.cashAppHandle, cashAppUrl: fds.cashAppUrl, kofiUrl: fds.kofiUrl, githubUrl: fds.githubUrl, youtubeUrl: fds.youtubeUrl, discordUrl: fds.discordUrl, linkedinUrl: fds.linkedinUrl, tiktokUrl: fds.tiktokUrl },
  faqs: [],
  forgerems
};
