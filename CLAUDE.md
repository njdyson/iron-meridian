# Iron Meridian: notes for Claude

Browser RTS in the spirit of 1990s and 2000s base-building games. Original names and art only: nothing from Command & Conquer.
Priorities, in order: good strategy, playable with friends in a browser, snappy without a graphics card. The gritty low-detail look is a decision, not a placeholder.

## Layout
Plain scripts on a global `G`, no build step. `index.html` loads them in order.
- `js/data.js`: units, buildings, weapons, the three sides (`FAC`), support powers, research (`X`), balance. Bump `VERSION` whenever a rule or number changes, or old saves replay wrongly.
- `js/map.js`: seeded map generator, `gen(map, seed, players)`: the same ground from each of two, three or four bases. With four it is exact, a quarter turn at a time (`quarter`); three are to the nearest cell. The nine maps are settings for it (`MAPS`, explained there), so a new one is mostly one line: check it with `node test/many.js`, and with computers via `MAPS=newone node test/sides.js 2`. `N` is the size in cells and must divide by 4. Start points, ore, derricks, villages and crossings are placed by hand for that size.
- `js/custom.js`: hand-made maps. `G.map.gen` and `new G.Sim({map})` take a built-in id or a map "doc" (small JSON), so saves and online play carry the whole map. Docs come from strangers: `unpack` and `build` check everything, and both sides must build the same ground, so the rules below apply. Bridges point four ways (`dir`, `G.map.along`), and their length is worked out from the water. Use `G.map.nameOf(map)` for names.
- Hand-made maps have two or four bases. `d.mirror` keeps the ground the same at each, and `copies(d, kind, o)` in `custom.js` gives a thing and its twins, so use it rather than working out positions.
- `js/roster.js`: the kinds of battle (1 v 1, 3 players, 4 players, 2 v 2) and who gets which seat, team, colour and base. Each computer has its own difficulty and side (`opt.bots`). Shared by the setup screen and the lobby.
- `js/editor.js`, `css/editor.css`: the map editor. `js/library.js`: saved maps in the browser, share links and codes.
- `js/sim.js`: the whole battle at 20 ticks a second. `js/ai.js`: computer opponent, which gives the same commands as a player.
- `js/air.js`: runways, jets and the transport helicopter's landings. `js/spy.js`: disguise, being spotted, and what each building gives a spy. Both add methods to `Sim`, so all the rules for `sim.js` apply.
- `js/study.js`: research and upgraded defences, also part of `Sim`. `js/research.js`: the research tab, which only shows them.
- `js/models.js`: units and buildings built from simple solids, with corner shading worked out at load.
- `js/models2.js`: the same for the units and buildings that came with the factions, plus the parachute.
- `js/models2.js`: models for the later units and buildings, including each side's own.
- `js/models3.js`: spy, troop carrier, Heron, Peregrine and runway. A part named `gear` is hidden in the air.
- `js/world.js`: terrain, water, scenery, fog of war. `js/view.js`: draws a Sim, picking, detail levels. `js/fx.js`: particles.
- `js/ride.js`: driving any ground vehicle, or looking through a marksman's scope, yourself (select it, press C, or **Drive a tank here** on the setup screen, where a computer runs your side). Camera, sky, controls and sight. The rules are `board`, `helm` and `glide` in `sim.js`, with the numbers in `CREW` (a type listed there can be driven; aircraft are not yet). `Sim.shoot` works out from the weapon in `W` whether a gun fires straight, lobs or hits at once, and `EYE`, `TONE` and `SHOT` in `ride.js` hold where the eyes are, the engine note and the gun's name, so a new vehicle needs a line in `CREW` and a look at its inside view. The page sends `crew` and `helm` commands like any other order, once a tick and only when the controls change, so saves replay. Not offered online or on touch screens yet.
- From a tank, `uRide` is 1: what you can't see fades into haze (`veil` in `world.js`) instead of black. The haze is compiled in only then (`#ifdef RIDE`, `hazy`), so the normal view pays nothing for it: keep it that way. Scenery comes from `World.cone`, and detail goes by distance (`View.fine`).
- `js/preview.js`: map pictures. The map shown is the one you play: `ui.js` picks the seed when a layout is first needed (`need`, `roll`).
- `js/warmap.js`: the large map over the battle (Tab, or the button on the radar). It only draws and reports clicks; `wide` in `ui.js` opens it. The battle goes on behind it, online or not: Nick wants that the same everywhere. It needs a working radar, like the small one.
- `#dock` at the bottom left holds the saved groups (`sets`) and the selection panel (`info`, with pictures from `faces`). Add order buttons through `btn` in `info`.
- The setup screen (`#title`) has no battle behind it and `sim` is null there: keep it that way, so the page opens quickly and idles at no cost. **Watch a battle here** (`watch` in `ui.js`) runs computers on the chosen map, joined a few minutes in. The online lobby shares its parts (`cards`, `show`, `seats`, `about`), so a change to one shows in both.
- `js/audio.js`: synthesised sound. `js/ui.js`: page, input, menus, saves, main loop.
- `js/num.js`: sine, cosine and arctangent that are identical in every browser. `js/net.js`: online play, keeps all machines in step. `js/online.js`: invite link, lobby, waiting messages.
- `server/relay.js`: the small server two to four players meet through. It gives out seats, and `net.who` turns a seat into a player number, because computers have no seat. It knows nothing about the game, so rule changes never need it updated. It is **not** deployed with the site: changing it means updating it on the server by hand.
- `desktop/`: Electron wrapper for a Windows program.

