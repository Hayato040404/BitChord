# Mobile alone: the app and its relay in one Cloudflare Worker

This is the deployment that lets a phone listen **without a PC, Raspberry Pi or
tunnel** running anywhere. One Worker serves the static player, the relay
(`/api/yt`, `/api/media`, `/api/lyrics`) and the Automix models from a single
HTTPS origin:

**<https://bitchord.luminous-pantydraco-d01.workers.dev>**

Open it on the phone and (optionally) *Add to Home Screen*. The URL is a
`workers.dev` deployment on the account that was claimed from the temporary
preview account; it is not tied to any process on the Pi.

> **UI pass (2026-12-27):** the mobile chrome now follows Apple Music's iOS
> layout — five tabs (Home, New, Radio, Library, Search), a floating glass tab
> pill and mini player, a transparent scroll-aware top bar, SF Pro on Apple
> devices / Inter elsewhere, and a Radio tab with a featured station. Details
> and measurements are in [`ui-refresh.md`](ui-refresh.md).

## Why this shape

A phone cannot call YouTube Music from a web page directly: YouTube refuses a
foreign `Origin`, and every `googlevideo` URL is bound to the egress IP that
minted it ([`portable-no-extension.md`](portable-no-extension.md)). The old
setup therefore used `pnpm dev` on the Pi, or a Pi relay behind a
`cloudflared` quick tunnel whose `trycloudflare.com` URL died whenever the
tunnel restarted. The Render static site could never host the relay
(YouTube returns `403 Sorry...` to Render's egress).

The Worker does both jobs:

| Path | Served by |
|---|---|
| `/` and assets, `/models/*`, `/assets/ort-wasm-*` | Workers Static Assets (`web/cloudflare/wrangler.jsonc`, 87 files / 51 MB) |
| `/api/yt?url=…` | `shared/src/relay.ts` — InnerTube and YouTube page GETs |
| `/api/media?url=…` | the same relay — audio ranges from the Worker's egress |
| `/api/lyrics?url=…` | the same relay — the allow-listed lyric providers |
| `/heavy/*` | only the lean preview config: proxies the three >5 MiB files from Render |

Because the app and relay share an origin there is no CORS, no extension, no
tunnel and no second server. The Worker's own egress mints the `googlevideo`
URL and then fetches it, so the IP binding is satisfied.

## What was changed for this

- `web/cloudflare/worker.ts` — one Worker: static assets + `handleRelay` +
  `/health` + the optional `/heavy/*` proxy.
- `web/cloudflare/wrangler.jsonc` — full build (25 MiB/file on a claimed
  account; the largest file is the 23.1 MB `beat_this` model).
- `web/cloudflare/wrangler.preview.jsonc` — lean build for a temporary preview
  account's 5 MiB/file limit: `app/dist-lean` plus `/heavy/*`.
- `shared/src/relay.ts`
  - sends `www.youtube.com/youtubei/*` calls to `music.youtube.com` with the
    Music Origin (the real YouTube Music web client does this; from a datacenter
    egress it is accepted far more often than the `www` Origin);
  - refreshes an anonymous `visitorData` via a small `browse` and retries a
    `403` / `LOGIN_REQUIRED` / "page needs to be reloaded" answer with it;
  - short upstream timeouts (3.5 s request, 2.5 s visitor) so a stalled egress
    returns quickly instead of holding the page for 15 s.
- `app/src/playback/youtube/portableEngine.ts`
  - adds `YTMUSIC` (WEB_REMIX) as a fourth client after IOS / VISIONOS /
    ANDROID_VR; when the mobile clients are bot-gated, the Music web client
    still returns `OK` formats;
  - does not mislabel a bot check as an age restriction.
- `app/src/data/music/htmlSearch.ts` + `fetchSearch` in `api.ts` — when the
  InnerTube search is bot-walled, the **public YouTube results page**
  (`/results?search_query=…`, through the relay) is parsed: `ytInitialData`'s
  `videoRenderer`s become playable song rows. InnerTube search remains the
  normal path; the fallback only runs when it fails.
- `app/src/config.ts` (`VITE_HEAVY_ASSET_BASE`), `models.ts` — so the ONNX
  models and ONNX runtime can come from a same-origin `/heavy/` proxy on a
  preview account, or from the Worker itself on a normal account.

## Evidence (2026-12-26, Chrome 155, 1100×850, Worker URL)

- `/health` → `200 ok`; `/models/beat_this_final0_q8.onnx` → 23,138,816 B;
  `/models/vocals_umxhq_int8.onnx` → 9,054,206 B; ONNX wasm → 14,239,897 B,
  from the Worker itself after the full deploy.
- Search "Radiohead Let Down": InnerTube POST `502` (bad egress window) →
  YouTube results HTML `200` (443 KB–1.4 MB) → results shown: *Let Down
  (Remastered) — Radiohead*, *Let Down — Radiohead* covers, etc. This took
  ~10 s when InnerTube first had to time out; on a good egress the normal
  InnerTube call returns in <1 s and never uses the fallback.
- Clicking *Let Down (Remastered)*: IOS player `200 OK` but its media URL
  returned `403`; VISIONOS player `200 OK` (20–23 formats), `/api/media`
  `206 audio/mp4` with `content-range: bytes 0-131071/…`, and the audio
  element advanced (`currentTime` 1.3 → 4.3 s, `duration` 299.3 s). The next
  track was preloaded on the idle deck, as the crossfade/AutoMix pair normally
  does.
- The Pi relay and direct Pi requests also work; the Worker is the deployment
  that needs no Pi.

## Known limits

- **Cloudflare egress is best-effort for YouTube.** The repo already warns
  about this in [`deploy.md`](deploy.md). Periods of minutes are possible where
  InnerTube search `403`s/hangs and *every* player client answers
  `LOGIN_REQUIRED: Sign in to confirm you're not a bot` (or the Worker's
  request times out). The search HTML fallback keeps search usable during those
  windows; playback usually recovers when the window ends (retry / reload).
  A clean residential or VPS egress is the only guaranteed fix; Cloudflare is
  what makes it PC-free and free.
- **Region is wherever the Worker's egress is.** YouTube sees that region
  (the Worker is in Tokyo/NRT here); a track unavailable there cannot be
  played from this relay. The search fallback lists public YouTube results,
  not YouTube Music's curated catalogue.
- **Search fallback returns songs/videos only.** Artists, albums and
  playlists in the fallback are not mapped (those need follow-up InnerTube
  browse calls). Normal InnerTube search still returns all kinds.
- **Signed-in features** use the portable **session file** exported from the
  desktop extension (Settings › YouTube Music › Session File). HTTPS is
  satisfied by `workers.dev`, so `crypto.subtle` works; the cookies stay in
  IndexedDB on the phone and are passed per request. Spotify and Discord still
  need the desktop extension. Listen Together points at
  `https://api.bitchord.kushagrasingh.in`; an invite from another server can
  be entered in the party settings.
- **Real iPhone/Android was not available in this environment.** The evidence
  above is desktop Chrome against the live Worker; the portable engine's HLS
  branch (`supportsHls`) is what an iPhone takes, and it was verified in the
  earlier Pi-relay work. Test on the phone and report anything iOS-specific.
- Automix models are now served by the Worker itself; the first Automix run
  still downloads ~47 MB of models and the 14 MB ONNX wasm.

## Deploying / updating

Wrangler must be logged in to the account that owns the Worker
(`npx wrangler whoami`; the account is `Luminous Pantydraco`; set
`CLOUDFLARE_ACCOUNT_ID` to that account's id if more than one is listed).

```bash
cd web
VITE_RELAY_BASE_URL= \
VITE_PARTY_SERVER_URL=https://api.bitchord.kushagrasingh.in \
  corepack pnpm --filter @bitchord/app build
cd ..
CLOUDFLARE_ACCOUNT_ID=<account id> \
  npx wrangler deploy --config web/cloudflare/wrangler.jsonc
```

`wrangler.jsonc` uploads the full 51 MB build (25 MiB/file limit; 87 assets).
The 51 MB upload takes ~15 s. A temporary preview account has a 5 MiB/file
limit, so the preview path is:

```bash
cd web/app
rm -rf dist-lean && cp -a dist dist-lean
rm -f dist-lean/models/beat_this_final0_q8.onnx \
      dist-lean/models/vocals_umxhq_int8.onnx \
      dist-lean/assets/ort-wasm-simd-threaded-*.wasm
cd ../..
# VITE_HEAVY_ASSET_BASE=/heavy/ in the build above
npx wrangler deploy --temporary --config web/cloudflare/wrangler.preview.jsonc
```

The preview deploy prints a new claim URL; claim it within 60 minutes. The
current deployment is already claimed and no longer uses `dist-lean`/Render.

The clean-up commands for the one-off probe Worker used while testing:

```bash
CLOUDFLARE_ACCOUNT_ID=<account id> npx wrangler delete --name bitchord-probe
```

## Other methods tested (and why they are not the primary path)

- **Render static + Pi relay/tunnel** — the existing 2026-11 deployment. Render
  hosts only static files; its `/api/*` falls through to `index.html`, and
  Render's egress is blocked by YouTube. The Pi had to stay on; the quick
  tunnel's URL is not stable.
- **Cloudflare Pages + Functions** — would work the same as the Worker, but
  the existing `bitchord-8bw.pages.dev` project is stale, has no Functions and
  cannot be updated without Cloudflare auth. The Worker already does it.
- **GitHub Actions runner + Serveo tunnel** — the Azure runner egress is clean:
  InnerTube search/player and `/api/media` returned 200/206, and a relay+tunnel
  job published its URL. But a job is capped at six hours, the URL is random
  and the runner is in the US (so content is seen as US). Useful as an
  emergency fallback, not as an always-on home.
- **Public CORS proxies (19 tested) / Invidious / Piped / Cobalt** — none
  currently provides both search and audio: corsproxy.io wants a key,
  allorigins fails YouTube, codetabs 521, cors.eu.org 403/429; Invidious
  `f5.si` search works but its video and `latest_version` endpoints are
  disabled/Anubis-walled; Piped's only live search instance fails
  `/streams` (500); Cobalt v11 wants JWT (+Turnstile).
- **On-device relay** — Android is viable (Termux `pkg install nodejs`,
  `termux-wake-lock`, loopback relay + static server, or a thin WebView app);
  iPhone is not: a-Shell/iSH suspend with the app, so while Safari is in front
  the server stops and only buffered audio continues. The only clean iPhone
  on-device path is a signed native WKWebView+relay app (needs Xcode/Mac).
- **Orion browser + the BitChord extension on iPhone** — promising and
  unverified; Orion has preliminary Chrome/Firefox extension support, and the
  existing Firefox page-relay content script may avoid Chromium's
  `externally_connectable`. The best hybrid would use the extension only as
  the InnerTube transport and the portable (`IOS`/`VISIONOS`, plain/HLS audio)
  engine for playback so iPhone's lack of full MSE doesn't matter. Needs a
  device spike.
- **YouTube IFrame embed** — plays only a minority of music (official audio /
  VEVO content answered `UNPLAYABLE`, error 150 in tests), shows ads, and is
  out of policy for hidden/background audio-only use; iOS pauses it on lock.
- **PWA/offline** — the app is not a PWA today; offline audio would need the
  PC to pre-download and transfer files, with no online discovery.
