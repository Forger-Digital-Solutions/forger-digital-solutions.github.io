import { isActionAllowed, executeAction } from '../lib/kayla/actions';
import type { KaylaSafeAction, KaylaPageContext, KaylaSource } from '../data/kayla/types';
import { getPageType, getEntity } from '../lib/kayla/context';
import { renderKaylaAnswer } from '../lib/kayla/render-answer';

interface KaylaMessage {
  role: 'user' | 'kayla';
  text: string;
  actions?: KaylaSafeAction[];
  sources?: KaylaSource[];
}

/** A source link renders only when it points somewhere real: an internal
 * site-relative route, or an https URL. Defense in depth alongside the
 * server-side derivation, which already never invents a source. */
export function isSourceLinkSafe(source: KaylaSource): boolean {
  if (source.route) return source.route.startsWith('/') && !/^\/[\\/]/.test(source.route);
  if (source.url) return /^https:\/\//i.test(source.url);
  return true; // a source with neither is still a valid "internal knowledge, no link" citation
}

/**
 * Kayla 2.0 generic status model.
 *
 * The badge carries generic states only — Ready, Thinking…, Responding…,
 * Stopping…, Temporarily unavailable. Which lane answered (deterministic,
 * retrieved, inference, failover) is server-side routing detail and never
 * reaches the visitor, so the old 'ai'/'local'/'local-fallback' badges
 * collapsed into "Ready". The server still sends mode/routeMode on the wire
 * for its own tests; the UI renders nothing from it except the one failure
 * state a visitor needs: temporarily unavailable.
 *
 * `KaylaMode` below remains the wire enum parsed from response chunks.
 */
type KaylaStatus = 'ready' | 'thinking' | 'responding' | 'stopping' | 'unavailable';
type KaylaMode = 'ready' | 'ai' | 'local' | 'local-fallback' | 'unavailable';

let messages: KaylaMessage[] = [];
let isOpen = false;
let isProcessing = false;
let abortController: AbortController | null = null;

/**
 * Phase 12: stale-response guard. Every send captures its own sequence number;
 * any completion whose number is no longer current belongs to a superseded
 * request (Stop then re-ask, or a send that raced a close) and must not touch
 * the transcript, the starters, the status badge, or the processing flag —
 * those all belong to the newer request now.
 */
let requestSeq = 0;

/**
 * Phase 12: the server only ever receives the last MAX_HISTORY turns, but the
 * browser DOM grew without limit — a long session appended bubbles forever.
 * Retain far more than the server window so no recent context is ever lost,
 * while keeping layout, scroll, and memory bounded.
 */
export const MAX_VISIBLE_MESSAGES = 50;

const MAX_HISTORY = 10;
export function buildKaylaApiEndpoints(configuredUrl: string | undefined): { chat: string; health: string } {
  const value = (configuredUrl || '').trim().replace(/\/+$/, '');
  if (!value) return { chat: '/api/kayla/chat', health: '/api/kayla/health' };
  if (value.endsWith('/api/kayla/chat')) return { chat: value, health: value.replace(/\/chat$/, '/health') };
  return { chat: `${value}/api/kayla/chat`, health: `${value}/api/kayla/health` };
}
const API_ENDPOINTS = buildKaylaApiEndpoints(import.meta.env.PUBLIC_KAYLA_API_URL);

const launcherBtn = (): HTMLButtonElement | null =>
  document.getElementById('kayla-launcher') as HTMLButtonElement | null;
const panel = (): HTMLDivElement | null =>
  document.getElementById('kayla-panel') as HTMLDivElement | null;
const conversation = (): HTMLDivElement | null =>
  document.getElementById('kayla-conversation') as HTMLDivElement | null;
const input = (): HTMLTextAreaElement | null =>
  document.getElementById('kayla-input') as HTMLTextAreaElement | null;
const sendBtn = (): HTMLButtonElement | null =>
  document.getElementById('kayla-send') as HTMLButtonElement | null;
const starterPrompts = (): HTMLDivElement | null =>
  document.getElementById('kayla-starters') as HTMLDivElement | null;
const statusEl = (): HTMLSpanElement | null =>
  document.querySelector('.kayla-status-text') as HTMLSpanElement | null;
const statusDot = (): HTMLSpanElement | null =>
  document.querySelector('.kayla-status-dot') as HTMLSpanElement | null;

