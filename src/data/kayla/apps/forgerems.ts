import { forgeremsDevelopment, forgeremsVersion, forgeremsRelease, forgeremsChannel, windowsUnsigned, hasLinuxBuild, forgeremsPlatforms, linuxAppImage, linuxDeb, linuxTarball, setupFileLossVersions, setupKeepsUserFiles } from '../../forgerems-release';

export const dataLossWarning = setupFileLossVersions.length
  ? `Data-loss warning: in ${setupFileLossVersions.join(', ')}, the Windows app's Setup USB may delete README.txt, rename a Docs folder and overwrite files under Drivers, and Setup USB and Update Toolkit may overwrite README.html, move the files in _logs and _reports folders and delete all but the newest 12. Back up the drive first and do not use either on a drive that holds important files. A dedicated USB drive is recommended.`
  : '';
import type { KaylaApp } from '../types';
import { products } from '../../../data/products';
const product = products.find((item) => item.slug === 'forgerems');

const releaseUrl = `https://github.com/Forger-Digital-Solutions/ForgerEMS/releases/tag/${forgeremsVersion}`;

export const packageChoices = [
  'Windows portable ZIP and EXE installer',
  ...(hasLinuxBuild ? ['Linux x86-64 ' + [
    linuxAppImage && 'AppImage', linuxDeb && 'Debian package', linuxTarball && 'portable archive'
  ].filter(Boolean).join(', ')] : [])
].join(' and ');

export function installationGuidance(query: string): string {
  const windows = 'On Windows 10/11 x64, run the installer or extract the portable ZIP and open ForgerEMS.exe.';
  const linux = 'On Linux x86-64, use the AppImage or Debian package, or extract the portable archive and run ./app/forgerems. Run ./install.sh for a per-user installation.';
  const instructions = hasLinuxBuild && /linux|ubuntu|debian|fedora|appimage/i.test(query) ? linux
    : !hasLinuxBuild || /windows|win11|win10/i.test(query) ? windows : windows + ' ' + linux;
  return `ForgerEMS ${forgeremsVersion} is ${windowsUnsigned ? 'an unsigned' : 'a'} ${forgeremsChannel}. Verify the SHA-256 on Downloads before running it. ${instructions} Use a dedicated, backed-up USB drive. ${setupKeepsUserFiles ? 'Earlier Windows previews could delete files during Setup and Update.' : 'Setup and Update can overwrite or delete files.'}`;
}

export const forgerems: KaylaApp = {
  id: 'forgerems',
  name: 'ForgerEMS',
  aliases: ['forgerems', 'ems', 'forger ems', 'technician workbench', 'diagnostics', 'usb toolkit'],
  tagline: product?.tagline || 'Windows and Linux technician workbench for diagnostics, repair, USB systems, and maintenance.',
  description: product?.description || 'ForgerEMS brings diagnostics, USB tooling, drive validation, driver guidance, system information, and local-first diagnostics into one Windows technician application.',
  status: forgeremsChannel === 'public preview' ? 'public-beta' : 'stable',
  category: 'Technician Workbench',
  summary: 'Windows and Linux technician workbench for diagnostics, repair, USB systems, and maintenance.',
  purpose: `Give technicians a ${forgeremsPlatforms} application for system information, drive and USB checks, toolkit work, vendor guidance, and assisted troubleshooting.`,
  platforms: product?.platform || forgeremsPlatforms.split(' and '),
  requirements: 'Windows 10 build 19041 (20H1) or later, or Windows 11 x64. Some technician operations may require administrator approval or user-supplied media.'
    + (hasLinuxBuild ? ' Linux x86-64 with util-linux 2.37 or newer; Fedora 45 or later also needs openssl3-libs.' : ''),
  release: product?.version,
  downloads: [...new Set([product?.downloadUrl ?? releaseUrl, releaseUrl])],
  download: product?.downloadUrl ?? releaseUrl,
  docs: 'https://github.com/Forger-Digital-Solutions/ForgerEMS',
  documentation: 'https://github.com/Forger-Digital-Solutions/ForgerEMS',
  repository: 'https://github.com/Forger-Digital-Solutions/ForgerEMS',
  website: 'https://forgerdigitalsolutions.com/forgerems',
  relatedProducts: [],
  roadmap: 'Continued development across technician diagnostics, safe hardware intelligence, USB tooling, and local-first diagnostics. Later repository work is not represented as part of a published download until it is released.',
  limitations: [
    ...(dataLossWarning ? [dataLossWarning] : []),
    forgeremsRelease.signingStatus,
    forgeremsRelease.limitations,
    ...(forgeremsDevelopment ? [forgeremsDevelopment] : []),
  ],
  faq: [
    { q: 'What is ForgerEMS?', a: 'ForgerEMS is a Windows and Linux technician workbench for system information, drive validation, USB and port intelligence, toolkit creation, driver guidance, and local-first diagnostics.' },
    { q: 'What platform does ForgerEMS support?', a: hasLinuxBuild ? 'ForgerEMS runs on Windows 10/11 x64 and on 64-bit x86 Linux desktops. A few features are Windows only.' : 'ForgerEMS is built for Windows 10/11 x64.' },
    { q: 'Is it free?', a: 'The current public release is distributed at no cost.' },
    { q: 'Do I need to install it?', a: 'No — the portable ZIP runs without installation. A separate installer EXE is also available.' },
    { q: 'How do I install ForgerEMS?', a: installationGuidance('') },
    { q: 'Where is the latest download?', a: 'The official release is on GitHub at ' + releaseUrl + (dataLossWarning ? `. ${dataLossWarning}` : '') }
  ],
  lastUpdated: product?.version,
  url: '/forgerems'
};

export function getForgerEMSDownload(): { href: string; version: string; platform: string; kind: 'installer' | 'portable' | 'archive' | 'source' } {
  const product = products.find((p) => p.slug === 'forgerems');
  return {
    href: product?.downloadUrl ?? releaseUrl,
    version: product?.version ?? forgeremsVersion,
    platform: product?.platform?.join(', ') ?? forgeremsPlatforms,
    kind: 'archive'
  };
}
