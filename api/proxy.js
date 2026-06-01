// api/proxy.js — StreamSync Xtreme CORS proxy (Vercel Node serverless function)
//
// Fetches a remote URL server-side and returns it with permissive CORS headers,
// so the browser player can load playlists, HLS manifests, and stream segments.
// For .m3u8 manifests it rewrites every inner URL to also flow through this proxy,
// which is what makes live HLS playback work from a browser.
//
// SECURITY NOTE: this is an open relay by design. For a public deploy you should
// lock it down — e.g. restrict to your own host via the ALLOW_HOSTS env var below,
// or put it behind auth. Fine for personal/private use as-is.

const ALLOW_HOSTS = (process.env.ALLOW_HOSTS || '')   // optional comma-separated allowlist
  .split(',').map(s => s.trim()).filter(Boolean);

export default async function handler(req, res) {
  // CORS preflight + headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range,Content-Type');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Length,Content-Range,Accept-Ranges');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }

  const target = req.query.url;
  if (!target) { res.status(400).json({ error: 'missing ?url=' }); return; }

  let url;
  try { url = new URL(target); } catch { res.status(400).json({ error: 'invalid url' }); return; }
  if (!/^https?:$/.test(url.protocol)) { res.status(400).json({ error: 'protocol not allowed' }); return; }
  if (ALLOW_HOSTS.length && !ALLOW_HOSTS.includes(url.hostname)) {
    res.status(403).json({ error: 'host not in ALLOW_HOSTS' }); return;
  }

  const headers = {
    'User-Agent': req.headers['user-agent'] || 'Mozilla/5.0 (StreamSync Xtreme)',
    'Accept': '*/*',
  };
  if (req.headers.range) headers['Range'] = req.headers.range;

  let upstream;
  try {
    upstream = await fetch(url.toString(), { headers, redirect: 'follow' });
  } catch (e) {
    res.status(502).json({ error: 'upstream fetch failed', detail: String(e) });
    return;
  }

  const ct = upstream.headers.get('content-type') || '';
  const isManifest =
    /mpegurl|x-mpegurl|vnd\.apple/i.test(ct) || /\.m3u8(\?|$)/i.test(url.pathname) || /\.m3u(\?|$)/i.test(url.pathname);

  res.status(upstream.status);
  const cr = upstream.headers.get('content-range'); if (cr) res.setHeader('Content-Range', cr);
  const ar = upstream.headers.get('accept-ranges'); if (ar) res.setHeader('Accept-Ranges', ar);
  res.setHeader('Cache-Control', 'no-store');

  if (isManifest) {
    let text = await upstream.text();
    const wrap = (u) => {
      try { return '/api/proxy?url=' + encodeURIComponent(new URL(u, url).toString()); }
      catch { return u; }
    };
    text = text.split('\n').map((line) => {
      const l = line.trim();
      if (!l) return line;
      if (l.startsWith('#')) {
        // rewrite URI="..." attributes (EXT-X-KEY, EXT-X-MEDIA, EXT-X-MAP, etc.)
        return line.replace(/URI="([^"]+)"/g, (_, u) => `URI="${wrap(u)}"`);
      }
      return wrap(l); // segment / variant playlist line
    }).join('\n');
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.send(text);
    return;
  }

  // binary / other passthrough (.ts segments, logos, mp4, etc.)
  res.setHeader('Content-Type', ct || 'application/octet-stream');
  const buf = Buffer.from(await upstream.arrayBuffer());
  res.send(buf);
}