function updateStatus(status: KaylaStatus): void {
  const text = statusEl();
  const dot = statusDot();
  if (!text || !dot) return;

  // Generic states only. A visitor needs to know whether Kayla is working or
  // cannot help right now — never which backend served the last answer.
  if (status === 'thinking') {
    text.textContent = 'Thinking…';
    dot.style.background = '#63a8ff';
  } else if (status === 'responding') {
    text.textContent = 'Responding…';
    dot.style.background = '#63a8ff';
  } else if (status === 'stopping') {
    text.textContent = 'Stopping…';
    dot.style.background = '#f0a050';
  } else if (status === 'unavailable') {
    text.textContent = 'Temporarily unavailable';
    dot.style.background = '#888';
  } else {
    text.textContent = 'Ready';
    dot.style.background = '#8fa3c7';
  }
}

function scrollToBottom(): void {
  const c = conversation();
  if (c) c.scrollTop = c.scrollHeight;
}

function buildSourcesRow(sources: KaylaSource[]): HTMLDivElement | null {
  const safe = sources.filter(isSourceLinkSafe);
  if (safe.length === 0) return null;

  const row = document.createElement('div');
  row.className = 'kayla-msg__sources';

  const label = document.createElement('span');
  label.className = 'kayla-msg__sources-label';
  label.textContent = 'Sources';
  row.appendChild(label);

  for (const source of safe) {
    const href = source.route || source.url;
    if (href) {
      const link = document.createElement('a');
      link.className = 'kayla-source-link';
      link.textContent = source.label;
      link.href = href;
      if (source.url) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      row.appendChild(link);
    } else {
      // Internal knowledge with nothing to link to: cite it as text, not a link.
      const span = document.createElement('span');
      span.className = 'kayla-source-text';
      span.textContent = source.label;
      row.appendChild(span);
    }
  }

  return row;
}

function buildBubble(msg: KaylaMessage): HTMLDivElement {
  const bubble = document.createElement('div');
  bubble.className = `kayla-msg kayla-msg--${msg.role}`;

  const textEl = document.createElement('div');
  textEl.className = 'kayla-msg__text';
  // The visitor's own words are never parsed — only Kayla's answers pass
  // through the structured renderer.
  if (msg.role === 'kayla') renderKaylaAnswer(textEl, msg.text);
  else textEl.textContent = msg.text;
  bubble.appendChild(textEl);

  if (msg.actions && msg.actions.length > 0) {
    const actionsEl = document.createElement('div');
    actionsEl.className = 'kayla-msg__actions';
    for (const action of msg.actions) {
      if (!isActionAllowed(action)) continue;
      const btn = document.createElement('button');
      btn.className = 'kayla-action-btn';
      btn.textContent = action.label;
      btn.addEventListener('click', () => executeAction(action));
      actionsEl.appendChild(btn);
    }
    if (actionsEl.children.length > 0) {
      bubble.appendChild(actionsEl);
    }
  }

  if (msg.sources && msg.sources.length > 0) {
    const sourcesEl = buildSourcesRow(msg.sources);
    if (sourcesEl) bubble.appendChild(sourcesEl);
  }

  return bubble;
}

/**
 * Append one bubble rather than rebuilding the transcript. The conversation is
 * an aria-live region, so replacing its contents re-announced every previous
 * message on each new turn.
 */
function addMessage(role: 'user' | 'kayla', text: string, actions?: KaylaSafeAction[], sources?: KaylaSource[]): void {
  const msg: KaylaMessage = { role, text, actions, sources };
  messages.push(msg);
  const c = conversation();
  if (c) c.appendChild(buildBubble(msg));
  enforceTranscriptBounds();
  scrollToBottom();
}

/** Drop the oldest bubbles once the transcript exceeds its visible bound. */
function enforceTranscriptBounds(): void {
  const c = conversation();
  while (messages.length > MAX_VISIBLE_MESSAGES) {
    messages.shift();
    if (c?.firstChild) c.firstChild.remove();
  }
  // The streaming placeholder is DOM-only (it enters `messages` only on
  // finalize), so trim stray DOM nodes independently to the same bound.
  while (c && c.children.length > MAX_VISIBLE_MESSAGES + 1) {
    c.firstChild?.remove();
  }
}

