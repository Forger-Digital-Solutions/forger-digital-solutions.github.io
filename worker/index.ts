import { handleKaylaChat, streamKaylaChat, type KaylaEndpointConfig } from '../src/lib/kayla/handler';
import { createKaylaConfig, getAllowedOrigins, getOpsToken, getRateLimitSalt, getRouteSpecs, type KaylaEnv } from '../src/lib/kayla/config';
import { isOriginAllowed, buildCorsHeaders, type CorsOptions } from '../src/lib/kayla/cors';
import { evaluateRoutePolicy, ZERO_COST_POLICY } from '../src/lib/kayla/model-policy';
import { KaylaAbuseGuard, createLimiterIdentifier } from './abuse-guard';
import type { KaylaDiagnostics } from '../src/lib/kayla/diagnostics';
import { getCanonicalKnowledgeVersion } from '../src/data/kayla/canonical-registry';

interface DurableStub { fetch(request: Request | string, init?: RequestInit): Promise<Response>; }
interface DurableNamespace { idFromName(name: string): unknown; get(id: unknown): DurableStub; }
interface WorkerEnv extends KaylaEnv { ABUSE_GUARD: DurableNamespace; KAYLA_RATE_LIMIT_SALT?: string; KAYLA_DEBUG?: string; }
interface ExecutionContextLike { waitUntil(promise: Promise<unknown>): void; }
interface RequestLog { requestId: string; route: string; status: number; responseMode: string; retrievalCount?: number; providerResult?: string; durationMs: number; rateLimit: string; }

const SECURITY_HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };

