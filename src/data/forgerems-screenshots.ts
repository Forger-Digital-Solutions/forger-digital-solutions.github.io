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

const windows = (name: string, alt: string, caption: string): Screenshot => ({
  src: `/images/forgerems/1.3/windows-${name}.webp`, alt, caption: `Windows · ${caption}`, width: 1440, height: 774,
});
const linux = (name: string, alt: string, caption: string): Screenshot => ({
  src: `/images/forgerems/1.3/linux-${name}.webp`, alt, caption: `Linux · ${caption}`, width: 1280, height: 800,
});

// The first entry is the page's lead image.
const sets: Record<string, Screenshot[]> = {
  '1.3': [
    windows('overview', 'ForgerEMS Overview page on Windows with the drive, toolkit health and installation panels', 'Overview, captured on a Windows test server with no drive connected.'),
    windows('usb-builder', 'ForgerEMS USB Builder page on Windows with drive selection and toolkit packs', 'USB Builder: choose the drive and what it should carry.'),
    windows('usb-intelligence', 'ForgerEMS USB Intelligence page on Windows with port mapping, speed and validation checks', 'USB Intelligence: port mapping, speed checks and drive validation.'),
    windows('toolkit', 'ForgerEMS Toolkit Manager on Windows with health status and filters', 'Toolkit Manager, before a drive is selected.'),
    windows('driver-hub', 'ForgerEMS Driver Hub on Windows listing official vendor driver pages', 'Driver Hub: official vendor pages only.'),
    windows('settings', 'ForgerEMS Settings page on Windows with update options and legal documents', 'Settings and updates.'),
    linux('overview', 'ForgerEMS Overview page on Linux with drives, computer facts and the toolkit folder', 'Overview, no drive connected.'),
    linux('toolkit', 'ForgerEMS Toolkit page on Linux after adding the layout to a folder', 'Toolkit, after adding the layout to a folder.'),
    linux('driverhub', 'ForgerEMS Driver Hub on Linux with a vendor page selected', 'Driver Hub.'),
    linux('system', 'ForgerEMS System page on Linux with processor and memory details', 'System information, on a virtual test machine.'),
    linux('settings', 'ForgerEMS Settings page on Linux with update options and data folders', 'Settings and data folders.'),
  ],
};

export function forgeremsScreenshots(version: string): Screenshot[] {
  const series = /^v(\d+\.\d+)\./.exec(version)?.[1] ?? '';
  return sets[series] ?? [];
}
