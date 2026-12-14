/**
 * Fetch sicuro anti-SSRF per importazione asset C64 da URL remoti verificati (R3.7).
 */

export const ALLOWED_ASSET_HOSTS = [
  'opengameart.org',
  'style64.org',
  'raw.githubusercontent.com',
] as const;

export const ALLOWED_ASSET_MIME_TYPES = new Set([
  'image/png',
  'image/gif',
  'application/json',
  'application/octet-stream',
  'text/plain',
]);

export interface SafeUrlCheckResult {
  ok: boolean;
  reason?: string;
  normalizedUrl?: string;
  hostname?: string;
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === '::1' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) return true;

  // Check IPv4 dotted quad
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    return true; // Blocca qualsiasi IP letterale per richiedere dominio allow-listed
  }

  return false;
}

export function validateSafeAssetUrl(
  rawUrl: string,
  allowedHosts: readonly string[] = ALLOWED_ASSET_HOSTS
): SafeUrlCheckResult {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: 'URL non valido o malformato.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Protocollo non consentito: è richiesto HTTPS.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Credenziali nell’URL non consentite.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrBlockedHost(host)) {
    return { ok: false, reason: `Host bloccato per sicurezza anti-SSRF (${host}).` };
  }

  const allowed = allowedHosts.some((h) => host === h || host.endsWith(`.${h}`));
  if (!allowed) {
    return {
      ok: false,
      reason: `Dominio "${host}" non presente nella allow-list (${allowedHosts.join(', ')}).`,
    };
  }

  return { ok: true, normalizedUrl: parsed.toString(), hostname: host };
}

export async function fetchVerifiedRemoteAsset(
  rawUrl: string,
  options: { timeoutMs?: number; maxBytes?: number; allowedHosts?: readonly string[] } = {}
): Promise<{ ok: true; bytes: Uint8Array; contentType: string; url: string } | { ok: false; error: string }> {
  const check = validateSafeAssetUrl(rawUrl, options.allowedHosts);
  if (!check.ok || !check.normalizedUrl) {
    return { ok: false, error: check.reason || 'URL rifiutato.' };
  }

  const timeoutMs = options.timeoutMs ?? 8000;
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(check.normalizedUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
    });

    if (res.status >= 300 && res.status < 400) {
      return { ok: false, error: 'Redirect HTTP bloccato per sicurezza anti-SSRF.' };
    }
    if (!res.ok) {
      return { ok: false, error: `Download fallito con stato HTTP ${res.status}.` };
    }

    const rawMime = (res.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_ASSET_MIME_TYPES.has(rawMime)) {
      return { ok: false, error: `MIME type non consentito: ${rawMime}` };
    }

    const lenHeader = Number(res.headers.get('content-length') || '0');
    if (lenHeader > maxBytes) {
      return { ok: false, error: `Asset troppo grande (${lenHeader} byte > ${maxBytes}).` };
    }

    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      return { ok: false, error: `Payload oltre il limite di ${maxBytes} byte.` };
    }

    return { ok: true, bytes: buf, contentType: rawMime, url: check.normalizedUrl };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.name === 'AbortError' ? 'Timeout durante il download asset.' : err?.message || 'Errore di rete.',
    };
  } finally {
    clearTimeout(timer);
  }
}
