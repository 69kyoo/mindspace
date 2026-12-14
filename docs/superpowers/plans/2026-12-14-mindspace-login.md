# Mindspace Login Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A stunning, working login/registration page (Discord + email/password) for the mindspace chat forum, on GitHub Pages with a Supabase backend, plus a guarded forum lobby page.

**Architecture:** Static site, no build. ES modules loaded via an import map from jsDelivr. Pure logic (validation, error text, brain point cloud, point budget) lives in `assets/js/lib/` with no DOM or `three` imports, so Node's built-in test runner can test it. DOM/WebGL/Supabase glue lives in `assets/js/` and is verified in the browser pane.

**Tech Stack:** HTML/CSS/vanilla JS (ES modules), three.js 0.187.0 (Points + ShaderMaterial + UnrealBloomPass), @supabase/supabase-js 2.120.0 (`https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm`), Postgres SQL on Supabase, `node --test` (Node 24).

**Spec:** `docs/superpowers/specs/2026-12-14-mindspace-login-design.md`

## Global Constraints

- Everything free: Supabase free tier, GitHub Pages, Discord OAuth. No paid service.
- No build step; all paths relative (site is served at `https://69kyoo.github.io/mindspace/`, later a custom domain at `/`).
- All user-facing text in Hungarian.
- Email confirmation off (`mailer_autoconfirm: true`); no password-reset flow.
- Only the public anon/publishable key in the repo. Never commit the access token or Discord secret.
- Look: black background, thin uppercase mono-ish UI with wide letter spacing, as in the reference video.
- Username: 3–20 chars, `/^[\p{L}\p{N}_-]{3,20}$/u`, unique case-insensitively. Password: min 8 chars.
- `prefers-reduced-motion: reduce` → brain static; no WebGL → CSS gradient fallback, login still works.

## Review Focus

1. Username already taken at registration → Hungarian "foglalt" message before signUp, never Supabase's generic "Database error saving new user" (test in Task 1 + Task 4).
2. Discord login returns to `forum.html` with tokens in the URL → lobby must wait for the session to load instead of bouncing back to login (verified in Task 5).
3. Already signed-in user opens `index.html` → goes straight to the lobby (Task 5).
4. WebGL unavailable or reduced motion → login panel fully usable (Task 3).
5. Wrong password / email already registered / network error → specific Hungarian messages (Task 1 tests).

---

### Task 1: Project skeleton + validation and error text

**Files:**
- Create: `package.json` (`{"name":"mindspace","private":true,"type":"module","scripts":{"test":"node --test tests/"}}`), `.nojekyll`, `.gitignore` (`node_modules/`, `*.mp4`, `.env*`)
- Create: `assets/js/lib/validation.js`, `assets/js/lib/authErrors.js`
- Test: `tests/validation.test.js`, `tests/authErrors.test.js`

**Interfaces:**
- Produces: `validateUsername(name: string): string|null` (null = ok, else Hungarian error), `validateEmail(email: string): string|null`, `validatePassword(pw: string): string|null`, `authErrorMessage(err: {code?: string, message?: string, status?: number}|null): string`

- [ ] **Step 1: Write failing tests**

```js
// tests/validation.test.js
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { validateUsername, validateEmail, validatePassword } from '../assets/js/lib/validation.js';
test('username ok', () => { assert.equal(validateUsername('Kyoo_69'), null); assert.equal(validateUsername('Árvíztűrő'), null); });
test('username too short/long/bad chars', () => {
  assert.match(validateUsername('ab'), /3/); assert.match(validateUsername('a'.repeat(21)), /20/);
  assert.ok(validateUsername('has space')); assert.ok(validateUsername('x@y!'));
});
test('email', () => { assert.equal(validateEmail('a@b.hu'), null); assert.ok(validateEmail('nope')); assert.ok(validateEmail('')); });
test('password min 8', () => { assert.ok(validatePassword('1234567')); assert.equal(validatePassword('12345678'), null); });
```

