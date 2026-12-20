/** Small original line icons used across the interface. */
const ICONS: Record<string, string> = {
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M8 14h2M14 14h2M8 17.5h2M14 17.5h2"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5"/><path d="M8 7.5h8M8 11h6"/>',
  trophy:
    '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 5H5v2a3 3 0 0 0 3 3M16 5h3v2a3 3 0 0 1-3 3"/><path d="M12 13v4M8.5 20.5h7M10 17h4v3.5h-4z"/>',
  gear:
    '<circle cx="12" cy="12" r="3.4"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.1-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.01a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.01a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z"/>',
  arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><circle cx="12" cy="16" r="1.2" fill="currentColor" stroke="none"/>',
  check: '<path d="M4 12.5l5 5L20 6.5"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  retry: '<path d="M20 11a8 8 0 1 0-2.3 6.3"/><path d="M20 5v6h-6"/>',
  pause: '<rect x="7" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.4" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none"/>',
  volumeOn: '<path d="M4 9.5h3l4-3.5v12l-4-3.5H4z"/><path d="M15 9a4 4 0 0 1 0 6M17.8 6.5a8 8 0 0 1 0 11"/>',
  volumeOff: '<path d="M4 9.5h3l4-3.5v12l-4-3.5H4z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>',
  heart:
    '<path d="M12 20.2S4 15.4 4 9.7A4.5 4.5 0 0 1 12 6.8a4.5 4.5 0 0 1 8 2.9c0 5.7-8 10.5-8 10.5z" fill="currentColor" stroke="none"/>',
  bolt: '<path d="M13.2 2.5 4.5 13.8h6.3l-1 7.7 9.2-12h-6.6z" fill="currentColor" stroke="none"/>',
  acorn:
    '<path d="M7.2 10.2c0-3 2.1-5.2 4.8-5.2s4.8 2.2 4.8 5.2c0 5-2.6 8.8-4.8 8.8s-4.8-3.8-4.8-8.8z"/><path d="M6.4 10.2h11.2"/><path d="M12 5V2.8"/><path d="M9.8 13.2c.4 1.6 1.2 2.8 2.2 3.6"/>',
  road: '<path d="M7 21 9.5 3M17 21 14.5 3M12 5.5v2.5M12 11v3M12 17v2.5"/>',
  roads: '<path d="M4 21 8 3M20 21 16 3M12 5v2.5M12 11v3M12 17v2.5M8.5 21l1.5-6M15.5 21 14 15"/>',
  highway: '<path d="M6 21 9 3M18 21 15 3M12 5v2.5M12 11v3M12 17v2.5M3.5 21 6.5 11M20.5 21 17.5 11"/>',
  bullet: '<path d="M3 12h11"/><path d="M14 8l6 4-6 4z" fill="currentColor"/><path d="M3 9v6M6.5 9.5v5"/>',
  wind: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8a2.5 2.5 0 1 1-2.5 2.5"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  tree: '<path d="M12 3 5.5 11.5h3.6L5 17.5h14l-4.1-6h3.6z"/><path d="M12 17.5V21"/>',
  water: '<path d="M3 7.5c3-2 4.5 2 7.5 0s4.5-2 7.5 0 2.5 1 3 0M3 12.5c3-2 4.5 2 7.5 0s4.5-2 7.5 0 2.5 1 3 0M3 17.5c3-2 4.5 2 7.5 0s4.5-2 7.5 0 2.5 1 3 0"/>',
  flame: '<path d="M12 3c.5 3.2 4.5 4.6 4.5 9A4.5 4.5 0 0 1 12 16.5 4.5 4.5 0 0 1 7.5 12c0-2 .8-3.2 1.8-4.4.4 1.3 1 2.1 2 2.5C11.5 7.8 11.5 5 12 3z"/><path d="M12 21c2.6 0 5-2 5-4.6-1.3.7-2.7 1.1-5 1.1s-3.7-.4-5-1.1C7 19 9.4 21 12 21z" fill="currentColor" stroke="none"/>',
  snow: '<path d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8"/><path d="M9.5 4.2 12 6l2.5-1.8M9.5 19.8 12 18l2.5 1.8"/>',
  star: '<path d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.4L12 17.4l-5.7 3 1.1-6.4L2.8 9.5l6.4-.9z" fill="currentColor"/>',
  moon: '<path d="M20.2 14.6A8.6 8.6 0 1 1 9.4 3.8a7 7 0 0 0 10.8 10.8z"/>',
  cool: '<path d="M2.5 8.5h19"/><rect x="4" y="8.5" width="7" height="5.2" rx="2.2" fill="currentColor" stroke="none"/><rect x="13" y="8.5" width="7" height="5.2" rx="2.2" fill="currentColor" stroke="none"/><path d="M11 11h2"/>',
  deer: '<path d="M12 21v-5.5"/><path d="M12 15.5c-2.1 0-3.6-1.3-3.6-3.6V8.2"/><path d="M12 15.5c2.1 0 3.6-1.3 3.6-3.6V8.2"/><path d="M8.4 9.5 5.3 7l.8-3.2M5.3 7l-3.1-.5M15.6 9.5 18.7 7l-.8-3.2M18.7 7l3.1-.5"/><circle cx="10.2" cy="12.5" r=".9" fill="currentColor" stroke="none"/><circle cx="13.8" cy="12.5" r=".9" fill="currentColor" stroke="none"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r="1" fill="currentColor" stroke="none"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  sparkles:
    '<path d="M11 3l1.7 4.8L17.5 9.5l-4.8 1.7L11 16l-1.7-4.8L4.5 9.5l4.8-1.7z" fill="currentColor"/><path d="M18.5 14l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="currentColor"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/>',
  truck: '<path d="M2.5 7h11v10h-11zM13.5 10h4l4 4v3h-8z"/><circle cx="7" cy="18" r="1.8"/><circle cx="18" cy="18" r="1.8"/><path d="M16 10v4h5"/>',
  warning: '<path d="m12 3 9 16H3z"/><path d="M12 9v4.5M12 17h.01"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/>',
  eye: '<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  flag: '<path d="M5 21V4M5 4h12l-2.5 4L17 12H5"/>',
  footprints:
    '<path d="M7 4c2 0 3 1.8 3 4.2 0 1.7-.6 2.8-.6 4.3 0 1.2-.7 2-1.9 2S5 13.7 5 12.5c0-1.5-1-2.6-1-4.3C4 5.8 5 4 7 4z"/><path d="M17 9c2 0 3 1.8 3 4.2 0 1.7-.6 2.8-.6 4.3 0 1.2-.7 2-1.9 2s-2.5-.8-2.5-2c0-1.5-1-2.6-1-4.3C14 10.8 15 9 17 9z"/>',
};

