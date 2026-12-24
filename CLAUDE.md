# Working on Roundhouse

## Updates list (`RH.CHANGELOG` in `src/game.js`)

Players read this. Keep every new entry short and direct:

- Title: one to four words that name the thing. "Minigun", not "Loot that thinks".
- One to five lines, seven at most for a big update. One fact a line, about ten words at most.
- Say what changed for the player. Start with `New:` or `Fix:` where it fits.
- Plain words. Cut adverbs, adjectives that add nothing, and praise ("really", "far", "a little", "at last", "better made").
- No stories, no explaining how it works, no lists of looks and details. Leave out what nobody will notice.
- Keep a number or a key when the player needs it.

Good: `New: minigun (rare), 20 rounds a second`
Bad: `Two makes: the Turntable, an electric yard tool in signal yellow with lamps that fill as it winds up`

## Building

After any change in `src/`, run `node tools/build.js`. It writes `roundhouse.html`, `index.html` and `skins.html`; commit all three.
