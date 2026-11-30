# KaamLog submission checklist

## Required before submitting

- [x] Public GitHub repository: https://github.com/lateshb/kaamlog-voice
- [x] `docker-compose.yml` exposes the app on port 3000.
- [x] App starts without secrets or a `.env` file.
- [x] `.env.example` documents optional defaults.
- [x] Persistent SQLite storage uses a Docker volume.
- [x] README contains clean-clone startup instructions and limitations.
- [x] Voice-first, review-before-save, issue creation, resolution and Q&A workflow implemented.
- [x] Sample data shows three days of construction history and a resolved issue.
- [ ] Record and upload the public or unlisted YouTube demo, maximum 3 minutes.
- [ ] Upload the pitch-deck PDF, maximum 30 pages and 10 MB.
- [ ] Submit the repository URL, YouTube URL and pitch-deck PDF before 30 Nov, 11:59 pm.
- [ ] Add a live public deployment URL only if it has been tested. It is optional.

## Final five-minute audit

1. Open the public repository in an incognito window and confirm it is Public.
2. Run `docker compose up --build` from a fresh clone and open `http://localhost:3000`.
3. Confirm no `.env`, API keys, `data/`, or other local files are committed.
4. Watch the uploaded video once at normal speed and confirm the same product appears in code, video and deck.
5. Confirm the deck PDF opens, remains below 10 MB, and states assumptions rather than claiming unverified traction.
