# Madhuram — a family voice archive

Next.js App Router application, using React and Node’s built-in SQLite driver. Use Node.js 24+, run `npm ci`, set `GROQ_API_KEY` in `.env.local` or the server environment, then `npm run dev`. Open http://localhost:3000. For production run `npm run build && npm start`. Deploy on a Node host with persistent writable storage, not a static export or ephemeral serverless filesystem. HTTPS is required for microphone capture on phones accessing a remote server. Do not publish secrets.

First-time browsers receive a separate Iyer family demo with three illustrative written memories. Create or join another family via the sidebar; invite links grant access to anyone holding them. Members are family-directory profiles, not authenticated accounts. Member notifications persist server-side, are polled every five seconds, and have per-browser read state.

Share a Memory → record, pause/resume, finish → Whisper transcription → editable Groq summary/title/category → confirm → Memory Library. Original audio and raw transcription are retained separately from edits. Whisper can auto-detect language or use an English/Hindi/Telugu/Tamil language hint. Quality varies; typed transcripts and an extractive summary fallback are available. Voice questions and spoken playback depend on browser and installed voice support. Ask sends a bounded selection of family transcripts to Groq, checks for a verbatim source passage, and does not return an answer without one. This is not exhaustive retrieval for very large archives.

Data is stored in ~/.hearth-spaces.sqlite3 (override HEARTH_DB); back up this file for long-term preservation. Before public deployment add account-based access controls, invite revocation, quotas, rate limits, HTTPS and managed backups.
