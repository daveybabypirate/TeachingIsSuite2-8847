# Data Export & Reporting — Task Plan

## Feature 1: Grade Export (CSV)
- util: `src/web/lib/exportCsv.ts`
  - `exportAssignmentCSV(assignment)` → Student Name, Score, Letter Grade, Feedback
  - `exportClassroomCSV(classroom, assignments)` → Student Name, A1 Score, A2 Score, ..., Average
- Add "Export CSV" button to Assignments page (per-assignment + classroom-wide)
- Add "Export CSV" button to Insights page (class view + student view)
- Pure browser: Blob + anchor.click(), no backend needed

## Feature 2: Print Report (HTML)
- `src/web/components/PrintReport.tsx` — renders into a hidden iframe or window.open()
- Shows: student name, classroom, date range, overall avg + grade trend, per-assignment breakdown, strengths/weaknesses/missing concepts
- `@media print` CSS: white bg, black text, no nav chrome
- "Print Report" button on Insights > student view

## Feature 3: Standards Alignment
- DB migration 0003: `assignments.standards TEXT`, `lessons.standards TEXT`
- Schema update: add `standards` field
- Assignments create form: dropdown (CCSS.ELA, CCSS.MATH, NGSS, Custom)
- Lessons create form: same dropdown
- Grade prompt update: include standards context if set
- Assignment card UI: show standards tag if set

## Feature 4: Google Classroom Roster Import
- Need Google OAuth client credentials (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET)
- better-auth already has socialProviders.google scaffold in auth.ts
- Flow: teacher clicks "Import from Google Classroom" → OAuth popup → callback → fetch roster via Google Classroom API → import students
- Backend: GET /classrooms/:id/import-google (initiates OAuth) + GET /auth/google/callback (existing better-auth route)
- Frontend: Classrooms page import button → popup window approach
- Use Google Classroom API: GET https://classroom.googleapis.com/v1/courses/:courseId/students
- Need GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET env vars → ask user

## Execution Order
1. CSV export util + Assignments/Insights buttons (pure frontend, no DB)
2. Print report component
3. Standards migration + schema + forms + AI prompt 
4. Google import (needs OAuth creds)

## Status
- [ ] Feature 1: CSV Export
- [ ] Feature 2: Print Report  
- [ ] Feature 3: Standards
- [ ] Feature 4: Google Import