export { KaylaAbuseGuard };

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContextLike): Promise<Response> {
    const started = Date.now();
    const requestId = crypto.randomUUID();
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const allowedOrigins = getAllowedOrigins(env);
    const corsOptions: CorsOptions = { allowedOrigins, allowedMethods: ['GET', 'POST', 'OPTIONS'], allowedHeaders: ['Content-Type'], maxAge: 3600 };
    const finalize = (response: Response, responseMode: string, rateLimit = 'not_checked'): Response => {
      const headers = new Headers(response.headers);
      Object.entries(SECURITY_HEADERS).forEach(([key, value]) => headers.set(key, value));
      // Kayla 2.0: no X-Request-ID on the wire. The id still exists — it is
      // logged server-side for correlation — but the public contract is that
      // nothing internal, even an opaque correlation id, reaches the visitor.
      Object.entries(buildCorsHeaders(origin, corsOptions)).forEach(([key, value]) => headers.set(key, value));
      const output = new Response(response.body, { status: response.status, statusText: response.statusText, headers });
      ctx.waitUntil(logSafe({ requestId, route: url.pathname, status: response.status, responseMode, durationMs: Date.now() - started, rateLimit }, env));
      return output;
    };
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

    if (request.method === 'OPTIONS') {
      if (!origin || !isOriginAllowed(origin, allowedOrigins)) return finalize(json({ error: 'Origin not allowed' }, 403), 'cors_blocked');
      return finalize(new Response(null, { status: 204 }), 'preflight');
    }
    if (origin && !isOriginAllowed(origin, allowedOrigins)) return finalize(json({ error: 'Origin not allowed', errorType: 'CORS_ERROR' }, 403), 'cors_blocked');

    const config = createKaylaConfig(env);
    const routes = getRouteSpecs(env);
    const admitted = routes.filter(route => evaluateRoutePolicy(route).eligible);
    const limiterReady = Boolean(env.ABUSE_GUARD && getRateLimitSalt(env).length >= 16);

    if (url.pathname === '/api/kayla/health') {
      if (request.method !== 'GET') return finalize(json({ error: 'Method not allowed' }, 405), 'rejected');
      // Kayla 2.0 public contract: a liveness signal only. Provider names,
      // route ids, quota counters, and the daily budget are operator data —
      // they never appear in the public response. The detailed body is gated
      // behind KAYLA_OPS_TOKEN so an operator can still inspect them.
      const opsToken = getOpsToken(env);
      const isOps = opsToken.length > 0 && request.headers.get('X-Kayla-Ops') === opsToken;
      if (!isOps) {
        return finalize(json({ status: limiterReady ? 'ok' : 'degraded', streaming: true }), 'health');
      }
      // Whether the shared daily allowance still has room is the difference
      // between "the model lane is available" and "the model lane is dark for
      // everyone until UTC midnight". aiAvailable claimed the former while the
      // latter was true, which is what made the Phase 6 gap so hard to read.
      const budget = await readAIBudget(env, config.aiDailyRequestLimit);
      const anyEligible = admitted.length > 0;
      return finalize(json({
        status: limiterReady ? 'ok' : 'degraded', knowledgeReady: true,
        knowledgeVersion: getCanonicalKnowledgeVersion(),
        aiEnabled: config.enabled, aiConfigured: config.enabled && anyEligible,
        aiAvailable: config.enabled && anyEligible && budget.remaining > 0,
        aiConfiguredButExhausted: config.enabled && anyEligible && budget.remaining <= 0,
        aiDailyLimit: budget.limit, aiDailyUsed: budget.used, aiDailyRemaining: budget.remaining,
        routes: admitted.map(route => route.id), routesConfigured: routes.length,
        modelPolicy: ZERO_COST_POLICY.toLowerCase().replaceAll('_', '-'),
        streaming: true, rateLimiter: limiterReady ? 'ready' : 'unavailable', mode: 'production'
      }), 'health');
    }

    // --- FDS Arcade Public Beta: Privacy-Conscious Telemetry & Private Feedback ---
    if (url.pathname === '/api/arcade/stats') {
      if (request.method !== 'GET') return finalize(json({ error: 'Method not allowed' }, 405), 'rejected');
      const opsToken = getOpsToken(env);
      const isOps = opsToken.length > 0 && request.headers.get('X-Kayla-Ops') === opsToken;
      if (!isOps) return finalize(json({ error: 'Forbidden' }, 403), 'rejected');
      if (!env.ABUSE_GUARD) return finalize(json({ error: 'Storage unavailable' }, 503), 'guard_unavailable');
      const store = env.ABUSE_GUARD.get(env.ABUSE_GUARD.idFromName('arcade-beta-store'));
      const res = await store.fetch('https://guard.invalid/arcade-stats');
      return finalize(new Response(await res.text(), { status: res.status, headers: { 'Content-Type': 'application/json; charset=utf-8' } }), 'arcade_stats');
    }

    if (url.pathname === '/api/arcade/feedback' || url.pathname === '/api/arcade/telemetry') {
      if (request.method !== 'POST') return finalize(json({ error: 'Method not allowed' }, 405), 'rejected');
      if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) {
        return finalize(json({ error: 'Content-Type must be application/json' }, 415), 'rejected');
      }
      const maxBytes = url.pathname === '/api/arcade/feedback' ? 8192 : 2048;
      let rawBody: string;
      try { rawBody = await request.text(); } catch { return finalize(json({ error: 'Unable to read request' }, 400), 'rejected'); }
      if (new TextEncoder().encode(rawBody).byteLength > maxBytes) {
        return finalize(json({ error: 'Payload too large' }, 413), 'rejected');
      }
      let payload: Record<string, unknown>;
      try {
        const parsed = JSON.parse(rawBody);
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('object');
        payload = parsed as Record<string, unknown>;
      } catch {
        return finalize(json({ error: 'Invalid JSON' }, 400), 'rejected');
      }
      const rawIp = request.headers.get('CF-Connecting-IP') || (isLoopbackHost(url.hostname) ? 'local-loopback' : '');
      const limiterId = await createLimiterIdentifier(getRateLimitSalt(env), rawIp);
      if (!limiterId || !env.ABUSE_GUARD) {
        return finalize(json({ error: 'Service temporarily unavailable' }, 503), 'guard_unavailable', 'unavailable');
      }
      const isFeedback = url.pathname === '/api/arcade/feedback';
      const rlStub = env.ABUSE_GUARD.get(env.ABUSE_GUARD.idFromName(`${isFeedback ? 'arcade-fb' : 'arcade-tel'}:${limiterId}`));
      const allowed = await safeAllowance(
        rlStub,
        '/rate',
        isFeedback ? { minuteLimit: 3, hourLimit: 15 } : { minuteLimit: 25, hourLimit: 250 },
        false,
      );
      if (!allowed) {
        return finalize(json({ error: 'Too many requests. Please wait a moment before sending again.' }, 429), 'rate_limited', 'blocked');
      }
      const store = env.ABUSE_GUARD.get(env.ABUSE_GUARD.idFromName('arcade-beta-store'));
      const storePath = isFeedback ? '/arcade-feedback' : '/arcade-telemetry';
      const doRes = await store.fetch(`https://guard.invalid${storePath}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, id: requestId }),
      });
      return finalize(
        new Response(await doRes.text(), { status: doRes.status, headers: { 'Content-Type': 'application/json; charset=utf-8' } }),
        isFeedback ? 'arcade_feedback' : 'arcade_telemetry',
        'checked',
      );
    }

    if (url.pathname !== '/api/kayla/chat') return finalize(json({ error: 'Not Found', errorType: 'NOT_FOUND' }, 404), 'not_found');
    if (request.method !== 'POST') return finalize(json({ error: 'Method not allowed', errorType: 'METHOD_NOT_ALLOWED' }, 405), 'rejected');
    if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) return finalize(json({ error: 'Content-Type must be application/json', errorType: 'VALIDATION_ERROR' }, 415), 'rejected');

    const contentLength = Number(request.headers.get('Content-Length') || '0');
    if (contentLength > config.maxPayloadBytes) return finalize(json({ error: 'Payload too large', errorType: 'VALIDATION_ERROR' }, 413), 'rejected');
    let bodyText: string;
    try { bodyText = await request.text(); } catch { return finalize(json({ error: 'Unable to read request', errorType: 'VALIDATION_ERROR' }, 400), 'rejected'); }
    if (new TextEncoder().encode(bodyText).byteLength > config.maxPayloadBytes) return finalize(json({ error: 'Payload too large', errorType: 'VALIDATION_ERROR' }, 413), 'rejected');
    let body: unknown;
    try { body = JSON.parse(bodyText); } catch { return finalize(json({ error: 'Invalid JSON', errorType: 'VALIDATION_ERROR' }, 400), 'rejected'); }

    // Cloudflare supplies CF-Connecting-IP in production. Miniflare does not,
    // so permit one deterministic loopback identity only on an actual loopback
    // hostname; every non-loopback deployment still fails closed without it.
    const rawIp = request.headers.get('CF-Connecting-IP') || (isLoopbackHost(url.hostname) ? 'local-loopback' : '');
    const limiterId = await createLimiterIdentifier(getRateLimitSalt(env), rawIp);
    if (!limiterId || !env.ABUSE_GUARD) return finalize(json({ error: 'Kayla is temporarily unavailable. Please try again later.', errorType: 'SERVICE_UNAVAILABLE' }, 503), 'guard_unavailable', 'unavailable');
    const rateStub = env.ABUSE_GUARD.get(env.ABUSE_GUARD.idFromName(`client:${limiterId}`));
    const globalStub = env.ABUSE_GUARD.get(env.ABUSE_GUARD.idFromName('global-ai-budget'));
    const concurrencyStub = env.ABUSE_GUARD.get(env.ABUSE_GUARD.idFromName('global-concurrency'));

    // Kayla 2.0: an inference request needs both the shared daily budget and
    // a global in-flight slot. The lease id is the same correlation id minted
    // for logging; released in finally so aborts and crashes cannot pin the
    // ceiling down, and the DO-side TTL self-heals a lease that never got
    // released at all.
    const leaseId = requestId;
    const releaseLease = () => { try { concurrencyStub.fetch('https://guard.invalid/concurrency-release', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: leaseId }) }).catch(() => {}); } catch { /* release is best-effort; the TTL self-heals */ } };
    const consumeAIAllowance = async () => {
      const budget = await safeAllowance(globalStub, '/ai-budget', { limit: config.aiDailyRequestLimit }, false);
      if (!budget) return false;
      return safeAllowance(concurrencyStub, '/concurrency-acquire', { limit: 8, id: leaseId }, false);
    };

    // Consume the per-client allowance once, at the edge, so the streaming and
    // JSON paths agree. Previously the stream consumed it inside the generator
    // and reported exhaustion as HTTP 200 with an error body, which the browser
    // rendered as an AI outage instead of a rate limit.
    const requestAllowed = await safeAllowance(rateStub, '/rate', { minuteLimit: config.rateLimitPerMinute, hourLimit: config.rateLimitPerHour }, false);
    if (!requestAllowed) {
      return finalize(json({ error: 'Kayla has answered several questions from this connection recently. Please try again in a minute.', errorType: 'RATE_LIMITED' }, 429), 'rate_limited', 'blocked');
    }

    // Operator-facing only. Correlates to the visitor's X-Request-ID header so
    // a reported problem can be traced without logging what they typed.
    const emitDiagnostics = (diagnostics: KaylaDiagnostics): void => {
      try {
        console.log(JSON.stringify({
          event: 'kayla_request_diagnostics',
          requestId,
          knowledgeVersion: getCanonicalKnowledgeVersion(),
          durationMs: Date.now() - started,
          ...diagnostics
        }));
      } catch { /* logging must never break a response */ }
    };

    const endpointConfig: KaylaEndpointConfig = {
      providerConfig: {
        provider: config.provider,
        model: config.model,
        apiKey: config.apiKey,
        timeoutMs: config.requestTimeoutMs,
        routes
      },
      kaylaConfig: config, consumeRequestAllowance: async () => true, consumeAIAllowance,
      onDiagnostics: emitDiagnostics
    };
    const stream = url.searchParams.get('stream') === 'true';
    if (stream) {
      const readable = new ReadableStream({ async start(controller) {
        try { for await (const chunk of streamKaylaChat(body, endpointConfig)) controller.enqueue(new TextEncoder().encode(`${chunk}\n`)); }
        catch { controller.enqueue(new TextEncoder().encode(`${JSON.stringify({ content: 'Kayla is temporarily unavailable. Please try again later.', mode: 'local', done: true })}\n`)); }
        finally { controller.close(); releaseLease(); }
      }});
      return finalize(new Response(readable, { status: 200, headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'X-Accel-Buffering': 'no' } }), 'stream', 'checked');
    }
    try {
      const { status, response } = await handleKaylaChat(body, endpointConfig);
      return finalize(json(response, status), 'mode' in response ? response.mode : 'rejected', 'checked');
    } finally {
      releaseLease();
    }
  }
};

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]';
}

/**
 * Read the shared daily AI allowance without consuming it. Fails soft: a
 * guard that cannot be read must not take the health endpoint down with it.
 */
async function readAIBudget(env: WorkerEnv, limit: number): Promise<{ limit: number; used: number; remaining: number }> {
  if (!env.ABUSE_GUARD) return { limit, used: 0, remaining: limit };
  try {
    const stub = env.ABUSE_GUARD.get(env.ABUSE_GUARD.idFromName('global-ai-budget'));
    const response = await stub.fetch('https://guard.invalid/ai-budget-status');
    if (!response.ok) return { limit, used: 0, remaining: limit };
    const state = await response.json() as { day?: string | null; count?: number };
    const today = new Date().toISOString().slice(0, 10);
    const used = state.day === today ? Number(state.count) || 0 : 0;
    return { limit, used, remaining: Math.max(0, limit - used) };
  } catch {
    return { limit, used: 0, remaining: limit };
  }
}

async function safeAllowance(stub: DurableStub, path: string, body: Record<string, unknown>, fallback: boolean): Promise<boolean> {
  try { const response = await stub.fetch(`https://guard.invalid${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return response.ok && Boolean((await response.json() as { allowed?: boolean }).allowed); }
  catch { return fallback; }
}
async function logSafe(entry: RequestLog, env: WorkerEnv): Promise<void> {
  console.log(JSON.stringify(entry));
  if (env.KAYLA_DEBUG === 'true') console.debug(JSON.stringify({ requestId: entry.requestId, event: 'request_complete' }));
}
