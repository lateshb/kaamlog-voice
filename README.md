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

1. Select Hindi/Hinglish or English and tap the large microphone button.
2. Speak a progress update or type it if browser speech recognition is unavailable.
3. KaamLog extracts work, area, status, materials, and a possible blocker using local rules.
4. Correct the editable review fields and explicitly confirm the save.
5. A confirmed blocker becomes an Open issue. Mark it Resolved only after adding a resolution note.
6. Ask simple questions such as “Mere ghar mein kya pending hai?” and receive an answer based on saved records.

## Technology and trade-offs

- UI: mobile-first vanilla web app (no external frontend dependency)
- API: Node.js built-in HTTP server
- Data: SQLite (`node:sqlite`) persisted in a Docker volume
- Voice: browser Web Speech API when supported; manual text is the graceful fallback
- Extraction: transparent local pattern rules—no API key or external AI model is required

The prototype deliberately does not claim offline audio transcription. Browser speech recognition requires a compatible browser and may require internet access; typing remains available at all times. Photo attachments and automatic issue matching are planned finalist features.

## API

- `GET /api/dashboard` — project, updates and issues
- `POST /api/extract` — locally structure a transcript
- `POST /api/updates` — save an explicitly confirmed update; optionally create an issue
- `PATCH /api/issues/:id` — update issue status and resolution note
- `GET /api/ask?q=...` — answer a basic question from saved records

## Safety and privacy

KaamLog stores only the records a user explicitly confirms. It does not silently invent quantities, owner names, dates, or completion status. No secrets are required or included. In a production rollout, project-level access control, encrypted backups, consent for recordings, and data retention controls would be required.
