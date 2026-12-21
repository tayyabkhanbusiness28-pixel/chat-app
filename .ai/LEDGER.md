# Rolling Change Ledger (Hot Window: Max 15 Entries)

> **AI Rule**: Read this file to see recent changes without exhausting tokens.
> Older entries auto-rotate to `.ai/ledger-archive/YYYY-MM.jsonl`. Never let this file exceed 15 rows.

| Timestamp (UTC) | Git | Kind | Summary | Connector / Technique | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 2026-12-20T15:50:46Z | 1d678aa | fix | Fixed Vercel EROFS read-only filesystem upload error by adding MediaAsset MongoDB fallback and GET /api/media/[id] | `mongodb-media-fallback` | verified |
| 2026-12-20T15:56:02Z | 75598ad | fix | Fixed Unauthorized stale-session trap: cleared invalid cookies in /api/auth/me, stopped proxy redirect on auth pages, trimmed JWT_SECRET, and added 401 session recovery in AuthContext | `jwt-auth` | verified |
| 2026-12-20T16:04:39Z | 2a91a43 | learn | Learned technique serverless-rest-webrtc-signaling-fallback: REST CallSignal fallback for WebRTC calls on serverless hosts | `rest-call-signaling-fallback` | verified |
| 2026-12-20T16:04:40Z | 2a91a43 | fix | Fixed Socket.IO connection required for calls error on Vercel by adding CallSignal TTL model, /api/calls/signal fallback, and CallProvider polling | `rest-call-signaling-fallback` | verified |
| 2026-12-20T16:27:49Z | 43520ea | ui | Redesigned ChatWave UI to match reference mockup: NavRail, floating Search/Groups/People cards, green unread pills, rounded chat bubbles, and pill composer | `browser-console-meta` | verified |
| 2026-12-20T16:33:35Z | 3cb36b5 | ui | Redesigned ChatWave UI to floating 4-panel SaaS layout: vertical indigo icon rail, Search card, split Groups & People cards with green unread pills, clean chat bubbles, and pill composer | `browser-console-meta` | verified |
| 2026-12-20T16:42:23Z | 57032c3 | learn | Learned technique nextjs16-client-date-in-effect: Move new Date() into useEffect in cacheComponents Client Components | `cli-self-test` | verified |
| 2026-12-20T16:42:24Z | 57032c3 | ui | Redesigned /dashboard and /api/dashboard with real MongoDB pill-bar growth chart, KPI strips, call metrics, monthly volume, week calendar, and engagement donut | `browser-console-meta` | verified |
| 2026-12-20T16:49:41Z | f25db00 | feat | Built ChatWave Professional Analytics Dashboard with Recharts, MongoDB aggregations, Socket.IO live presence, storage & call analytics, RBAC, search/pagination, and CSV export | `mongodb-mongoose` | verified |
| 2026-12-20T16:57:12Z | 28432e8 | chore | Upgraded ChatWave Call History page with search, pagination, DELETE soft-purge, Socket.IO presence, and light/dark UI | `rolling-ledger-connector` | verified |
| 2026-12-20T17:13:03Z | 8419b8a | chore | Implemented CallHistory schema, shared service/handlers, /api/call-history & /api/calls CRUD+pagination+search+soft-delete routes, and upgraded /calls UI with white/purple theme, search, skeletons, and live Socket.IO updates | `rolling-ledger-connector` | verified |
| 2026-12-20T17:41:47Z | 42efd84 | chore | Completed full ChatWave suite: 24h Status system (models/APIs/viewer/creator/privacy/Socket.IO), Contact sync, UploadThing connector, Zustand sidebar tabs + online strip, emoji-picker-react, RHF+Zod auth, and Call History clear+date-grouping | `rolling-ledger-connector` | verified |
| 2026-12-21T16:04:47Z | 53be9a5 | learn | Learned technique vercel-webrtc-turn-and-ordered-rest-signaling: Fix live Vercel WebRTC audio/video calling across NATs and serverless signaling | `rest-call-signaling-fallback` | verified |
| 2026-12-21T16:04:48Z | 53be9a5 | chore | Fixed live Vercel WebRTC audio & video calls: health-probe Socket fallback, multi-STUN + dynamic Metered/Cloudflare TURN support, stale-busy auto-expiry, ordered ICE batching, 350ms non-overlapping polling, REST group calls, and explicit media.play() + autoplay unlock | `rolling-ledger-connector` | verified |
| 2026-12-21T16:15:36Z | 53313c1 | chore | Fixed Direct P2P failed error on Vercel: added connecting state + delayed ICE-restart recovery, TurnConfig DB model, /api/calls/turn-config, Metered/Cloudflare/Twilio/Custom TURN resolver, and in-app Settings TURN Relay setup | `rolling-ledger-connector` | verified |
