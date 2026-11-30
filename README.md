# GAME BOX

A bilingual, static game catalogue published with GitHub Pages. Game pages link directly to official publishers.

## Download activity backend

Analytics uses Cloudflare D1 through a deployed Cloudflare Worker. The database is named `gamebox-analytics`; the click table and indexes are installed, and the Worker is bound using `DB`.

The public endpoint is configured in `analytics-config.js`. It records the game ID and date when a visitor selects an official publisher download button. This measures download-button activity, not completed file downloads; visitor identity is not stored. The Worker health endpoint is `https://game-box-analytics.nour0112736754.workers.dev/health`.

The private statistics dashboard is served by the same Cloudflare Worker at `/dashboard`. It reads aggregate daily and per-game download-button activity from D1, with daily dates calculated using Africa/Cairo time. The report supports 7, 30, and 90-day ranges, compares each range with the previous one, and shows an activity chart, daily average, and game ranking. Access requires the `DASHBOARD_PASSWORD` Worker secret. The Worker applies approximate Cloudflare rate limits of 30 download-event requests/minute and 5 login attempts/minute per client key; the key is a SHA-256 digest of the client IP, and the raw IP is not written to D1. These limits are approximate and per Cloudflare location. The homepage hero video autoplays muted and loops; it is about 33 MB, so it can take time and data to load, especially on mobile.

## Pages
- index.html — home
- all-games.html — browse and filter all games
- categories.html — category browser
- trending.html — curated popular picks
- game-details.html?game=... — game details

More backend details are in `cloudflare/SETUP_AR.md`.

Before publishing a Worker update, use Wrangler 4.36.0 or later, make sure its password secret is set with `npx wrangler secret put DASHBOARD_PASSWORD`, then deploy from the `cloudflare` folder. Configure unique rate-limit namespace IDs for your Cloudflare account if these IDs are already in use. Never put the dashboard password in a website file or ZIP archive.
