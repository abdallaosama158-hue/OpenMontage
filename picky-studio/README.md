# Picky Studio

One responsive Arabic (RTL) web app for a brand studio: brand identities, an element library, 26 design styles, a five-step studio, guardrails, scheduling, insights and visible learning. Built from "Picky App UI/UX Spec AR v3".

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

`android/build.sh` builds `android/picky-studio.apk`. The app is a window onto your own server: it finds a computer running Picky Studio on the same Wi-Fi, remembers it, and adds the camera, photo picker and downloads. Keep `android/picky.keystore` (created on first build, not in git): updates must be signed with the same key.

`desktop/start.mjs` starts the studio for double-click use: it listens on your network, keeps your work in `~/PickyStudio`, opens the browser and prints the address for the phone.

## Publishing

Without connecting anything: design, export a zip (images, caption, hashtags), post it yourself, then mark it as published.
To publish from the app, add an access token per platform under النشر ← الحسابات (Instagram, Facebook, LinkedIn, X). Scheduled posts are sent by the server, so it must be running at that time; a post more than an hour late is held for you instead of sent.

## Layout

- `shared/` composition, rendering and the ten checks. The same code runs in the browser and on the server
- `server/` Fastify API, database, publishing engine
- `web/` React app
- `tests/` `npm test`. Set `TEST_DATABASE_URL` to run against a real Postgres (**it empties that database**)
