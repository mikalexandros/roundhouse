# Roundhouse

A first-person arena shooter in a railway roundhouse yard at night (and a beach house). First to 7 kills wins.
It is one web page: open `index.html` in a browser.

## How to play

- **1 player**: you against a bot (Easy, Normal or Hard).
- **2 players**: split screen on one computer (keyboard + mouse and arrows, or gamepads).
- **Online**: two players over the internet, each with their own full screen.
  - One player clicks **Online > Host a game**, gets a 5-letter room code and an invite link, and sends it.
  - The other opens the link, or clicks **Online**, types the code and clicks **Join**.
  - The host picks the map. Online games cannot be paused. If one player leaves, the other goes back to the menu.

Controls: WASD move, mouse look, click or F fire, right click aim, R reload, E take a gun, Q or wheel switch,
Space jump, Left Shift dash, Esc menu, M mute. Gamepads work too.

## Weapons and loot

Weapon spots roll a random item every time they fill up again, at uneven times, and some start empty.
The middle of the map leans towards the strong stuff. Medkits and the Knol-powerblast stay where they are.

- **Stay Connected** (rare, gold): two pistols bolted together that take turns throwing eyeballs. A hit stuns for a split second.
- **Yaraskyeet** (rare, blue): a wolf cannon. A hit throws the other player to the far side of the map. Two shots, 5 seconds apart.
- **Fles-Beng**: a bottle you throw. It bursts into a white flash that blinds everyone who sees it, you too if you throw it too close. No fire, no damage.

Stay Connected is skinned with a picture repeated over and over: put it in `assets/stay.jpg` (or `.png`, `.webp`)
and rebuild. Without one it shows a stand-in pattern of eyeballs.

Online play uses WebRTC (browser to browser) through [PeerJS](https://peerjs.com) and its free public
server to introduce the two browsers. Nothing runs on a server of our own. Some strict networks
(certain office or school networks) can block the direct connection.

## Host it on GitHub Pages

1. Push this folder to a GitHub repository.
2. In the repository go to **Settings > Pages**.
3. Under **Build and deployment** pick **Deploy from a branch**, branch **main**, folder **/ (root)**, and save.
4. After a minute the game is at `https://<your-name>.github.io/<repository>/`.

## Building

The page is built from `src/` with Node: `node tools/build.js`. It writes `roundhouse.html` and an identical `index.html`.