function getStopButton(): HTMLButtonElement | null {
  return document.getElementById('kayla-stop') as HTMLButtonElement | null;
}

function showStopButton(): void {
  const existing = getStopButton();
  if (existing) {
    existing.style.display = 'inline-flex';
    return;
  }
  const inputRow = document.querySelector('.kayla-input-row');
  if (!inputRow) return;

  const stopBtn = document.createElement('button');
  stopBtn.id = 'kayla-stop';
  stopBtn.className = 'kayla-stop';
  stopBtn.setAttribute('type', 'button');
  stopBtn.setAttribute('aria-label', 'Stop response');
  stopBtn.textContent = 'Stop';
  stopBtn.addEventListener('click', cancelRequest);
  inputRow.appendChild(stopBtn);
}

function hideStopButton(): void {
  const stopBtn = getStopButton();
  if (stopBtn) {
    stopBtn.style.display = 'none';
  }
}

function setProcessing(processing: boolean): void {
  isProcessing = processing;
  const inp = input();
  const send = sendBtn();
  if (inp) inp.disabled = processing;
  if (send) send.disabled = processing;

  if (processing) {
    updateStatus('thinking');
    showStopButton();
  } else {
    hideStopButton();
  }
}

function cancelRequest(): void {
  updateStatus('stopping');
  if (abortController) {
    abortController.abort();
    abortController = null;
  }
  setProcessing(false);
}

function getConversationHistory(): { role: 'user' | 'assistant'; content: string }[] {
  return messages
    .slice(-MAX_HISTORY)
    .filter(m => m.role === 'user' || m.role === 'kayla')
    .map(m => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.text
    }));
}

function getPageContext(): KaylaPageContext {
  const pathname = window.location.pathname;
  return {
    route: pathname,
    pageType: getPageType(pathname) as KaylaPageContext['pageType'],
    entity: getEntity(pathname)
  };
}

export function getStartersForContext(): string[] {
  const ctx = getPageContext();
  const starters: Record<string, string[]> = {
    home: [
      'What is the Studio Intelligence Hub?',
      'How does a pilot work?',
      'Is my code safe?',
      'Book a pilot call',
      'Does it work with Cursor?',
      'Where should I start?'
    ],
    forged: [
      'What can I use now?',
      'What is the Studio Intelligence Hub?',
      'Where do I download releases?',
      'Support FDS'
    ],
    projects: [
      'What is the Studio Intelligence Hub?',
      'Which FDS project should I explore?',
      'What can I use now?',
      'Where should I start?'
    ],
    support: [
      'How can I support FDS?',
      'What hardware can I donate?',
      'What is the Studio Intelligence Hub?',
      'Explore the projects'
    ],
    downloads: [
      'What can I download right now?',
      'What is the Studio Intelligence Hub?',
      'Where do I download ForgerEMS?',
      'Support FDS'
    ]
  };

  const pageStarters = starters[ctx.pageType] || starters.home;

  if (ctx.entity) {
    const appStarters: Record<string, string[]> = {
      'studio-intelligence-hub': [
        'How does a four-week pilot work?',
        'Is my studio code safe?',
        'Does it work with Cursor?',
        'Book a pilot call'
      ],
      'forgerems': [
        'What does ForgerEMS do?',
        'Download ForgerEMS',
        'How do I verify the SHA-256?',
        'What version is ForgerEMS?'
      ],
      'jaspilite': [
        'What is Jaspilite?',
        'What are Auto, Meld, and Solo?',
        'Is Jaspilite downloadable yet?'
      ],
      'battleverse': [
        'What is Forge BattleVerse?',
        'How does BattleVerse relate to Cinnabar?',
        'Explore the projects'
      ],
      'forgeurworld': [
        'What is ForgeUrWorld Roblox Plugin?',
        'Is ForgeUrWorld available yet?',
        'What is the Studio Intelligence Hub?'
      ],
      'hackmanite': [
        'What is Hackmanite?',
        'Is Hackmanite available yet?',
        'What is the Studio Intelligence Hub?'
      ],
      'alexandrite': [
        'What is Alexandrite?',
        'What is Project Forge?',
        'Explore the projects'
      ],
      'cinnabar': [
        'What is Cinnabar?',
        'Can Cinnabar generate anime videos?',
        'Explore the projects'
      ],
      'project-forge': [
        'What is Project Forge?',
        'What models is FDS researching?',
        'What is the Studio Intelligence Hub?'
      ],
      'state-lines': [
        'What is State Lines?',
        'Is State Lines playable today?',
        'Explore the projects'
      ],
      'devils-country': [
        'What is Devils Country?',
        'What is State Lines?',
        'Explore the projects'
      ]
    };
    return appStarters[ctx.entity] || pageStarters;
  }

  return pageStarters;
}

