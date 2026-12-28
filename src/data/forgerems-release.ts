/**
 * The current ForgerEMS release, read from content/releases/releases.json.
 *
 * That file is the only place a release is recorded. Pages, the product manifest
 * and Kayla's knowledge take the version, files, sizes and hashes from here, so
 * publishing a release is one data change (scripts/sync-forgerems-release.mjs).
 */
import releasesRaw from '../../content/releases/releases.json' with { type: 'json' };

export interface ForgerEmsArtifact {
  name: string;
  filename: string;
  installerType: string;
  sizeBytes: number;
  sha256: string;
  downloadUrl: string;
  /** Omitted means Windows: records written before there was a Linux build. */
  platform?: 'windows' | 'linux';
}

const release = releasesRaw.releases.find((entry) => entry.product === 'ForgerEMS');
if (!release) throw new Error('content/releases/releases.json has no ForgerEMS release');

export const forgeremsRelease = release;
export const forgeremsVersion: string = release.version;
export const forgeremsDevelopment = forgeremsVersion.startsWith('v1.3.')
  ? 'The 1.4 development build (internal release candidate) adds live storage telemetry (SMART/NVMe/temperature/USB link when supported) with JSON/CSV export, sequential/random benchmarks (IOPS and P50/P95/P99 latency charts, plus fio/DiskSpd import), free-space capacity validation, 10 curated toolkit profiles, verified toolkit backup/migration, Full Rebuild USB (toolkit-only and confirmed whole-drive erase), guided physical hardware certification runners, and isolated read-only ISO/IMG inspection and virtual QEMU/OVMF boot testing across Windows and Linux. Free-space tests cover only the bytes checked, virtual boot checks do not certify physical firmware, physical hardware sign-off and production Authenticode signing remain pending, and none of these 1.4 items are part of the published download.'
  : '';
export const forgeremsIsPreview: boolean = /-/.test(release.version);
export const forgeremsChannel = forgeremsIsPreview ? 'public preview' : 'stable release';
export const windowsUnsigned = release.signingStatus.startsWith('Unsigned');
export const forgeremsReleaseUrl: string = release.releaseUrl;
/** False for releases whose drive check could not reveal a fake-capacity drive (before 1.3.1). */
export const detectsFakeCapacity: boolean = (release as { detectsFakeCapacity?: boolean }).detectsFakeCapacity !== false;
export const setupKeepsUserFiles: boolean = (release as { setupKeepsUserFiles?: boolean }).setupKeepsUserFiles !== false;
/**
 * Every release whose Setup USB or Update Toolkit removes or replaces files on the drive: the
 * ones listed here, and older ones still downloadable from GitHub Releases.
 */
export const setupFileLossVersions: string[] = [
  ...releasesRaw.releases
    .filter((entry) => entry.product === 'ForgerEMS' && (entry as { setupKeepsUserFiles?: boolean }).setupKeepsUserFiles === false)
    .map((entry) => entry.version),
  ...((releasesRaw as { setupFileLossAlsoAffects?: string[] }).setupFileLossAlsoAffects ?? []),
];

const artifacts = release.artifacts as ForgerEmsArtifact[];
export const windowsArtifacts = artifacts.filter((a) => (a.platform ?? 'windows') === 'windows');
export const linuxArtifacts = artifacts.filter((a) => a.platform === 'linux');
export const hasLinuxBuild: boolean = linuxArtifacts.length > 0;
export const forgeremsPlatforms: string = hasLinuxBuild ? 'Windows and Linux' : 'Windows';

const find = (list: ForgerEmsArtifact[], extension: string) => list.find((a) => a.filename.endsWith(extension));
export const windowsInstaller = find(windowsArtifacts, '.exe');
export const windowsZip = find(windowsArtifacts, '.zip');
export const linuxAppImage = find(linuxArtifacts, '.AppImage');
export const linuxDeb = find(linuxArtifacts, '.deb');
export const linuxTarball = find(linuxArtifacts, '.tar.gz');

export const formatMegabytes = (bytes: number): string => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