## Rules
- `sim.js`, `ai.js`, `map.js` and `custom.js` must stay deterministic: no DOM, no `Math.random`, no clock, and nothing read from the view. Saves are a seed plus a command log, and online play is lockstep: machines swap commands and each runs the same Sim. `Sim.sum()` gives a checksum for spotting drift.
- In `data`, `num`, `map`, `custom`, `sim` and `ai` use `G.num.sin`, `cos` and `atan2`, never `Math.sin`, `Math.pow`, `**` and the like: browsers may round those differently and two players' battles would drift apart. `test/num.js` checks this. A new file the Sim depends on must be added to the list there and to the one in `js/net.js` (the fingerprint that stops friends with different rules from playing each other).
- Online, every order goes out through `cmd()` in `ui.js` and comes back in a numbered turn. Never change the Sim from the page in any other way, never assume the human is player 0 (use `ME`), and check anything the other player sends (`clean` in `js/net.js`).
- Never let graphics settings affect the simulation.
- Drawing cost: scenery is drawn only near the camera (`World.cull`) and the ground in 64 squares. The ground covers most pixels, so its colour is mixed once at load into one picture (`World.bake`) and only read back each frame: add ground detail to the bake, not to the per-frame shader. Materials are Phong and Lambert, not Standard, for the same reason.
- `World.lie` works out what the ground lies under for that picture: soft shade at the foot of cliffs, trees and houses, forest floor, and how far it is to the middle of a road (for the wheel ruts). It costs about 20 ms at load and nothing after. Trodden earth round buildings is one flat mark each (tile 8 in `fx.js`), since buildings come and go.
- In the ground and solid shaders, put a `//` comment only at the end of a line: they are template strings, and joining lines turns code into comment.
- `uPlain` is 1 when things are small on screen: units and buildings then skip their finest wear. It must be 0 for icons and from a tank.
- Don't add drifting cloud shadows: dim ground already means "out of sight".
- Close-up detail (`View.near`) is only for camera distances under `CLOSE` in `view.js`, so it costs nothing at normal zoom. `G.models.hi(type)` runs the same recipe with `HI` set for a finer model, made the first time it is seen. `World.grass` lays blades on screen only, `World.finer` swaps in leafier trees, and `uGrit` turns on surface bumps. Put new close-up detail behind the same switch.
- Far-off detail (`View.far`, set in `View.scale`) is the same idea the other way: `G.models.lo(type)` runs the recipe with `LO` set, which drops bevels and tiny parts. It is used when a cell covers few pixels, and sooner with a crowd on screen. New recipes get it for free from `box`, `cyl` and `prof`.
- Draw order: units, buildings and scenery first, then bridges (1), the ground (2) and marks on it (3), so ground hidden behind things is never painted. Ground and bridges set the stencil to 1 and flat marks draw only there. A new surface that units stand on needs `SHOWS` in `world.js`, or rings and tracks will not show on it.
- Shadows are read straight from the shadow map's depth picture (`World.shadows`), one read per pixel. Change its size only through that function. `World.fitSun` turns the map with the camera and fits it to what is on screen, which keeps shadow edges sharp: `aimSun`, a plain square, is only for the tank view.
- `Sim.field(goal, hov, here)` works out distances only as far as `here`. Walk downhill from `here` and read nothing else from it.
- `View.level(0..5)` steps detail down when frames are slow and back up when they are smooth. Lower sharpness last: small units blur first.
- Soldiers are posed in `View.model` (legs, aim, kneel). Wrecks and fallen soldiers (`View.remains`) are pictures only and must never reach the simulation.
- Vehicles are drab with the player's colour on top surfaces, so sides can be told apart from above.

