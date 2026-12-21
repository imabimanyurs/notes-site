# YouTube Notes — Railway backend

The production app serves the existing notes UI from Node.js and uses Railway PostgreSQL for all notes and favorites. The original 68 records are imported once inside a transaction; the legacy seed is server-side only, not served to the browser. The GitHub Pages main branch is unchanged.

## Railway setup

Deploy branch `railway-backend` to a Node service. Add the official PostgreSQL service to the same Railway environment. Configure:
- `DATABASE_URL`: Railway reference to `${{Postgres.DATABASE_URL}}`
- `APP_PASSWORD`: a strong password (at least 12 characters); no username needed.
- `SUPADATA_API_KEY`: a fresh Supadata key.
- `FABLE_API_KEY`: your FableAI key.
- `AI_MODEL`: exact Claude model ID in FableAI's dashboard.
- `AI_BASE_URL`: optional, defaults to `https://api.fableaiapi.com/v1`.

Never commit API keys or passwords. The app uses a dedicated password-only login page over Railway HTTPS and a seven-day session cookie (HttpOnly, Secure, SameSite=Lax in production). Session tokens are stored as keyed hashes in PostgreSQL, so signing out revokes the session and changing APP_PASSWORD invalidates prior sessions. The health endpoint is unauthenticated and reports connectivity only. Keep a single app replica: the persistent import queue supports up to 20 active videos, processed one at a time. Railway health check uses `/health`.

Optional operator-only `ADMIN_IMPORT_URL` queues a single video using existing captions when the service starts. It is deduplicated, is never retried automatically, and should be cleared after the requested import. It is not exposed to visitors.

## Workflow

Paste a public video URL and select Generate notes. Native YouTube captions are used by default; opt into generated transcription only if you accept additional provider credits. You can also supply a transcript manually. Multiple long transcript chunks are summarized separately and consolidated. The app limits imports to 600,000 transcript characters; actual provider quotas, video availability and context limits still apply. The original transcript is stored privately in PostgreSQL. Existing notes without source URLs cannot be assigned thumbnails automatically.

The UI supports categories, search, favorite synchronization, editing, deletion, and JSON export (notes/metadata without raw transcripts). Favorite flags from the original GitHub Pages browser localStorage can't automatically transfer across domains. A failed or interrupted job is not automatically retried, to avoid duplicate provider charges.

## Chrome / Brave companion

From the signed-in app, click **Chrome extension** in the sidebar, download the ZIP and extract it. Open `chrome://extensions` (or `brave://extensions`), enable Developer mode, choose Load unpacked, and select the extracted `youtube-notes-companion` folder. Pin the extension. In the app, create a connection key, copy it into the extension popup, and refresh open YouTube tabs.

A video card's three-dot menu includes Add to YouTube Notes when its menu layout is supported. Right-click a video link and use the native browser menu, or use the toolbar popup to save the current video or paste a link. The extension only submits explicitly selected videos; it does not collect browsing history. It uses the existing authenticated Railway backend, stores its separate revocable access key locally, and cannot edit or delete library notes. A replacement key revokes the previous key. The queue shows progress and saved notes; duplicate videos are skipped. Extension imports use existing captions by default (provider usage still applies). Retry a missing-caption video in the website if you want to enable generated transcription.

The source is in `extension/`. The versioned ZIP in `dist/` is served only after sign-in. The extension is distributed unpacked, not through the Chrome Web Store.

## Local development

Use Node 22+ and PostgreSQL. Set the same variables locally, then run `npm install`, `npm test`, and `npm start`. The provider and migration unit tests do not require external credentials. For end-to-end tests, use real keys on a private deployment.
