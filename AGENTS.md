# alejoacelas.com

Purpose: Alejo's public websites and writing.
Tag: websites

The site is the page in `wiki/`, and `main` is what is live.

## Weekly run

Every Monday at 17:30 London time the agent server runs Claude Fable 5.2.
The main Mac stages Slack and Vercel inputs on Sundays and Mondays and syncs review
answers hourly. The server checks shared links and project updates, groups related
outputs, and publishes checked data to main. A daily watch reports failures.

The run's brief, the sharing criteria, the annotation briefs and the private sample
are in the private desk folder
`~/best/systems/desk/requested/2026-11/2026-11-21-website-wiki`; start with its `README.md`.

## Daily Slack page run

`/too-much-ai` shows Alejo's posts in #too-much-ai the way Slack shows them. Every day at 07:30
a scheduled run on the main Mac fetches the channel, has Claude mark new posts with the
same criteria, and deploys by committing `slack/feed.publish.js` to `main`. Its script,
briefs and marks are in the same desk folder, under `slack-page/`.

## Daily feed run

`/feed` is a public copy of Alejo's reading feed. Every day at 06:00 London the agent server
commits the current edition to `feed/` here; the script and what it leaves out are in the private
`personal` repository under `feed/publish/` and `feed/collect/export_public.py`. Edit the page
there, in `feed/web/`: the copy here is overwritten.

## Secrets

- `OPENROUTER_API_KEY` (in the ignored `.env`): the search bar's re-sorting step calls Jev through
  OpenRouter's Decisions API (`wiki/rank.mjs`). 1Password: account `my.1password.com`, vault
  `mac-agents`, item `OPENROUTER_API_KEY — website`, field `credential`. Provisioned through the
  Stripe project `alejoacelas-website` (resource `openrouter-api`).
