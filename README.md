# PitchCast — Football IPTV & Live Matchday Hub

Self-hostable Football streaming website powered by `https://iptv-org.github.io/iptv/index.m3u`, featuring a Midnight Pitch Stadium dark theme, upcoming & live football fixtures, match telecaster matching, and a built-in SSRF-protected HLS stream proxy.

## Features
- **Football Matchday Center**: Live scores, kickoff countdowns in local timezone, stadium venues, and competition filters across Premier League, UEFA Champions League, La Liga, Serie A, Bundesliga, Ligue 1, Europa League, and MLS.
- **Live Match Telecasters**: Displays official fixture telecasters and matches them directly to playable IPTV broadcaster channels (`beIN Sports`, `CBS Sports Golazo`, `Canal+ Sport`, `Arena Sport`, `DAZN`, `Digi Sport`, `Eleven Sports`, `ESPN`, etc.) in `index.m3u`.
- **Built-In Server HLS Proxy**: Rewrites `.m3u8` manifests and relays segments through `/api/stream/*` so `http://` IPTV streams work over HTTPS without mixed-content or CORS errors, while injecting `#EXTVLCOPT` `User-Agent` and `Referer` headers securely.
- **SSRF Protection**: Blocks private, loopback, and metadata IP ranges (`127.0.0.0/8`, RFC1918, `169.254.169.254`) and uses HMAC-signed segment asset tokens.
- **Channel Directory**: Defaults to Football networks (`~140+` channels), with instant tabs for All Sports (`~527` channels), All M3U Categories, country/quality filters, stream signal probing, `localStorage` favorites, and optional custom M3U URL loading.

## Quick Start (Local Development)

```bash
npm install
npm run dev
```
- Frontend dev server: `http://localhost:5173`
- Backend API & HLS proxy: `http://localhost:3000`

## Production Build (Node.js)

```bash
npm run build
npm start
```
The production Express server serves both the compiled SPA (`dist/client`) and `/api/*` on `PORT` (default `3000`).

## Hosting on a Server (Docker Compose)

1. Copy `.env.example` to `.env` and set a strong `PROXY_HMAC_SECRET`:
   ```bash
   cp .env.example .env
   ```
2. Start with Docker Compose:
   ```bash
   docker compose up -d --build
   ```
3. (Recommended) Put **Nginx + Certbot HTTPS** in front of port `3000` using [nginx.conf.example](nginx.conf.example) (`proxy_buffering off;` keeps HLS playback smooth).

## Scripts
- `npm test` — Run backend parser, SSRF/proxy, and match-telecaster unit tests
- `npm run typecheck` — Typecheck both client and server TypeScript
- `npm run build` — Build production client bundle and server JS
