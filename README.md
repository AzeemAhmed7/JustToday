# JustToday

A daily student planner with task due-time reminders, no-quiz catch-up topics, exam syllabus planning, Gemini quizzes, and a Gemini study helper with browser voice dictation.

## Gemini setup

The API key is server-side and must be configured in the Vercel project as `GEMINI_API_KEY` (never use a `VITE_` prefix). Create/replace the key through Google AI Studio, add it under Vercel **Project → Settings → Environment Variables**, enable Production, save, then redeploy. A source-code change cannot create or repair a Google API key; do not commit secrets.

The quiz and study assistant use the same server-side key. If it is unset or invalid, Vercel will return a direct configuration error. Voice dictation uses the browser Speech Recognition API; support varies by browser.

## Reminders and deployment

Choose **Turn reminders on** and allow notifications. Task reminders are checked while the app is open; exam reminders are sent seven days before, one day before, and on the exam date. Browser notification permission is required. Deployments are automatic only if this GitHub repository is connected to the Vercel project and auto-deploy is enabled; otherwise deploy the latest commit in Vercel.
