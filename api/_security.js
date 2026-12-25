const DEFAULT_ALLOWED_ORIGINS = [
  'https://umara.ajscompany.id',
  'https://www.umara.ajscompany.id',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

function getAllowedOrigins() {
  const extra = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_ALLOWED_ORIGINS, ...extra]));
}

export function applyCors(req, res, allowAuthorization = false) {
  const allowed = getAllowedOrigins();
  const origin = (req.headers?.origin || '').replace(/\/+$/, '');

  if (origin && allowed.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else if (!origin) {
    res.setHeader('Access-Control-Allow-Origin', allowed[0]);
  }

  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    allowAuthorization ? 'Content-Type, Authorization' : 'Content-Type',
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

export function sanitizeWebBaseUrl(rawOrigin, hostHeader) {
  const allowed = getAllowedOrigins();
  const candidate = String(rawOrigin || '').trim().replace(/\/+$/, '');
  if (candidate && allowed.includes(candidate)) {
    return candidate;
  }
  const host = String(hostHeader || '').trim();
  if (host) {
    const scheme = host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https';
    const derived = `${scheme}://${host}`;
    if (allowed.includes(derived)) {
      return derived;
    }
  }
  return DEFAULT_ALLOWED_ORIGINS[0];
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function parseJsonBody(req) {
  if (req.body) {
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body);
      } catch {
        return {};
      }
    }
    return req.body;
  }
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) {
        req.destroy();
        resolve({});
      }
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}
