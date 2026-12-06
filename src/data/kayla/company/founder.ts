import type { KaylaFounder } from '../types';
import { siteConfig } from '../../../config/site';

export const founder: KaylaFounder = {
  name: siteConfig.author,
  role: 'Founder & Developer',
  publicBio:
    siteConfig.author +
    ' founded Forger Digital Solutions as an independent AI engineering, specialized model, developer software, and original entertainment company. The work spans the FDS Studio Intelligence Hub pilot for game studios, specialized model families (Alexandrite, Hackmanite, Cinnabar), Project Forge research, ForgerEMS, Jaspilite, Forge BattleVerse, ForgeUrWorld Roblox Plugin, and original studio productions (State Lines and Devils Country).',
  foundingStory:
    'Forger Digital Solutions was founded by ' +
    siteConfig.author +
    ' to build serious engineering tools, specialized intelligence systems, and original creative worlds under disciplined verification rather than hype. The name reflects hands-on engineering: shaping tools and worlds through direct implementation, experimentation, and real use.',
  motivation:
    'The work starts with concrete engineering problems: connecting scattered game-studio source code and documentation safely, evaluating whether a specialized model improved, verifying Windows technician toolkits with SHA-256 checksums, coordinating autonomous software workflows, and building original worlds with clear separation between research and shipping software.',
  technicalInterests: [
    'Game-studio engineering intelligence and read-only retrieval',
    'Specialized AI model families and evaluation governance',
    'Adaptive compute and hardware-aware execution',
    'Autonomous multi-agent software engineering workflows',
    'Game development tooling for Roblox Studio and Unreal Engine',
    'Creative-production storytelling systems and fictional simulation',
    'Windows technician diagnostics and verified local software distribution',
    'Evidence-driven development and governed experimentation'
  ],
  fdsVision:
    'Building an independent AI research and software company — "Build the tools. Build the worlds." — where managed studio intelligence, specialized models, developer applications, technician software, and original productions reinforce one another while keeping each product distinct and truthfully scoped.',
  developmentPhilosophy:
    'Define what success would look like before a run, test against that signal, keep the result inspectable, and change direction when the result does not support the hypothesis. The full engineering method is documented in the Engineering Laboratory (/research/laboratory/).',
  publicProjects: [
    'FDS Studio Intelligence Hub',
    'ForgerEMS',
    'Jaspilite',
    'Forge BattleVerse',
    'ForgeUrWorld Roblox Plugin',
    'Hackmanite',
    'Alexandrite',
    'Cinnabar',
    'Project Forge',
    'State Lines',
    'Devils Country'
  ],
  publicLinks: [
    { label: 'LinkedIn', href: siteConfig.linkedinUrl },
    { label: 'GitHub', href: siteConfig.githubUrl },
    { label: 'YouTube', href: siteConfig.youtubeUrl },
    { label: 'Discord', href: siteConfig.discordUrl }
  ].filter(link => Boolean(link.href))
};
