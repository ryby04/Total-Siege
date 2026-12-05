# Total Siege - milestone 1 (solo vs AI)
Files: index.html, client.js (render/input/HUD), sim.js (deterministic sim), simtest.js (determinism check: node simtest.js)
Run locally: python3 -m http.server 8099 in this folder. Public tunnels (cloudflared, localtunnel, ssh) are blocked from this box; needs real hosting (Vercel/Netlify) for a phone link.
Next: multiplayer. sim.js is already DOM-free; step(S, cmds) is the only mutator. Server runs it authoritatively (WebSocket), clients send commands.