```js
// tests/authErrors.test.js
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { authErrorMessage } from '../assets/js/lib/authErrors.js';
test('known codes map to Hungarian', () => {
  assert.equal(authErrorMessage({ code: 'invalid_credentials' }), 'Hibás e-mail-cím vagy jelszó.');
  assert.equal(authErrorMessage({ code: 'user_already_exists' }), 'Ezzel az e-mail-címmel már regisztráltak.');
  assert.equal(authErrorMessage({ code: 'username_taken' }), 'Ez a felhasználónév már foglalt.');
  assert.equal(authErrorMessage({ code: 'weak_password' }), 'Túl gyenge jelszó – legalább 8 karakter kell.');
  assert.equal(authErrorMessage({ code: 'over_request_rate_limit' }), 'Túl sok próbálkozás. Várj egy kicsit, és próbáld újra.');
});
test('network / unknown', () => {
  assert.equal(authErrorMessage({ message: 'Failed to fetch' }), 'Nincs kapcsolat a szerverrel. Ellenőrizd az internetet.');
  assert.equal(authErrorMessage({ code: 'whatever' }), 'Valami hiba történt. Próbáld újra.');
  assert.equal(authErrorMessage(null), 'Valami hiba történt. Próbáld újra.');
});
```

- [ ] **Step 2: Run `npm test`** — Expected: FAIL (modules not found).
- [ ] **Step 3: Implement both modules** with the exact strings above; `user_already_exists` also matches code `email_exists`.
- [ ] **Step 4: Run `npm test`** — Expected: all PASS.
- [ ] **Step 5: Commit** `git add package.json .nojekyll .gitignore assets/js/lib tests && git commit -m "feat: validation and Hungarian auth error text"`

### Task 2: Brain point cloud + point budget

**Files:**
- Create: `assets/js/lib/brainShape.js`, `assets/js/lib/pointBudget.js`
- Test: `tests/brainShape.test.js`, `tests/pointBudget.test.js`

