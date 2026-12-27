# Iron Meridian

A real-time strategy game that runs in the browser: build a base, harvest ore, keep the power on and take the other side apart. Low-detail 3D on purpose, so it runs on machines without a graphics card.

## Play it
Open `index.html` in a browser. There is nothing to install or build.

## Make a map
Choose **Map editor** on the title screen. Paint ground, water, cliffs, trees and ore, choose two or four bases, place bridges and oil derricks, then try it in a test battle. **Share** gives a link that opens the map for a friend.

## Play friends
Up to four can play: 1 v 1, everyone for themselves, or 2 v 2, with computers in the empty seats. Press **Play friends online** and send them the link. That needs a server, so it works on a hosted copy, not when you open the file. To try it on your own machine, run `npm run online` and open http://localhost:8090 in two windows.

To host it: serve the files, run `node server/relay.js 8090` on the same machine, and have the web server pass `/net/` to it unbuffered.

To see how much it is played, also run `node server/plays.js 8091 some/private/folder` and pass `/stats` and everything under it to it. The folder must not be one the web server shows. The records are at `/stats/#` followed by what is in the folder's `key` file; after the first time, `/stats` is enough in that browser.

To let players have their maps and saved battles on several devices, also run `node server/shelf.js 8092 another/private/folder` and pass `/shelf/` to it, for bodies up to 3 MB.

## Work on it
```
git clone https://github.com/njdyson/iron-meridian.git
cd iron-meridian
```
Edit a file, refresh the browser. If you use Claude Code, run `claude` in this folder: `CLAUDE.md` tells it how the project works.

Tests need [Node.js](https://nodejs.org) 22 or newer:
```
npm run setup:tests     # once: installs the test browser
npm test                # an AI battle, a scripted play-through and a phone check
npm run desktop         # optional: makes an unsigned Windows program in desktop/out
```

## What matters, in order
1. A good strategy game.
2. Playable with friends in a browser.
3. Snappy on ordinary laptops.

## Roadmap
- **Now:** single player against the computer, and up to four people online. Nine maps with endless layouts, a map editor, three difficulty levels, saves itself.
- **Next:** play-testing and balance.
- **Later:** more kinds of randomly generated map.

## Licences
`vendor/three.min.js` is Three.js r160 (MIT). The fonts in `desktop/fonts` are Barlow Semi Condensed and Saira Stencil One (SIL Open Font License).
