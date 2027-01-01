# Clarity — Local data workspace

Clarity is a responsive data analytics workspace with local user accounts and private, per-user dataset folders. It includes a CSV/XLSX importer, searchable data preview, configurable charts, summary analytics, and a data-cleaning pipeline.

The natural-language query helper currently uses local keyword matching. There is no AI model/API configured, so the app does not present its suggestions as model-generated AI.

## Requirements

- Node.js 20 or newer
- npm

No hosted database, external account provider, API key, or `.env` file is required.

## Run locally

Install dependencies:

```bash
npm install
```

Start the frontend and local API together:

```bash
npm run dev
```

Open the address printed by Vite (by default `http://127.0.0.1:5173`). The API runs on `http://127.0.0.1:3001` and is reached through Vite's same-origin `/api` proxy.

For a production build:

```bash
npm run build
npm start
```

Then open `http://127.0.0.1:3001`. `npm run preview` also starts the built app and API.

## Local data layout

The server creates these paths on first run:

```text
data/
  users.json
  .session-secret
  sessions/
storage/
  users/
    <user-id>/
      datasets/
        metadata.json
        <dataset-id>.csv
        <dataset-id>.xlsx
```

User records contain a bcrypt password hash, never a plaintext password. Account sessions use server-side file storage and an HTTP-only, same-site cookie; the session signing secret is generated locally and stored under `data/`. The browser does not use local storage for authentication.

Each dataset API request uses the signed-in session to determine the user. The server does not accept a user ID from the browser, and only looks up files in that user's directory. Uploads are limited to CSV/XLSX and 50 MB. Dataset metadata is stored per user and malformed JSON is reported without silently replacing the original file.

`data/` and `storage/` are excluded from Git. Back them up to retain local accounts, sessions, and datasets. Deleting a user account's local files is an operating-system filesystem operation; the app currently has no account-deletion UI.

## Included workspace features

- User registration, login, logout, profile updates, and password changes.
- Protected dashboard, workspace, and account settings.
- Dataset history with upload, reopen, preview, and delete operations.
- Sample datasets, CSV/XLSX preview, filtering, and pagination.
- Data processing steps, summary analytics, and category analysis.
- Bar, line, area, pie, donut, and scatter charts with PNG export.

The server binds to loopback by default. This file-based setup is intended for local use by one server process on a trusted machine, not public multi-instance hosting. If you deliberately expose it beyond localhost, use HTTPS, keep the data directories private, and review the threat model first; production cookies are marked `Secure`.
