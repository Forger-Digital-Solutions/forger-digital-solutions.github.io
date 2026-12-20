import type { BetaAnalyticsClient, BugCategory } from './betaTelemetry';

export interface FeedbackDraftState {
  vote: 'up' | 'down' | null;
  rating: number | null;
  bugCategory: BugCategory;
  comment: string;
  statusMessage: string;
  statusOk: boolean;
  fallbackUrl: string;
  submitting: boolean;
}

export function createFeedbackDraft(initialVote: 'up' | 'down' | null = null): FeedbackDraftState {
  return {
    vote: initialVote,
    rating: null,
    bugCategory: 'none',
    comment: '',
    statusMessage: '',
    statusOk: false,
    fallbackUrl: '',
    submitting: false,
  };
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderFeedbackModalHtml(gameTitle: string, draft: FeedbackDraftState, backAction = 'menu'): string {
  const stars = [1, 2, 3, 4, 5]
    .map(
      (n) =>
        `<button type="button" class="fds-fb-star ${draft.rating !== null && n <= draft.rating ? 'active' : ''}" data-fb-star="${n}" aria-label="Rate ${n} out of 5 stars" aria-pressed="${draft.rating === n ? 'true' : 'false'}">★</button>`,
    )
    .join('');

  const bugs: Array<{ id: BugCategory; label: string }> = [
    { id: 'none', label: 'No bug (general feedback)' },
    { id: 'controls', label: 'Controls / Input' },
    { id: 'physics', label: 'Physics / Collision' },
    { id: 'visual', label: 'Visuals / UI / Layout' },
    { id: 'audio', label: 'Sound / Audio' },
    { id: 'performance', label: 'Lag / Performance' },
    { id: 'other', label: 'Other Bug' },
  ];
  const bugOpts = bugs
    .map((b) => `<option value="${b.id}" ${draft.bugCategory === b.id ? 'selected' : ''}>${b.label}</option>`)
    .join('');

  return `
    <section class="fds-fb-modal" role="dialog" aria-modal="true" aria-labelledby="fds-fb-title">
      <div class="fds-fb-badge">PUBLIC BETA — HELP SHAPE THE GAME</div>
      <h2 id="fds-fb-title">${esc(gameTitle)} Feedback</h2>
      <p class="fds-fb-sub">Your quick verdict helps us decide what to polish or expand next. No account or personal info required.</p>

      <div class="fds-fb-row" role="group" aria-label="Overall impression">
        <button type="button" class="fds-fb-vote ${draft.vote === 'up' ? 'selected up' : ''}" data-fb-vote="up" aria-pressed="${draft.vote === 'up' ? 'true' : 'false'}">👍 Enjoyed it</button>
        <button type="button" class="fds-fb-vote ${draft.vote === 'down' ? 'selected down' : ''}" data-fb-vote="down" aria-pressed="${draft.vote === 'down' ? 'true' : 'false'}">👎 Needs improvement</button>
      </div>

      <div class="fds-fb-field">
        <span class="fds-fb-label">⭐ Optional rating (1–5)</span>
        <div class="fds-fb-stars" role="group" aria-label="Star rating">${stars}</div>
      </div>

      <label class="fds-fb-field">
        <span class="fds-fb-label">🐛 Report a bug (optional)</span>
        <select id="fds-fb-bug" class="fds-fb-input">${bugOpts}</select>
      </label>

      <label class="fds-fb-field">
        <span class="fds-fb-label">📝 Written feedback (optional · max 400 chars)</span>
        <textarea id="fds-fb-comment" class="fds-fb-input fds-fb-area" rows="3" maxlength="400" placeholder="What felt great? What felt awkward or broken? (Please do not include personal info.)">${esc(draft.comment)}</textarea>
      </label>

      ${
        draft.statusMessage
          ? `<div class="fds-fb-status ${draft.statusOk ? 'ok' : 'warn'}" role="status">${esc(draft.statusMessage)}${
              draft.fallbackUrl
                ? ` <a class="fds-fb-fallback" href="${esc(draft.fallbackUrl)}" target="_blank" rel="noopener noreferrer">Open GitHub Report ↗</a>`
                : ''
            }</div>`
          : ''
      }

      <div class="fds-fb-actions">
        <button type="button" class="fds-fb-submit" data-fb-submit ${draft.submitting ? 'disabled' : ''}>${draft.submitting ? 'Sending…' : 'Send Feedback'}</button>
        <button type="button" class="fds-fb-cancel" data-action="${backAction}">Close</button>
      </div>
      <p class="fds-fb-privacy">Submissions are reviewed privately by Forger Digital Solutions and are never displayed publicly unmoderated.</p>
    </section>
  `;
}

/** Shared high-contrast scoped styles injected once into document.head for every game's feedback modal! */
export function ensureFeedbackStyles(): void {
  if (typeof document === 'undefined' || document.getElementById('fds-feedback-styles')) return;
  const style = document.createElement('style');
  style.id = 'fds-feedback-styles';
  style.textContent = `
    .fds-beta-pill {
      display: inline-block; padding: 0.24rem 0.62rem; margin-bottom: 0.55rem; border-radius: 999px;
      background: rgba(245, 184, 46, 0.16); border: 1.5px solid #f5b82e; color: #ffe27a;
      font: 700 0.68rem/1.1 system-ui, sans-serif; letter-spacing: 0.08em; text-transform: uppercase;
    }
    .fds-quick-fb {
      display: flex; flex-wrap: wrap; align-items: center; gap: 0.45rem;
      margin: 0.75rem 0 0.35rem; padding: 0.55rem 0.7rem; border-radius: 6px;
      background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.14);
      font: 500 0.8rem/1.2 system-ui, sans-serif; color: #e2e8f0;
    }
    .fds-quick-fb button {
      min-height: 36px; padding: 0.35rem 0.7rem; border-radius: 6px; cursor: pointer;
      border: 1.5px solid rgba(255, 255, 255, 0.28); background: rgba(15, 23, 42, 0.85); color: #f8fafc;
      font: 600 0.78rem/1 system-ui, sans-serif;
    }
    .fds-quick-fb button:hover { border-color: #f5b82e; color: #ffe27a; }
    .fds-fb-modal {
      width: min(520px, calc(100vw - 1.5rem)); max-height: calc(100dvh - 4.5rem); overflow-y: auto;
      background: #101622; color: #f1f5f9; border: 2px solid #334155; border-top: 5px solid #f5b82e;
      border-radius: 10px; padding: clamp(1.05rem, 3vw, 1.55rem);
      font-family: system-ui, -apple-system, sans-serif; box-shadow: 0 24px 64px rgba(0, 0, 0, 0.85);
    }
    .fds-fb-badge { font-size: 0.68rem; font-weight: 800; letter-spacing: 0.1em; color: #f5b82e; margin-bottom: 0.25rem; }
    .fds-fb-modal h2 { margin: 0 0 0.35rem; font-size: 1.38rem; line-height: 1.15; color: #ffffff; }
    .fds-fb-sub { margin: 0 0 0.85rem; font-size: 0.84rem; line-height: 1.42; color: #cbd5e1; }
    .fds-fb-row { display: grid; grid-template-columns: 1fr 1fr; gap: 0.55rem; margin-bottom: 0.8rem; }
    .fds-fb-vote {
      min-height: 44px; padding: 0.55rem 0.75rem; border-radius: 8px; cursor: pointer;
      background: #1e293b; border: 2px solid #475569; color: #f8fafc; font: 700 0.86rem/1 system-ui, sans-serif;
    }
    .fds-fb-vote.selected.up { border-color: #4ade80; background: rgba(74, 222, 128, 0.18); color: #86efac; }
    .fds-fb-vote.selected.down { border-color: #fb923c; background: rgba(251, 146, 60, 0.18); color: #fed7aa; }
    .fds-fb-field { display: block; margin-bottom: 0.75rem; }
    .fds-fb-label { display: block; font-size: 0.78rem; font-weight: 700; color: #cbd5e1; margin-bottom: 0.3rem; }
    .fds-fb-stars { display: flex; gap: 0.35rem; }
    .fds-fb-star {
      width: 40px; height: 38px; border-radius: 6px; border: 1.5px solid #475569; background: #1e293b;
      color: #64748b; font-size: 1.2rem; cursor: pointer;
    }
    .fds-fb-star.active { color: #facc15; border-color: #facc15; background: rgba(250, 204, 21, 0.14); }
    .fds-fb-input {
      width: 100%; padding: 0.52rem 0.65rem; border-radius: 6px; border: 1.5px solid #475569;
      background: #0b1120; color: #f8fafc; font: 400 0.86rem/1.4 system-ui, sans-serif;
    }
    .fds-fb-area { resize: vertical; min-height: 68px; }
    .fds-fb-status {
      padding: 0.58rem 0.72rem; border-radius: 6px; font-size: 0.82rem; line-height: 1.4; margin-bottom: 0.75rem;
    }
    .fds-fb-status.ok { background: rgba(34, 197, 94, 0.16); border: 1px solid #4ade80; color: #bbf7d0; }
    .fds-fb-status.warn { background: rgba(245, 158, 11, 0.16); border: 1px solid #f59e0b; color: #fde68a; }
    .fds-fb-fallback { color: #7dd3fc; font-weight: 700; text-decoration: underline; }
    .fds-fb-actions { display: flex; gap: 0.55rem; align-items: center; }
    .fds-fb-submit {
      min-height: 44px; padding: 0.6rem 1.35rem; border-radius: 8px; border: 2px solid #92400e;
      background: linear-gradient(180deg, #ffe259, #f5a623); color: #1c1004;
      font: 800 0.88rem/1 system-ui, sans-serif; cursor: pointer;
    }
    .fds-fb-cancel {
      min-height: 44px; padding: 0.6rem 1rem; border-radius: 8px; border: 1.5px solid #475569;
      background: #1e293b; color: #e2e8f0; font: 600 0.84rem/1 system-ui, sans-serif; cursor: pointer;
    }
    .fds-fb-privacy { margin: 0.75rem 0 0; font-size: 0.72rem; color: #94a3b8; line-height: 1.4; }
  `;
  document.head.appendChild(style);
}

function syncDraftFromDom(draft: FeedbackDraftState): void {
  if (typeof document === 'undefined') return;
  const bugEl = document.getElementById('fds-fb-bug') as HTMLSelectElement | null;
  const commentEl = document.getElementById('fds-fb-comment') as HTMLTextAreaElement | null;
  if (bugEl) draft.bugCategory = bugEl.value as BugCategory;
  if (commentEl) draft.comment = commentEl.value;
}

/** Handles clicks/inputs inside the feedback modal cleanly without duplicated boilerplate per game. */
export async function handleFeedbackInteraction(
  target: HTMLElement,
  draft: FeedbackDraftState,
  client: BetaAnalyticsClient,
  sessionSec: number,
  rerender: () => void,
): Promise<boolean> {
  const voteBtn = target.closest<HTMLElement>('[data-fb-vote]');
  if (voteBtn) {
    syncDraftFromDom(draft);
    const v = voteBtn.dataset.fbVote as 'up' | 'down';
    draft.vote = draft.vote === v ? null : v;
    rerender();
    return true;
  }
  const starBtn = target.closest<HTMLElement>('[data-fb-star]');
  if (starBtn) {
    syncDraftFromDom(draft);
    const n = Number(starBtn.dataset.fbStar);
    draft.rating = draft.rating === n ? null : n;
    rerender();
    return true;
  }
  const submitBtn = target.closest<HTMLElement>('[data-fb-submit]');
  if (submitBtn && !draft.submitting) {
    syncDraftFromDom(draft);
    draft.submitting = true;
    draft.statusMessage = '';
    draft.fallbackUrl = '';
    rerender();
    const res = await client.submitFeedback({
      vote: draft.vote,
      rating: draft.rating,
      bugCategory: draft.bugCategory,
      comment: draft.comment,
      sessionSec,
    });
    draft.submitting = false;
    draft.statusOk = res.ok;
    draft.statusMessage = res.message;
    draft.fallbackUrl = res.fallbackIssueUrl ?? '';
    if (res.ok && res.mode === 'server') {
      draft.comment = '';
    }
    rerender();
    return true;
  }
  return false;
}
