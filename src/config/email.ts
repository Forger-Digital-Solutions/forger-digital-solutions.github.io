/**
 * Centralized Email Configuration for Forger Digital Solutions
 *
 * POLICY:
 * - Official domain email on forgerdigitalsolutions.com is LIVE on Zoho Mail
 *   (MX, SPF, DKIM, and DMARC verified December 2026).
 * - Verified active domain aliases: support@, contact@, and grants@ on
 *   forgerdigitalsolutions.com.
 * - Unprovisioned future role addresses (billing@, security@) are explicitly
 *   marked 'planned' and safely route to verified active domain addresses so
 *   zero inquiries bounce.
 * - No DNS record strings are hardcoded in application exports.
 */

export type EmailRole = 'support' | 'billing' | 'security' | 'contact' | 'grants';

export interface EmailRoutingEntry {
  role: EmailRole;
  targetAddress: string;
  activeAddress: string;
  status: 'active' | 'pending_domain_verification' | 'planned';
  description: string;
}

export interface FdsEmailConfig {
  primaryDomain: string;
  activeFallbackEmail: string;
  routes: Record<EmailRole, EmailRoutingEntry>;
}

export const emailConfig: FdsEmailConfig = {
  primaryDomain: 'forgerdigitalsolutions.com',
  activeFallbackEmail: 'support@forgerdigitalsolutions.com',
  routes: {
    support: {
      role: 'support',
      targetAddress: 'support@forgerdigitalsolutions.com',
      activeAddress: 'support@forgerdigitalsolutions.com',
      status: 'active',
      description: 'Customer inquiries, bug reports, hardware donations, and technical assistance',
    },
    contact: {
      role: 'contact',
      targetAddress: 'contact@forgerdigitalsolutions.com',
      activeAddress: 'contact@forgerdigitalsolutions.com',
      status: 'active',
      description: 'General company inquiries, commercial pilots, partnerships, sponsorships, and press',
    },
    grants: {
      role: 'grants',
      targetAddress: 'grants@forgerdigitalsolutions.com',
      activeAddress: 'grants@forgerdigitalsolutions.com',
      status: 'active',
      description: 'Grant programs, developer-credit applications, and institutional sponsorship intake',
    },
    billing: {
      role: 'billing',
      targetAddress: 'billing@forgerdigitalsolutions.com',
      activeAddress: 'contact@forgerdigitalsolutions.com',
      status: 'planned',
      description: 'Commercial licensing, pilot billing, and entitlement notices (routed to contact@ until dedicated alias is provisioned)',
    },
    security: {
      role: 'security',
      targetAddress: 'security@forgerdigitalsolutions.com',
      activeAddress: 'support@forgerdigitalsolutions.com',
      status: 'planned',
      description: 'Vulnerability disclosure and security notices (routed to support@ until dedicated alias is provisioned)',
    },
  },
};

/**
 * Returns the active operational email address for a given role.
 * Active roles resolve to their verified domain mailbox; planned roles safely
 * route to their verified activeAddress or activeFallbackEmail.
 */
export function getActiveEmail(role: EmailRole = 'support'): string {
  const route = emailConfig.routes[role];
  if (route && route.status === 'active') {
    return route.activeAddress;
  }
  if (route && route.activeAddress) {
    return route.activeAddress;
  }
  return emailConfig.activeFallbackEmail;
}

/** Returns the deduplicated list of currently active verified FDS email addresses. */
export function getAllActiveEmails(): string[] {
  const addresses = new Set<string>([emailConfig.activeFallbackEmail]);
  for (const entry of Object.values(emailConfig.routes)) {
    if (entry.status === 'active' && entry.activeAddress) {
      addresses.add(entry.activeAddress);
    }
  }
  return Array.from(addresses);
}