- A player's side is `players[i].fac` in the setup (`league`, `coast` or `volta`). `fac` on a unit or building in `data.js` keeps it to one side. A new unit also needs a model, a sound in `SND` (ui.js), and a weight in `AI.train` so the computer builds it.
- How fast everything goes is set by `PACE` in `data.js`, which multiplies the plain numbers in the tables once at load. Nick asked for slow, considered battles, with tanks taking much longer than soldiers: about 33 minutes between two normal computers. Change `PACE` for the feel and the tables for balance. Any number that acts over time (healing, digging, income) must follow it too.
- Vehicles take up room (`Sim.needs`, `room`, `fits`): five at the headquarters, five for each depot, aircraft four to an airfield. A full side's vehicle waits in the queue with `full` set.
- Engineers lay wire, tank traps and mines (`LAY` in `data.js`, `Sim.obs`, one to a cell). They only ever act on enemies and never block a cell, so paths and areas ignore them and nobody can be walled in. Show a mine only to players whose bit is in `seen`. Computers never steer round what is laid. `add` on a `lay` command queues it after what the engineer is doing (`ord.next`); the page always sends it, and picks the nearest engineer if none is selected. A click without a drag lays a line of nine across the way to the base (`across` in `ui.js`), and computers lay theirs on the route attackers take (`AI.route`).
- Depots mend vehicles standing beside them, for money (`BAY` in `data.js`, `Sim.mendAll`). The `service` command sends them there, and computers use it too (`AI.limp`).
- Following (`guard` command and order, `Sim.guard`): stay within about 3 cells of another unit and fight what threatens it. A right-click follows only harvesters, so that moving a group past friends stays a move. Anything else goes through the Follow button.
- Exploring (`explore` order, `Sim.explore`) looks for new ground only when the last place has been seen, and a crowd takes turns, so it stays cheap. A patrol is an attack-move with `ord.loop`, one object shared by everyone sent: they wait for each other at each corner, 12 seconds at most (`leg`, `corner`). Computers use neither yet.
- Groups (`combo` in `ui.js`): a number from 1 to 9 saves the selection if that group has nobody left alive, and otherwise selects it. With Shift it saves over it. The page calls them Unit 1, Unit 2. Nick wanted numbers only, not letters.
- Soldiers bed in behind sandbags (`bed` command, `BED` in `data.js`). `u.dug` is what they were told and `u.bed` how far they have got. While either is set `order` ignores everything but a target, so a new kind of order needs no check of its own. Computers bed in only two, and only early on (`AI.posts`): more, or for longer, and their battles end in stalemate.
- Watchtowers have `reach`: they can be built that far from the base, but don't count as base for the next building. Ranges of whatever is selected are drawn by `View.ranges`: orange for fire, blue dashes for sight.
- Soldiers inside things (`seats` on a unit or building in `data.js`, with `ports`, `high`, `spill`): `e.men` is who is inside and `u.in` what they are in. They are taken out of `sim.units` but stay in `sim.ents`, so a loop over `units` never meets them: use `sim.inside()` where they must count (defeat, checksums). `canLoad`, `load`, `unload`, `spill` and `riders` in `sim.js`, commands `load` and `unload`. The page draws pips, buttons and range lines for anything with seats, and draws the soldiers themselves on a model that has a `floor`.
- Houses in villages are buildings that belong to nobody (`B.house`, `p` is -1, made from `map.decor`). Whoever is inside holds one: ask `sim.who(e)` for the truth and `sim.known(p, e)` for what player p can tell, and the page and computers must only ever use the second. They are given away by firing or by an enemy on the ground within 2.5 cells (`spot`). A marksman hits the people inside, everything else the walls.
- Marksmen can be taken over like tanks (`CREW.marks`, `foot: 1`, `Sim.walk`), on foot, from a tower or from behind sandbags. Right button brings the scope up (`g` bit 4), the wheel zooms, and `View.arms` and `glass` in `ride.js` draw the rifle and the scope.
- Computers use houses (`AI.garrison`) but not towers, which made battles 6 minutes longer.
- Computers gather short of the target before they attack (`AI.gather`) and dig in at home (`AI.dig`). Without the first, slow battles end in stalemate.
- Never compare owners to find an enemy: ask `sim.foe(a, b)` or `sim.ally(a, b)`. Neutral things (`p` is -1) are neither, and a player is their own ally. Players with the same `team` in the setup are allies: they share sight, can't hurt each other on purpose and win together. A player's base is `starts[P.start]`, not `starts[P.id]`.
- Everyone for themselves, each computer hunts the next enemy round the map (`AI.prey`). Without that, all of them turn on whoever sits between them.
- Everything that harvests is in `ORE` (from `ore: 1` in `data.js`): never test for `'harvester'` by name. The armoured one (`miner`) shoots while it works (`Sim.cover`). An attack order only gives it a target, and it doesn't count as an army unit, for the page or the computers.
- Paratroopers (`jump` command, `canJump`, `jump` and `lift` in `air.js`): whoever is inside an airfield goes up in a `lifter`, jumps, and the plane flies home. One plane to an airfield at a time is the only limit. The plane (`plane: 1`) takes no orders, isn't in any build list and can be shot down with everyone aboard. There is no free timed drop: Nick disliked it. Free Coast's support power is `rush` instead (`u.rush` is the tick it lasts until).
- Hover units (`u.hov`) have their own passable cells, areas and distance fields. Pass `hov` through to `pass`, `nearest`, `field` and `clear`.

