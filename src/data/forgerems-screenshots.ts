/**
 * Real screenshots of a specific ForgerEMS version. They are shown only while the
 * published release is that version, so the page never illustrates one build and
 * offers another for download.
 */
export interface Screenshot {
  src: string;
  alt: string;
  caption: string;
  width: number;
  height: number;
}

const windows = (version: string, name: string, alt: string, caption: string, width = 1440, height = 774): Screenshot => ({
  src: `/images/forgerems/${version}/windows-${name}.webp`, alt, caption: `Windows · ${caption}`, width, height,
});
const linux = (version: string, name: string, alt: string, caption: string, width = 1280, height = 800): Screenshot => ({
  src: `/images/forgerems/${version}/linux-${name}.webp`, alt, caption: `Linux · ${caption}`, width, height,
});

const windowsPages = (version: string, height = 774) => [
  windows(version, 'overview', 'ForgerEMS Overview page on Windows with the drive, toolkit health and installation panels', 'Overview, captured on a Windows test server with no drive connected.', 1440, height),
  windows(version, 'usb-builder', 'ForgerEMS USB Builder page on Windows with drive selection and toolkit packs', 'USB Builder: choose the drive and what it should carry.', 1440, height),
  windows(version, 'usb-intelligence', 'ForgerEMS USB Intelligence page on Windows with port mapping, speed and validation checks', 'USB Intelligence: port mapping, speed checks and drive validation.', 1440, height),
  windows(version, 'toolkit', 'ForgerEMS Toolkit Manager on Windows with health status and filters', 'Toolkit Manager, before a drive is selected.', 1440, height),
  windows(version, 'driver-hub', 'ForgerEMS Driver Hub on Windows listing official vendor driver pages', 'Driver Hub: official vendor pages only.', 1440, height),
  windows(version, 'settings', 'ForgerEMS Settings page on Windows with update options and legal documents', 'Settings and updates.', 1440, height),
];

const v14Screenshots: Screenshot[] = [
  ...windowsPages('1.4', 786),
  windows('1.4', 'full-rebuild', 'ForgerEMS Full Rebuild USB dialog on Windows offering toolkit-only rebuild and separate whole-drive erase', 'Full Rebuild USB: toolkit-only rebuild or explicitly confirmed whole-drive erase.', 1440, 786),
  linux('1.4', 'overview', 'ForgerEMS v1.4.0 Overview page on Linux with connected drives, hardware summary and toolkit status', 'Overview on Ubuntu 24.04 LTS.', 1280, 820),
  linux('1.4', 'storage-intelligence', 'ForgerEMS v1.4.0 Storage Intelligence page on Linux displaying live sysfs telemetry and explicit sensor states', 'Storage Intelligence: genuine hardware telemetry with explicit availability states.', 1280, 820),
  linux('1.4', 'benchmark-center', 'ForgerEMS v1.4.0 Benchmark Center on Linux showing throughput and P50, P95, and P99 latency percentile charts', 'Benchmark Center: sequential and random throughput, IOPS, and P50/P95/P99 latency charts.', 1280, 820),
  linux('1.4', 'capacity-validator', 'ForgerEMS v1.4.0 Capacity Validator page on Linux for detecting fake capacity and address aliasing', 'Capacity Validator: F3-style free-space verification and clear scope notice.', 1280, 820),
  linux('1.4', 'toolkit', 'ForgerEMS v1.4.0 Toolkit Manager on Linux with 10 curated technician profiles and category selection', 'Toolkit Manager 3.0: 10 curated technician profiles and ownership-tracked layout.', 1280, 820),
  linux('1.4', 'backup-recovery', 'ForgerEMS v1.4.0 Backup and Recovery page on Linux for verified toolkit backups and USB migration', 'Backup & Recovery: SHA-256 verified toolkit backups and USB migration.', 1280, 820),
  linux('1.4', 'image-lab', 'ForgerEMS v1.4.0 experimental Image Lab on Linux showing read-only GPT partition and SHA-256 inspection', 'Image Lab (Experimental): strictly read-only ISO/IMG structural inspection.', 1280, 820),
  linux('1.4', 'settings', 'ForgerEMS v1.4.0 Settings page on Linux showing update trust policy, local paths, and support bundle export', 'Settings, TUF update trust status, and redacted support bundle export.', 1280, 820),
];

// The first entry is the page's lead image.
const sets: Record<string, Screenshot[]> = {
  'v1.4.0': v14Screenshots,
  'v1.4.0-rc.1': v14Screenshots,
  'v1.4.0-preview.0': v14Screenshots,
  'v1.3.1-preview.2': windowsPages('1.3.1-preview.2'),
  'v1.3.0-preview.1': [
    ...windowsPages('1.3'),
    linux('1.3', 'overview', 'ForgerEMS Overview page on Linux with drives, computer facts and the toolkit folder', 'Overview, no drive connected.'),
    linux('1.3', 'toolkit', 'ForgerEMS Toolkit page on Linux after adding the layout to a folder', 'Toolkit, after adding the layout to a folder.'),
    linux('1.3', 'driverhub', 'ForgerEMS Driver Hub on Linux with a vendor page selected', 'Driver Hub.'),
    linux('1.3', 'system', 'ForgerEMS System page on Linux with processor and memory details', 'System information, on a virtual test machine.'),
    linux('1.3', 'settings', 'ForgerEMS Settings page on Linux with update options and data folders', 'Settings and data folders.'),
  ],
};

export function forgeremsScreenshots(version: string): Screenshot[] {
  return sets[version] ?? [];
}
