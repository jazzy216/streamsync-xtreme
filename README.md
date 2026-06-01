# StreamSync Xtreme

An XTREME, M3U / Xtream Codes single-stream playlist player. Log in with your
username + password (or paste an M3U URL / upload a file), browse channels by
group, search, favorite, and stream — HLS, MP4 and more, handled automatically.

```
streamsync-xtreme/
├── index.html      # the entire app (single file, no build step)
└── api/
    └── proxy.js    # serverless CORS + HLS proxy (makes remote streams work)
```

## Why the proxy

A browser can't directly load most IPTV playlists or streams: the servers don't
send CORS headers, and many serve plain HTTP. `api/proxy.js` runs server-side,
fetches the content for you, adds the CORS headers, and rewrites HLS manifests so
the video segments also flow through it. The app calls it at `/api/proxy?url=…`
(the "Route through built-in proxy" toggle, on by default).

## Deploy to Vercel (matches GitHub + Vercel flow)

1. Push this folder to a GitHub repo.
2. In Vercel: **New Project → Import** the repo → **Deploy**. No config needed —
   Vercel serves `index.html` statically and turns `api/proxy.js` into a function.
3. Open the URL, log in, stream.

Or from the CLI: `npm i -g vercel` then `vercel` in this folder.

## Deploy to Cloud Run (like the original)

Serve the folder with any static server and expose `/api/proxy` via the same
function logic (e.g. a tiny Express/Hono wrapper around `proxy.js`). Vercel is the
fastest path for the file layout above.

## Local quick test

The **Upload** tab loads a local `.m3u` file with zero network calls — the most
reliable way to verify the player before wiring up a live server.

## Locking down the proxy (recommended for public deploys)

`api/proxy.js` is an open relay by default. Set a Vercel env var to restrict it:

```
ALLOW_HOSTS = your-iptv-host.com,another-host.com
```

## Notes

- Favorites & recents are stored on each device; the login itself is the
  cross-device sync (same credentials → same playlist anywhere).
- Built with hls.js + vanilla JS. No tracking, no dependencies to install.
