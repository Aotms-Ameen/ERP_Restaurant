# 🐾 Party Animal

Mobile-first party games for 2–16 players, made for bars and clubs. One phone, passed around the group.
Next.js on Vercel with Postgres (Neon). See [ARCHITECTURE.md](./ARCHITECTURE.md).

## Games
| Game | Status |
| --- | --- |
| Truth or Dare (Newbies / Teen / Adult; internal id `children`) | ✅ Playable |
| 🏁 Animal Race (tap race, heats + final) | ✅ Playable |
| 🃏 Dragon Gate (射龍門, Animal coins) | ✅ Playable |
| 3 slots | 🔒 Coming soon |

## Roles
- **Anyone**: pick a game, enter names, play. Each game gets a room code.
- **Advanced player** (login): open a room by code, watch live, drag-and-drop edit the upcoming questions.
- **Admin** (login): everything above + manage advanced users (create, rename, disable), enable/disable games, list live rooms, audit log.
- v14 **My profile** (`/me`, advanced): game name, favourite animal, recovery email and a small picture. In rooms they create, they join as player 1 with that name/animal/picture. Forgot password → code by email (needs `RESEND_API_KEY` + `RESET_FROM`).
- v15 **Dragon Gate**: shoot the gate with Animal coins on one phone (starting-coins slider 100–1500, default 500; ante 20; bet in 20s up to min(your coins, the pot) or 🔥 Max; advanced players get a discreet 👁 used-cards view; the first player to hit 0 coins drinks and the game ends); server-side dealing and quiet blessed perks; 🎡 Party Star wheel at the end.
- v16 **Dragon Gate**: pick 🪙 Coins or 💵 Real bets (real bets on the table — cards, banners and TRY MY LUCK only, play until End); one-tap ⬇ Low / ⬆ High; 🍺 Get Drink & Hint wheel (true hints from the server); no card is reused in a game — when the pile runs out: Add new decks or End; next game: new decks or keep the current ones. v16.1: card faces show ranks only (no suits). v16.2: wheels ease down onto the server result and magnify the winner; slice labels no longer overlap. v16.3: cards fly in when dealt; wheels cruise for 10s with a countdown and TAP TO STOP, then ease down; the winner (and hint) stay until you tap them. v16.4: shooting card stays with a dramatic GOAL / MISS / DOUBLE / TRIPLE until you tap; then Pay or TRY MY LUCK (the wheel does not start before that); wheel odds float ±10% (min 5%, no % on screen, Everyone sits inside the slice); cruise accelerates and only decelerates after a tap; chicken out is a sip; end titles + Party Animal (most coins, or a wheel in Real bets) shoots first next game with quiet blessed perks.
- v17 **Languages + Drink Responsibly**: EN / 中 (Traditional Chinese, HK-friendly) / ไทย chips at the top of every page. Tap one language, or a second for bilingual in tap order (`GOAL! / 入門！`); max two; remembered in this browser; default EN. Player-facing UI, banners, wheels, Truth or Dare questions and drink texts are translated (custom admin wording stays as typed). Home heading is **Drink Responsibly**; default line is “Drink and play to become the party animal star!” (admin-editable, optional Chinese/Thai fields).

## Run locally
```bash
npm install
DATABASE_URL=postgres://... ADMIN_SETUP_SECRET=... COOKIE_INSECURE=1 npm run dev
```
`COOKIE_INSECURE=1` is only for plain-http localhost. Tables are created automatically on first request.
Create the first admin once at `/setup` (needs `ADMIN_SETUP_SECRET`).

To run it inside the platform (at `/party`, sharing the BiryaniBox Postgres), see
[Run inside BiryaniBox](#run-inside-biryanibox-at-party) below.

## Run inside BiryaniBox at /party

BiryaniBox serves this app on its own origin under `/party`, so for the customer it is one
site: **Games** and **Party** in the navbar, plus a "Party Animal" card on `/games`. The app
keeps its own database, its own login and its own deploy — only the path and the header
change.

### Local preview

1. `npm install` in this folder.
2. `.env.local` (gitignored) — the direct Postgres URL, a scratch schema, and the mount path:

```
DATABASE_URL=postgres://…/postgres?options=-c%20search_path%3Dparty_animal&sslmode=no-verify
ADMIN_SETUP_SECRET=<long random value>
COOKIE_INSECURE=1
NEXT_PUBLIC_BASE_PATH=/party
NEXT_PUBLIC_PARENT_URL=http://localhost:5173
```

3. `npm run dev` → Next on `:3000`, serving `http://localhost:3000/party`.
4. `npm run dev` in `../biryanibox-frontend` → `vite.config.js` proxies `/party` to `:3000`,
   so the real entry point is **http://localhost:5173/party** (and `/games` links to it).

### Database: its own schema, never `public`

`lib/db.js` creates `users`, `sessions`, `rooms`, `audit_log`, `bank_*` … with unqualified
names, and BiryaniBox (Prisma) already owns `public.users` — `CREATE TABLE IF NOT EXISTS
users` would silently match the wrong table and every query would fail on missing columns.
So point `DATABASE_URL` at a schema of its own:

- `options=-c search_path=party_animal` — tables are created and read there; `public` is not
  on the path, so nothing can leak into or out of the Prisma schema.
- Session mode only (port 5432, the `DIRECT_URL` host). Transaction-mode pooling can drop
  the startup `options` packet.
- `sslmode=no-verify` matches how Prisma already reaches this host (`sslmode=require`,
  encrypt without CA verification). For verified transport instead, pass the provider's CA
  as `sslrootcert` and drop `sslmode`.

A dedicated database (its own Neon/Supabase project) is the zero-configuration alternative —
nothing else in this app has to change.

### Production: same origin at /party

1. Deploy this folder as its own Vercel project with `NEXT_PUBLIC_BASE_PATH=/party`,
   `NEXT_PUBLIC_PARENT_URL=https://<your site>`, its `DATABASE_URL` and `ADMIN_SETUP_SECRET`.
2. In `biryanibox-frontend/vercel.json`, add **before** the SPA catch-all rewrite:

```json
{ "source": "/party/:path*", "destination": "https://<party-deployment>.vercel.app/party/:path*" }
```

3. `next.config.mjs` sends `X-Frame-Options: DENY`; this is a navigation, not an iframe embed.
   Leave it unless you deliberately want to embed the games.

### What the /party mount touches

`next/link` and `next/navigation` add the base path themselves. The only hand-built URLs go
through `lib/basePath.js` → `withBase()`: `components/api.js` (every JSON call), the avatar
`<img src>` in `components/party/pics.js`, and the avatar upload in `app/me/page.js`. The
header's "← BiryaniBox" link uses `NEXT_PUBLIC_PARENT_URL` and collapses to its arrow below
480 px.

## Adding a game
Add an entry in `lib/gameSlots.js` (replace a coming-soon slot) and create its page under `app/play/<game-id>/`. The 🎡 end-of-game Party Star wheel is on by default (`wheel: true`): use `components/party/useEndWheel.js` — see "Adding a game" in ARCHITECTURE.md.

## Drink Responsibly
Default home line: *Drink and play to become the party animal star!* (admin can change it). A sip is plenty and water always counts.
