# Hosting Total Siege (free)

The client is static files; multiplayer needs a small always-connected Node WebSocket server (`server.js`).
Vercel can host the static client but cannot run a persistent WebSocket server, so use two pieces:

## 1. WebSocket server -> Render free web service (recommended)
- Cost: free, no credit card. 750 instance hours/month (enough for one service all month).
- Supports WebSockets (`ws`). Spins down after 15 idle minutes; the first visit after that takes ~1 minute to wake.
  Fine for family games (open the link a minute before playing).
- Needs from Ryan: a Render account (sign up with GitHub, Google or email) and the code in a Git repo
  (GitHub/GitLab/Bitbucket, can be private). Render: New > Web Service > pick the repo >
  Runtime Node, Build `npm install`, Start `npm start`, Instance type **Free**.
- Result: `https://<name>.onrender.com` (also serves the whole game by itself, so this alone is a working link).
- Alternatives checked: Fly.io (needs a credit card, pay-as-you-go), Railway (trial credit, then paid). Not recommended.

## 2. Static client -> Vercel (separate project, never linked to Heartland)
- In `config.js` set: `window.TS_SERVER = 'wss://<name>.onrender.com/ws';`
- Vercel: Add New > Project > import the same repo (or `vercel deploy` from this folder) as a NEW project named `total-siege`.
  Framework preset: Other, no build command, output directory `.` (root). `.vercelignore` keeps server/test files out.
- Needs from Ryan: his existing Vercel sign-in (to create the new project), and to approve the deploy.

## Play
- Solo: just open the link. iPhone: Safari > Share > Add to Home Screen.
- Family multiplayer: Multiplayer > Create Room > share the 4-letter code or the `?room=CODE` link.

Nothing has been signed up for or deployed yet.
