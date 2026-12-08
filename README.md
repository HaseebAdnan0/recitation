# Quran Studio — recitation video generator

Browse the Qur'an in English (and 60+ other translation languages), pick a reciter
**or import your own recitation**, customise the look, and export a shareable
recitation **video** — all rendered **in the browser**.

This is an English rebuild of a French recitation-video tool, with two extra
features: a **multi-language translation picker** and **AI auto-timestamping** of
custom uploaded audio.

## Features

- **Library** of all 114 surahs (Arabic + English names, search).
- **Surah view** with ayah-by-ayah Arabic + a switchable translation
  (126 translations across ~67 languages — default *Saheeh International*).
- **Studio**: reciter, video format (16:9 / 9:16 / 1:1 / 4:5), output resolution
  (720p / 1080p / 1440p), Arabic & translation size/font/colour, dark overlay, and
  **stock backgrounds** (Pexels) or your own uploaded image/video.
- **Stop-point checks everywhere**: every passage (surah view, Studio, import,
  clip finder) is judged against the waqf signs. Ending on, or starting right
  after, a لا sign (including the لا that the Indo-Pak script prints on ayah ends,
  e.g. 107:4) is a red warning; a mid-ayah cut at a pause sign (ط, ج, م, …) is an
  amber one; a clean ayah end is recommended. Warnings offer a one-click fix to
  the nearest sound ayah end.
- **Partial ayahs**: start a passage mid-ayah or end it mid-ayah by tapping
  words. Each word shows how sound a cut there would be. Uses per-word timings
  (reciter segments, or AI timings for custom audio).
- **Clip finder** (`/clips`): upload a long recitation, audio or video. The surah
  and ayahs are detected from the speech, then the audio is analysed locally (no
  model, no API quota) for rising intensity, wide melodic range, long sustained
  notes and unbroken flow. The best clips, cut only at sound stopping points, open
  straight in the Studio. Recordings may cross several surahs, an uploaded video
  becomes the clip's background, and clip edges can be set to 0.01s. Uploads need
  `ASSEMBLYAI_API_KEY` for the word timings; a reciter's recording does not.
- **Long ayahs** (such as 2:282) are split across several screens at pause signs.
- **Client-side MP4 export** — canvas compositor → `MediaRecorder` capture →
  `ffmpeg.wasm` WebM→MP4. No render server.
- **Import your own recitation**: upload audio, choose surah + ayah range, and let
  **AssemblyAI** auto-detect per-ayah timestamps (falls back to evenly-spaced,
  reviewable boundaries when no key is set).
- **Community** (optional, needs the backend env below): sign in with a
  passwordless email link, **publish** your imported recitation publicly (with an
  optional "post anonymously"), browse the `/community` feed, **filter by reciter**,
  **upvote**, open any recitation in the Studio, and **report** content. Admins get
  a moderation queue at `/admin/reports`. Audio is stored in **Cloudflare R2**;
  accounts, recitations, and upvotes in **MySQL**. When these env vars are unset the
  feature self-disables and the rest of the app is unaffected.

