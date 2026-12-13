# Architecture

**Party Animal** (repo/project `party-games`) is a single **Next.js 16 (App Router)** app on **Vercel**. The pages run in the
phone's browser, the API runs as Vercel Functions (Node.js), and all state lives in
**Postgres (Neon, via the Vercel Marketplace)**. Nothing secret is stored in the repo.

```mermaid
flowchart LR
  subgraph Browser["📱 Phone / browser"]
    P["Player screen /play/truth-or-dare<br/>open animal list + 🐾 Animals box, 3D flip card, heat meter,<br/>surprise cards, timers, Chicken out 🐔 (only after the card is revealed, v10), running party animals, confetti results<br/>v12: collapsed ⭐ perk dropdown, 🎡 next-star wheel on results (v12b: EVERY room)<br/>v13: animal emoji + name for every “who”, titles first, Newbies label, glowing gender pick"]
    A["Advanced player /room/[code]<br/>live view, queue editor, quick categories,<br/>global drinks + surprise cards + Human items + animal pool<br/>/room landing (v10): ⚡ race speed sliders + global editors<br/>v11: ➕ New Truth or Dare / Animal Race room (?host=1) + ⭐ Party Star popup once per login"]
    RC["🏁 Animal Race /play/animal-race<br/>setup (Normal / Adult mode) + Meet the animals, heats + final,<br/>RaceBoard: 2 canvases (static bg + 1 rAF canvas), sized to the REAL visible box (v12: min of visualViewport / 100svh / innerHeight − safe areas − 12 px; map scaled to fit if Safari bars appear mid-race), 🏊 party-pool goal + splash, random equal-length crossing tracks<br/>(offset crossings), maps built in a Web Worker ahead of time,<br/>🤠 hunters with spotlights + health bars, everyone hides in 🌿, crashes 💥 / 💕 babies (shields),<br/>3-2-1 countdown, ⚡ FREEZE! warning, haptics, Adult day/night + rain/lightning/wind,<br/>ALL race logic on the phone (lib/race/*)<br/>v12b: 🎡 wheel after EVERY champion (useEndWheel → /api/wheel or room game_end)"]
    WK["🧵 Web Worker lib/race/layout.worker.js<br/>builds every heat's map off the main thread"]
    D["Admin /admin<br/>account, users, question bank (heat, timer),<br/>games, rooms, audit,<br/>🎮 Game settings tabs (v10): ToD odds/pet rule/surprise share/drinks/cards/bank ·<br/>Race tunables + speed sliders · v11 ⭐ Star player tab (label + perk defaults)"]
  end
  subgraph Vercel["▲ Vercel (Next.js 16 Functions)"]
    R1["/api/rooms/*<br/>create (1:1 predator/prey + Human, surprise schedule),<br/>draw / done / chicken / surprise_done / level / end / game_end (= v12 race_end) · 🎡 wheel on EVERY end (v12b) · idle close · results"]
    RW["/api/wheel (v12b, stateless)<br/>ranking → 🎡 spin (crypto) + signed ticket<br/>(plain races + future games without a room)"]
    R2["/api/rooms/[code]/queue · /api/me/categories<br/>/api/drinks · /api/surprises · /api/me/party-star (v11)"]
    R3["/api/auth/* · /api/setup"]
    R5["/api/race/start (stateless)<br/>validate players, game enabled?, assign animals + speed_pct<br/>+ admin race tunables (v10) — no room, no DB writes<br/>v11: host=true + login → race room row (creator tag) + ⭐ star<br/>v12: prev room → same animals + wheel winner as star; per-racer boost (star + blessed)<br/>v12b: plain race → signed ticket {players, animals}; prev {ticket} works like a room"]
    RG["/api/dragon-gate/start + /action (v15)<br/>server-authoritative deal + blessed/star perks<br/>plain game: sealed play ticket + short wheel ticket<br/>host=true + login → dragon-gate room (state.gate is private)"]
    R4["/api/admin/*<br/>account, users, bank, chicken-odds + pet duration,<br/>surprise-rate, race-settings (v10), party-star (v11), games, rooms, audit"]
    L["lib/: animals (shared roles) · race/* (config, tunables, heats, geometry, engine — also bundled to the phone) ·<br/>dragon-gate/* (v15 engine + sealed session) · partystar (v11, + partystar-shared for the phone) · game · results · bank · surprises · settings · categories · auth · db<br/>(seed.js, seed-v5.js, seed-v6.js are server-only)"]
  end
  DB[("🐘 Neon Postgres<br/>users · sessions (+ party_star v11) · rooms (+ creator_id, creator_session, party_star v11) · games · audit_log · login_throttle<br/>bank_who · bank_what (heat, seconds) · bank_where (heat)<br/>surprise_items · animal_pool (predator/prey, speed_pct) · human_items<br/>user_categories · settings (drinks, odds, pet, surprise, race, party_star, seed_v5, seed_v6)")]
  P -- "JSON + x-room-token" --> R1
  A -- "httpOnly session cookie" --> R2
  D -- "httpOnly session cookie" --> R4
  RC -- "1 call before the race, none during it" --> R5
  RC -- "1 call after the champion (v12b 🎡)" --> RW
  RC -- "postMessage {w,h,n,mode} → map" --> WK
  DG -- "start + every deal/action (v15)" --> RG
  DG -- "end 🎡 ranking by coins" --> RW
  P & A & D --> R3
  R1 & R2 & R3 & R4 & R5 & RG & RW --> L
  L -- "parameterized SQL over TLS (DATABASE_URL)" --> DB
```

## Directory tree