export function icon(name: string, size = 20, className = ''): string {
  const body = ICONS[name] ?? ICONS.star;
  return `<svg class="icon ${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

/** Inline FDS forge-and-orbital mark (matches the site favicon motif). */
export function fdsMark(size = 34, className = ''): string {
  return `<svg class="fds-mark ${className}" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="fds-bg-${size}" cx="32" cy="30" r="30" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#121d31"/><stop offset=".62" stop-color="#080d16"/><stop offset="1" stop-color="#040609"/></radialGradient>
      <linearGradient id="fds-top-${size}" x1="24" y1="20" x2="40" y2="34" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cbd5e1"/></linearGradient>
    </defs>
    <circle cx="32" cy="32" r="30" fill="url(#fds-bg-${size})" stroke="#3b6fc9" stroke-width="1.8"/>
    <ellipse cx="32" cy="32" rx="23" ry="9.5" transform="rotate(-22 32 32)" fill="none" stroke="#60a5fa" stroke-width="2.6" stroke-linecap="round"/>
    <ellipse cx="32" cy="32" rx="21" ry="8" transform="rotate(38 32 32)" fill="none" stroke="#3b82f6" stroke-width="1.6" stroke-dasharray="18 10 32 6" opacity=".85"/>
    <polygon points="32,18 43,30 32,33 21,30" fill="url(#fds-top-${size})"/>
    <polygon points="21,30 32,33 32,46" fill="#64748b"/>
    <polygon points="43,30 32,33 32,46" fill="#94a3b8"/>
    <circle cx="32" cy="31.5" r="1.8" fill="#fff"/>
  </svg>`;
}