- Whether something can be hit as an aircraft is `sim.up(t)`, not `t.fly`: jets on a runway and landed Herons are ground targets. `u.alt` is height from 0 to 1, `u.low` is on the ground.
- Jets (`jet: 1`) belong to a place on a runway (`u.home`, `u.slot`) and `u.fs` is where they are in the round trip: park, out, roll, air, back, final, in. An attack order stays until the target is dead, with trips home to rearm. They have their own room (`jets` on a building, `room(p, 2)`).
- A Heron (`lands: 1`) comes down by itself when it has nowhere to go, and soldiers get in and out only on the ground. An `unload` in the air becomes a `drop` order.
- Spies: never act on or show an enemy spy without asking `sim.hid(p, u)`. The view draws one as a rifleman of the watching player's own. What each building gives is in `SPY` in `data.js`, and `sim.loot(p, b)` says it for one building. A stolen design goes in `players[i].plans`, which `allowed` reads.
- Research is a choice of strategy, which Nick asked for: five fields in `X`, three levels each, and only `FIELDS` (two) of them in a battle. A research centre (type `armoury`) keeps the field it starts on (`b.field`, `b.job`), and `players[i].fields` holds the choice, so selling a centre doesn't give it back. Ask `sim.cannot(p, k)` before offering a level: it says why not. `learn` turns levels into the player's multipliers (`dmg`, `arm`, `spd`, `make`, `ore`, `raise` and so on): use those, never `tech`, in the rules. A spy steals one level, even of a field its side can't choose.
- Technology upgrades defences (`MK`): `b.mk` is set, and `sim.arm(b)` is what a building fires. Never read `W[b.wp]` for a building.
- Computers pick two fields by side (`LEAN` in `ai.js`) and keep to them.
- Computers buy only a few jets, carriers and spies each (`jets`, `rides`, `spies` in `ai.js`). Without those limits battles between them ran about nine minutes longer.