```
party-games/
├── app/                              ── UI pages (browser) + API routes (server)
│   ├── layout.js                     Site shell + LanguageProvider + SiteHeader (brand, EN/中/ไทย chips, AuthButton);
│   │                                 Noto Sans TC + Noto Sans Thai fonts; html lang follows the first chip
│   ├── page.js                       Home: game tiles + Drink Responsibly blurb (default translated; custom as typed)
│   ├── globals.css                   Neon/dark mobile-first styles (+ gender dots, chicken modal, animals)
│   ├── play/truth-or-dare/page.js    PLAYER SCREEN (v9: Results / Timer / Confetti / SurpriseBody lazy, prefetched at game start): names + Male/Female, level, room code, OPEN animal list after
│   │                                 Start (name, gender dot, emoji, animal, Predator/Prey/Human) + collapsible
│   │                                 🐾 Animals box (native <details>, no server call), heat meter, virus banner,
│   │                                 3D flip card (Truth cyan / Dare pink / Surprise amber, shimmer while the
│   │                                 single draw request is in flight), timers, Chicken out 🐔, running animals =
│   │                                 the players' own animals (Human = 🏃), "🧍 Human card" label,
│   │                                 End game, results + confetti
│   │                                 v11: ?host=1 → host note; ⭐ start announcement, ⭐ badges, ⭐ in score chips,
│   │                                 "⭐ <label>’s pick 💕" on perk cards / surprise pairs, drink-odds/luck tag on chicken
│   │                                 v12: per-card star labels removed; collapsed ⭐ dropdown at the bottom (start + play);
│   │                                 🎡 StarWheel on the results; Play again sends prev {code, token} → wheel winner = star
│   │                                 v12b: useEndWheel('truth-or-dare') + <EndWheel> — the wheel after EVERY room (no login too)
│   │                                 v13: level label “Newbies” (id 'children'); every “who” = animal emoji + name (PlayerTag)
│   ├── play/dragon-gate/page.js      🃏 DRAGON GATE (v15, 射龍門). v16: Coins / Real bets mode picker, one-tap ⬇ Low / ⬆ High,
│   │                                 🍺 Get Drink & Hint wheel + hint list, out-of-cards prompt (Add new decks / End), next
│   │                                 game: new decks or keep the current decks. Setup (shared PlayerRows, 2–4 decks, Starting
│   │                                 coins SLIDER 100–1500 step 100 (default 500), ante 20) → play (bets ±20 stepper, v15.3 max bet =
│   │                                 min(coins, pot); 🔥 Max / All in button; advanced session: discreet 👁 used-cards chip) (pot, two posts, third card, bet or chicken out,
│   │                                 High/Low on a pair or consecutive posts) → punchy GOAL! / CHICKEN OUT! / MISSED! /
│   │                                 X2 LOST! / X3 LOST! banners → optional ⭐ Star shot → optional 🎡 TRY MY LUCK
│   │                                 (star wheel is visibly kinder) → v15.2: game over the moment ANY player hits 0 → big “🍺 NAME DRINKS!” screen (animal/picture) → ranking by
│   │                                 coins + 🎡 end wheel (useEndWheel).
│   │                                 One phone; ?host=1 creates a room. After a pot-refill ante, the NEXT player shoots.
│   ├── play/animal-race/page.js      🏁 ANIMAL RACE: setup (shared PlayerRows) → Meet the animals (shared
│   │                                 AnimalList + heat plan chips) → heats → final → champion; remembers players.
│   │                                 v9: RaceBoard / RaceResults / Confetti via next/dynamic, prefetched on "Race!";
│   │                                 every heat's map requested from the Web Worker during meet/results (instant next heat)
│   │                                 v11: ?host=1 → race room (ended at the champion); ⭐ announcement + badges; crossing
│   │                                 partner swapped into the star's heat (plan.pair → RaceBoard); ⭐ on results + champion
│   │                                 v12: champion → race_end {order} → 🎡 wheel; "Again" (hosted) → /api/race/start with prev
│   │                                 (same animals, new star); racers carry boost (star + blessed); no crossing label
│   │                                 v12b: useEndWheel('animal-race'): EVERY champion → wheel (plain race: /api/wheel with the
│   │                                 start ticket; hosted: room game_end); Again → start with prev → winner = ⭐ star
│   ├── login/page.js                 Login form (advanced players + admins)
│   ├── setup/page.js                 One-time first-admin form (needs ADMIN_SETUP_SECRET)
│   ├── room/page.js                  Enter a room code; v10: advanced users land here → ⚡ race speed sliders +
│   │                                 global surprise/pool editor (lazy, signed-in advanced/admin only)
│   │                                 v11: ➕ CREATE ROOM tiles (Truth or Dare / Animal Race via ?host=1) next to the
│   │                                 room-code form; ⭐ Party Star status line + PartyStarPopup (once per login session)
│   │                                 v15: ➕ New Dragon Gate room (?host=1)
│   ├── room/[code]/page.js           ADVANCED: live view + queue editor (components/QueueEditor.js; its Category /
│   │                                 Drinks / Surprise editors load lazily)
│   ├── admin/page.js                 ADMIN PAGE: my account, Drink Responsibly blurb (en + optional zh/th),
│   │                                 users, question bank, chicken odds, drinks, games, live rooms, audit
│   │                                 (v9: Bank / Odds / Drinks / Surprise / Surprise-rate panels lazy-loaded)
│   └── api/
│       ├── games/route.js            GET enabled games (public)
│       ├── admin/race-settings/route.js  v10 ADMIN: GET/PUT Animal Race tunables (validated; overrides only)
│       ├── admin/party-star/route.js v11 ADMIN: GET/PUT ⭐ role label + default perks ({reset:true} → built-in defaults)
│       ├── me/party-star/route.js    v11 ADVANCED: GET/PUT this login session's Party Star match + perks (sessions.party_star)
│       ├── race/start/route.js       ANIMAL RACE START (POST; stateless unless v11 host=true + login → race room + creator tag + ⭐ star, never Human): game enabled? players valid? → animals
│       ├── dragon-gate/start/route.js  v15 DRAGON GATE START (POST): game enabled? players valid? decks 2–4, bankroll
│       │                             100–1500 step 100 (else 500) → animals,
│       │                             ⭐ star, ante + first posts. Host room or sealed play ticket + short wheel ticket.
│       ├── dragon-gate/action/route.js v15 POST chicken | bet | star-shot | skip-star-shot | luck | skip-luck | next | end
│       │                             v16: + hint (Get Drink & Hint) | add-decks; start also takes style + keep
│       │                             Server deals and applies quiet blessed perks (no reroll flag in the JSON).
│       ├── wheel/route.js            v12b 🎡 STATELESS end-of-game wheel: POST {game, order, ticket?|players?} → {wheel, ticket}
│       │                             v16: a signed ticket with u:1 (Dragon Gate Real bets) spins unranked (order ignored)
│       │                             (ranking games with no room; HMAC-signed ticket = next start's prev; no DB writes)
│       │                             (1:1 predator/prey + Human) with speed_pct (v9: no wild list)
│       ├── rooms/route.js            POST create room (players with gender) → code + host token + public animals
│       │                             v11: host=true (advanced login) → creator tag + ⭐ star snapshot on the room
│       ├── rooms/[code]/route.js     GET public room state (no odds / rule ever exposed)
│       ├── rooms/[code]/action/route.js  POST draw | done | chicken {petted:[{id,elapsedMs}]} | surprise_done | level | end
│       │                                 | game_end {order} (v12b generic ranking end = v12 race_end; 🎡 wheel on every end)
│       │                                 (host token; response = new state, no history → no refetch)
│       ├── rooms/[code]/queue/route.js   GET/PUT hidden question queues (advanced/admin)
│       ├── me/categories/…           QUICK CATEGORIES: GET/POST, PATCH/DELETE [id] (own only)
│       ├── config/route.js           GET public UI config (petted duration + homeBlurb)
│       ├── admin/home/route.js       v17 ADMIN: GET/PUT Drink Responsibly blurb ({reset:true} → default)
│       ├── drinks/route.js           DRINK OPTIONS: GET/PUT global chicken-out drinks (advanced/admin)
│       ├── surprises/route.js        SURPRISE CONTENT + ANIMAL POOL + HUMAN ITEMS: GET all / POST surprise,
│       │                             {kind:'animal', role} or {kind:'human', humanKind} (advanced/admin, GLOBAL)
│       ├── surprises/[id]/route.js   PATCH / DELETE a surprise (sp-…), pool animal (an-…, min 8 per side) or Human item (hu-…)
│       ├── auth/login|logout|me/route.js  Session login/logout/current user
│       ├── setup/route.js            One-time admin bootstrap (refuses once an admin exists)
│       └── admin/
│           ├── account/route.js      POST change own username and/or password (current password required)
│           ├── users/route.js        GET list / POST create advanced user
│           ├── users/[id]/route.js   PATCH enable/disable · DELETE advanced user (cascades sessions+categories)
│           ├── users/[id]/password/route.js  POST reset password (revokes sessions)
│           ├── bank/route.js         QUESTION BANK: GET all / POST add WHO|WHAT|WHERE
│           ├── bank/[kind]/[id]/route.js  PATCH edit / DELETE bank entry
│           ├── chicken-odds/route.js ANIMAL RULE: GET/PUT odds, hidden rule (target any-prey | any-predator | human |
│           │                         pool animal id), petted duration (3-300 s); GET returns the target list
│           ├── surprise-rate/route.js SURPRISE SHARE: GET/PUT surprise cards as % of total questions (admin, 0-50, default 10)
│           ├── games/route.js        GET/PATCH home-page game toggles
│           ├── rooms/route.js        GET live rooms (last 12h)
│           └── audit/route.js        GET last 100 audit entries
│   ├── me/page.js                    v14 👤 MY PROFILE (advanced/admin): username read-only, game name (1-24), favourite animal
│   │                                 (20-animal grid), recovery email, picture (compressed on the phone, ≤ 15 KB)
│   ├── forgot/page.js                v14 🔑 password reset by EMAIL CODE (says “not set up” when no email provider)
│   ├── api/me/profile, api/me/avatar v14 GET/PUT profile · PUT raw WebP/JPEG bytes (≤ 30 KB, magic-byte check) / DELETE
│   ├── api/avatar/[key]              v14 picture bytes by opaque key (new key per upload → immutable cache)
│   ├── api/auth/forgot, api/auth/reset  v14 request code (generic answer) · confirm code + new password
│   ├── api/admin/users/[id] PATCH    v14 admin renames an ADVANCED user's username (409 if taken)
├── components/
│   ├── AuthButton.js                 Login / user menu (top-right; labels via t())
│   ├── i18n/LanguageProvider.js      langs in localStorage (partygames.lang.v1); t/tx/err/cardText/hint/sliceLabel
│   ├── i18n/LanguageChips.js         EN / 中 / ไทย chips: add 2nd, replace 2nd, never leave zero
│   ├── party/SiteHeader.js           Brand + chips + auth, compact so game UI is not pushed down at 390px
│   ├── admin/HomeBlurbPanel.js       Admin: Drink Responsibly default + optional zh/th custom fields
│   ├── QueueEditor.js                Drag-and-drop WHO/WHAT/WHERE editor + category filter
│   │                                 v13: live view / history / WHO chips = animal emoji + name (PlayerTag)
│   ├── CategoryManager.js            Add/edit/delete own quick categories
│   ├── DrinksEditor.js               Global chicken-out drink options
│   ├── GenderDot.js                  Blue (male) / pink (female) solid circle next to names
│   │                                 v13: in Truth or Dare only the FALLBACK of PlayerTag (player without an animal)
│   ├── Results.js                    End-of-game results (awards, titles, pairs) for players + advanced view
│   │                                 v13: “Everyone’s title” FIRST (title → animal + name → line → stats), then awards/pairs
│   ├── RunningAnimals.js             CSS-animated animals (in a game: the players' animals, up to 16 lanes; setup:
│   │                                 generic babies); tap = petted 20 s (reduced-motion aware); they run
│   │                                 BEHIND the UI (z-index -1) so they never block a button but stay tappable
│   ├── RaceSpeedEditor.js            v10: ⚡ per-animal race speed range sliders (80–120 %, value shown, debounced
│   │                                 global save; server clamps). Used on /room, in SurpriseEditor, admin Race tab
│   ├── SurpriseEditor.js             Surprise cards (type/level/text/on-off/timer), 🧍 Human tab (surprise/truth/
│   │                                 dare) + predator/prey animal pool
│   │                                 (advanced room view + admin page; loads only when opened);
│   │                                 pool chips: tap → edit name/emoji + ⚡ race speed 80–120% (⚡N% tag)
│   ├── party/store.js                SHARED setup: remembered players (localStorage key shared by every game),
│   │                                 min/max, blank row, checkPlayers
│   ├── party/PlayerRows.js           SHARED name + Male/Female rows + add/remove (ToD + Race + Dragon Gate)
│   │                                 v13: picked gender = filled + glow ring + ✓ (aria-pressed) also in the error state; red
│   │                                 only on rows still missing one; onFixed() clears the error; input min-width 0 (no overflow)
│   ├── party/useNoSelect.js          NO SELECTABLE TEXT in both games (every phase): html.no-select class
│   │                                 (user-select none, -webkit-touch-callout none) + blocks contextmenu /
│   │                                 selectstart / dragstart except inside inputs (player names still editable)
│   ├── party/PlayerTag.js            v13 SHARED “who” = animal emoji + name (gender dot fallback) + WithTag for card texts
│   ├── party/AnimalList.js           SHARED "Meet the animals" list (name, gender dot, emoji, Predator/Prey/Human)
│   ├── party/StarBadge.js            v11 "⭐ <label>" badge (animal lists, race lane/results, champion)
│   ├── party/StarAnnounce.js         v12 COLLAPSED <details> dropdown "⭐ <label>: <name> ▸" → plain perk list (start/play/race screens)
│   ├── party/SpinWheel.js            v16.4 SHARED 🎡 spinner: auto-cruise 10s, ACCELERATES, TAP TO STOP / timer then only
│   │                                 DECELERATES from current speed onto the server result; result stays until tapped
│   ├── party/StarWheel.js            v12 🎡 next-star wheel (v16.2: uses SpinWheel; layouts of other games unchanged)
│   ├── party/useEndWheel.js          v12b SHARED END-OF-GAME STEP hook: prev() / clear() for the next start, finish({order, room?, ticket?})
│   │                                 for ranking games, show(room.wheel, proof) for room-scored games; stores the proof per game
│   ├── party/EndWheel.js             v12b the wheel slot every game page renders (<EndWheel end={end} />)
│   ├── PartyStarPopup.js             v11 once-per-login popup: name match (contains, case-insensitive) + session perks
│   ├── StarPerksForm.js              v11 shared perk toggles + values (admin card + session popup)
│   ├── admin/PartyStarPanel.js       v11 Admin → Game settings → ⭐ Star player: label rename + default perks + v12 🎡 wheel weights
│   ├── race/RaceBoard.js             RACE BOARD (v9 canvas; ⭐ lane name, crossing pair (no label); v12 per-racer boost, .race-stage map layer scaled to fit the visible box on any viewport change): static background canvas (tracks, puddles, goal; drawn
│   │                                 once) + ONE dynamic canvas redrawn per rAF (racers, 🌿 bush over every hidden
│   │                                 racer, health bars below full, babies trailing their parent + 💨 poof, 🤠🔫
│   │                                 hunters + spotlight cones (night: long glowing cut-outs on the low-res night
│   │                                 layer), red laser sight, tracer + muzzle flash + impact, shaking cover before a
│   │                                 wave, 💥/💕 fx, rain/wind/lightning). DOM only for the tap buttons, big 🐢3 🐇2
│   │                                 🐆1 GO! countdown (early taps ignored), ⚡ FREEZE! overlay + tint, 🤠 banner,
│   │                                 finish label. Haptics via navigator.vibrate (tap tick throttled, hit, death,
│   │                                 finish, GO, freeze; silent on iOS). Gets its map from layoutClient (worker).
│   │                                 Test hooks: window.__race, __layoutMs, __heatFrameAt
│   │                                 v10: 🏊 PARTY POOL goal drawn once in the bg canvas (deck, water, floats) + 1
│   │                                 ripple ring/frame; winner hops in with a splash. Admin tunables via `tune` prop.
│   │                                 Re-maps on visualViewport resize before ▶; button size from lay.bR
│   ├── race/RaceResults.js           Heat/final podium (medals, distance bars) + 🍺 Drink! callout for last place; v11 ⭐ badge
│   ├── play/Timer.js                 Countdown (Start/Pause + Reset), runs only on the phone
│   ├── play/Confetti.js              Hand-rolled CSS confetti (36 spans, after first paint, reduced-motion off)
│   ├── play/SurpriseBody.js          Surprise face: Animal Match (predator + prey, with player names), Human,
│   │                                 Virus, Group vote (1-2-3), Whisper (peek), Chooser
│   ├── play/Chooser.js               Dare Chooser: multi-touch finger pick + tap-to-join fallback
│   │                                 v13: names = animal emoji + name
│   ├── dragon-gate/Card.js           v15 playing-card face; v16.1 RANK ONLY; v16.3 deal fly/flip/bounce from the shoe
│   ├── dragon-gate/Drama.js          v16.4 full-screen GOAL / MISSED / DOUBLE / TRIPLE hold-until-tap
│   ├── dragon-gate/Flash.js          v15 punchy GOAL! / CHICKEN OUT! / MISSED! / X2 LOST! / X3 LOST! overlay (v16: never takes a tap)
│   ├── dragon-gate/LuckWheel.js      v15 TRY MY LUCK / ⭐ Star Luck / v16 Drink & Hint (v16.2: SpinWheel)
│   ├── admin/AccountPanel.js         Change own username / password
│   ├── admin/BankPanel.js            Manage WHO / WHAT (+ heat 1-3, timer seconds) / WHERE (+ heat) bank
│   ├── admin/SurpriseRatePanel.js    Surprise cards as a share of total questions (admin only)
│   ├── admin/GameSettings.js         v10: "🎮 Game settings" — a tab per game (ToD: odds + pet rule, surprise share,
│   │                                 drinks, surprise cards, bank · Race: tunables + speeds); only the open tab loads
│   ├── admin/RaceSettingsPanel.js    v10: race tunables form (save / reset to defaults)
│   ├── admin/OddsPanel.js            Chicken odds + hidden rule (pet-rule target select)
│   └── api.js                        fetch helper
│   ├── party/pics.js                 v14 setPics(room.pics) store + <Face> = picture (lazy, async decode) or emoji fallback
│   ├── party/useOwnPlayer.js         v14 host room → my game name as the FIRST, locked PlayerRows row
│   ├── party/compressAvatar.js       v14 canvas centre-crop 128/96 px, WebP→JPEG, q 0.7→0.4, target ≤ 15 KB
├── lib/                              ── server-side logic
│   ├── dragon-gate/engine.js         v15 SHARED rules (client-safe, unit-tested): ranks A=1…K=13, posts, High/Low,
│   │                                 cleanBankroll, ante 20, bets in 20s (rounded down; All in may be the exact max),
│   │                                 X2/X3, ante, all-in, pot refill (next player shoots), sip conversion, luck slices,
│   │                                 quiet blessed 30% reroll + 20% step-down. publicView strips pile/blessed/hintColor.
│   │                                 v16: no reshuffle (TURN_CARDS, phase decks, addDecks, sets), style coins|real,
│   │                                 HINT_SLICES + makeHint, applyLuckReal, colour-consistent quiet reroll.
│   ├── dragon-gate/engine.test.js    v15 node:test coverage for the rules above
│   ├── dragon-gate/session.js        v15 SERVER: AES-GCM sealed play ticket (or rooms.state.gate) + short wheel ticket
│   │                                 v15.3 seenFor(user, state, room): usedCards only for an advanced/admin session (room: creator)
│   │                                 v16 carriedShoe(keep): remaining pile from the old ticket / room (token checked); u:1 wheel ticket
│   │                                 v15.2: shoe stored as 1 byte/card (base64) + deflate → ticket ≈ 1–1.5 KB (was ~17 KB
│   │                                 = over the 16 KB action body limit → “Request too large”); action limit now 64 KB
│   ├── partystar.js                  SERVER: settings `party_star` {label, perks, wheel}, session match, resolveRoomStar (v12: blessed + star),
│   │                                 v12: loadPrevRoom (own room, same session, token), hasQuiet, spinWheel (crypto), publicWheel
│   │                                 (host + advanced/admin + session match → first matching player), publicStar
│   ├── partystar-shared.js           SHARED (server + phone; v12 PAIR_PERKS, WHEEL_DEFAULTS/FIELDS, cleanWheel, wheelSlices, pickSlice): defaults, field ranges, cleanPerks/cleanLabel/cleanMatch,
│   │                                 matchStar (contains, first match), perkList (plain text announced to everyone; v15 Dragon Gate: Star shot + kinder Try My Luck, no pairing perks)
│   ├── content.js                    CLIENT-SAFE constants only (levels, private-part blocklist, running
│   │                                 v13: LEVELS children → label “Newbies” (id/db value unchanged)
│   │                                 animals, pet-duration limits, drink categories, default drinks/odds)
│   ├── seed.js                       SERVER-ONLY first-run bank seed (WHO, WHERE incl. thigh, WHAT templates,
│   │                                 "Flirty default" category); moved out of content.js to shrink phone JS
│   ├── seed-v5.js                    SERVER-ONLY v5 seed: 40 Adult items, pick-a-partner + two-player dares,
│   │                                 timed items, surprise cards for every type × level, female/male decks,
│   │                                 one-time heat/seconds guesses for existing rows
│   ├── seed-v6.js                    SERVER-ONLY v6 seed: 20-animal pool (10 predators / 10 prey), predator-plays-
│   │                                 with-prey Animal Match texts, v5→v6 match rewrites, Human surprise/truth/dare
│   ├── bank.js                       QUESTION BANK (DB): load (10 s per-instance cache, invalidated on writes;
│   │                                 also carries enabled Human truth/dare items)
│   │                                 + validated CRUD for bank_who/what/where incl. heat + seconds; {partner}
│   ├── i18n/                         v17 lightweight i18n: en.js / zh.js / th.js UI dicts, phrases.js (ToD/drinks),
│   │                                 index.js t()/toggleLang, content.js tx/card/hint/blurb, home-blurb.js caps
│   ├── settings.js                   SETTINGS: drink options, odds + pet-rule target (ruleHit), petted duration,
│   │                                 surprise share (settings table); server-side drink pick + petted-window check
│   ├── surprises.js                  SURPRISE CONTENT + ANIMAL POOL + HUMAN ITEMS (surprise_items, animal_pool,
│   │                                 human_items): validated CRUD; atomic "keep ≥ 8 per side" delete
│   ├── categories.js                 QUICK CATEGORIES (user_categories table), per-user seeding
│   ├── game.js                       ROOM/QUEUE LOGIC: codes, genders, queues (players × 10, heat-ordered mild →
│   │                                 hot + jitter), question budget, turns, draw/done/chicken/surprise_done/level/
│   │                                 end, surprise schedule fixed at Start + 3-turn virus, 1:1 predator/prey
│   │                                 assignment (+ Human on odd counts), Human Truth/Dare draws (1 in 3),
│   │                                 idle close (inside the action transaction), per-turn stats
│   │                                 v11: createRaceRoom, creator tag, ⭐ star partner cards; v15: createDragonGateRoom (opposite sex, ≥ partnerMinSec,
│   │                                 {who}/{partner}), star drink odds + luck re-roll, surprise partner pick, all labelled
│   │                                 v12: quiet drinks/luck for star OR blessed; pairing only for the star; endRoom spins the
│   │                                 ToD wheel (daresDone / chicken); race_end action (podium → wheel); publicRoom.wheel
│   ├── results.js                    STATS/RESULTS LOGIC: state.stats shape, awards, ties, funny titles, pairs
│   ├── auth.js                       SESSION/AUTH LOGIC: Argon2id, login + lockout, IP throttling,
│   │                                 session tokens (SHA-256 in DB), roles, audit log
│   │                                 v11: getUser also returns sessions.party_star (session_star); logout deletes it
│   ├── db.js                         DATABASE SCHEMA + idempotent additive migrations + first-run seeding +
│   │                                 one-time `seed_v5` / `seed_v6` (inserts only missing rows; never wipes edits)
│   │                                 v11 additive: sessions.party_star, rooms.creator_id / creator_session / party_star
│   ├── animals.js                    SHARED ANIMAL ROLES: shuffle, 1:1 predator/prey + 🧍 Human on odd counts,
│   │                                 public animal view (used by game.js and the race start API)
│   ├── race/tunables.js              v10: the admin-tunable race numbers (defaults = config.js), validate / clean /
│   │                                 applyTunables(cfg, tune) — shared by server + phone
│   ├── race/config.js                🏁 RACE TUNABLES (ONE file, every number): steps, tap cap, track length
│   │                                 factor/samples/crossing zone, crossing offset (crossShift, crossOffsetPx 34,
│   │                                 layoutBudgetMs), crash distance + love cooldown, covers + roam, HUNTERS
│   │                                 (first 1.5 s, every 7 s / Adult 6 s, max 2 / Adult 3 per track, cone 30°
│   │                                 125 px / night 175 px, aim 650 ms, shot gap, touch 34 px), HEALTH (100,
│   │                                 55 → 34 damage by distance, regen 7/s after 1.8 s), babies (cap 6, 20 px
│   │                                 gap, poof), countdown animals, haptics patterns, penalty 900+1000+700 ms,
│   │                                 speed clamp 80–120, `adult` (90 steps, longer tracks, weather, 1.7 s
│   │                                 lightning warning); modeCfg(mode), clampSpeed()
│   ├── race/heats.js                 Heat sizes (≤4, balanced) + predator/prey mixing; final when >1 heat
│   ├── race/geometry.js              RANDOM CURVY TRACKS (v9): TWO sine-series curves A and B of EXACTLY the same
│   │                                 length (polished on the 240-point resample to ~1e-12 px). A passes crossing
│   │                                 point P1 shifted 38-66 px off the centre line, B its mirror image → bl = A,
│   │                                 br = B mirrored, tl = B mirrored, tr = A mirrored: crossings stay exact but
│   │                                 are reached at different progress (≥ 34 px), and racers at the same progress
│   │                                 are never within crash distance. Time budget, then a symmetric (v8-style)
│   │                                 fallback. Keep-off grid; covers + roam points in each track's LOCAL frame
│   │                                 (same progress / side / distance), mirrored; landscape = rotated portrait
│   ├── race/layout.worker.js         Web Worker: builds a map (layout()) off the main thread
│   ├── race/layoutClient.js          v12 visibleBox()/syncViewport() → --rb-top/left/w/h px (iPhone Safari bars); Worker client + cache (slot|w×h|n|mode → Promise<map>); main-thread idle
│   │                                 fallback only if Workers are unavailable
│   │                                 v10: boardSize() measures an invisible .race-board probe (visible viewport via
│   │                                 --vvh / 100dvh minus env(safe-area-inset-*)); syncViewport() sets --vvh
│   ├── race/engine.js                Pure race state machine (v12: per-racer boost {tap, gentle, luck} for star + blessed; hunter looks away quietly): taps × speed, idle = hidden in a bush (every role),
│   │                                 racer crashes (predator/prey → both home; same role + opposite gender → 💕
│   │                                 BOTH get a baby, 10 s cooldown; else pass; Human passes), HUNTER waves (same
│   │                                 times for every track; each hunter hunts only its own track's racer):
│   │                                 emerge → wander → spot a MOVING racer in the cone → aim → shoot (damage by
│   │                                 distance; a baby absorbs a shot) → stalk; touch = instant kill; hiding drops
│   │                                 the target; health + regen; death = start + 2600 ms + full health; Adult
│   │                                 weather timeline; ranking + drinkers (unit-tested in node)
│   ├── games.js                      Game on/off switches (DB) + re-exports the registry from gameSlots.js
│   ├── gameSlots.js                  v12b CLIENT-SAFE game registry (add new games here; Animal Race = slot 2): wheel flag
│   │                                 (default true) + wheelFrom 'ranking' (default) | 'room' (ToD) → wheelOn(), wheelFrom()
│   └── http.js                       JSON responses, Origin (CSRF) check, input validation, errors
│   ├── profile.js                    v14 profiles (user_profiles), picture checks, ownerOf()/ownerFirst() = host's own player
│   ├── reset.js                      v14 email-code reset: hashed 6-digit code, 15 min, 3 codes/15 min/account, 5 tries, Resend API
├── next.config.mjs                   Security headers (HSTS, nosniff, frame deny, …)
├── .env.example                      Names of required env vars (no real values)
├── ARCHITECTURE.md                   This file
└── README.md
```