/** Whether the question just answered was itself a comparison. */
function wasComparisonQuery(q: string): boolean {
  return /\b(difference|compare|versus|vs\.?|different from)\b/.test(q);
}

export function getFollowUpSuggestions(lastQuery: string, actions?: KaylaSafeAction[]): string[] {
  const q = lastQuery.toLowerCase();
  const suggestions = computeFollowUpSuggestions(q, actions);
  // A comparison question was just answered — suggesting "how does it
  // compare?" again would ask the visitor to repeat themselves.
  return wasComparisonQuery(q) ? suggestions.filter((s) => !/compare/i.test(s)) : suggestions;
}

function computeFollowUpSuggestions(q: string, actions?: KaylaSafeAction[]): string[] {
  if (q.includes('hub') || q.includes('pilot') || q.includes('founding') || q.includes('roblox') || q.includes('unreal')) {
    return ['How does a pilot work?', 'Is my code safe?', 'Book a pilot call'];
  }
  if (q.includes('safe') || q.includes('security') || q.includes('soc') || q.includes('certif') || q.includes('trust')) {
    return ['How does a pilot work?', 'Does it work with Cursor?', 'Book a pilot call'];
  }
  if (q.includes('cursor') || q.includes('mcp')) {
    return ['Is my code safe?', 'How does a pilot work?', 'Book a pilot call'];
  }
  if (q.includes('support') || q.includes('donate') || q.includes('contribute') || q.includes('hardware')) {
    return ['What hardware can I donate?', 'What is the Studio Intelligence Hub?', 'Where should I start?'];
  }
  if (q.includes('start') || q.includes('new here') || q.includes('what is fds') || q.includes('mission')) {
    return ['What is the Studio Intelligence Hub?', 'What can I use now?', 'Explore the projects'];
  }
  if (q.includes('forgerems') || q.includes('jaspilite') || q.includes('battleverse') || q.includes('forgeurworld') || q.includes('hackmanite') || q.includes('alexandrite') || q.includes('cinnabar')) {
    return ['Is it publicly downloadable?', 'How does it compare?', 'Explore the projects'];
  }
  if (q.includes('download') || q.includes('release') || q.includes('use now') || q.includes('available')) {
    return ['What is the Studio Intelligence Hub?', 'Explore the projects', 'Where should I start?'];
  }
  if (actions && actions.length > 0) {
    const hasProjectsAction = actions.some(a => a.href === '/projects');
    if (hasProjectsAction) {
      return ['What is the Studio Intelligence Hub?', 'What can I use now?', 'Explore the projects'];
    }
    return ['How does a pilot work?', 'Is my code safe?', 'Book a pilot call'];
  }
  return ['What is the Studio Intelligence Hub?', 'How does a pilot work?', 'Explore the projects'];
}

/** A query that failed and can be resent — surfaced as a "Retry" chip. */
let retryQuery: string | null = null;

function showRetryStarter(query: string): void {
  retryQuery = query;
}

function showFollowUpStarters(query: string, actions?: KaylaSafeAction[]): void {
  const starters = starterPrompts();
  if (!starters) return;
  const followUps = getFollowUpSuggestions(query, actions);
  if (!followUps || followUps.length === 0) return;
  starters.innerHTML = '';

  if (retryQuery) {
    const retry = retryQuery;
    const btn = document.createElement('button');
    btn.className = 'kayla-starter kayla-starter--retry';
    btn.type = 'button';
    btn.textContent = 'Retry';
    btn.setAttribute('aria-label', `Retry: ${retry}`);
    btn.addEventListener('click', () => handleQuery(retry));
    starters.appendChild(btn);
    retryQuery = null;
  }

  for (const fQuery of followUps) {
    const btn = document.createElement('button');
    btn.className = 'kayla-starter';
    btn.type = 'button';
    btn.setAttribute('data-query', fQuery);
    btn.textContent = fQuery;
    btn.addEventListener('click', () => {
      handleQuery(fQuery);
    });
    starters.appendChild(btn);
  }
  starters.style.display = 'flex';
}