## Tests
- `node test/num.js`: the simulation uses only maths that is the same everywhere.
- `node test/rules.js`: hover, support powers, bombers, medics, research, who can build what.
- `node test/drop.js`: a paradrop on the real page, with mouse and keyboard.
- `node test/units.js`: spies, runways and jets, carriers and Herons, paratroopers, the armoured harvester, and a replay of two computers using them.
- `node test/duel.js`: the same money on each unit type, everything against everything. Look for units that beat all or lose to all.
- `node test/sides.js [n] [ai] [seed]`: every pairing of sides on every map, from both corners. Each side should win about half. With n = 8 (144 battles) differences of 5 wins or so are noise. Judge by at least two sets of maps (`node test/sides.js 2` and `node test/sides.js 2 hard 11`): one set of 108 can be 10 wins out. If a side trails, look at its money at five minutes before its weapons.
- `node test/fields.js [rounds] [ai] [seed]`: is there one best pair of research fields? Every pair against every other. `node test/research.js`: the tab on the real page, with pictures.
- `node test/battle.js [map] [ai0] [ai1] [seed] [minutes]`: AI against AI. `V=1` prints detail, `R=1` checks that a replay matches. Do this after any rule change.
- `node test/many.js`: maps and rules for three and four, and allies. `node test/many.js three|four|teams [n]`: computers against each other, to see that every base wins its share, and how long steps take with 160 units.
- `node test/party.js`: the same on the real page, with watching after a defeat and a four-base map in the editor.
- `node test/garrison.js [map] [quick]`: towers, houses and the marksman's scope on the real page, with pictures.
- `node test/ride.js [map]`: driving a tank and a scout car on the real page, with a replay check.
- `node test/crowd.js [map] [seed]`: how much fighting units overlap. Badly overlapped should stay near or under 1%.
- `node test/bridge.js [seed]`: units stay between the railings (`Sim.deck`).
- `node test/play.js`: real page, real mouse and keyboard. `node test/phone.js`: touch layout.
- `node test/custom.js [dir]`: map docs, damaged docs, and battles across bridges in each direction. `node test/editor.js`: the editor with a real mouse. Run both after touching maps, bridges or the title screen.
- `npm run online`, then open http://localhost:8090 in two windows, to try online play by hand. `node test/relay.js`: the relay alone. `node test/online.js play|drop|update|stale`: two real browsers against each other, one on a slow line. `four`: three of them and a computer. `RELAY=path` tries another version of the relay: the page must keep working with the one that is live.
- `node test/shoot.js out "boot('bridges',5200,-1,1280,720); shot(20,76,20)"`: stills. Look at them after any visual change.

## Not checked yet
Sound by ear, frame rate on real machines, the Windows program on Windows, and a full game played by a person.