## Where things live

| Thing | Location |
|---|---|
| Question bank (live) | Postgres `bank_who`, `bank_what` (+ `heat` 1-3, `seconds`), `bank_where` (+ `heat`) (edited on /admin; seeded once from `lib/seed.js` + `lib/seed-v5.js`) |
| Surprise cards | `surprise_items` table (type match/virus/vote/whisper/chooser, level, text, enabled, seconds); GLOBAL, edited by advanced players + admins |
| **Animal pool (v6)** | `animal_pool` table (id `an-…`, role predator/prey, name, emoji, sort, **`speed_pct` INT default 100 (v8, 80–120, server-clamped)**); 10 + 10 seeded; GLOBAL, edited by advanced players + admins; deletes blocked below 8 per side. (The v5 `animal_deck` table is kept but unused.) |
| **Human items (v6)** | `human_items` table (id `hu-…`, kind surprise/truth/dare, level, text, enabled, seconds); GLOBAL, same editors |
| Animals per room | `rooms.state.animals` (player → {id, role predator/prey/human, name, emoji}); PUBLIC in the room state, shown on the reveal list, the 🐾 Animals box, the running animals and results |
| Surprise share | `settings` row `surprise` = `{rate}` = % of total questions (admin only, 0-50, default 10 → 1 per 10 questions) |
| Surprise schedule per room | `rooms.state.surpriseAt` (finished-turn numbers, fixed at Start, never sent to the phone) + `state.turnsDone` |
| Open surprise / virus | `rooms.state.surprise` (`pair` = [predator player, prey player] for Animal Match), `rooms.state.virus` `{text, turnsLeft}` |
| Seed markers | `settings` rows `seed_v5`, `seed_v6` (each one-time; deleted items are not re-added; v6 rewrote only unchanged v5 match texts and switched the pet rule 'kitten' → 'any-prey' only if it was still the default) |
| Quick categories | `user_categories` table (one row per category, per user; `who_rule`, `what_ids`, `where_list`) |
| Chicken-out drink options | `settings` row `drinks` (global; edited by advanced players and admins) |
| Chicken odds + hidden animal rule | `settings` row `odds` (admin only; `rule.animal` = any-prey (default) / any-predator / human / pool id; outcome picked server-side in `lib/settings.js`) |
| Player genders | `rooms.genders` JSONB (name → male/female) |
| Petted duration (= secret-rule window) | `settings` row `pet` = `{seconds}` (default 20, 3-300) |
| Room lifecycle | `rooms.status` (active / ended / closed), `closed_reason` (complete / host / idle), `ended_at`, `last_activity` (last Truth/Dare pick) |
| Per-turn stats | `rooms.state.stats` (per player: truths, dares, done, chicken, drinks by category; pair interaction counts) + `rooms.history` (each turn with resolved WHO `target`, result, drink) |
| Account + password schema | `users` table in `lib/db.js` (`password_hash` = Argon2id) |
| **Passwords** | Only as Argon2id hashes in the Postgres `users` table. There is no password file in the repo. |
| Sessions | `sessions` table: SHA-256 of a random 256-bit token; the raw token is only in an httpOnly cookie `pg_session` (Secure, SameSite=Lax, 12h) |
| Rooms, queues, history | `rooms` table (`truth_queue`, `dare_queue`, `history`, `state` as JSONB) |
| Game on/off switches | `games` table (missing row = enabled); `animal-race` uses the same switch |
| **Animal Race rules + timing (v9)** | `lib/race/config.js` (`RACE`): stepsToGoal 45 (Adult 90), stopMs 350, maxTapsPerSec 14, track length 1.5× straight (Adult 1.85×), crossOffsetPx 34, crashDist 22, loveCooldownMs 10000, covers 2 per track (Adult 3), hunters 1.5 s + every 7 s (Adult 6 s) up to 2 (Adult 3) per track, cone 30° / 125 px (night 175 px), aim 650 ms, touch 34 px, health 100 / damage 55→34 / regen 7 per s after 1.8 s, maxBabies 6, penalty 900 + 1000 + 700 = 2600 ms for every death, haptics, `adult.*` weather numbers. Code constants; v10: hunter wave timing (first + every, Normal/Adult), shot damage close/far and the three penalty phases are admin-tunable (`settings.race` = overrides only, `lib/race/tunables.js`, defaults identical) |
| **Per-animal race speed (v8)** | `animal_pool.speed_pct` (advanced players + admins: v10 range sliders 80–120 % in `components/RaceSpeedEditor.js` on /room, the room pool editor and Admin → Game settings → Animal Race; clamped server-side); sent by `/api/race/start` for racers; distance per tap × speed/100 (hunters are the same for everyone) |
| **Race mode** | localStorage `partygames.race.mode` (normal / adult), picked on the race setup screen |
| **Animal Race state** | Only in the phone's memory during a race (no room, no DB row, nothing sent to the server; v12b: one `/api/wheel` call after the champion); players remembered in localStorage `partygames.tod.players.v3` (shared with Truth or Dare) |
| Animal Race animals | Same `animal_pool` table; roles dealt by `lib/animals.js` |
| **⭐ Party Star (v11)** | Global label + default perks: `settings.party_star` (Admin → Game settings → ⭐ Star player). Session match + perks: `sessions.party_star` (deleted with the session at logout). Per-room snapshot: `rooms.party_star` + `rooms.creator_id` / `creator_session`. Logic: `lib/partystar.js`, `lib/partystar-shared.js`, `lib/game.js`, `app/api/race/start`, `lib/race/engine.js`, `components/race/RaceBoard.js` |
| **🍀 Blessed + 🎡 wheel (v12)** | Blessed = first player matching the session name (`rooms.party_star.blessed`, never public): quiet drinks/luck/race perks. Star = `rooms.party_star.player` (game 1 = blessed; then the previous room's `state.wheel.winner`). Wheel weights: `settings.party_star.wheel` (Admin → ⭐ Star player). Spin: `lib/partystar.js` spinWheel at ToD end / race `race_end`; shown by `components/party/StarWheel.js` |
| **🎡 End-of-game wheel (v12b)** | EVERY game whose slot in `lib/gameSlots.js` keeps `wheel` (default true). Room games: `rooms.state.wheel` (spun at `end` / `game_end`, star or not). Stateless games: `/api/wheel` → signed ticket (players, dealt animals, winner, round; 24 h; key = `WHEEL_SECRET` or derived from the DB URL). Phone: localStorage `partygames.wheel.<game>` = the proof for the next start (`{code, token}` or `{ticket}`). No login → no blessed bonus. |
| **Level labels (v13)** | `lib/content.js` `LEVELS` (`children` shows as **Newbies**; ids/db values unchanged, saved choices keep working) |
| **👤 Profiles (v14)** | `user_profiles` (user_id → game_name, fav_animal, email (unique, case-insensitive), avatar BYTEA ≤ 30 KB + avatar_type + avatar_key). Picture served by `/api/avatar/<key>` (public, immutable; browser 1 y, CDN 1 d). `lib/profile.js` |
| **🏠 Host's own player (v14)** | Host room by a signed-in advanced/admin user with a game name → that name is player 1 (keeps the favourite animal; others rebalanced 1:1 in `lib/animals.js` `assignAnimals(…, fixed)`), linked by `rooms.party_star.ownerUid` (never public). Quiet blessed perks + wheel bonus by the LINK only; `room.pics` / race `pics` = `{gameName: pictureUrl}` |
| **🔑 Password reset (v14)** | `password_resets` (sha256 of uid+code, expires_at 15 min, used_at, attempts); advanced users with a recovery email only (admins never); `lib/reset.js` |
| Audit trail | `audit_log` table (who, action, target, IP, time) |
| Login rate limiting | `login_throttle` table (per IP) + `users.failed_attempts` / `locked_until` (5 fails → 15 min lock) |

## Environment variables (Vercel project settings only)

| Name | Purpose |
|---|---|
| `DATABASE_URL` | Neon Postgres connection string (pooled), added by the Neon Marketplace integration `party-games-db`. Fallbacks if renamed: `POSTGRES_URL`, `POSTGRES_PRISMA_URL`, `DATABASE_URL_UNPOOLED`, `POSTGRES_URL_NON_POOLING` |
| `PGHOST`, `PGHOST_UNPOOLED`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Also added by Neon; not used by the app directly |
| `ADMIN_SETUP_SECRET` | Long random secret required by `/api/setup` to create the first admin (one time) |
| `WHEEL_SECRET` (optional, v12b) | HMAC key for the stateless wheel tickets; if unset it is derived (SHA-256) from the database URL, which is already a server-only secret |
| `RESEND_API_KEY` (v14, needed for reset) | Resend API key for the password-reset email. Unset → /forgot says reset isn't set up (API 503) |
| `RESET_FROM` (v14, needed for reset) | Verified Resend sender, e.g. `Party Animal <no-reply@your-domain>` |
| `RESET_EMAIL_API_URL` (test only) | Overrides the Resend endpoint for local tests (mock provider); leave unset in production |

## Request flow

1. **Player** (no login): picks a game → enters names + level → `POST /api/rooms`. The server makes a
   5-character room code, a random host token (only its hash is stored), and hidden queues of upcoming
   Truth and Dare questions (WHO + WHAT, plus WHERE for Adult touch dares).
2. Each Truth/Dare press calls `POST /api/rooms/[code]/action` → the server serves the **next item of that type
   from the current queue**, so edits made by an advanced player apply on the very next question.
3. **Advanced player / admin** logs in → opens `/room/[code]` → sees the live turn, card and history (polled every
   3 s) and drags WHO/WHAT/WHERE chips or whole questions; every change is saved with `PUT /api/rooms/[code]/queue`
   (validated server-side, audit-logged).
4. **Chicken out 🐔**: the player screen sends `{action:'chicken', petted:[animal ids]}`; the server picks the drink
   category with the configured odds (switching to the rule odds only if the target animal was petted less than the
   configured petted duration ago, + 2 s tolerance; the client sends elapsed ms, so device clocks don't matter) and a random
   option text. Only the result comes back; odds and the rule are never sent to players.
5. **Questions per room** = players × 10. Each queue (truth, dare) is built with that many items on creation and on a
   level change; the game ends automatically once that many questions have been played, or when the host taps End game.
6. **Idle timeout**: room reads/polls run `closeIfIdle`; player actions check `last_activity` inside their own
   transaction (one fewer round trip per tap). The admin live-rooms list closes all idle rooms. No cron.
7. **Results** are computed from `state.stats` (`lib/results.js`) whenever a room is not active, and shown to the
   player device and in the advanced room view.
8. **Admin** manages own account, advanced users, the question bank, odds/rule, games and live rooms at `/admin`.
9. **Instant feel (v5)**: a Truth/Dare tap flips the card in the same frame and sends ONE draw request; the face shows
   a shimmer until the response arrives (no prefetch, no cached cards; the server queue stays the source of truth).
   Next / Chicken / surprise Done flip back immediately. Every action button is disabled while its request is in
   flight (double-tap guard), and the action response is the new state (no refetch except after a 409).
10. **Surprises (v6)**: at Start the server fixes `count = round(total × share%)` (min 1 when share > 0) and picks one
   random finished-turn slot per equal stretch of turns 1 … total-1 (`state.surpriseAt`): never before the first
   question, never two in a row. When a slot is reached it picks a type among the enabled surprise items for the
   level (+ `human` items when the game has a Human). A surprise is its own turn (`surprise_done`), consumes no queue
   question and does not count toward players × 10. Animal Match always calls one PREDATOR ({a}) and one PREY ({b}),
   shown with player names. Virus sets a rule shown for the next 3 turns.
11. **Party animals (v6)**: at Start the players are shuffled; on an odd count one becomes the 🧍 Human; the rest
   split half predators / half prey (gender ignored) with unique pool animals. On about 1 in 3 of the Human's own
   Truth/Dare picks (`HUMAN_SHARE_DEN` in `lib/game.js`) a Human item is served instead of the queue head: the queue
   is not consumed or reordered, but the card counts toward players × 10. Chicken-out's hidden rule resolves petted
   running-animal ids through the room's animal roles (any-prey / any-predator / human / a specific animal).
12. **Heat (v5)**: new queues are sorted by WHAT heat (+ WHERE heat) with random jitter (initial order only); the heat
   meter shows turns played / total.

13. **Animal Race (v7)**: setup → `POST /api/race/start` (stateless; 403 when the admin disabled the game) →
   Meet the animals → heats of ≤4 (balanced, predators and prey mixed) → a final for heat winners when there is more
   than one heat. During a race everything runs on the phone: a tap moves the animal one step; with no tap for
   350 ms EVERY racer (predator, prey, Human) hides in a bush and is safe. Hunters 🤠 arrive at the same
   moments for every track (cue + shaking bush first), wander near their tree/bush, and shoot only a MOVING
   racer inside their spotlight (red laser first); 2-3 shots (closer = more damage) or a touch kills: back to the
   start after 2600 ms with full health. Health regenerates slowly. First to the goal wins; the rest rank by
   distance; last place (ties too) drinks.

14. **Animal Race (v9)**: every race gets new random curvy tracks, all exactly the same length and each crossing
   another; the crossings are offset so racers tapping at the same pace don't arrive together (crash sim at
   equal pace: 10.9 → ~0 meetings per race for 2/4 racers). Maps are built in a Web Worker while players look at
   the meet / results screens, so the next heat appears instantly. Racers meeting at a crossing (both moving):
   predator + prey → both go home (2600 ms); same role + opposite gender → 💕 and each gets a baby that follows
   it and absorbs one shot (max 6 per race), 10 s cooldown; otherwise (and always for the Human) they pass.
   Big 🐢3 🐇2 🐆1 GO! countdown (taps before GO ignored). Adult mode: longer tracks + a shared weather timeline
   — night (dark screen, light around racers, longer glowing spotlights), rain (puddles slide racers back; a big
   ⚡ FREEZE! warning with tint + vibration 1.7 s before the freeze; tapping in the freeze = same zap for anyone),
   wind (gusts push everyone back equally); tapping too fast at night or in rain trips the animal. Text in both
   games can't be selected or long-pressed (useNoSelect).

15. **⭐ Party Star (v11, visible to everyone)**: an advanced user (or admin) logs in → `/room` shows the popup once per
   login session (name contains …, case-insensitive; optional per-session perk tweaks) → `PUT /api/me/party-star` stores
   it in `sessions.party_star`. Rooms they create from `/room` (`?host=1` → `host:true`) get `creator_id` +
   `creator_session` and, when a player name matches, a snapshot `rooms.party_star = {player, gender, label, perks, list}`
   (first match only; later label/perk edits don't change running rooms). Logout deletes the session row → the setup is
   gone; a fresh login asks again. Everyone sees the start announcement "⭐ <label>: <name>" + the plain perk list, a ⭐
   badge (animal list, Animals box, race lane, results, champion), and a label on anything a perk produced ("⭐ <label>’s
   pick 💕", "⭐ <label>’s drink odds / luck"). Defaults (admin card; toggle + value each): chicken-out drinks 80/10/10
   water/sparkling/alcohol · 90 % of the star’s questions = partner card with an opposite-sex player, timer ≥ 15 s ·
   surprise pair cards 90 % opposite-sex partner · luck 70 % (ToD: an alcohol chicken-out drink is re-rolled to
   water/sparkling; Race: a hunter that spots the star looks away, ⭐ shown) · Race ×1.5 distance per tap · never the
   Human · 80 % an opposite-sex same-role racer joins the star's heat on a crossing track · hunters + weather 15 %
   gentler on the star’s track. Public / normal rooms are unchanged (no star).

```mermaid
flowchart LR
  U["Advanced user logs in"] --> PP["/room: ⭐ popup (once per login)<br/>match + perks"]
  PP -->|"PUT /api/me/party-star"| S[("sessions.party_star")]
  U --> CR["➕ New ToD / Race room (?host=1)"]
  CR -->|"POST /api/rooms or /api/race/start {host:true}"| RS["resolveRoomStar<br/>advanced? session match? first matching player"]
  S --> RS
  ST[("settings.party_star<br/>label + default perks")] --> RS
  RS --> RM[("rooms: creator_id, creator_session,<br/>party_star snapshot")]
  RM --> ANN["Everyone sees: ⭐ label: name + perk list,<br/>⭐ badges, labelled perk cards / pairs / drinks"]
  LO["Logout"] -->|"DELETE session row"| S
```

16. **🍀 Blessed + 🎡 wheel (v12)**: the session name match is now the **blessed** player: quiet perks for the whole
   room (chicken-out drink odds, luck re-roll, race ×strides, never the Human, gentler hunters/weather), never named on
   screen (the race start response carries per-racer `boost` because the race runs on the phone). The **Party Star**
   (visible: ⭐ badge + collapsed perk dropdown) has ALL perks incl. the pairing perks (partner questions, surprise
   partner, race crossing partner); pairing perks only ever apply to the current star. Game 1: star = blessed. When a
   game ends (v12b: EVERY game, see 18; ToD end / race champion → `race_end {order}`), the server spins the wheel (crypto, weighted:
   ToD base + bonus for most dares DONE (rank 1-3), most chicken-outs × factor and always the smallest; Race base +
   podium bonus; blessed + %) and stores `state.wheel`; every phone animates the same result. "Play again"/"Again" in
   the same group sends `prev {code, token}` → the winner is the next star (falls back to the blessed player if the
   winner is not in the new group; a race replay keeps the animals). Per-card / race "⭐ pick" labels were removed.
17. **iPhone Safari bars (v12)**: the race board's box = min(visualViewport.height, 100svh, innerHeight, layout
   viewport) − safe areas − 12 px, written as px CSS variables; re-measured on visualViewport resize/scroll, resize and
   rotation. Before ▶ a changed size gets a new map; mid-race the map layer is scaled (transform) to fit, so the
   bottom tap buttons never slide under Safari's URL pill + toolbar.
18. **🎡 Wheel after EVERY game (v12b)**: before v12b the wheel only spun in rooms that HAD a Party Star (an advanced
   user's host room with a session name match) — a plain race has no room at all, so it never called the server at
   the champion and never showed a wheel; plain ToD rooms had no star → no wheel either. Now every end spins it:
   ToD `end`/complete (room stats), hosted race `game_end {order}`, plain race `POST /api/wheel {order, ticket}`.
   Without a star the admin weights are used without the blessed bonus. The winner is the next game's ⭐ Party Star
   (admin default perks) via `prev` — `{code, token}` for rooms (plain rooms: token only; host rooms: token + the
   same login session) or `{ticket}` for stateless games (same group keeps its animals).

19. **Polish (v13)**: setup rows (shared `PlayerRows`, both games): the picked gender glows (filled + ring + ✓,
   `aria-pressed`) even while the "Pick Male or Female" error shows; the red highlight leaves each row as soon as it
   has a gender and the error clears when all are set; rows can no longer overflow sideways on narrow phones.
   Truth or Dare shows every “who” (turn, chicken scores, cards naming a player, Animal Match / Human / Whisper /
   Chooser surprises, results awards + pairs + titles, the advanced live view) as **animal emoji + name** via
   `components/party/PlayerTag.js` (gender dot only as a fallback). Results list “Everyone’s title” first.
   The `children` level is labelled **Newbies** (UI + admin); ids and stored values are unchanged.

```mermaid
flowchart LR
  RM[("room.animals<br/>name → {emoji, name, role}")] --> PT["PlayerTag / WithTag<br/>🦊 Leo (dot fallback)"]
  PT --> T1["turn + chicken scores"] & T2["cards naming a player"] & T3["surprises: match · human · whisper · chooser"] & T4["Results: titles FIRST → awards → pairs → animals"] & T5["advanced live view + history"]
  PR["PlayerRows (ToD + Race)"] --> G["picked gender: fill + glow ring + ✓<br/>error row red only until picked → onFixed clears error"]
  LV["LEVELS: id 'children'"] --> NB["label “Newbies” (UI + admin)"]
```

20. **Profiles (v14)**: advanced users edit their profile on `/me` (username read-only; only the admin renames
   usernames on /admin). The picture is cropped/compressed on the phone (canvas → ~128 px WebP/JPEG ≤ 15 KB) and the
   server re-checks type (magic bytes: WebP/JPEG only → 415) and size (> 30 KB → 413), stores it in Postgres and
   serves it by a fresh opaque key with immutable caching. When the user creates a host room (ToD or race) with a game
   name set, `useOwnPlayer` puts that name first (locked row); the server (`ownerOf`) re-checks it against the
   signed-in creator, deals the favourite animal (1:1 split kept by rebalancing the others) and links the player by
   account id (`ownerUid`, server-only). Only that linked player gets the quiet blessed perks + wheel bonus and the
   picture (`<Face>` in PlayerTag, Animals box, race lane button + canvas sprite, results, champion, wheel legend;
   emoji fallback). The same name typed in any other room is just a name. Password reset: `/forgot` → 6-digit code by
   email (Resend) → new password; generic answers, per-IP + per-account limits, sessions revoked on success.

```mermaid
flowchart LR
  ME["/me (profile + picture)"] -->|"PUT ≤30 KB webp/jpeg"| UP[("user_profiles")]
  UP --> AV["/api/avatar/key<br/>immutable cache"]
  HOST["host room create<br/>(ToD /api/rooms · race /api/race/start)"] --> OW["ownerOf(session user, host, names)"]
  UP --> OW
  OW --> P1["player 1 = game name<br/>fav animal · others rebalanced"]
  OW --> LNK["party_star.ownerUid (server-only)"]
  LNK --> PK["quiet perks + wheel bonus"]
  OW --> PICS["room.pics {name: url}"] --> FACE["Face: tag · animals · lanes · sprite · results · wheel"]
  IMP["same name elsewhere"] -.->|no link| NONE["no perks, no picture"]
  FG["/forgot"] --> RS["lib/reset.js: hashed code 15 min"] -->|Resend| MAIL["recovery email"]
```


### Dragon Gate (v15)

English name **Dragon Gate** (射龍門). English UI, Animal coins, the app is the dealer, one phone, 2–16 players.
Turns follow the player list (broke players are skipped). Setup picks Starting coins (100–1500 in steps of 100,
default 500 for any table size; the server validates and falls back to 500). Everyone antes **20** at the start and on
every refill (pot is never below 20 at the start). Bets are multiples of 20, minimum 20, up to **min(player's coins,
current pot)** (v15.3, enforced in the engine for plain and hosted games; when that cap is under 20 it is the only
bet). The server rounds other amounts down. 🔥 Max (“All in” when coins ≤ pot) bets the cap exactly, even when that is
not a multiple of 20. A GOAL takes the bet from the pot; a loss pays the bet (X2/X3 capped at the player's coins) into
the pot.

**Used-cards view (v15.3, advanced only):** when the request carries a signed-in advanced/admin session (in a hosted
room: the room's creator), the start/action responses add `seen = { ranks: [{rank, dealt, left}] A..K, pile, total,
sets }`, computed on the server from the private draw pile (v16: dealt = every card ever brought into this shoe —
decks × sets, carried over when the decks are kept — that is not in the pile, incl. the table; no reshuffle counter). It is never part of `publicView` or the sealed ticket, so anyone else sees
nothing. The phone shows it behind a small collapsed “👁 N” chip (N = cards left in the pile). **The game ends as soon as ANY player's balance reaches 0**
(v15.2): that player drinks (big 🍺 screen), then ranking by coins and the 🎡 Party Star wheel. Ranking games use the admin “Animal Race / ranking games”
wheel weights. After a win that empties the pot, everyone who can still pay anted again, then the **next** player
shoots (the player who just took the pot does not go again immediately). Players with 0 coins who cannot ante are
out for the rest of the game.

Quiet blessed perks (same identity rules as other games: session name-match, plus the host’s own linked player; also
the visible star via `hasQuiet`) are applied only on the server: 30% chance to redraw a losing third card once, then
20% chance to step X3→X2 or X2→1× miss. The public JSON never includes a reroll/step flag. The visible ⭐ Party Star
gets one Star shot per ante round (after a losing third card, before pay / Try My Luck) and a visibly kinder Try My
Luck wheel. Pairing perks do not apply.

**v16 changes**

- **Guess fix:** High/Low used to only *select* a guess (`aria-pressed`); the deal happened on a separate “Guess high ·
  N” button further down the screen (off-screen on a phone, below the bet panel), and the full-screen result banner
  (`.dg-flash`, `pointer-events: auto`, 1.1 s timer re-armed by every parent render) could swallow the first tap. Now
  ⬇ Low / ⬆ High **are** the action (one tap deals the third card; 🔥 Max ⬇ / Max ⬆ in Coins mode), the controls sit
  right under the cards (bank list below), and the banner never takes a tap.
- **No reuse of cards in a game:** `take()` never reshuffles. `dealPosts` needs `TURN_CARDS = 5` (2 posts + third +
  quiet reroll + Star shot); below that the phase is **`decks`**: “➕ Add new decks” (`add-decks`: a fresh shuffled set
  of the same number of decks goes *under* the leftover cards, `sets += 1`) or “🏁 End game”. End of game:
  “🆕 Play again with new decks” or “♻️ Keep using the current decks” → `start { keep: {ticket} | {room} }`;
  `carriedShoe()` reads the old pile (sealed ticket, or the room row after a token check) so the next game continues from
  the remaining pile. Discards are no longer stored.
- **Mode picker:** 🪙 Coins (unchanged) or 💵 Real bets (`style: 'real'`): no coins/ante/pot/bet amounts/rankings, no
  drink-on-zero; only the draws, banners, ⭐ Star shot, quiet blessed reroll + step-down, and TRY MY LUCK with no-coin
  labels (All clear · Pay half · Sips instead (2 sips × loss multiple) · Double sips · Pay double · Table toast, same
  odds). The result says how many times their bet the player pays. Runs until End → 🎡 Party Star wheel; the wheel
  is **unranked** (equal base slices; blessed bonus still applies): the wheel ticket carries `u:1`, and a hosted room
  reads `state.gate.style`.
- **🍺 Get Drink & Hint** (all modes, phase `bet`, unlimited): server wheel 1 shot + hint 40% · 1 shot 25% · 2 shots +
  hint 20% · 3 shots + hint 10% · everyone 1 shot 5% (no hint). Hint (uniform): next card RED/BLACK (pile[0] = the card
  the bet draws) · how many cards left are > 7 · how many are ≤ 7 · how many ♠/♥/♦/♣ are left (one suit at random). All
  true for the private pile at that moment; the phone only gets the text (`hints[]` for this turn, `drink` = last spin).
  A colour hint sets private `hintColor`: a quiet reroll replacement must be the first card of that colour in the pile,
  else the reroll is skipped for that card.
- **v16.1 ranks only:** card faces show the rank only (A, 2..10, J, Q, K) in one neutral ink colour — no suit symbols
  or red/black anywhere in Dragon Gate. `publicCard()` sends `{ rank, value, label: rank }`; suits stay in the private
  pile and reach the table only through a Get Drink & Hint text.

- **v16.2 wheel GUI (all Dragon Gate wheels + the shared Party Star wheel):** slice labels no longer overlap
  (wrap, smaller type, or just outside the rim — verified for coins/real/star luck, the hint wheel, and a 2- or
  16-player Party Star wheel). After Spin the wheel starts fast and eases down over **5.8s**
  (`cubic-bezier(0.08, 0.82, 0.05, 1)`, 6 turns) onto the already-chosen server slice, then the winning words
  magnify on the same page with a 3-beat flash (~2.4s) before result actions appear. Other games that render
  `<EndWheel>` / `<StarWheel>` get the same motion and reveal without a layout rewrite.

- **v16.3 deal animation + 10s cruise wheel:** posts and the third card fly in from a small shoe, flip, bounce and
  glow (staggered when both posts appear; ranks-only faces unchanged). Every wheel starts spinning on its own as
  soon as it appears, with a 10s countdown and TAP TO STOP; the result stays until tapped.

- **v16.4 unveil, Pay-or-Luck, floated odds, accelerating wheel, titles, Party Animal:**
  After the third card is dealt the table stays on phase `unveil` with a dramatic full-screen GOAL / MISSED /
  DOUBLE (X2) / TRIPLE (X3) until the player taps. Then a loss offers **Pay** or **TRY MY LUCK** (`choice`); the
  luck wheel is not created and does not spin until they pick TRY MY LUCK. Pay applies the loss immediately
  (coins into the pot, or in Real bets they pay the table). Each luck / hint spin rolls fresh odds: ±10
  percentage points around the base (hint 40/25/20/10/5, luck as in `LUCK_WEIGHTS`), clamp every slice to ≥ 5%,
  renormalize to 100% (server-side). Percentages are not shown on any luck / hint / Party Animal wheel or
  legend; labels are the option names only. Tight labels (`Everyone`, `Table toast`) sit **inside** the slice.
  Chicken out requires **1 sip** (no coins). End screen titles (one headline each) include Most Accurate Shooter,
  Worst Shooter, Best Drinker, Broke (Coins), Luckiest, Biggest Chicken. **Party Animal:** in Coins mode, most
  coins (tie: who reached that total first, then seat order); in Real bets, an equal-slice wheel at the end
  (same new spin feel). They start first in the next game and get the quiet blessed combat perks (reroll +
  step-down), stacked if already blessed, persisted via `partyFrom` on the previous ticket / room — the advanced
  used-cards view is not granted. Then the usual Party Star wheel still runs. **Spin physics:** during the 10s
  cruise the wheel accelerates (faster and faster). The instant of a tap or the timer hitting 0, it only
  decelerates from its current speed down to a stop on the server slice — it must never speed up after the click.


```mermaid
flowchart LR
  B["bet phase"] -->|"🍺 hint (any number)"| HW["server: HINT_SLICES 40/25/20/10/5<br/>makeHint() true for the pile<br/>colour → private hintColor"]
  HW --> B
  B -->|"⬇ Low / ⬆ High (one tap) · Shoot"| C["third = pile[0]<br/>quiet reroll keeps hintColor"]
  C --> R["result → Next"]
  R --> D{"pile ≥ 5?"}
  D -->|yes| B
  D -->|no| O["phase decks: ➕ Add new decks / 🏁 End"]
  O -->|add-decks| B
  O -->|end| E["over → 🎡 wheel (unranked in Real bets)<br/>🆕 new decks / ♻️ keep decks (keep → carriedShoe)"]
  E -->|"start {keep}"| B
```

```mermaid
flowchart TB
  S["Setup: players + 2–4 decks<br/>(default 2 for 2–6, 3 for 7–16)<br/>starting coins 100–1500 (default 500) · ante 20"] -->|"POST /api/dragon-gate/start<br/>prev wheel ticket / room → ⭐ star"| T["Ante into the pot<br/>deal two face-up posts"]
  T --> B{"Pair or consecutive?"}
  B -->|no| G["Bet in 20s up to min(coins, pot) or 🔥 Max<br/>or 🐔 Chicken out (pay 0)"]
  B -->|yes| H["Guess High or Low, then bet<br/>or 🐔 Chicken out"]
  G --> C["Deal third card<br/>quiet blessed: 30% reroll if losing,<br/>then 20% step X3→X2 / X2→miss"]
  H --> C
  C -->|GOAL| W["Take bet from the pot"]
  C -->|MISS / X2 / X3| L{"⭐ Star shot left this ante?"}
  L -->|yes, star’s turn| SS["Optional ⭐ Star shot<br/>replacement card stands"]
  L -->|no| K
  SS -->|GOAL| W
  SS -->|still a loss| K["Optional 🎡 TRY MY LUCK<br/>⭐ Star Luck is visibly kinder"]
  K --> P["Pay coins (all-in if short), or sips / toast / all-clear"]
  W -->|pot hits 0| R["Everyone antes again<br/>Star shot resets<br/>NEXT player shoots"]
  W -->|pot left| N
  P -->|nobody at 0| N["Next player"]
  R --> T
  N --> T
  C -.->|advanced session only| U["👁 seen: dealt / left per rank<br/>(server-side, never in public JSON)"]
  W -->|End game| E["Ranking by coins<br/>useEndWheel → 🎡 Party Star"]
  P -->|a player hits 0 coins| D["🍺 NAME DRINKS! screen"] --> E
```

### Adding a game: the 🎡 wheel comes for free

1. Add the slot in `lib/gameSlots.js` (`wheel` defaults to true; set `wheel: false` to opt out).
2. In the page: `const end = useEndWheel('<game-id>')` (components/party/useEndWheel.js).
3. Start: send `prev: end.prev()` to your start endpoint, then `end.clear()`; on the server call
   `loadPrev(user, body.prev, '<game-id>')` → `resolveRoomStar(user, host, game, names, genders, prev)` for the star.
   A stateless game returns `signTicket({ g: '<game-id>', p: names, r: star?.round || 0 })` as `ticket`.
4. End: `end.finish({ order })` with the final ranking, winner first (+ `room` or `ticket`), and render
   `<EndWheel end={end} label={star?.label} />`. Ranking weights = the admin "Animal Race / ranking games" fields.
   A game scored in its own room (like ToD) sets `wheelFrom: 'room'` and calls `end.show(room.wheel, {code, token})`.

```mermaid
flowchart LR
  S[("sessions.party_star<br/>name match")] --> RS["resolveRoomStar<br/>blessed = first match<br/>star = prev wheel winner ∈ group, else blessed"]
  PR["prev {code, token} (room) or {ticket} (stateless)<br/>(Play again / Again / same group)"] --> RS
  RS --> RM[("rooms.party_star<br/>{player, blessed, perks, wheel, round}")]
  RM --> Q["🍀 quiet perks: star + blessed<br/>drinks · luck · strides · never Human · gentler"]
  RM --> V["⭐ visible star: badge + collapsed dropdown<br/>+ pairing perks (partner, surprise, crossing)"]
  RM --> END["EVERY game ends (v12b, star or not):<br/>ToD end · room game_end {order} · POST /api/wheel {order, ticket}"]
  REG["lib/gameSlots.js<br/>wheel: true (default) · wheelFrom"] --> END
  END --> W["spinWheel (crypto)<br/>dares done · chicken-outs · podium · blessed +% (only if blessed)"]
  W --> SW["🎡 StarWheel animation on every phone"]
  W -->|"state.wheel.winner / signed ticket"| PR
```

### Animal Race (v9) on the phone

```mermaid
flowchart TB
  S["Setup: players + mode<br/>Race! → prefetch race code"] -->|"POST /api/race/start (only call)"| M["Meet the animals<br/>heat plan"]
  M -->|"requestLayout(slot, w×h, n, mode) for every heat<br/>w×h = boardSize(): visible viewport − safe areas (v10)"| W["🧵 layout.worker.js<br/>geometry.layout(): curves A/B, offset crossings,<br/>exact equal length, covers + roam (local frame)<br/>short screens: tight passes (buttons 92/84 px)"]
  W -->|"map (cached in layoutClient)"| B
  M -->|"Let's race"| B["RaceBoard: bg canvas + rAF canvas + night layer"]
  B -->|"▶"| C["🐢3 🐇2 🐆1 GO! (early taps ignored)"]
  C --> E["engine.step(now) each frame<br/>taps · hide 🌿 · hunter waves · aim/shoot/touch ·<br/>health/regen · babies · crashes · Adult weather"]
  E -->|"events"| H["haptics (navigator.vibrate) · FREEZE! · 🤠 banner"]
  B -.->|"visualViewport resize before ▶ → new map (v10)"| W
  E -->|"winner hops into the 🏊 pool + splash"| R["Results (next heat's map already built)"]
  R -->|"Heat N ▶ (≈10 ms to first frame)"| B
```

## Security summary

- Argon2id (m=19 MiB, t=2, p=1) password hashes; plaintext is never stored or logged.
- Random session tokens; only their SHA-256 is stored; httpOnly + Secure + SameSite=Lax cookies; 12 h expiry.
- Lockout after 5 failed logins (15 min) + per-IP throttle (20 failures / 15 min); constant-time handling of unknown users.
- CSRF: SameSite=Lax cookies + strict `Origin` check on every POST/PUT/PATCH.
- Role checks on every protected API route on the server; disabling a user or resetting a password deletes their sessions.
- Parameterized SQL only; all inputs validated (names, levels, queue items, WHERE limited to an allow-list).
- Admin account changes (username/password) require the current password; a password change signs out other sessions.
- v14: profile pictures are type-sniffed (WebP/JPEG only) and size-limited on the server, served with nosniff + `default-src 'none'`; reset codes are hashed, single-use, 15 min, limited per IP/account; reset responses never reveal whether an account exists; admins cannot be reset by email.
- First admin only via `ADMIN_SETUP_SECRET`, and only while no admin exists.

## v17 languages + Drink Responsibly

Player-facing UI is English, Traditional Chinese (zh-Hant, Hong Kong–friendly wording) and Thai. A compact chip
row (`EN` / `中` / `ไทย`) sits in the site header on every page. Tapping a chip selects that language; tapping a
second one shows both, in tap order, joined with ` / ` (example: `GOAL! / 入門！`). A third tap replaces the second
language. Tapping an active chip removes it, but one language always stays. The choice is stored in
`localStorage` key `partygames.lang.v1` (default `['en']`). There is no heavy i18n library.

Server payloads stay mostly English (and small). The client renders them: UI keys through `t()`, bank/drink/surprise
phrases through `tx()` / `cardText()`, hint and wheel-slice ids through structured fields (`hint()`, `sliceLabel()`).
Player names are never translated. Custom admin wording (home blurb, Party Star label, custom drinks) is shown as
typed unless optional per-language fields are filled. Dragon Gate stays **射龍門** in Chinese; GOAL is **入門！**.

Fonts: Noto Sans TC + Noto Sans Thai, with PingFang TC / Thonburi / system fallbacks. Bilingual mode slightly
shrinks buttons; wheel labels stack the ` / ` parts inside the slice and never sit outside the rim.

The home “House Rule” heading is now **Drink Responsibly**. Default text: *Drink and play to become the party
animal star!* Admin can edit it (`settings.home_blurb`, max 200 characters, no `<` `>`), with optional Chinese and
Thai fields. If only English is custom, every language shows that English; if zh/th are set, those languages use them.

```mermaid
flowchart TD
  Chips["LanguageChips: EN / 中 / ไทย"] -->|"tap"| Toggle["toggleLang: add 2nd, replace 2nd, remove if not last"]
  Toggle --> Store["localStorage partygames.lang.v1"]
  Store --> Render["t() / tx() / cardText() / hint() / sliceLabel()"]
  Render --> Screens["Home, login, rooms, ToD, Animal Race, Dragon Gate, wheels, banners"]
  Admin["Admin Drink Responsibly: en + optional zh/th"] --> Setting["settings.home_blurb"]
  Setting --> Home["Home: default is translated; custom shown as typed"]
```