function updateStarters(): void {
  const starters = starterPrompts();
  if (!starters) return;

  const contextStarters = getStartersForContext();
  starters.innerHTML = '';

  for (const query of contextStarters) {
    const btn = document.createElement('button');
    btn.className = 'kayla-starter';
    btn.type = 'button';
    btn.setAttribute('data-query', query);
    btn.textContent = query;
    btn.addEventListener('click', () => {
      if (query) handleQuery(query);
    });
    starters.appendChild(btn);
  }
}

async function handleQuery(query: string): Promise<void> {
  if (!query.trim() || isProcessing) return;

  // A previous request may still be settling after a Stop (its abort is
  // delivered asynchronously). Retire it explicitly so its late completion
  // cannot overwrite this turn, and claim the new sequence number first.
  abortController?.abort();
  abortController = null;
  const mySeq = ++requestSeq;
  const isCurrent = (): boolean => mySeq === requestSeq;

  addMessage('user', query);
  setProcessing(true);

  const inp = input();
  if (inp) inp.value = '';

  const starters = starterPrompts();
  if (starters) (starters as HTMLElement).style.display = 'none';

  const controller = new AbortController();
  abortController = controller;
  let streamingActions: KaylaSafeAction[] | undefined;

  // The placeholder is created before the network settles so a slow
  // connection still shows an explicit loading state (plus the Stop control)
  // instead of a silently disabled composer.
  const placeholder = addStreamingMessage();

  try {
    const response = await fetch(`${API_ENDPOINTS.chat}?stream=true`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: query,
        // The just-rendered visitor turn is the request message; sending it
        // again in history duplicated the newest turn for the worker and
        // weakened follow-up resolution. History is strictly prior turns.
        history: getConversationHistory().slice(0, -1),
        context: getPageContext()
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(response.status === 429 ? 'RATE_LIMITED' : `HTTP ${response.status}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('No response body');
    }

    let decoder = new TextDecoder();
    let buffer = '';
    let streamingText = '';
    let streamingSources: KaylaSource[] | undefined;
    let responseMode: KaylaMode = 'local';

    while (true) {
      if (!isCurrent()) {
        // A newer turn has started: stop consuming this stream so its late
        // chunks can never overwrite the newer answer, and release the reader.
        try { await reader.cancel(); } catch { /* already settled */ }
        placeholder?.remove();
        return;
      }
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        let chunk: { type?: string; content?: string; error?: string; errorType?: string; mode?: KaylaMode; routeMode?: string; actions?: KaylaSafeAction[]; sourceLinks?: KaylaSource[]; done?: boolean; replace?: boolean };
        try {
          chunk = JSON.parse(trimmed) as typeof chunk;
        } catch {
          // A malformed transport line cannot be trusted as a response chunk.
          // Skip it without swallowing deliberate terminal failures below.
          continue;
        }

        // The server rejected the model's answer for contradicting canonical
        // FDS data. Discard whatever streamed and show the canonical answer.
        if (chunk.replace) {
          streamingText = chunk.content || '';
          responseMode = chunk.mode || 'local';
          streamingActions = chunk.actions?.filter(a => isActionAllowed(a)) ?? streamingActions;
          streamingSources = chunk.sourceLinks ?? streamingSources;
          updateStreamingMessage(placeholder, streamingText, streamingActions);
          break;
        }

        if (chunk.error) {
          // Route retries and their failures are internal. Throwing here
          // makes the one existing placeholder settle exactly once in the
          // terminal handler below instead of leaving a partial error and
          // then continuing to parse a dead stream.
          throw new Error(chunk.errorType === 'RATE_LIMITED' ? 'RATE_LIMITED' : 'STREAM_FAILED');
        }

        // The wire still carries mode/routeMode for the server's own tests;
        // the UI only reads `mode` for the one visitor-visible distinction
        // left: whether the answer came back unavailable.
        if (chunk.mode) {
          responseMode = chunk.mode;
        }

        if (chunk.actions) {
          streamingActions = chunk.actions.filter(a => isActionAllowed(a));
        }

        if (chunk.sourceLinks) {
          streamingSources = chunk.sourceLinks;
        }

        if (chunk.content) {
          if (!streamingText) updateStatus('responding');
          streamingText += chunk.content;
          updateStreamingMessage(placeholder, streamingText, streamingActions);
        }

        if (chunk.done) {
          break;
        }
      }
    }

    if (!isCurrent()) { placeholder?.remove(); return; }
    if (!streamingText) throw new Error('EMPTY_STREAM');
    // A terminal request always gives the compact status badge back to Ready.
    // A failure remains visible in its single assistant bubble, not as a
    // sticky outage badge that can be mistaken for an active request.
    updateStatus('ready');
    finalizeStreamingMessage(placeholder, streamingText, streamingActions, responseMode, streamingSources);
  } catch (error) {
    // A superseded request must stay silent: the newer turn owns the
    // transcript, the starters, the status badge, and the processing flag.
    if (!isCurrent()) { placeholder?.remove(); return; }
    // The placeholder already holds this turn's bubble: settle the error into
    // it so a failed request leaves exactly one message, not a stuck
    // "Thinking..." plus a second error bubble.
    if ((error as Error).name === 'AbortError') {
      updateStatus('ready');
      finalizeStreamingMessage(placeholder, 'Response cancelled.', undefined, 'local', undefined);
    } else if ((error as Error).message === 'RATE_LIMITED') {
      updateStatus('ready');
      finalizeStreamingMessage(placeholder, 'Kayla has received several requests recently. Please try again a little later.', undefined, 'local', undefined);
      showRetryStarter(query);
    } else {
      updateStatus('ready');
      finalizeStreamingMessage(placeholder, 'Kayla is temporarily unavailable. Please try again shortly.', undefined, 'unavailable', undefined);
      showRetryStarter(query);
    }
  } finally {
    if (!isCurrent()) return;
    setProcessing(false);
    if (abortController === controller) abortController = null;
    showFollowUpStarters(query, streamingActions);
    // Focus is lost when the send button is disabled mid-request; hand it back
    // so a keyboard or screen-reader user can type the next question.
    if (isOpen) input()?.focus();
  }
}

function addStreamingMessage(): HTMLDivElement | null {
  const c = conversation();
  if (!c) return null;

  const bubble = document.createElement('div');
  bubble.className = 'kayla-msg kayla-msg--kayla kayla-msg--streaming';

  const textEl = document.createElement('div');
  textEl.className = 'kayla-msg__text';
  textEl.textContent = 'Thinking...';
  bubble.appendChild(textEl);

  c.appendChild(bubble);
  scrollToBottom();
  return bubble;
}

function updateStreamingMessage(bubble: HTMLDivElement | null, text: string, actions?: KaylaSafeAction[]): void {
  if (!bubble) return;
  const textEl = bubble.querySelector('.kayla-msg__text');
  if (textEl) renderKaylaAnswer(textEl as HTMLElement, text);

  if (actions && actions.length > 0) {
    let actionsEl = bubble.querySelector('.kayla-msg__actions') as HTMLDivElement | null;
    if (!actionsEl) {
      actionsEl = document.createElement('div');
      actionsEl.className = 'kayla-msg__actions';
      bubble.appendChild(actionsEl);
    }
    actionsEl.innerHTML = '';
    for (const action of actions) {
      const btn = document.createElement('button');
      btn.className = 'kayla-action-btn';
      btn.textContent = action.label;
      btn.addEventListener('click', () => executeAction(action));
      actionsEl.appendChild(btn);
    }
  }

  scrollToBottom();
}

function finalizeStreamingMessage(bubble: HTMLDivElement | null, text: string, actions: KaylaSafeAction[] | undefined, _mode: KaylaMode, sources?: KaylaSource[]): void {
  if (!bubble) {
    if (text) {
      addMessage('kayla', text, actions, sources);
    }
    return;
  }

  bubble.classList.remove('kayla-msg--streaming');
  const textEl = bubble.querySelector('.kayla-msg__text');
  if (textEl) renderKaylaAnswer(textEl as HTMLElement, text || "I couldn't find that in the current public FDS knowledge base.");

  if (sources && sources.length > 0) {
    const sourcesEl = buildSourcesRow(sources);
    if (sourcesEl) bubble.appendChild(sourcesEl);
  }

  messages.push({ role: 'kayla', text: text || "I couldn't find that in the current public FDS knowledge base.", actions, sources });
  enforceTranscriptBounds();
}

function toggle(): void {
  const p = panel();
  const l = launcherBtn();
  if (!p || !l) return;
  isOpen = !isOpen;
  if (isOpen) {
    p.hidden = false;
    // Reading a layout property flushes the pre-open styles so the CSS
    // transition still animates. The open state and focus are then applied
    // synchronously: they used to sit inside requestAnimationFrame plus a
    // nested timer, so whenever rAF was throttled — a background tab, reduced
    // power — the panel stayed non-interactive and focus never entered it.
    void p.offsetWidth;
    p.classList.add('kayla-panel--open');
    l.classList.add('kayla-launcher--hidden');
    l.setAttribute('aria-expanded', 'true');
    input()?.focus();
  } else {
    p.classList.remove('kayla-panel--open');
    l.classList.remove('kayla-launcher--hidden');
    l.setAttribute('aria-expanded', 'false');
    setTimeout(() => { if (!isOpen) p.hidden = true; }, 300);
  }
}

function close(): void {
  const p = panel();
  const l = launcherBtn();
  if (!p || !l) return;
  isOpen = false;
  p.classList.remove('kayla-panel--open');
  l.classList.remove('kayla-launcher--hidden');
  l.setAttribute('aria-expanded', 'false');
  l.focus();
  setTimeout(() => { if (!isOpen) p.hidden = true; }, 300);
}

/** Reset the conversation: transcript, starters, pending work, greeting. */
function newChat(): void {
  abortController?.abort();
  abortController = null;
  requestSeq += 1;
  setProcessing(false);
  messages = [];
  retryQuery = null;
  const c = conversation();
  if (c) c.innerHTML = '';
  updateStatus('ready');
  updateStarters();
  const starters = starterPrompts();
  if (starters) starters.style.display = 'flex';
  addGreeting();
  input()?.focus();
}

function addGreeting(): void {
  addMessage('kayla', "Hi, I'm Kayla, the AI assistant for Forger Digital Solutions. Ask me about the FDS Studio Intelligence Hub pilot, code security, supported tools like Cursor, our models and products, or verified releases.");
}

/** Grow the composer to fit pasted or multi-line text, bounded. */
function autogrowComposer(): void {
  const inp = input();
  if (!inp) return;
  inp.style.height = 'auto';
  inp.style.height = `${Math.min(inp.scrollHeight, 140)}px`;
}

function init(): void {
  // The badge starts at the claim-free "Ready" state; it only ever moves to
  // Thinking/Responding/Stopping while a request is live, and to
  // Temporarily unavailable when a completed response proves nothing was
  // served. It never names a lane.
  updateStatus('ready');

  const l = launcherBtn();
  const p = panel();
  if (!l || !p) return;

  l.addEventListener('click', toggle);

  p.querySelectorAll('.kayla-close').forEach((btn) => {
    btn.addEventListener('click', close);
  });

  p.querySelectorAll('.kayla-new-chat').forEach((btn) => {
    btn.addEventListener('click', newChat);
  });

  updateStarters();

  const starters = starterPrompts();
  if (starters) {
    starters.querySelectorAll('.kayla-starter').forEach((btn) => {
      btn.addEventListener('click', () => {
        const query = btn.getAttribute('data-query');
        if (query) handleQuery(query);
      });
    });
  }

  const inp = input();
  const s = sendBtn();
  if (inp && s) {
    const send = () => {
      handleQuery(inp.value);
      inp.style.height = '';
    };
    s.addEventListener('click', send);
    inp.addEventListener('input', autogrowComposer);
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        send();
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen) {
      close();
    } else if (e.key === 'Tab' && isOpen) {
      // The starters row and the stop button are hidden with style.display,
      // not the hidden attribute, so el.hidden alone missed them: the trap
      // computed "last" as an invisible, unfocusable node (typically the
      // stop button once a message had been sent), and a real Tab press from
      // the last visible control never matched it — focus escaped the dialog
      // entirely into the rest of the page. offsetParent is null for any
      // display:none element regardless of how it was hidden.
      const focusable = [...p.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')].filter(el => !el.hidden && el.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  addGreeting();
}

export function initKaylaCopilot(): void {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}
