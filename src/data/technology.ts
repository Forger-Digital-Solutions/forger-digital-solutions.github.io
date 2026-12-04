/**
 * FDS technology map.
 *
 * Tiers are deliberate and must reflect reality:
 * - core:      actively foundational technologies (used across current systems)
 * - active:    infrastructure and platforms currently in use
 * - research:  experimental technology being evaluated or built, not yet load-bearing
 * - historical: previously used or evaluated; not presented as current infrastructure
 */

export type TechnologyTier = 'core' | 'active' | 'research' | 'historical';

export interface TechnologyGroup {
  tier: TechnologyTier;
  name: string;
  description: string;
  items: string[];
}

export interface ProjectTechnology {
  system: string;
  href?: string;
  areas: string;
  purpose: string;
}

export const tierLabels: Record<TechnologyTier, string> = {
  core: 'Core',
  active: 'Active Infrastructure',
  research: 'Research',
  historical: 'Evaluated / Historical',
};

export const projectTechnologies: ProjectTechnology[] = [
  { system: 'FDS Studio Intelligence Hub', href: '/solutions/studio-intelligence-hub/', areas: 'Project Forge retrieval, MCP-compatible tool integration, Roblox Luau & Unreal C++ indexing', purpose: 'Managed four-week engineering intelligence pilot for game studios—read-only by design, with customer-owned API keys.' },
  { system: 'ForgerEMS', href: '/forgerems/', areas: 'C#, .NET 8, WPF, Windows APIs, PowerShell, USB and hardware interfaces', purpose: 'Public preview Windows technician workbench for diagnostics, drive validation, USB tooling, system information, and local-first assistance.' },
  { system: 'Jaspilite', href: '/products/jaspilite/', areas: 'Autonomous multi-agent orchestration, local open-weight runtimes, customer-provided API keys', purpose: 'Active development engineering workspace organized around Auto, Meld, and Solo modes.' },
  { system: 'Forge BattleVerse', href: '/products/battleverse/', areas: 'Canonical evidence auditing, fictional physics modeling, probabilistic simulation, Cinnabar integration', purpose: 'Standalone application platform spanning BattleVerse Arena and BattleVerse Creator Studio.' },
  { system: 'ForgeUrWorld Roblox Plugin', href: '/products/forgeurworld/', areas: 'Roblox Studio plugin architecture, Luau, scene & worldbuilding tooling', purpose: 'Active development Roblox Studio plugin for structured worldbuilding and creator workflows.' },
  { system: 'FDS Models & Project Forge', href: '/models/', areas: 'Apache-2.0 open-weight foundations (Qwen/Qwen3.8-27B, openai/gpt-oss-120b), Cinnabar Oracle text lineages, PyTorch, retrieval & evaluation harnesses', purpose: 'Specialized AI model research across Hackmanite, Cinnabar, Alexandrite, and the 15-division Project Forge laboratory.' },
  { system: 'FDS Website & Kayla', areas: 'Astro, TypeScript, Vitest, Playwright, Cloudflare Workers, GitHub Pages', purpose: 'Static public publishing plus the separately deployed Kayla grounded site-assistant runtime.' }
];

export const technologyGroups: TechnologyGroup[] = [
  {
    tier: 'core',
    name: 'Engineering core',
    description: 'Technologies that carry active FDS systems today.',
    items: [
      'TypeScript',
      'Node.js',
      'Python',
      'C# / .NET',
      'Electron',
      'React',
      'SQLite',
      'Git',
      'PowerShell',
      'Astro',
      'Windows APIs',
    ],
  },
  {
    tier: 'core',
    name: 'Engineering & verification core',
    description: 'The engineering disciplines that carry current FDS products.',
    items: [
      'Agentic execution',
      'Repository intelligence',
      'Automated testing',
      'Packaged-app validation',
    ],
  },
  {
    tier: 'active',
    name: 'Active infrastructure',
    description: 'Services and platforms currently in use.',
    items: [
      'GitHub (code, releases, Actions runners)',
      'GitHub Pages',
      'Cloudflare Workers (Kayla runtime)',
      'Windows 10/11 build machines',
      'NVIDIA CUDA / local GPU systems',
    ],
  },
  {
    tier: 'research',
    name: 'Research technology',
    description: 'Experimental systems under evaluation or construction — not yet load-bearing.',
    items: [
      'From-scratch foundation model experiments (longer-term)',
      'Multimodal module research (Garnet)',
      'Unreal engine bridge (fixture-validated)',
      'ForgeGreen runtime efficiency systems',
      '8-Bit dynamic model routing / failover',
    ],
  },
  {
    tier: 'historical',
    name: 'Evaluated / historical',
    description: 'Previously used or evaluated for workloads. Not presented as current infrastructure.',
    items: [
      'AWS',
      'Modal',
      'Lightning AI',
      'Kaggle / TPU',
    ],
  },
];