## Tech

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind v4 · Zustand.
Quran content from the free, no-auth [Quran.com API v4](https://api.quran.com).
`/data` holds **TypeScript modules** (`surahs.ts`, `reciters.ts`,
`translations.ts`) — typed, bundled defaults the app reads directly, not static
JSON snapshots.

## Getting started

```bash
npm install
cp .env.example .env.local   # then add your keys (all optional)
npm run dev                  # http://localhost:3000
```

### Environment variables (all optional — app degrades gracefully)

| Var | Used for | Without it |
| --- | --- | --- |
| `PEXELS_API_KEY` | Pexels background videos/photos | Background search disabled |
| `ASSEMBLYAI_API_KEY` | AI auto-timestamping of custom audio | Mock (even) timings to review |
| `NEXT_PUBLIC_SITE_URL` | `metadataBase` for OG/Twitter card URLs | Falls back to `http://localhost:3000` |
| `NEXT_PUBLIC_FFMPEG_CORE_BASE` | Override the ffmpeg-core base URL for MP4 export | Falls back to the unpkg CDN (see below) |

> The secret keys are read **server-side only** (in `/api/*` route handlers)
> and never shipped to the browser. The two `NEXT_PUBLIC_*` vars are intentionally
> exposed to the client. Keep `.env.local` out of git (it already is).

#### Community backend (all required together; unset = feature disabled)

| Group | Vars | Notes |
| --- | --- | --- |
| **MySQL** | `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | `localhost` on the Hostinger server; the Remote MySQL host for local dev. Run `npm run db:migrate` once to create the tables. |
| **Cloudflare R2** | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_BASE_URL` | Stores audio. Enable public access on the bucket and set a CORS rule allowing `PUT`/`GET` from the site origin. |
| **SMTP** | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Sends passwordless sign-in links (Hostinger mailbox). |
| **Admins** | `ADMIN_EMAILS` | Comma-separated emails granted the admin role (moderation queue, delete any recitation). |
>
> **Runtime CDN dependency:** MP4 export downloads `@ffmpeg/core` (~30MB) at export
> time from `unpkg.com` by default. Set `NEXT_PUBLIC_FFMPEG_CORE_BASE` to a
> self-hosted copy if you'd rather not depend on unpkg at runtime.

## Project layout

```
app/                     # routes
  layout.tsx             # root layout: fonts, metadata, dark theme
  page.tsx               # library (home) — also mounts the "Import my
                         #   recitation" MODAL (no /import route)
  error.tsx              # error boundary (Client Component, reset button)
  loading.tsx            # route-level loading fallback
  not-found.tsx          # 404 page
  surah/[id]/page.tsx    # ayah selection
  studio/page.tsx        # studio + export
  api/proxy/route.ts     # CORS media proxy (audio/video for canvas capture)
  api/pexels/*           # background search proxies (videos + photos)
  api/align/route.ts     # AssemblyAI alignment
  api/auth/*             # passwordless magic-link auth (request/callback/me/signout)
  api/recitations/*      # publish (create-upload + finalize), feed, detail,
                         #   delete, upvote, report
  api/reciters/route.ts  # distinct reciter labels for the Community filter
  api/admin/reports/*    # moderation queue (admin only)
  clips/page.tsx         # clip finder for long recitations
  community/page.tsx     # public Community feed
  admin/reports/page.tsx # moderation queue UI
components/              # ui/, library/, surah/, studio/, import/, auth/,
                         #   community/, admin/, layout/ (SiteHeader),
                         #   passage/ (stop-point warnings, word trimmer), clips/
lib/
  quran/api.ts           # Quran.com v4 client
  quran/waqf.ts          # waqf sign rules: judge passage starts and ends
  render/                # draw.ts, timing.ts, media.ts, exporter.ts, ffmpeg.ts
  align/                 # AssemblyAI, sequence alignment (ayah + word timings),
                         #   passage detection for unlabelled recordings
  clips/                 # clip finder: audio features, scoring, mediabunny I/O
  auth/server.ts         # magic-link tokens + sessions (server only)
  db/                    # MySQL pool (client.ts) + schema.sql
  storage/r2.ts          # Cloudflare R2 (presigned upload, public URL)
  mail/mailer.ts         # SMTP sign-in emails
  community/             # types (shared) + server.ts (queries)
  proxy-hosts.ts         # allowlist + helpers for the /api/proxy media proxy
  store.ts               # cross-route Studio state
data/                    # TypeScript modules: surahs.ts, reciters.ts,
                         #   translations.ts (bundled typed defaults)
```

## Deploying to Hostinger (Node.js hosting)

The app builds to a standalone Node server (`output: "standalone"` in
`next.config.ts`) — no Vercel required.

```bash
npm run build
# produces .next/standalone/ (self-contained server) + .next/static
# a `postbuild` step (scripts/copy-standalone.mjs) then auto-copies public/ and
# .next/static into .next/standalone/ so the folder is deployable as-is
```

On the host:

1. Set the app's **Node.js version** to 20+ and the **application root** to the
   project, **startup file** to `node .next/standalone/server.js` (or `npm start`).
2. `npm run build` already copies `.next/static` → `.next/standalone/.next/static`
   and `public/` → `.next/standalone/public/` via the `postbuild` script (Next's
   standalone output doesn't bundle these). Re-run it manually with
   `node scripts/copy-standalone.mjs` if you ever rebuild static assets alone.
3. Set the env vars (`PEXELS_API_KEY`, etc.) in the host's Node app settings.
4. The server listens on `process.env.PORT` (Hostinger provides it).

For a VPS, the same `node .next/standalone/server.js` works behind a reverse proxy
(nginx) or a process manager (pm2).

> **Community backend**: accounts, published recitations, and upvotes live in
> Hostinger **MySQL**; uploaded audio lives in **Cloudflare R2** (browser uploads
> straight to R2 via a presigned URL, so large files never transit the Node
> server). Set the env vars above and run `npm run db:migrate`. The core
> recitation-video tool stays fully client-side and works without any of this.

## Tests

```bash
npm test     # vitest — alignment, passage detection, waqf rules, trims, clip scoring
```

## Notes & attribution

- Background media: **Pexels** (free licence). A prominent "Photos/Videos
  provided by Pexels" link is shown wherever results appear, and a visible credit
  ("Photo by … on Pexels", linked to the photographer's Pexels profile) is shown
  on the **selected background** — per the Pexels API attribution guidelines.
- Quran text, translations, audio + timing: **Quran.com / Tarteel QUL**.
- Client-side rendering captures in real time, so a clip takes roughly its own
  length to export, plus a short MP4 encode.
