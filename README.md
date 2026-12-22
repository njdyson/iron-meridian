# Iron Meridian
Browser real-time strategy game. Plain scripts, no build step: open `index.html`.

- `js/data.js` balance numbers. Bump `VERSION` whenever a rule or number changes, or old saves will replay wrongly.
- `js/map.js` map generator (point-symmetric). `js/sim.js` the whole battle, deterministic, no DOM. `js/ai.js` computer opponent, uses the same commands as the player.
- `js/models.js` procedural models. `js/world.js` terrain, water, fog. `js/fx.js` particles. `js/view.js` draws a Sim. `js/audio.js` synthesised sound. `js/ui.js` page, input, main loop.
- Saves are a seed plus a command log, replayed on load. Lockstep multiplayer would send the same commands.

Tests: `node test/battle.js basin normal hard 4 30` (AI v AI; `V=1` detail, `R=1` replay check), `node test/play.js` (real page, real input), `node test/phone.js`, `node test/shoot.js` (stills).
