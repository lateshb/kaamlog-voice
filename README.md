# KaamLog

**Speak what happened on-site. KaamLog turns it into a trackable record.**

KaamLog is a mobile-first, voice-first construction progress assistant for India. Site supervisors can report progress in Hindi, Hinglish, or English; they review the extracted record before saving it. Delays become follow-ups, and owners can see progress without chasing updates on calls or WhatsApp.

## Run with Docker (recommended)

```bash
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). The SQLite database is stored in the named `kaamlog_data` Docker volume, so records survive container restarts.

## Run locally

Node 22+ is required (the project uses Node's built-in SQLite module):

```bash
npm start
```

No package install, API key, environment file, or paid service is required.

## Core flow

1. Select a seeded project, optionally filter by floor or area, choose Field contributor or Project owner, then select Hindi/Hinglish or English.
2. In Field contributor mode, tap the microphone. Where supported, KaamLog records a temporary audio clip while browser speech recognition transcribes. Stop and replay the clip, retry, or type the update when speech recognition is unavailable.
3. In Project owner mode, KaamLog switches to an owner briefing with active follow-ups, overdue work, incomplete assignments and recent update counts.
3. Attach up to three site photos, then review KaamLog's locally extracted work, area, status, materials, possible blocker and any uncertain details.
4. Correct the editable review fields and explicitly confirm the save.
5. A confirmed blocker becomes an Open issue with owner, priority and follow-up date. Users can add comments and update the issue from its detail view.
6. When a new update resembles an unresolved issue, KaamLog offers a match. It never closes an issue until the user ticks confirmation and adds a resolution note. Issue details show a chronological activity history of creation, assignment, due-date, priority and status changes, plus comments.
7. If the network is unavailable while saving, KaamLog retains the confirmed update in browser storage and syncs it when the connection returns. Each confirmed update has a stable client ID, so a retry after a lost response does not create a duplicate.
8. Ask simple questions such as “Mere ghar mein kya pending hai?” by voice or text and receive an answer with the dates and original records that support it.

## Technology and trade-offs

- UI: mobile-first vanilla web app (no external frontend dependency)
- API: Node.js built-in HTTP server
- Data: SQLite (`node:sqlite`) persisted in a Docker volume
- Voice: browser Web Speech API when supported; captured audio replay and manual text are graceful fallbacks
- Extraction: transparent local pattern rules—no API key or external AI model is required

The prototype deliberately does not claim offline audio transcription. Browser speech recognition requires a compatible browser and may require internet access; typing remains available at all times. Raw audio is kept only as a temporary browser clip for replay and is not uploaded or stored in the project database. Offline support stores confirmed update data locally and retries it later; it does not transcribe new audio while offline. Ambiguous Hindi "kal/parso" dates are left blank and flagged for confirmation. The local issue-match rule is a suggestion and always requires user confirmation before resolution.

## API

- `GET /api/dashboard` — project, updates and issues
- `POST /api/extract` — locally structure a transcript
- `POST /api/updates` — save an explicitly confirmed update; optionally create an issue
- `PATCH /api/issues/:id` — update issue status and resolution note
- `GET /api/ask?q=...` — answer a basic question from saved records

## Safety and privacy

KaamLog stores only the records a user explicitly confirms. It does not silently invent quantities, owner names, dates, or completion status. No secrets are required or included. In a production rollout, project-level access control, encrypted backups, consent for recordings, and data retention controls would be required.
