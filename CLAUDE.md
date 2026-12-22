# Iron Meridian: notes for Claude

Browser RTS in the spirit of 1990s and 2000s base-building games. Original names and art only: nothing from Command & Conquer.
Priorities, in order: good strategy, playable with friends in a browser, snappy without a graphics card. The gritty low-detail look is a decision, not a placeholder.

## Layout
Plain scripts on a global `G`, no build step. `index.html` loads them in order.
- `js/data.js`: units, buildings, weapons, the three sides (`FAC`), support powers, research (`X`), balance. Bump `VERSION` whenever a rule or number changes, or old saves replay wrongly.
- `js/map.js`: seeded, point-symmetric map generator. The three maps are settings for it, so random maps and a map builder should build on this file. `N` is the size in cells and must divide by 4. Start points, ore, derricks, villages and crossings are placed by hand for that size.
- `js/custom.js`: hand-made maps. `G.map.gen` and `new G.Sim({map})` take a built-in id or a map "doc" (small JSON), so saves and online play carry the whole map. Docs come from strangers: `unpack` and `build` check everything, and both sides must build the same ground, so the rules below apply. Bridges point four ways (`dir`, `G.map.along`), and their length is worked out from the water. Use `G.map.nameOf(map)` for names.
- `js/editor.js`, `css/editor.css`: the map editor. `js/library.js`: saved maps in the browser, share links and codes.
- `js/sim.js`: the whole battle at 20 ticks a second. `js/ai.js`: computer opponent, which gives the same commands as a player.
- `js/snap.js`: freezes and thaws a Sim as JSON. `js/demo.js` (generated): a mid-battle moment per map for the title screen.
- `js/models.js`: units and buildings built from simple solids, with corner shading worked out at load.
- `js/models2.js`: the same for the units and buildings that came with the factions, plus the parachute.
- `js/models2.js`: models for the later units and buildings, including each side's own.
- `js/world.js`: terrain, water, scenery, fog of war. `js/view.js`: draws a Sim, picking, detail levels. `js/fx.js`: particles.
- `js/preview.js`: map pictures for the title screen. The map shown is the one you play: `ui.js` picks the seed when the picture is made (`roll`).
- `js/audio.js`: synthesised sound. `js/ui.js`: page, input, menus, saves, main loop.
- `desktop/`: Electron wrapper for a Windows program.

## Rules
- `sim.js`, `ai.js`, `map.js` and `custom.js` must stay deterministic: no DOM, no `Math.random`, no clock, and nothing read from the view. Saves are a seed plus a command log, and online play is meant to be lockstep: machines swap commands and each runs the same Sim. `Sim.sum()` gives a checksum for spotting drift.
- Never let graphics settings affect the simulation.
- Drawing cost: scenery is drawn only near the camera (`World.cull`) and the ground in 64 squares. The ground covers most pixels, so its colour is mixed once at load into one picture (`World.bake`) and only read back each frame: add ground detail to the bake, not to the per-frame shader. Materials are Phong and Lambert, not Standard, for the same reason.
- `View.level(0..5)` steps detail down when frames are slow and back up when they are smooth. Lower sharpness last: small units blur first.
- Soldiers are posed in `View.model` (legs, aim, kneel). Wrecks and fallen soldiers (`View.remains`) are pictures only and must never reach the simulation.
- Vehicles are drab with the player's colour on top surfaces, so sides can be told apart from above.

- A player's side is `players[i].fac` in the setup (`league`, `coast` or `volta`). `fac` on a unit or building in `data.js` keeps it to one side. A new unit also needs a model, a sound in `SND` (ui.js), and a weight in `AI.train` so the computer builds it.
- Hover units (`u.hov`) have their own passable cells, areas and distance fields. Pass `hov` through to `pass`, `nearest`, `field` and `clear`.

## Tests
- `node test/rules.js`: hover, support powers, bombers, medics, research, who can build what.
- `node test/duel.js`: the same money on each unit type, everything against everything. Look for units that beat all or lose to all.
- `node test/sides.js [n] [ai] [seed]`: every pairing of sides on every map, from both corners. Each side should win about half. With n = 8 (144 battles) differences of 5 wins or so are noise.
- `node test/battle.js [map] [ai0] [ai1] [seed] [minutes]`: AI against AI. `V=1` prints detail, `R=1` checks that a replay matches. Do this after any rule change.
- `node test/demo.js`: title screen battles. After bumping `VERSION`, run `node test/demo.js make` to rebuild `js/demo.js`.
- `node test/crowd.js [map] [seed]`: how much fighting units overlap. Badly overlapped should stay near or under 1%.
- `node test/bridge.js [seed]`: units stay between the railings (`Sim.deck`).
- `node test/play.js`: real page, real mouse and keyboard. `node test/phone.js`: touch layout.
- `node test/custom.js [dir]`: map docs, damaged docs, and battles across bridges in each direction. `node test/editor.js`: the editor with a real mouse. Run both after touching maps, bridges or the title screen.
- `node test/shoot.js out "boot('bridges',5200,-1,1280,720); shot(20,76,20)"`: stills. Look at them after any visual change.

## Not checked yet
Sound by ear, frame rate on real machines, the Windows program on Windows, and a full game played by a person.
