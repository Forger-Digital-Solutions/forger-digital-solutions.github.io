import { describe, expect, it } from 'vitest';
import { emailConfig, getActiveEmail, getAllActiveEmails } from '../src/config/email';
import { siteConfig } from '../src/config/site';

describe('FDS Centralized Email Configuration & Security', () => {
  it('confirms active domain email routing on forgerdigitalsolutions.com via Zoho Mail', () => {
    expect(emailConfig.primaryDomain).toBe('forgerdigitalsolutions.com');
    expect(emailConfig.activeFallbackEmail).toBe('support@forgerdigitalsolutions.com');
    expect(siteConfig.supportEmail).toBe('support@forgerdigitalsolutions.com');
    expect(siteConfig.contactEmail).toBe('contact@forgerdigitalsolutions.com');
    expect(siteConfig.grantsEmail).toBe('grants@forgerdigitalsolutions.com');
  });

  it('activates verified Zoho aliases (support@, contact@, grants@) and safely routes planned roles', () => {
    for (const role of ['support', 'contact', 'grants'] as const) {
      const entry = emailConfig.routes[role];
      expect(entry).toBeDefined();
      expect(entry.status).toBe('active');
      expect(entry.activeAddress).toBe(`${role}@forgerdigitalsolutions.com`);
      expect(getActiveEmail(role)).toBe(`${role}@forgerdigitalsolutions.com`);
    }

    // Unprovisioned planned roles must never bounce — they route to verified domain mailboxes
    expect(emailConfig.routes.billing.status).toBe('planned');
    expect(getActiveEmail('billing')).toBe('contact@forgerdigitalsolutions.com');
    expect(emailConfig.routes.security.status).toBe('planned');
    expect(getActiveEmail('security')).toBe('support@forgerdigitalsolutions.com');

    const activeSet = new Set(getAllActiveEmails());
    expect(activeSet.has('support@forgerdigitalsolutions.com')).toBe(true);
    expect(activeSet.has('contact@forgerdigitalsolutions.com')).toBe(true);
    expect(activeSet.has('grants@forgerdigitalsolutions.com')).toBe(true);
  });

  it('contains no fabricated SPF, DKIM, or DMARC strings in code exports', () => {
    const serialized = JSON.stringify(emailConfig);
    expect(serialized).not.toContain('v=spf1');
    expect(serialized).not.toContain('v=DKIM1');
    expect(serialized).not.toContain('v=DMARC1');
  });
});