**Interfaces:**
- Produces: `generateBrain(count: number, seed?: number): { positions: Float32Array, colors: Float32Array, scatter: Float32Array, cluster: Uint8Array }` — positions length `3*count`, brain fits in box x∈[-1.6,1.6], y∈[-1.1,1.1], z∈[-1.2,1.2]; `scatter` = random start positions on a sphere of radius 6–9 for the assemble animation; `cluster` ∈ [0,11] (12 colour regions like the video's "spaces"); colours in [0,1]. Deterministic for equal seed (use a mulberry32 PRNG).
- Produces: `pointBudget({ width: number, deviceMemory?: number, reducedMotion: boolean }): number` — `width<768 → 9000`, `deviceMemory<=4 → 14000`, else `26000`; `reducedMotion` halves the result.

- [ ] **Step 1: Write failing tests** — `brain has correct lengths`, `all points inside bounds`, `two hemispheres: points exist with x<-0.2 and x>0.2 and few (<3%) with |x|<0.05` (central fissure), `same seed → identical positions`, `cluster values 0..11`; `pointBudget` cases: `{width:375,reducedMotion:false}→9000`, `{width:1920,deviceMemory:4,…}→14000`, `{width:1920,deviceMemory:8,…}→26000`, `{width:1920,deviceMemory:8,reducedMotion:true}→13000`.
- [ ] **Step 2: Run `npm test`** — FAIL.
- [ ] **Step 3: Implement.** Brain shape: two hemispheres, each an ellipsoid (rx 0.75, ry 1.0, rz 1.15) centred at x=±0.8; sample a direction, radius = surface × (0.82 + 0.18·u) for a shell feel, add gyri as surface displacement `0.06·sin(9θ)·sin(7φ)`; flatten the bottom (y < -0.7 → scale y 0.6); add a cerebellum blob (~8% of points, ellipsoid r 0.45 at (0,-0.75,-0.85)) and a short brain stem (~3%, cylinder r 0.12 down to y=-1.1). Clamp to the box. Cluster = octant of the hemisphere × lobe bucket; colours from a 12-colour palette sampled from the video (warm red/orange front, yellow/green top, cyan/blue back, violet cerebellum) with ±10% brightness jitter.
- [ ] **Step 4: Run `npm test`** — PASS.
- [ ] **Step 5: Commit** `feat: procedural brain point cloud and device point budget`

### Task 3: 3D scene and page shell

**Files:**
- Create: `index.html`, `assets/css/main.css`, `assets/js/brain.js`

**Interfaces:**
- Consumes: `generateBrain`, `pointBudget` (Task 2)
- Produces: `startBrain(canvas: HTMLCanvasElement): { flyThrough(): Promise<void>, dispose(): void } | null` — returns `null` when WebGL is unavailable (caller adds `body.no-webgl`, which shows a CSS radial-gradient starfield).

- [ ] **Step 1: `index.html`** — import map (`three` → `https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js`, `three/addons/` → `…/examples/jsm/`); full-screen `<canvas id="brain">`; top bar: `MINDSPACE` left, centre `[ BÉTA ]  ·  A GONDOLATOK TERE`, right a live counter `PONTOK 26 000`; bottom-left a "SPACES"-style legend of 5 colour dots with fake counts (decorative, like the video); right side the auth panel markup (filled in Task 5, now a placeholder `<aside id="auth-panel">`); `<script type="module" src="assets/js/main.js">` where `main.js` just calls `startBrain`.
- [ ] **Step 2: `main.css`** — black `#000`, text `#e8e8e8`, font stack `"JetBrains Mono", ui-monospace, monospace` (Google Fonts link), 11px uppercase labels with `letter-spacing: .18em`, panel `rgba(10,10,12,.72)` + `backdrop-filter: blur(14px)` + 1px `rgba(255,255,255,.12)` border, no rounded corners beyond 2px. Mobile (<768px): panel becomes bottom sheet, legend hidden.
- [ ] **Step 3: `brain.js`** — `THREE.Points` with `ShaderMaterial` (additive blending, soft round sprites, size attenuation, per-point twinkle via `uTime`); uniform `uAssemble` 0→1 over 3.2 s with easeOutCubic mixes `scatter`→`positions`; slow Y rotation 0.06 rad/s plus slight tilt following the pointer; pointer ripple: uniform `uMouse` (ray hit on the brain's bounding sphere) pushes points within 0.35 outward with a falloff; `EffectComposer` + `RenderPass` + `UnrealBloomPass(strength .9, radius .6, threshold 0)` + `OutputPass`, bloom skipped when budget ≤ 9000; DPR capped at 2; pause on `visibilitychange`; reduced motion → render one assembled frame only. `flyThrough()` animates camera z 4.2 → 0.2 and fades bloom up over 1.1 s, then resolves.
- [ ] **Step 4: Verify in browser** — serve with `python -m http.server 8080` (background), open `http://localhost:8080/` in the browser pane: points fly in and form a recognisable two-hemisphere brain, it rotates, the pointer ripples it, no console errors. Then emulate `mobile` preset: still renders, panel at bottom. Then in the console run `document.body.classList.add('no-webgl')` path by loading with `?nowebgl` (main.js honours this flag for testing) → gradient fallback shows.
- [ ] **Step 5: Commit** `feat: 3D brain scene and page shell`

### Task 4: Supabase database and auth config

Needs from the user: project URL, anon/publishable key, a personal access token (kept only in the shell environment as `SUPABASE_ACCESS_TOKEN`, never written to a file).

**Files:**
- Create: `supabase/schema.sql`, `assets/js/config.js` (`export const SUPABASE_URL = '…'; export const SUPABASE_ANON_KEY = '…';`)

**Interfaces:**
- Produces: table `public.profiles(id uuid pk → auth.users on delete cascade, username text not null, avatar_url text, created_at timestamptz default now())` with unique index on `lower(username)`; RPC `public.username_available(name text) returns boolean` (security definer, granted to `anon, authenticated`); trigger `on_auth_user_created` → `public.handle_new_user()`.

- [ ] **Step 1: Write `schema.sql`** (idempotent: `create … if not exists`, `create or replace`). RLS on; policies: select for `authenticated`; update only `auth.uid() = id`; no insert/delete policies (trigger inserts as definer). `handle_new_user`: base name = `raw_user_meta_data->>'username'`, else `custom_claims->>'global_name'`, `full_name`, `name`, else `'tag'`; strip chars outside `[\p{L}\p{N}_-]` (Postgres: `regexp_replace(x, '[^[:alnum:]_-]', '', 'g')`), pad/trim to 3–20; while `lower(username)` exists append `_` + 4 random digits (trim base to keep ≤20). Never raises on collision. `avatar_url` from `raw_user_meta_data->>'avatar_url'`.
- [ ] **Step 2: Apply** via `POST https://api.supabase.com/v1/projects/$REF/database/query` with `{"query": <file contents>}`. Expected: 201, no error.
- [ ] **Step 3: Auth config** via `PATCH https://api.supabase.com/v1/projects/$REF/config/auth`: `mailer_autoconfirm: true`, `password_min_length: 8`, `site_url: "https://69kyoo.github.io/mindspace/"`, `uri_allow_list: "https://69kyoo.github.io/mindspace/**,http://localhost:8080/**"`. Discord stays off until the user supplies client id/secret (Task 6).
- [ ] **Step 4: Verify with SQL queries** through the same endpoint: create two users with `auth.admin`-equivalent REST (`POST /auth/v1/signup` with anon key, `data.username` = `Teszt_A`) → profile row `Teszt_A`; second signup with `data.username` = `teszt_a` → succeeds with suffixed name (trigger never fails); `select public.username_available('TESZT_A')` → false; as anon, `select * from profiles` via REST → empty (RLS). Delete the test users afterwards via `delete from auth.users where email like 'mindspace-test-%'`.
- [ ] **Step 5: Commit** `git add supabase/schema.sql assets/js/config.js && git commit -m "feat: Supabase profiles schema, RLS and config"`

### Task 5: Auth panel and forum lobby

**Files:**
- Create: `assets/js/supabaseClient.js`, `assets/js/auth.js`, `forum.html`, `assets/js/forum.js`
- Modify: `index.html` (panel markup), `assets/js/main.js`, `assets/css/main.css`

**Interfaces:**
- Consumes: `config.js`, Task 1 validators + `authErrorMessage`, `startBrain().flyThrough()`, RPC `username_available`
- Produces: `supabase` (client from `createClient(SUPABASE_URL, SUPABASE_ANON_KEY)`), `lobbyUrl(): string` = `new URL('forum.html', location.href).href`

- [ ] **Step 1: Panel markup** — header `BELÉPÉS / REGISZTRÁCIÓ` tabs (ARIA tablist); big `Belépés Discorddal` button (Discord blurple `#5865F2` outline glow); divider `VAGY`; fields e-mail, jelszó (+ felhasználónév on the register tab); submit `BELÉPÉS` / `FIÓK LÉTREHOZÁSA`; `role="alert"` message line. Labels uppercase like the video.
- [ ] **Step 2: `auth.js` behaviour** — on load `getSession()`; if signed in → `location.replace(lobbyUrl())`. Discord → `signInWithOAuth({provider:'discord', options:{redirectTo: lobbyUrl()}})`. Register: validate → `rpc('username_available')`; false → `authErrorMessage({code:'username_taken'})`; else `signUp({email,password,options:{data:{username}}})`. Login: `signInWithPassword`. On success: disable form, `await brain.flyThrough()` (skip if null), `location.assign(lobbyUrl())`. Buttons show a busy state; double submit blocked.
- [ ] **Step 3: `forum.html` + `forum.js`** — same background (static frame, low budget) and top bar; centre card `ELŐSZOBA`, "Belépve mint **{username}**", avatar if present, `KIJELENTKEZÉS` button → `signOut()` → `index.html`. Guard: wait for `onAuthStateChange` `INITIAL_SESSION`; no session → `location.replace('index.html')`. Username from `profiles` select by `id`.
- [ ] **Step 4: Verify in browser** (localhost:8080): register a new test user `mindspace-test-1@…` → flies to lobby showing the username; reload lobby → stays; open `/` → redirected to lobby; logout → back at login; login with wrong password → "Hibás e-mail-cím vagy jelszó."; register with taken username → "foglalt" message; register with existing email → matching message. Delete test users afterwards.
- [ ] **Step 5: Commit** `feat: auth panel, Discord/email sign-in and forum lobby`

### Task 6: README, Discord setup and GitHub Pages deploy

**Files:**
- Create: `README.md` (Hungarian)

- [ ] **Step 1: README** — what it is; Supabase setup (run `supabase/schema.sql`, auth settings from Task 4); Discord: create app at discord.com/developers → OAuth2 → redirect `https://<REF>.supabase.co/auth/v1/callback` → paste client id + secret in Supabase Authentication → Providers → Discord; custom domain later: GitHub Pages custom domain + `CNAME` file, then update Supabase `site_url` and `uri_allow_list` to the new domain.
- [ ] **Step 2: Discord** — when the user provides client id/secret, enable via `PATCH …/config/auth` (`external_discord_enabled: true`, `external_discord_client_id`, `external_discord_secret`); verify the Discord button reaches the Discord consent screen.
- [ ] **Step 3: Commit and push** `git push -u origin main`; user enables Pages (Settings → Pages → Deploy from branch `main`, `/ (root)`) if not already on.
- [ ] **Step 4: Verify live** — open `https://69kyoo.github.io/mindspace/`: brain renders, registration + login + logout work, no console errors.
