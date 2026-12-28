# Picky Studio

One responsive app, in Arabic (RTL) and English, light and dark, for a brand studio: brand identities, an element library, 26 design styles, a four-step studio, guardrails, scheduling, insights and visible learning. Built from "Picky App UI/UX Spec AR v3".

## Run it

Needs Node 20 or newer.

```bash
cd picky-studio
npm install
npm run build
npm start          # http://localhost:8787
```

The first visit creates your account and shows a one-time recovery code. Save it: there is no email service, so it is the only way back in.
For development use `npm run dev` (web on :5173, API on :8787).

## Settings (environment variables)

| Name | Use |
|---|---|
| `PORT`, `HOST` | Default `8787`, `127.0.0.1`. Use `HOST=0.0.0.0` behind a proxy or in a container |
| `DATA_DIR` | Database, uploads and encryption key. Default `./data`. **Back this folder up** |
| `DATABASE_URL` | Use a real Postgres instead of the embedded one |
| `PUBLIC_URL` | The https address people open. Turns on secure cookies; Instagram needs it to fetch images |
| `PICKY_SECRET` | Key that encrypts platform tokens. Otherwise generated in `DATA_DIR/secret.key` |
| `TRUST_PROXY=1` | When running behind one reverse proxy |

To use it on a phone, host it on an `https` address. Installing it to the home screen and opening it offline both require https.

Docker: `docker build -t picky . && docker run -p 8787:8787 -v picky:/data picky`

## Android app and double-click versions

`android/build.sh` builds `android/picky-studio.apk`. The app holds the whole studio: the same web app and the same server code run inside the phone's WebView (111 or newer), with the database in the browser's storage and files in the app's private folder. Every request is answered inside the app, so it works offline and needs no computer. `phone/` holds the parts that stand in for Node, and `npm run build:phone` builds the web half.

At a post's time the phone shows a reminder; you share the picture into the platform's app with the caption already copied. Nothing is published on its own. Keep `android/picky.keystore` (created on first build, not in git): updates must be signed with the same key.

`desktop/start.mjs` starts the studio for double-click use: it listens on your network, keeps your work in `~/PickyStudio`, opens the browser and prints the address for the phone.

## Publishing

Without connecting anything: design, export a zip (images, caption, hashtags), post it yourself, then mark it as published.
To publish from the app, add an access token per platform under النشر ← الحسابات (Instagram, Facebook, LinkedIn, X). Scheduled posts are sent by the server, so it must be running at that time; a post more than an hour late is held for you instead of sent.

## Backup

Settings → Backup saves one zip with every brand, picture and post, and restores it on any device, phone or computer. Restoring replaces the brands that are in the file and leaves the others alone. The account, sessions and platform tokens are never included.

## Languages

Arabic is the source. English is the dictionary in `web/src/tr/en.ts`, applied as text reaches the page (`web/src/tr/`); text without an entry stays Arabic. Text the user wrote is never translated.

## Layout

- `shared/` composition, rendering and the ten checks. The same code runs in the browser and on the server
- `server/` Fastify API, database, publishing engine
- `web/` React app
- `phone/` what lets the server code run inside the phone app
- `android/` the Android app around it
- `tests/` `npm test`. Set `TEST_DATABASE_URL` to run against a real Postgres (**it empties that database**)
