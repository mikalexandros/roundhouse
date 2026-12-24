# Roundhouse

A first-person arena shooter in a railway roundhouse yard at night (and a beach house, an army base full of
tanks, jets, drones and missile launchers, an abandoned picture palace, and two plates of black stone between two storms). Up to four fighters, everyone against everyone: first to 7 kills wins
(9 with three fighters, 10 with four).
It is one web page: open `index.html` in a browser.

The version shows in the top corner of the start screen; click it for the list of updates. A big update moves the
first number, a feature the second, a fix the third (the list is `RH.CHANGELOG` in `src/game.js`).

## How to play

- **Solo**: you against one, two or three bots. The start screen is set up like an online room: the map from pictures, **Bots** (1 to 3), **Bot level**
  (Easy, Normal or Hard), **Kills to win**, **Guns**, and the rules that belong to the map. Free for all: the bots fight each other as well as you.
- **Online**: two to four players over the internet, each with their own full screen. Everyone against everyone.
  - Click **Online** for the list of open rooms, live: click one to join it. **Quick match** joins the room that has waited
    longest (it only shows when there is one). A 5-letter code or an invite link works too.
  - **Create room** opens a room of your own. The host picks everything there, and everybody in the room sees it change:
    the map (from pictures), how many **Players** (2, 3 or 4), **Kills to win** (half, the usual or twice the kills for that
    many players), **Guns** (all, plain: nothing above rare, or only the sidearm) and, once a bot has a seat, the **Bot level**.
  - Some rules belong to a map: the threat below, **Vehicles** on the Army base (all, no jets, none) and **Burning drums** at
    the Beach house. The list is `RULES` in `src/game.js`; `tools/rules-test.js` checks what they do.
  - **Public** puts the room in everyone's list, **Code only** keeps it out. An open seat can be filled with a bot.
  - The host presses **Start match** once two are in. A full room starts by itself after 8 seconds; every change starts that
    count again. The map is only built then, on all computers at once.
  - **Threat**: the **Leader** (the statue on the Army base), the **Yard** (the Roundhouse's slates, steam, handcars,
    hooks and hungry crates), the **Ferry** (the Cinema), **Gravity** (Plumb) and the **Spirit** (Cloudhouse) each have a switch, on the start screen for solo and in the room for a match you host.
    Only the chosen map's own threat shows (the beach house has none). Struck through is off. Guests play with the host's pick.
  - **Boss level**: Easy, Normal, Hard or Extreme, next to that switch (see [Boss levels](#boss-levels)). Solo and rooms
    both start at Hard.
  - Online games cannot be paused. If a guest leaves mid-match a bot takes their seat and the game goes on; if the host
    leaves, or everyone but the host does, the others go back to the menu.
  - A death to the building, the Leader or your own blast gives the point to whoever hurt you last in the previous 8 seconds;
    with three or more fighters and nobody to credit it costs you a point instead (with two, the other player scores).

Every match deals each fighter one of three characters at random (the same deal on every screen, set by the match
seed): the scout in a peaked cap and scarf, the parka with a hood, goggles and a backpack, or the rambler, a lanky
walker in a striped roll-neck, a bush hat and square glasses with a daypack and a tin mug. They differ only in looks:
the hitboxes are the same. Standing still they shift their weight, look around and look their gun over; after a run
they are out of breath, and the gun swings a little behind a fast turn.

Behind the start screen a slow camera pans over the chosen map, with nobody and no loot in it; every visit takes the next of the map's
three angles (`src/shots.js`), and with reduced motion set it stands still. **C** opens the controls, **S** the settings
(look speed); both work on the pause screen too. That one also shows the score, and has restart (solo), sound, full screen,
leave, and sliders for look speed, scope speed and volume. **Scope speed** is the look speed of a gamepad stick or a thumb on the screen.

Ultra-wide screens (21:9, 32:9) are handled automatically: the sideways field of view grows only a little past 16:9
(so nothing stretches or shrinks), and the health, ammo, map and kill feed stay in the middle 2:1 of the picture instead of the
far corners. Tall screens get slightly larger read-outs.

The minimap (top left) is a square window that turns with you: the way you face is up, and you sit a little below
the middle so more of the way ahead shows. It spans more ground on bigger maps (about 1,200 units across on the
Roundhouse and the Beach house, 1,250 in the Cinema, 1,300 on Plumb, 3,600 on the Army base). Other fighters show as arrows in their colour, pointing
where they face, only inside the ring round you; beyond it you only see someone while their shot or jetpack gives
them away (held at the frame if they are off the window). The map picture is drawn once per map at the exact scale
the window uses, and the ring, fog and view cone are one more picture made once, so a frame costs two image draws
and a handful of marks. The Leader's and the machines' marks plug in through `RH.Hud.layers`.

The start-up screen shows a still of each map in turn (`assets/load-<map>-<n>.webp`, three angles per map; the next one each time, `RH.loadShot` in `src/boot.js`).
`node tools/stills.js` takes them from the angles in `src/shots.js` and `tools/grade.py` paints them; build the page before and after. The turns are pure CSS
(opacity and transform animations), so they keep going even while the game's scripts hold the page up.

Controls: WASD move, mouse look, click or F fire, right click aim, R reload, E take a gun, G lightning cloud (when you carry one), Q / mouse wheel / 1 / 2 switch weapon slot,
Space jump, Left Shift dash, Tab (or C) crouch / lie down, Esc menu, M mute. Gamepads work too (right stick click is crouch / lie down, d-pad up the lightning cloud).

**Crouching and lying down**: Tab steps down one stance a press and then back up: stand, crouch, lie flat, crouch,
stand (so from lying flat it takes two presses to stand, and the other way round). Crouched you move at half pace,
lying flat you crawl; the lower you are the less your shots stray and the less the gun climbs, and a fighter down behind
low cover is out of sight. Lying down the sights cannot go far up or down. Jump comes straight up out of a crouch;
lying down, Space just gets you back on your feet. A jump goes about 80 up (2 m), so you can get onto anything up
to that height: crates, coal heaps, earth banks, cars, boat hulls, tall dunes, counters and wardrobes. Taller things
(walls, containers, hesco barriers, machines) stop you from the side, but whatever you come down onto from above you
can stand on: wall tops, containers, the pier deck, roofs. Dash works from a crouch (it brings you up) but not lying down.
**Dash** goes the way your keys point (straight ahead with none): it comes up to speed over a few hundredths of a second,
holds, and hands back to a run that keeps a little of the push, and the keys can bend it round a corner while it lasts.
The view leans into a sideways dash and widens most going forward; the gun trails the push instead of tipping over.
Under something low you only get up as far as fits. The eye, the shots and the hitboxes all follow the body down.
Every change is animated and varies: a crouch is a low squat or down on one knee, getting down to the floor goes
hand first, via both knees or as a quick drop, getting up is a push-up or knees first; lying flat one leg is often
drawn up, and crawling the legs and shoulders work in turn. In first person the view sinks, settles and
rolls as you go down, and rocks from shoulder to shoulder as you crawl.

**Phones and tablets** get on-screen controls (play sideways): hold and drag on the left to move (a stick opens under your thumb),
drag on the right to look (or drag from **Fire** to fire and look together), **Aim** toggles the sights, and **Jump**,
**Dash**, **Reload**, **Switch**, **Use** and **Duck** (crouch / lie down) sit under the right thumb (**Storm** and **/tp** join them while you carry a lightning cloud or a /tp). The buttons rename themselves in tanks, jets and drones.
Tap either gun slot in the read-out to switch to it. Buttons are at least 48 px, with a little extra hit area and clear gaps; phones
that can vibrate buzz briefly when you are hit, hit someone, kill or die. Pinch and double-tap zoom are off. The **II** button pauses. Touch aiming gets the same help as a gamepad stick (see *Aiming*). Turned upright, a phone shows a
"turn your phone" card and a solo match waits.

## Weapons and loot

You carry two weapon slots. An empty slot is the sidearm. Walking over a gun fills a free slot;
with both full, E trades the gun in your hand for it. Q, the mouse wheel (one flick is one switch, however fast it spins) or 1 and 2
switch slots at any moment, even mid-reload. The Knol-powerblast takes a slot too.

Walls, roofs and everything drawn solid stop shots: every gun, beam, thrown item and blast. Shots start at your eyes,
so pressed against a wall you hit the wall, and a rocket fired into it bursts on your side. A bullet's slack round
a body, the width of a Karel word and a blast's reach never carry round or through a wall. In the beach house the
chairs, the toilet and basin and the twin-tub stop bullets and sight but not your feet.

What lies about, where and when follows a loot rotation that runs in the background (`src/rotation.js`; there is no setting for it):

- How rare a thing is comes from one ladder (`src/rarity.js`), and everything else follows from it: how often it is drawn,
  how long it takes to turn up, and its one colour on the pad, the name, the glow, the minimap and the HUD.

  | Step | Colour | Share of draws | There after | Guns | Power-ups |
  | --- | --- | --- | --- | --- | --- |
  | Common | grey | 32% | 10 s | SMG, shotgun, revolver (and the sidearm) | |
  | Uncommon | green | 27% | 13 s | AR, rifle, burst rifle, crossbow, Fles-Beng | |
  | Rare | blue | 21% | 20 s | launcher, minigun, Beerput | Spring Boots, jetpack |
  | Epic | purple | 14% | 29 s | Booget Bomb, Karel, Stay Connected, Yaraskyeet | lightning cloud |
  | Legendary | gold | 6% | 40 s | ray gun, Die Groene, Skeleton Gun | Smile Dog |
  | Mythic | red | spots of its own | 45 s | Knol-powerblast | |

  Colour says how rare, shape says what it is: guns lie on a round pad, power-ups on a hexagon, medkits on a cross (the
  minimap uses the same shapes). In the middle of every pad lies the item's
  own emblem (`src/emblem.js`), drawn flat after its own model on a round medallion, all one size. Under each name is a row of pips, one per step, so the ladder also reads without colour;
  the pads get richer on the way up, and from epic a low curtain of light stands on them.
- **What: the arsenal.** Every match picks its own ten to fourteen things out of the twenty-one and lives off those. The pick is
  balanced: always a plain gun for close by, for the middle distance and for far, a way up when there is loot on the
  roofs, a launcher where there are tanks. What was in the last match is less likely to be in the next.
- **Strays.** Every draw has a small chance of something from outside the arsenal. The chance grows until one turns up,
  so most matches see one to three, and never two at once.
- **Where: the places.** Each map has about twice as many places as there are things lying about. `node tools/survey.js`
  walks the maps, finds them and measures each one (how far you can see, how far it is from every spawn, how near it is
  for one side as for the other, how many people pass) and writes `src/places.js`. A rifle goes to a long view, a shotgun
  to a tight corner; plain guns lie where people come in, strong ones where it is dangerous. After one or two takes a
  side a thing is used up and something else turns up elsewhere: in the emptiest part of the map, not beside anybody,
  and something strong only where nobody has a head start.
- **When.** A match opens with plain guns in reach of every spawn (more of them on the Army base), something rare after about six seconds and a first prize
  (epic or better) after about a dozen. Then the supply follows the match: quicker when the map is picked clean and with more
  players, slower when plenty lies about. What nobody wants moves on. The ladder leans to the plain side early and to the
  strong side late, and after a while without anything strong the next thing is.
- **Fair.** Everything lies there twice, once a side, at the same moment and for as many takes. On the Beach a place on
  the middle line holds one, as near for both.

The middle of the map draws only from rare upwards. Medkits, the Knol and the high spots stay where they are; the high spots
hold the strong part of the arsenal or the Knol. `node tools/loot-test.js` checks all of this and prints how a match works
out; run the survey again after changing a layout.

- **Balance**: the SMG hits about an eighth harder than it did (a body takes nine rounds, not ten). The guns that made
  one-shot kills easy hit a little softer: the shotgun (a full point-blank pump leaves a sliver), the rifle (a headshot
  leaves a sliver), the ray gun, the Skeleton Gun, the launcher and Knol (a direct hit still kills; the blast alone
  no longer does) and Karel (a long cry still kills, but it takes longer to draw).
- **AR** (core): a plain full-auto carbine, 30 rounds. Between the SMG and the rifle: harder-hitting and tighter
  down the sights than the SMG, with a climb you can learn.
- **Revolver** (common): six heavy shots, one per click, 36 damage (three to the body, or a head and one more). Every
  shot pushes you back the way you came: a stumble on your feet, less crouched, hardly anything lying down, and close to
  running speed in the air. Aimed at the floor in a jump it lifts you; the second shot half as much, after that nothing
  until you land. Makes: the Stationmaster (blued steel and walnut) and the Boilerman (copper, a pressure gauge, a puff of steam).
- **Burst rifle** (uncommon): one click, three rounds in a tenth of a second, 17 damage each. Two whole bursts kill, one never does.
  Makes: the Dispatcher (cream and slate, three signal lamps) and the Night Mail (oxblood and brass).
- **Crossbow** (uncommon): one bolt, 78 damage, enough for a head in one. It flies slower than a bullet and falls a
  little. Hardly anyone hears it and the minimap does not show the shot. Bolts stay in what they hit. Makes: the Poacher
  (walnut and ash) and the Linesman (a leaf spring and glass insulators).
  `node tools/guns-test.js` checks all three and the minigun; their models are in `src/guns2.js`.
- **Minigun** (rare): twenty rounds a second, 8.8 damage each, 120 in the box, but not one before its barrels are up to speed.
  They wind up in 0.7 s while you hold the trigger *or the sights*, and take 1.2 s to run down: hold the sights and it
  fires the moment you ask. It is a little heavy to carry and costs you a third of your pace with the barrels going round,
  and everybody near hears them start. A ring round the crosshair shows how far they are. `spin` on a player is that
  number (0 to 1); a guest works out its own ahead of the host like the rest of its gun. Two makes in `src/guns3.js`: the
  **Turntable** (electric, signal yellow, lamps that fill as it winds up) and the **Calliope** (a steam organ with a
  flywheel, a gauge and a governor). Both feed a real belt, drop their box in a reload and glow at the muzzle when they
  have been at it for a while; in other hands and on a pad only the barrels turn.
- **Stay Connected** (epic): two linked pistols with live eyeballs in glass tanks, firing eyeballs in turn.
  A hit slows the target and connects them: an eye floats over their head through walls, a gold thread
  runs between you, your eyeballs bend towards them, and every third connected hit stuns them.
- **Yaraskyeet** (epic): a wolf-headed cannon. Wind it up (the ears fold, the jaws open) and it howls down a
  cone in front of you: whoever is in it is thrown high across the map and lands stunned. Three howls, 2.6 s apart.
  Aim it at the ground at your feet with nobody in the cone and it throws you yourself to the far side, unhurt and on
  your feet. On the Army base it can throw the Leader too, as often as you like and without using a howl: he cartwheels
  through the sky, crashes flat on his back (mind where he lands) and hauls himself up again.
- **Fles-Beng**: a swing-top bottle full of glowing powder. Lob it: it glances off one wall and bursts on the floor,
  a player or a second wall into a white flash. Everyone who sees it is blinded and reels, you too if too close,
  and the glare hangs there a moment. No fire, no damage.
- **Booget Bomb** (pink): a black mirror ball with neon bleeding through its seams and beams of light flickering out
  of it. Pull the ring and bowl it underarm: it glances off one wall, then pops up to head height and hangs there
  spinning for about 4.5 s, throwing neon over the floor to a disco beat. Every opponent in reach that it can see
  (or who walks under it in its first second) has to dance for 5 to 7 s: no shooting, no sights, no dash or jump,
  only a slow shuffle. It never catches the thrower. One per pickup.
  A dancer puts the weapon away and runs through two or three routines on the beat (disco point, running man,
  robot, arm wave, hype jumps), cross-fading between them. The dancer's camera pulls out in front so they watch
  themselves dance, then swings back just before it ends. The hitboxes follow the dance.
- **Skeleton Gun** (legendary): a gun-shaped skeleton, open all through so you see between the bones, every bone
  shaped like a real one (waisted shafts with knobbly ends, rimmed vertebrae, curved tapering ribs, a carved skull).
  The barrel is vertebra rings on three slender bones with a crown of teeth and a fang sight; the receiver a spine over
  curved ribs and a breastbone with the green soul floating inside (its size shows the ammo left); the grip two forearm
  bones with a hand's four fingers wrapped round the front, the index finger curling into the trigger guard; the stock
  an open truss ending in a ring of bone, six little souls glowing in its gaps (one per shot left); and a carved skull
  with burning eyes and a working jaw sits on the spine as the rear sight. A dozen loose bones drift in orbit round it.
  Drawn, the bones fly in and click together while the skull grins and the soul lights. A shot squeezes the soul (the
  ribs clench, then flare), runs a green pulse down the rings, bites the teeth open, ripples the spine, squeezes the
  fingers, sets the jaw chattering and blasts the loose bones out to swirl back; chips of bone spiral out of the muzzle.
  The soul grows back as its wisps spiral in. Left alone, it fidgets: the skull turns to look at you and clacks its jaw,
  the ribs and fingers drum, the loose bones whip round in a ring, or the vertebrae roll one by one. Empty, the eyes go
  dark, the jaw hangs and the loose bones sink.
  It fires a howling green ghost skull, fast and hard (58 damage, so a headshot all but kills; eight shots, semi-automatic: one per click, at most one every 0.75 s; holding the trigger or spamming clicks fires no faster).
  A hit that does not kill strips the target to the bone for about 3.2 s: the skeleton rattles on its feet, falls into a
  heap of loose bones, twitches, then pulls itself back together from the feet up, bones spiralling into place and the
  skull hopping on last, and the flesh comes back in a green flash. While they are bones they can do nothing, and nothing
  can hurt them. Their camera pulls out to watch it under a green x-ray wash. A Skeleton Gun kill falls into the heap
  and stays down.
- **Beerput** (one launcher in three): a soil pipe with an enamel chamber pot for a muzzle, a jar that empties as you
  fire and a plunger for a fore-grip. It lobs a brown glob in an arc: 24 damage on a direct hit, 14 close by. Whoever it
  hits or spatters has 26% of the screen covered in splats, on top of what was already there (52%, 78%, all of it); a new
  hit starts the clock again, and four seconds after the last one it has run off. One shot every 2.5 seconds, three in
  all, and a fourth when all three hit somebody. A bot that is covered shoots badly. Rules in `src/drek.js`, look and
  sound in `src/drekview.js`.
- **Two makes**: the sidearm, SMG, shotgun, assault rifle, rifle, launcher, revolver, burst rifle, crossbow and minigun each come in two makes that look different
  and do exactly the same (models in `src/guns.js`, `src/guns2.js` and `src/guns3.js`). Pads change make as they restock; the sidearm is drawn anew every
  life. `node tools/makes-test.js` checks this and the Beerput.
- **Die Groene** (legendary): a cartoon face as a blaster, drawn in its own flat green with thick ink lines round
  everything and the same on every map, day or night. One smooth block carries the face across each flank (heavy lids,
  eyes up and ahead, a crooked grin cut into it) and ends in a fat round barrel; grip, rail and sights are black, a few
  heavy drips hang off the lower edge, and the cap at the back shows a green dot for every shot left. It blinks, glances
  round, goes wide-eyed and wobbles at a shot, and gets drowsy as the ammo runs out.
  Six shots, one every 1.05 s, 16 damage, a fat glob that sags as it flies.
  A hit that does not kill melts the target into a small green goo with the same face for 8 s: no weapon, dash or jump,
  only a very slow slide in any direction, with the camera pulled out so they see themselves. Goo takes 30% of what is
  shot at it, but every shot by someone else knocks lumps off (up to 12 lying about). Lumps hurt everyone except the
  player they came from, the shooter too: 9 when one lands on you, 5 every 0.45 s for standing in one, credited to the
  goo. In the last 2.5 s the lumps crawl home and jump back in, the goo winds itself up into a person and runs off
  them. Kill the goo and its lumps dry up after 5 s.
  All of it sticks to what is really there: goo and lumps feel out the ground round them, hang over edges, press flat
  against walls and bend with steps and roofs. A lump that hits a wall holds on for a moment and oozes down it, one whose
  crate is shot away drops, and on the way home they crawl over what is in between (or round it, if it is tall).
  Marks and trails fold over the same edges. `node tools/goo-test.js` checks where the lumps lie, hang and crawl.
- **Karel** (epic): a cel-shaded cartoon seagull held by its legs, beak wide open. Hold the trigger and it
  draws breath: the chest puffs, the neck stretches, the beak trembles open and fat 3D letters push out of it, one more
  A every half second, up to 15 seconds. Let go and it screams the word out as a row of chunky, bevelled cartoon letters,
  `KAAAAH!!`: the more A's, the bigger the word and the harder it hits (17 damage for a tap, a one-shot kill after about
  8.5 seconds, and a long cry knocks the target back). The word hits as wide as it is drawn, but not through a wall. A word that hits bursts apart;
  a word that misses drops to the floor and lies there flapping like a stranded bird for 7 seconds: anyone but the one who
  screamed it who steps on or brushes the letters (the row stops at a wall) takes small, quick nips (2 damage every 0.12 s). Six cries.
- **Smile Dog** (legendary): not a weapon and it takes no slot. Walk over it and a husky with a
  far too wide human grin, rows of teeth and pale staring eyes comes to heel for 40 seconds (picking up another
  resets the clock). It follows you, picks the nearest fighter it can see within about 12 m and goes for them in
  leaps. The bite is small (6); the bleeding it leaves does the real damage (about 30 over a few seconds, stacking a
  little), and the leap shoves the victim off their feet. Kills count for the dog's owner; it never bites its owner.
  Being bitten is a jumpscare: the grinning face fills the screen with a shriek and the view shakes, and while you
  bleed the screen edge runs red. When its time is up it vanishes in red smoke.
- **Spring Boots** (rare): not a weapon and it takes no slot. One big cartoon
  sneaker in purple (`src/boots.js`): a striped bumper sole, an orchid vamp, a tall tongue, a padded collar and a
  layered feathered wing on each side of the ankle; on the spot it hops and the wings beat. Walk over
  it for one charge (one at a time; a box above your weapon slots shows it). Press jump again while in the air (not
  while dropping fast, so a jump pressed just before landing stays a normal one) and the charge goes on a big second jump with a violet shock ring under your feet: about 193 up from wherever you are,
  273 if you use it at the top of a normal jump. That is enough for the beach house roof (132 at the walls, 249 at
  the ridge), the boathouses, the lifeguard hut, the base's halls (236) and the boxcars and cabins in the roundhouse.
  You can walk on the pitched roofs, up and down the slope, and climb out through the hole in the beach house roof.
  One use: once spent it is gone, and it is lost when you die.
- **Jetpack** (rare): no slot. A cartoon rocket pack, twin red tanks with cream bands and chrome domes.
  Walk over it for 30 s of fuel (one at a time; a fuel bar shows above the boots box). Hold jump in the air and it
  lifts you, burning fuel only while held, up to a ceiling over the tallest tops (430 up, 900 on the army base), so
  you can land on anything: wall heads, wagons, roofs, containers. Fat layered cartoon flames and smoke puffs pour out,
  the body leans into the flight and the legs hang and kick. Fair in the air: flying is loud, every map shows a flyer
  with an orange ring, shots fired while burning stray more and hit for 25% less. Bots fly too.
- **Lightning cloud** (epic): no slot. A fat cartoon thundercloud with bolts jumping about under it (`src/stormcloud.js`), good
  for two strikes, at most one every 10 seconds. Press **G** (d-pad up, **Storm** on a phone; on foot or in a machine) and a
  cloud gathers over one fighter picked at random, follows them about, and a second later the lightning comes down. One time in ten
  that fighter is you; the other nine are shared evenly by everybody else. A strike takes 45 to 75% of the health its victim
  has left (any number in between), so it never kills on its own, not even several in a row. Somebody who just came back is
  not struck until their protection is over; if the victim dies first, the cloud drifts to somebody else. A box above the weapon slots shows
  the strikes left and the wait. Lost when you die. The rules are in `src/storm.js`, the strike in `src/stormview.js`.
- **/tp** (epic): no slot. A taped-up charge with a big button and lightning jumping between its four coils. Press **T** (d-pad down,
  **/tp** on a phone) and it lies where you stand; carry on with your guns, press again and you are back there, facing the same way.
  Three trips, 4 seconds between a trip and the next one you set. On Plumb it remembers the gravity: you come back to the
  same plate and stay on it, whichever way things fall by then, also out of a fall over the edge. It falls to the floor, rides the turntable and comes
  down when what it lay on goes. Not from inside a machine, nor stunned, dancing, melted, boned or thrown. A box above the weapon slots shows the
  trips left and how far off it is, the minimap where. Lost when you die. The rules are in `src/tp.js`, the look in `src/tpview.js`, the checks in `tools/tp-test.js`.
- **Sky spots**: on every map a few high tops (and their copies on the other side) hold a loot spot with a light
  beam over it, out of reach of a plain jump. They hold only epic and better (and now and then a Knol), both copies alike. Reach them with the Spring Boots or a jetpack.

Stay Connected is skinned with the photo in `assets/stay.jpg`, repeated over and over in a 4 x 4 grid.
Each of its two pistols has a big round eye bulging out of both sides of the slide, in a gold rim with lids that
blink (now and then a wink). They glance about, pop wide and snap forward when that pistol fires, stare ahead with
a gold glow while you are connected to someone, droop when the ammo runs low, squeeze shut during a reload, and
pop open when the guns are drawn.
Without that file it shows a stand-in pattern of eyeballs.

Online play uses WebRTC (browser to browser) through [PeerJS](https://peerjs.com) and its free public
server to introduce the browsers. The host runs the match and every guest connects to the host (a star, not a mesh). The room list is a Supabase Realtime presence channel: each browser on
the menu announces itself, a host also announces its room code, and an entry disappears as soon as its browser
leaves. Nothing is stored in a database, and nothing runs on a server of our own. Some strict networks
(certain office or school networks) can block the direct connection.

## Aiming

Aim about right and you hit; a miss should mean that something was in the way. The view is the player's: nothing ever turns it
for them, and what is in the middle of the screen is what a shot goes to. The help sits between the trigger and the barrel
(`src/aim.js`), for people only. Bots shoot exactly as they did.

- **Near misses.** A shot within 8 units of a body's skin (12 with a stick or a thumb, less up close) goes into the nearest part
  of it that can be seen. Slow rounds are sent to where the target will be, drop included. A head has to be aimed at: a
  bent shot counts for the body. Rockets, throws and the Howl get no help, nor does anyone who is dazzled.
- **Corners.** A shot may graze up to 3 units of an edge. What it meets is cut from what is drawn: `src/fits.js`, made by
  `node tools/fit.js` (run it after changing a layout or the look of a wagon, palm or tower). Feet still meet the simple boxes.
- **What you saw counts.** The shot leaves from where you stood when you saw it, at the angle of the click itself, and quick
  rounds are judged by where the target was on your screen, online too.
- **Stray** is smaller for people than for bots, never outside the crosshair's gap, and hardly grows by running with the
  sights up. A thin ring round the dot shows it when it is large.
- **Stick and touch.** Near a target your turning slows down and follows it part of the way. With both still, nothing moves.

`node tools/aim-test.js` checks it, and says when the shapes are out of date.

## The roundhouse wakes up

On the roundhouse map the building turns on both players the longer a match runs. A gauge of five pips
(bottom right) fills as it wakes, and a banner announces each stage. Deaths to the building count as own goals:
the other player scores.

- **From about 35 s, tremors:** the building shudders, harder and more often. The view shakes, dust sifts from the
  roof, props rattle and aim wobbles. **Roof slates** start falling near players: a shadow with a red ring grows
  on the floor for a second, then a slate smashes there.
- **Steam vents:** the machines in the sheds hiss, a red lamp blinks and an orange ring shows the reach, then they
  blow a scalding cloud that hurts, pushes and half-blinds.
- **Runaway handcars:** a lamp blinks and a bell rings at the end of a line, then an empty handcar comes down the
  track, its pump handle working by itself, faster later in the match. It smashes crates in its way and throws
  whoever it hits. Jump it or step off the rails.
- **Crane hooks:** a gantry hook over the turntable rides the deck and sweeps across it, guarding the middle pickup.
  Two more hang in the open yards and swing wider and wider while the swing slowly turns.
- **Hungry crates:** crates grow red eyes and hop after whoever they can see, their lid opening like a mouth.
  They land with a thud and shove you.
- **Waddling barrels:** barrels rock from side to side towards the nearest player and butt them. Shoot them: they
  still explode.
- **Full steam (about 4 min):** the turntable turns twice as far and waits less and less between turns.

Bots step out of slate shadows and steam rings and dodge handcars, but not perfectly.

## Burning drums

On every map with oil drums about a third of them burn: the lid is torn open and a flame stands out of it. Come within
3 m (nothing solid in between, and not in a machine) and the fire leans up; for every full second you stay there is a
25% chance that it blows up. The flare just before the blast is a third of a second's warning. Step away and the count starts
again. Shot, it explodes like any other drum, and a new drum rolls its own dice. The rising water in the cinema puts them
out. Bots walk round them. The rules are in `src/drums.js`, the look in `src/drumfire.js`; `tools/drums-test.js` checks the
odds of these and of the unicorn tank.

## Army base

A desert air base, 300 x 190 m inside the fence with over a kilometre of sky around it. Each side has a jet in a
hardened shelter at the end of its runway, two tanks (one in the tank park, one dug in forward), a camera drone with a
gun and grenades, and a ballistic-missile launcher in a walled compound, plus a control tower, fuel farm, maintenance
hall, container yard, motor pool, barracks, radar and ammunition bunkers. In the middle, on a granite plinth, stands a
55 m bronze statue of the Leader, an invented dictator. His head and shoulders slowly turn to watch whoever is winning.

Walk up to a machine and press **E** to get in; **E** again gets out (in the air it ejects you under a parachute).

- **Tank**: W/S throttle, A/D turn the hull, the mouse aims the turret. Click fires the 120 mm gun (shells drop over
  range; the gunner's sight on right click has range marks), Q switches to the coaxial machine gun, Shift fires smoke.
- **Unicorn tank**: each time a tank arrives there is a 32% chance that it is this one: pearl paint, a rainbow mane and
  tail, eyelashes, and a twisted horn for a barrel. It drives like the other and fires confetti shells and sprinkles, which do
  a little less damage.
- **Jet**: hold W for full throttle down the runway (it lifts off by itself; holding W in the air lights the afterburner),
  S to slow, with the air brake out once the throttle is shut. Point with the mouse and the jet flies there: it uses the
  rudder for small corrections, banks for big ones, and levels out on your aim. A/D roll by hand. Click fires the cannon (follow the lead pipper),
  right click fires a missile once the seeker has locked on (hold the target in the circle), Space drops a bomb on the
  CCIP mark, Shift fires flares against missiles. Stay inside the area and above the ground.
- **Red Comet**: a second, faster jet per side (about 11% more top speed, slightly less armour), in a red hangar of its
  own behind the launcher compound with its own take-off strip. It flies like the jet, and **R** fires the
  **Thunderclap**: a 1.3 s supersonic burst that shakes off missiles and locks. Its shock wave hits everything it passes
  within 20 m; people on the ground are thrown if you go low over them. Ready again after 14 s, in the air only.
  `node tools/jet-test.js` checks how both jets fly, offline and as an online guest sees it.
- **Drone**: WASD fly, Space up, Shift down, mouse looks. Click fires the gun, right click zooms, Q drops a grenade,
  R turns it into a kamikaze. Your body stays behind, so hide it first. The battery runs down.
- **Missile launcher**: drive it like a truck; click (or right click) stops it and opens targeting (jacks down,
  missile up). Move the strike reticle with the mouse or WASD, straight across the map. Click to launch: click before the
  missile is up and it goes the moment it is ready. Put the reticle near a fighter and it locks on (red brackets): the
  missile then tracks them until its final dive. Without a lock, keep steering the reticle while it flies. Everyone sees
  a warning ring where it will land.
- **Ladders**: the watchtowers and fuel tanks have ladders. Walk into one to climb it (no key): W/S up and down (or look
  down and hold W), crouch slides down, jump pushes off backwards, A/D steps off to the side. Climb to the top and you
  pull yourself over onto the roof; walk off the top edge onto the ladder to climb back down. You cannot shoot while
  climbing, and a hard hit knocks you off. `node tools/ladder-test.js` climbs them all and
  checks the launcher.

Machines that are destroyed burn out and come back on their spot after a while.

### The Leader

The bronze dictator in the middle of the base is not just scenery. For the first 40 seconds he stays on his plinth, only his head turning to follow whoever is leading. Then he tears free, steps down and hunts the players across the map: every footfall crushes and shoves, he stomps on red warning rings, backhands anyone in reach, lifts jets and tanks and hurls them, snatches low-flying jets out of the sky (the pilot ejects), lobs bombs, roars a shockwave and sweeps a burning beam from his eyes. He gets angrier over the match, in four waves (the bar under the score): **I** stomps, backhands, snatches and throws;
**II** adds the roar and the bombs; **III** the burning gaze; **IV** two blows of its own: the **quake** (he crouches, hops
and lands, and three shockwaves race out over the ground: jump as a front reaches you and it passes underneath) and the
**fissure** (a fist into the ground, and a line of eruptions tears toward you along a glowing red line: step off it).
His blows hurt a good deal less early on (about 55% in the first wave) and build to full strength by the end of the
fourth. A kill by the Leader counts as an own goal, as with the roundhouse.

Eight more blows (`src/leadermoves.js`) come in as he heats up, each wound up in plain sight with its own warning on the ground:

| Wave | Blow | What he does | What to do |
| --- | --- | --- | --- |
| I | **Medals** | tears five medals off his chest and throws them in a fan; each bursts where it lands | keep moving |
| I | **Clap** | claps his hands: a blast runs out in a wedge in front of him | leave the wedge, or lie down |
| II | **Leap** | jumps after you with both fists over his head; in the fourth wave the landing sends out a shockwave | off the ring |
| II | **Air raid** | an arm goes up, comes down, and a line of shells marches across where you stand (later two, crossed) | run across the line |
| II | **Pluck** | a hand comes down on whoever is at his feet and tosses them across the base | out from under it |
| III | **Charge** | paws the ground, then runs down a marked lane over everything in it | off the lane |
| III | **Sabre** | draws it: two sweeps and a chop, each sending a blade of light over the ground | jump two, sidestep the third |
| IV | **Salvo** | five to seven quick shots from the eyes, where you are about to be | keep changing direction |

The angrier he is, the more often a stomp or a backhand is followed at once by a second from the other side, and the further
away you are, the longer and quicker he strides.

He wakes with a real jump: the bronze cracks, he loads his legs into a deep crouch with his arms swung back, launches
off the front of the plinth, tucks his legs in the air and drops fast under heavy gravity, then lands deep in his knees
with his fists by the ground (the whole base shakes) and slowly rises out of it.

He never stands quite still: on the plinth he breathes, shifts his weight, glances about and sheds grit off the bronze; on the move he cracks his neck and rolls his shoulders, and between blows he picks a beat, weighted by his mood and never the one he just did: he scans the base, jabs a finger at you, salutes, strikes a pose, beats his chest, laughs, crouches to peer at you, fakes a stomp or a throw, spins round at an explosion, swats at a passing jet, hops and lands so the whole base shakes, kicks a crate or an empty machine aside, or stumbles and catches himself. He also stretches till the bronze cracks, goose-steps on the spot, shrugs, flexes, beckons, conducts an orchestra only he can hear, salutes with the sabre and cups an ear; and he answers what goes on round him: slow applause for a kill, an arm before his face when something blows up beside him, a fist at the sky when lightning strikes. On the way he wipes his brow, straightens his collar, hitches his belt, counts on his fingers or strolls with his hands behind his back. Every blow comes in two or three variations, with either hand or foot where that matters, wound up, overshot and followed through. Under all of it (`src/leadershow.js`) the body has weight: the hips turn with the stride and tip onto the standing leg, the seat goes back as the chest comes forward, he leans into starts and turns, his hands trail the arms, his shoulders come up with them, he breathes harder after a blow, and he blinks.

## Cinema

The Majestic, a picture palace on a high street that died around it, shut for years: 80 x 50 m, all of it indoors.
Two houses, a grand lobby and the rooms behind them, mirrored left and right.

- **Screen 1**, the big house: nine raked rows of tip-up seats rising to the back, a stage with steps up each side,
  the proscenium with its curtains (one half off its runner), an organ console and an upright rehearsal piano. A
  **balcony** overhangs the back of the stalls, reached up the long stair corridors either side (or through the
  raised door from them); behind its last row is the **projection booth**. The best rifle lies in the back aisle,
  the Knol on the balcony.
- **Screen 2**, the small house, half fallen in: eight rows, a slashed screen, wall drapes coming down, the back row
  rotted through with a young tree growing up toward the hole in the roof, and somebody's camp on the stage (their
  candles are still lit).
- **The lobby**: concession stand with its menu board, popcorn kettle and drinks fountain, a glass sweets counter,
  marble columns, a chandelier, arcade cabinets, a claw machine, velvet ropes and cardboard standees for films that
  never were. **The foyers** either side have the box office, the coat check, a photo booth, a glass-cased model of
  the house and the boarded-up entrance doors with daylight between the boards.
- **Back of house**: the manager's office, the boiler room, the film vault and the loading bay (north); the
  restrooms and the party rooms (south), joined by service corridors.

Seats are waist-high cover you can jump over (crouch behind them); the aisles are the quick way up and down the rake.
Holes have been knocked through some walls: climb over the broken sill.

The forty lamps in the back rooms share four real lights: the ones nearest to you burn (`roomLights` in
`src/cinema.js`), so the map stays light to draw.

It is never quite still. The power comes and goes on one cycle every screen shares (it runs off the match clock):
the house lights stutter up, the chandelier and neon come on, the arcades wake, and the projector rolls a reel on the
big screen (its light floods the stalls) until the film jumps the gate, burns through and the breaker trips again.
Daylight comes in shafts through the holes in the roof with dust turning in them. Pigeons roost on the proscenium,
the balcony front and the menu board and scatter at gunfire, out through the roof and back later. The chandelier
swings when a shot clips it, bullets punch holes in both screens (they stay), water drips into puddles, a torn
cable in each boiler room sparks, and plaster sifts down where a shot hits the ceiling.

### The night ferry

The film on Screen 1 is a small 3D scene (`src/ferry.js`), graded like an old print. The ferry in it is the map's boss:

- **0:50** she turns from side-on towards the seats; from **1:04** she comes head on: the cloth bulges, splits up the stem and
  along the seams, and light and water come through.
- **1:14** she breaks through the screen, which peels open in torn petals round her, and falls on her nose in front of it. Stay out of the middle aisle. The wreck
  stays: you can climb it from the bow.
- Then the water rises in four stages (1:14, 2:00, 2:42 and 3:24; full at 4:00), from the shoes to over your head. It
  pours out of the hole and runs through the doors into the other rooms. From 1:32 a wave surges up the seats now and then.
- Swimmers stretch out and stroke with the free arm, the gun held clear of the water; Smile Dogs paddle.
- Hold **Space** to swim up. You have 9 s of air, then you drown a little at a time. The balcony and the wreck stay dry.

The timetable is a pure function of the match clock (`src/tide.js`), so every screen online shows the same water.
`src/tideview.js` draws it. The **Ferry** switch turns it off; the film then plays when the power comes back.

## Plumb

Two plates of pale stone hang in an evening sky: a wide plateau, and a smaller slab face down over the middle of it,
13 m up. There is no outer wall, only a low kerb. The boss is gravity. Aqua is down, crimson is up, everywhere on the map.

A great lantern on a line, the **bob**, hangs through the middle of both plates. It moves before anything else does:

- **I, the drop** (0:22): everything goes light, then for a moment five times too heavy. Be on the ground when it lets go.
- **II, the lean** (1:00): down tips over to one side for a few seconds, towards the edge. Get a wall between you and it.
- **III, the turn** (1:36): the whole map turns over, twice. Under the slab you land on it and fight on, head down; out in
  the open you fall into the sky. The slab is a full floor with walls and guns of its own.
- **IV, the split** (2:32, to the end): half the map falls down, half falls up, and the line between them sweeps round.

Two columns of light (the **lifts**) always carry the other way, so you can change plates whenever you like. Step in from
any side: it draws you to its middle, turns you over once and sets you down, and you stay on that plate until you walk
off it, take a lift back or gravity catches up with you. Four ochre walls stand loose and fall along with everybody; they
flatten whoever is under them. Some of the best guns hang in the open between the plates. The strokes set into the floor
count the match down, and the eclipse closes along with them. A line of light along the foot of every wall shows which
way is down.

Upside down, the view, the controls, the minimap and the bots all work the same: your floor is simply the other one. On the
minimap a hollow arrow is somebody on the other plate. Smile Dogs do not come here.

Which way things fall is a pure function of the match clock and the place (`src/gravity.js`), so every screen online
agrees. `src/plumb.js` draws it: every surface comes from one stone shader. `layouts/gen-plumb.js` makes the layout and
`tools/plumb-test.js` checks it (reach, spawns, landings and falls). The **Gravity** switch turns the boss off; the
lifts keep running.

## Boss levels

Every boss keeps its waves at every level (four, and five for the spirit); what is in them changes. The numbers are tables in `src/boss.js`, one row a
level for each boss.

- **Easy** and **Normal**: the same attacks, told longer before they land, further apart, fewer at a time, with a shorter
  reach and less damage. The waves also take longer to build up.
- **Hard**: the boss as it was before there were levels.
- **Extreme**: the old attacks come faster and in greater number, and every wave adds moves of its own on top.

| Wave | Yard | Leader | Night ferry | Gravity |
| --- | --- | --- | --- | --- |
| 1 | Slate march, slates in a ring round you | Tracer fire, shells in a ring round you | Loose cargo, her horn, plaster in a ring | Starfall, stars in a ring |
| 2 | Ghost train, steam wall | Carpet bombing, firestorm | Falling lamps, live wires | Black star |
| 3 | Dropped load, crane magnet | Judgement (crossed lines), iron grip | Whirlpool, burning oil | Lightning, crossed threads |
| 4 | Rush hour, furnace, boilers | Meteors, the plinth breaks | Depth charges, two whirlpools, she breaks up | Eclipse, storm wall, twin stars |

The spirit of Cloudhouse has five stages. What each adds at Extreme:

| Stage | Spirit |
| --- | --- |
| 1 | Quills from the sky, quills in a ring round you |
| 2 | Quills that follow you, a curtain of light |
| 3 | Three bells, crossed spokes over the floor |
| 4 | A call that pulls you in, columns of light |
| 5 | Falling suns, more than one dawn |

At Extreme the old attacks also leave something new behind (a slate splinters, a missile leaves fire), and whoever stays in
one place too long gets the next move. It is all marked on the ground and on the minimap before it hits, and a line on the
screen says what to do about it.

The new moves (`src/extreme.js`) are built from five things: a blast, a ring to jump, a patch that stays, a pull and a
lane. The host plays them and sends the list; `src/extremeview.js` draws that list with the match clock, so everybody sees
the same. `node tools/boss-test.js` lets blind wanderers walk every map at every level (each level has to hurt more than
the one before), tries every move, and checks the warnings and the guest's copy.

## Cloudhouse

A house of cloud in the open sky, 87 by 65 m. Everything on it is soft: you sink in as you land and come up again, and
whoever jumps just as they land goes higher each time. There is no wall round it, only a wind that blows you back.

In the middle a round dais under a ring of gold on six columns. Past it lie the **terrace** with its gate, the **wave** (a
curved wall that breaks before it), the **nave** of five arches with a round **chapel** off its side, the **organ** (pipes you
climb from knee-high to seven metres), the **tower** and the ramparts of the **crescent**, and the **garden**. The other half is
the same, turned round. Two stairs of loose steps wind up from the dais to the islets, and the islets, bridges and
ramparts hang together, so you can cross most of the map without touching the floor. Gold rings on the floor are
**springs**: they throw you up there at once.

The boss is **the spirit**, a creature of gold light. The match brings it on in five stages, and the day goes with them,
from morning to a last dawn: a dove, a seraph, a wheel of eyes, a throne of six wings, and the glory. It knows nineteen
attacks and learns more of them with each stage; later on it does two at once. For many it takes on another shape: a
great eye that judges, a hand that follows you and comes down, a river of light that runs over the floor, a rose window, a sun.
Shoot it until it flies apart: feathers fall that heal, whoever broke it wears its halo for a while (26 seconds at Easy, 12 at Extreme) and is safe from
it, and then it gathers itself again. While it gathers for a big attack its **heart** is open, and shots there do double damage. Below a
third of its light it gets quicker. The **Spirit** switch in the rules turns it off, and the boss level sets how hard it is.

- `layouts/gen-nimbus.js` makes the layout, `src/nimbus.js` draws it (the map is called `nimbus` everywhere in the code).
- `src/spirit.js` has the rules. All of it is a pure function of the match clock and a short list of what it is doing, so every
  screen online agrees. `tools/nimbus-test.js` checks that, and that every attack ends, hits and can be got out of the way of.
- `src/spiritform.js` is its body: up to 65,536 grains, each on a spring to its place in the shape, moved on the graphics
  card. A slow machine draws fewer. Also its ribbons and the rivers of light. `src/spiritview.js` says what it does with them.

## Skin maker

**Skins** on the start screen opens `skins.html`: make a skin, wear it, or give it to a bot. Others see it online.

- **Ideas**: type what it should look like ("lava ninja", "red tiger 07") for nine tries, or use Surprise me, More like mine
  or a theme. Your paint stays, and so does what you lock or switch on under Keep my. One undo takes an idea back.
- **Colours**: five colours for the whole outfit, ready sets, or five taken from a picture.
- **Parts**: looks, patterns, glow and moving effects per part. Ctrl+click for several parts at once.
- **Paint** and **Stickers**: brush, spray, smooth, fill; shapes, text, emoji, pictures and a pad to draw your own.

`src/skins.js` says what a skin holds and makes one from elsewhere safe, `src/skinideas.js` has the words, themes and looks,
`src/skinlab.js` is the page and the shader is in `src/body.js`. A new pattern or effect goes at the end of its list in
`src/skins.js`: saved skins keep its number. `node tools/skins-test.js` checks the ideas.

## Host it on GitHub Pages

1. Push this folder to a GitHub repository.
2. In the repository go to **Settings > Pages**.
3. Under **Build and deployment** pick **Deploy from a branch**, branch **main**, folder **/ (root)**, and save.
4. After a minute the game is at `https://<your-name>.github.io/<repository>/`.

## Building

The page is built from `src/` with Node: `node tools/build.js`. It writes `roundhouse.html` and an identical `index.html`.

### Performance notes

- The sun's shadow map is cached (`src/shadowcache.js`): casters that stand still are drawn into it once, and each
  frame only the patches touched by moving things (machines, the Leader, fighters) are restored and redrawn. The result
  is the same map a full redraw makes. `?noshadowcache` turns it off, for comparing.
- The maps share a stock of modelled parts (`src/stock.js`): planks, bolts, rivets, drums, crates, wheels, sacks and
  ammunition cans. `RH.art.detail` in `src/art.js` gives flat-coloured materials a worn surface.
- The Leader's statue (`src/statue.js`) is one skinned mesh of about 170k triangles: the coat, cape and straps are
  lofted shells, and the head, hands and boots are sculpted from distance fields. Its bronze shading (dark hollows,
  rubbed edges, verdigris in the folds) is baked into vertex colours. Making it takes a second or two when the army
  base first loads; it is made once and reused.
- Static crates and barrels on the army base, and plain guns and medkits on their pads, are baked into one mesh per
  material, so they cost a few draws instead of one per piece. Loot that moves inside keeps its parts.
- Fighters and the Leader are skinned meshes, which three.js cannot frustum-cull on its own (the bones move the
  vertices on the graphics card), so they used to be drawn every frame even behind the camera. `src/cull.js` gives
  each one a bounding ball worked out from its bones at the moment the renderer checks: each bone's reach (the
  farthest vertex it moves, from the bind pose) round each joint. It can be loose but never too small, so anything
  on screen is drawn exactly as before; off-screen fighters and the Leader cost no vertex work.
- Online, the host numbers its snapshots (30 a second) and sends each guest only what changed since the newest
  snapshot that guest has confirmed (the guest reports it with its controls); the guest rebuilds the whole snapshot
  from its own copy. Messages shrink from 3–4.5 KB to well under 1 KB, so most fit in one network packet and a
  lost piece no longer loses a whole snapshot. Snapshots that arrive out of order are skipped rather than applied
  over a newer one. A guest that has never confirmed one (or a page from before this) gets whole snapshots.
- Every step a guest takes is a numbered command with its own length. The host runs each one exactly as the guest did,
  whatever the two frame rates, so the guest's prediction and the host's result agree and nobody is pulled back.
  Controls and snapshots use a second WebRTC channel that never resends (PeerJS's own "unreliable" one does).
- A guest draws everything on one smoothed copy of the host's clock: other fighters and machines a moment in the past,
  between two snapshots, its own fighter and machine at once (`src/networld.js` for machines, the Leader and the dogs).
- Guns, pickups and effects are built and drawn once while a map loads, so their first use in a fight does not stutter.
- Everyone in a room needs the same version of the page; a different one is told so.
- The fighters are modelled from distance fields in `tools/fighters/` (`sdf.js` the tools, `outfits.js` the bodies and
  clothes) and baked by `node tools/fighters/bake.js` into `assets/fighters.bin`, which the build puts in the page: three
  figures at three levels of detail, chosen by how tall a figure stands on the screen. Nothing is sculpted at start-up.
  The arms in the first-person view are cut out of the same bodies (`sleeve` in `src/body.js`) and hold each gun where the
  fighter does (`HOLD` in `src/skeleton.js`).
- `src/fuse.js` joins the still parts of guns, pickups, machines and scenery that share a material into one mesh, and
  learns which parts move. Every model is checked each frame before it is drawn; the moment a part moves, hides or
  changes, the model is taken apart again in that same frame. `?nofuse` turns it off, for comparing.
- `src/tune.js` leaves the place of an object alone while nothing about it changed, shares one reflection picture
  between everything that uses the same one, keeps shaders for the next map, and keeps painted surfaces for the next
  visit to a map on machines with 8 GB of memory or more. A new map asks for all its shaders at once and shows its
  first frame when they are built, so the loading screen stays alive meanwhile.
- Bots look for a way across the army base a part at a time (`seek` and `search` in `src/nav.js`), so no frame waits for
  a whole search; what an enemy can see from one spot is worked out by direction (`lookout` in `src/sim.js`).
- Every shader a map can show is compiled while it loads, pickup models are reused rather than rebuilt, and the guns
  and pickup models are prepared while the menu is up, so none of that work lands in the middle of a fight.
