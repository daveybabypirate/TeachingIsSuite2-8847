# Google Classroom Import — Setup Guide

## What it does
Teachers can import student rosters directly from their Google Classroom courses. The flow:
1. Teacher expands a classroom → clicks **Google Classroom**
2. A popup opens → teacher signs in with Google + grants permissions
3. App fetches their Google Classroom courses
4. Teacher picks a course → roster is imported into the classroom

---

## Setup Steps

### 1. Create a Google Cloud Project
1. Go to https://console.cloud.google.com/
2. Create a new project (or use an existing one)
3. Enable the **Google Classroom API**:
   - APIs & Services → Library → search "Google Classroom API" → Enable

### 2. Create OAuth 2.0 Credentials
1. APIs & Services → Credentials → **Create Credentials** → OAuth client ID
2. Application type: **Web application**
3. Add Authorized Redirect URI:
   ```
   https://YOUR_DOMAIN/api/google/classroom/callback
   ```
   For local dev: `http://localhost:9669/api/google/classroom/callback`
4. Copy the **Client ID** and **Client Secret**

### 3. Configure OAuth Consent Screen
1. APIs & Services → OAuth consent screen
2. User type: **External** (for production) or **Internal** (G Suite only)
3. Add scopes:
   - `https://www.googleapis.com/auth/classroom.courses.readonly`
   - `https://www.googleapis.com/auth/classroom.rosters.readonly`
4. Add your domain to authorized domains
5. For external apps: submit for verification (or use "Testing" mode with specific test users)

### 4. Add Environment Variables

In the Runable dashboard, go to your site's **Environment Variables** settings and add:

```
GOOGLE_CLIENT_ID=your_client_id_here
GOOGLE_CLIENT_SECRET=your_client_secret_here
```

For local dev, add to `.env.local`:
```
GOOGLE_CLIENT_ID=your_client_id_here
GOOGLE_CLIENT_SECRET=your_client_secret_here
```

---

## How the OAuth Flow Works (Technical)

```
Frontend                     API                          Google
   |                          |                              |
   |-- GET /api/google/       |                              |
   |   classroom/auth    ---->|                              |
   |                          |-- Build OAuth URL            |
   |<-- { url: "https://..." }|                              |
   |                          |                              |
   |-- window.open(url)  ------------------------------------->|
   |                          |                    User signs in
   |                          |<-- GET /api/google/classroom/callback?code=...
   |                          |-- Exchange code for token    |
   |                          |-- Store token temporarily    |
   |<-- postMessage({token})  |                              |
   |                          |                              |
   |-- POST /api/google/      |                              |
   |   classroom/roster  ---->|                              |
   |   {token, courseId}      |-- GET classroom.courses      |
   |                          |-- GET classroom.students     |
   |<-- [{name, email}, ...]  |                              |
   |                          |                              |
   |-- Add students to class  |                              |
```

The token is passed from popup → parent window via `window.opener.postMessage` and never persisted server-side.

---

## Without Credentials

If `GOOGLE_CLIENT_ID` is not set, the **Google Classroom** button still appears but clicking it returns a `503` error with the message:
> "Google OAuth not configured. Add GOOGLE_CLIENT_ID to environment."

Everything else (manual student add, CSV import via file, etc.) works normally.
