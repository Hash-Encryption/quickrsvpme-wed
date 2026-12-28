import { buildEdgeOgMeta, escapeHtml, isPreviewCrawler } from '../../src/utils/edge-og';

interface Env {
  ASSETS: { fetch: (request: Request | string) => Promise<Response> };
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
  params: { token?: string };
}

declare class HTMLRewriter {
  on(
    selector: string,
    handlers: {
      element?: (element: {
        setInnerContent: (content: string, options?: { html?: boolean }) => void;
        setAttribute: (name: string, value: string) => void;
        append: (content: string, options?: { html?: boolean }) => void;
      }) => void;
    },
  ): HTMLRewriter;
  transform(response: Response): Response;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env, params } = context;
  const userAgent = request.headers.get('user-agent');

  // Normal human visitors bypass edge RPC completely (zero added latency)
  if (!isPreviewCrawler(userAgent)) {
    return env.ASSETS.fetch(request);
  }

  const indexRequest = new Request(new URL('/index.html', request.url), {
    headers: { Accept: 'text/html' },
  });
  const assetResponse = await env.ASSETS.fetch(indexRequest);

  const token = (params.token ?? '').trim();
  const supabaseUrl = (env.VITE_SUPABASE_URL || env.SUPABASE_URL || '').trim();
  const publishableKey = (env.VITE_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_PUBLISHABLE_KEY || '').trim();

  if (!token || token === 'demo' || !supabaseUrl || !publishableKey) {
    return assetResponse;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1200);

  try {
    const rpcRes = await fetch(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/resolve_invitation`, {
      method: 'POST',
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${publishableKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_token: token }),
      signal: controller.signal,
    });

    if (!rpcRes.ok) {
      return assetResponse;
    }

    const payload = (await rpcRes.json()) as Parameters<typeof buildEdgeOgMeta>[0];
    const origin = new URL(request.url).origin;
    const meta = buildEdgeOgMeta(payload, supabaseUrl, origin, request.url);
    if (!meta) {
      return assetResponse;
    }

    const safeTitle = escapeHtml(meta.title);
    const safeDesc = escapeHtml(meta.description);
    const safeImage = meta.image ? escapeHtml(meta.image) : '';
    const safeUrl = escapeHtml(meta.url);

    const rewritten = new HTMLRewriter()
      .on('title', {
        element(el) {
          el.setInnerContent(safeTitle, { html: false });
        },
      })
      .on('meta[property="og:title"]', {
        element(el) {
          el.setAttribute('content', safeTitle);
        },
      })
      .on('meta[property="og:description"]', {
        element(el) {
          el.setAttribute('content', safeDesc);
        },
      })
      .on('meta[property="og:image"]', {
        element(el) {
          if (safeImage) el.setAttribute('content', safeImage);
        },
      })
      .on('meta[name="twitter:title"]', {
        element(el) {
          el.setAttribute('content', safeTitle);
        },
      })
      .on('meta[name="twitter:description"]', {
        element(el) {
          el.setAttribute('content', safeDesc);
        },
      })
      .on('head', {
        element(el) {
          el.append(
            `<meta property="og:url" content="${safeUrl}" />` +
              (safeImage ? `<meta name="twitter:image" content="${safeImage}" />` : ''),
            { html: true },
          );
        },
      })
      .transform(assetResponse);

    const headers = new Headers(rewritten.headers);
    headers.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
    return new Response(rewritten.body, {
      status: rewritten.status,
      statusText: rewritten.statusText,
      headers,
    });
  } catch {
    return assetResponse;
  } finally {
    clearTimeout(timeout);
  }
}
