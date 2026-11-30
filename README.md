# Anuragam — a family voice archive

Anuragam runs on Cloudflare Workers with a D1 database. The Worker serves the prerendered Next.js frontend and handles authenticated API requests. D1 stores accounts, family spaces, stories, and original recordings. Recordings are saved in ordered chunks and streamed back as the original audio. [Open Anuragam](https://anuragam.me-harshithreddy.workers.dev)

## Start with Docker

Run this command from the repository root.

```sh
docker compose up --build
```

Open [Anuragam on port 3000](http://localhost:3000). A fresh checkout opens the **Create your profile** screen without an `.env` file or API keys. Register a local profile, create a family group, and select the sample memories to explore the albums. Profiles, memories and recordings persist in the Compose volume across restarts.

For transcription, narration, AI answers and translation, copy `.env.example` to `.env`, fill in the corresponding keys and rerun `docker compose up -d`. The Docker instance uses its own SQLite database.

## Run locally

Use Node.js 24 or later. Run `npm ci` and `npm run dev`. For optional AI features, set `SARVAM_API_KEY` and `GROQ_API_KEY` in `.env.local`. Open http://localhost:3000. Local development uses Node’s SQLite driver. Phones accessing a remote host need HTTPS for microphone capture.

## Deploy to Cloudflare

The Worker and its D1 binding are configured in `wrangler.jsonc`. With Wrangler signed in to the configured account, apply pending migrations with `npx wrangler d1 migrations apply DB --remote` and publish with `npm run deploy:cf`. The deployed Worker reads `SARVAM_API_KEY` and `GROQ_API_KEY` from Cloudflare secrets. To rotate either, use `npx wrangler secret put` followed by its name. Cloudflare deployments reuse the existing D1 database.

## Using the archive

Register with a unique international phone number, searchable username and password. Sign in by phone or username; phone numbers are private, self-reported identifiers, not SMS-verified. Older accounts can add their number in Profile. The profile includes a photo, biography and contribution history. Select existing profiles while creating a group. Open groups from the green sidebar to send voice messages, browse voice albums or ask questions. Each new chat message plays the original recording and displays its automatic transcript underneath when available. Home alone displays the Aangan illustration. Space creators become admins; they can search existing profiles and add them from Family members. Each existing member receives a persistent notification in that space. Relationships are private to the viewer, optional and editable. Passwords are salted and hashed; sessions use HttpOnly cookies. Sample memories are optional at space creation. Old invitation links no longer authorize access. For pre-account spaces, verify the original owner offline, have them register, then use `node scripts/assign-legacy-admin.mjs` to list unassigned spaces and run it again with the row ID and verified username. This preserves stored stories and recordings without letting arbitrary invite holders claim ownership.

Share a Memory → record, pause/resume, finish → Sarvam Saaras v4 transcription → editable Groq summary/title/category → confirm → Memory Library. Original audio and raw transcription are retained separately from edits. Long recordings are split locally into short WAV clips for the Sarvam REST endpoint; the saved original audio is unchanged. Saaras v4 can auto-detect language or use an English/Hindi/Telugu/Tamil language hint. Quality varies; typed transcripts and an extractive summary fallback are available. Spoken questions use microphone capture and Saaras v4; review the text and press Ask. Saved audio plays unchanged. Listen to summary uses Sarvam Bulbul v3, with a voice selected for the summary language. The same playback is available when reviewing a draft. Translate a transcript into English, Telugu, Hindi or Tamil without replacing the original; translated playback requires an installed matching voice. Translation is not voice cloning. Ask sends a bounded selection of family transcripts to Groq, checks for a verbatim source passage, and does not return an answer without one. This is not exhaustive retrieval for very large archives.

For the local Node server, the database path defaults to `~/.hearth-spaces.sqlite3` and can be set with `HEARTH_DB`. The offline legacy-admin script operates on this local file. Account recovery, membership removal and application-level usage quotas are still pending.
