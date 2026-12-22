// Online play for two over the internet: WebRTC data channels through PeerJS and its free
// public broker (only used to introduce the two browsers). The host runs the match; the
// guest sends its controls and draws what the host reports.
(function (RH) {
  'use strict';

  const PEERJS = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
  const PREFIX = 'roundhouse-';
  // No I or O, so a code read aloud cannot be mistaken.
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const newCode = () => Array.from({ length: 5 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');

  let loading = null;
  function loadPeer() {
    if (window.Peer) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = PEERJS;
      s.onload = () => (window.Peer ? ok() : fail(new Error('no Peer')));
      s.onerror = () => { loading = null; fail(new Error('The online library did not load.')); };
      document.head.appendChild(s);
    });
    return loading;
  }

  // Two channels between a guest and the host: 'rel' (reliable, ordered) for events and set-up,
  // 'fast' (unreliable, unordered) for controls and snapshots, where only the newest matters.
  // The host takes up to three guests (seats 1 to 3; the host is seat 0), each with its own pair.
  // Guest side: `rel` / `fast` are the two channels to the host. Host side: `guests` holds one
  // record per guest, { id, seat, rel, fast, open, heard, name }.
  class Link {
    constructor() {
      this.peer = null; this.rel = null; this.fast = null; this.role = '';
      this.open = false; this.closed = false; this.heard = 0;
      this.guests = []; this.max = 2; this.locked = false;
      this.on = { message() {}, ready() {}, close() {}, join() {}, leave() {} };
    }

    host(onCode) {
      this.role = 'host';
      return loadPeer().then(() => this._host(onCode, 0));
    }

    _host(onCode, tries) {
      const code = newCode();
      const peer = this.peer = new window.Peer(PREFIX + code);
      peer.on('open', () => { this.code = code; onCode(code); });
      peer.on('connection', (c) => this._incoming(c));
      peer.on('error', (e) => {
        if (e.type === 'unavailable-id' && tries < 4) { peer.destroy(); this._host(onCode, tries + 1); return; }
        // A broker hiccup must not end a match that is already running between the browsers.
        if (this.guests.some((g) => g.open)) return;
        this._fail(e);
      });
      peer.on('disconnected', () => { if (!this.closed) { try { peer.reconnect(); } catch (err) { /* gone */ } } });
    }

    // A guest's channel arrives (two per guest, told apart by label and by the guest's peer id).
    _incoming(c) {
      const slot = c.label === 'fast' ? 'fast' : 'rel';
      let g = this.guests.find((q) => q.id === c.peer);
      if (!g) {
        const seat = this._freeSeat();
        // Full, or the match has begun: turn this browser away.
        if (this.locked || seat < 0) { c.on('open', () => { try { c.send({ t: 'full' }); } catch (e) { /* closing */ } setTimeout(() => c.close(), 200); }); return; }
        g = { id: c.peer, seat, rel: null, fast: null, open: false, heard: performance.now(), name: '' };
        this.guests.push(g);
        // A guest that never gets both channels up gives its seat back.
        setTimeout(() => { if (!g.open) this._drop(g, 'The connection did not come up.'); }, 12000);
      }
      if (g[slot] && g[slot].up) { c.close(); return; }
      g[slot] = c;
      this._wire(c, g);
    }

    _freeSeat() {
      for (let s = 1; s < this.max; s++) if (!this.guests.some((g) => g.seat === s)) return s;
      return -1;
    }

    join(code) {
      this.role = 'guest';
      code = String(code || '').toUpperCase().replace(/[^A-Z]/g, '');
      return loadPeer().then(() => {
        const peer = this.peer = new window.Peer();
        peer.on('open', () => {
          this.rel = peer.connect(PREFIX + code, { label: 'rel', reliable: true, serialization: 'json' });
          this.fast = peer.connect(PREFIX + code, { label: 'fast', reliable: false, serialization: 'json' });
          this._wire(this.rel, null); this._wire(this.fast, null);
        });
        peer.on('error', (e) => this._fail(e));
      });
    }

    // g: the guest record on the host side, null on a guest.
    _wire(c, g) {
      c.on('open', () => {
        // Marked here: PeerJS can announce 'open' before its own flag is set.
        c.up = true;
        if (g) {
          if (g.rel && g.fast && g.rel.up && g.fast.up && !g.open && !this.closed && this.guests.includes(g)) {
            g.open = true;
            g.heard = performance.now();
            this.open = true;
            this._beat();
            this.on.join(g.seat, g);
          }
        } else if (this.rel && this.fast && this.rel.up && this.fast.up && !this.open && !this.closed) {
          this.open = true;
          this.heard = performance.now();
          // Once both channels stand, the broker is no longer needed.
          this.on.ready();
          this._beat();
        }
      });
      c.on('data', (m) => {
        if (g) g.heard = performance.now(); else this.heard = performance.now();
        if (!m || typeof m !== 'object' || m.t === 'ping') return;
        if (m.t === 'bye') { if (g) this._drop(g, 'The other player left.'); else this.close('The host left.'); return; }
        if (m.t === 'full') { this.close('That room just filled up. Pick another one.'); return; }
        if (g) this.on.message(m, g.seat); else this.on.message(m);
      });
      c.on('close', () => { c.up = false; if (g) this._drop(g, 'The other player left.'); else this.close('The host left.'); });
      c.on('error', () => { if (g) this._drop(g, 'The connection broke.'); else this.close('The connection broke.'); });
    }

    // One heartbeat for every open connection: ping, and give up on a silent one.
    _beat() {
      if (this.timer) return;
      this.timer = setInterval(() => {
        const now = performance.now();
        if (this.role === 'host') {
          for (const g of this.guests.slice()) {
            if (!g.open) continue;
            this.send({ t: 'ping' }, true, g.seat);
            if (now - g.heard > 6000) this._drop(g, 'The other player stopped answering.');
          }
        } else {
          this.send({ t: 'ping' }, true);
          if (now - this.heard > 6000) this.close('The host stopped answering.');
        }
      }, 1000);
    }

    // Host: one guest is gone; the match carries on with the rest.
    _drop(g, why) {
      const i = this.guests.indexOf(g);
      if (i < 0) return;
      this.guests.splice(i, 1);
      const was = g.open;
      g.open = false;
      for (const c of [g.rel, g.fast]) { if (c) { c.up = false; setTimeout(() => { try { c.close(); } catch (e) { /* gone */ } }, 60); } }
      this.open = this.guests.some((q) => q.open);
      if (was) this.on.leave(g.seat, why, g);
    }

    _fail(e) {
      const why = e && e.type === 'peer-unavailable' ? 'No game with that code. Check it and try again.'
        : e && (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') ? 'Could not reach the matchmaking server.'
          : e && e.type === 'browser-incompatible' ? 'This browser cannot play online.'
            : 'Online play failed' + (e && e.type ? ` (${e.type}).` : '.');
      this.close(why);
    }

    // reliable: the ordered channel; otherwise the fast one. On the host: to every guest, or only
    // to the guest in seat `seat`.
    send(m, reliable, seat) {
      if (this.role === 'host') {
        for (const g of this.guests) if (g.open && (seat === undefined || g.seat === seat)) this._tx(reliable ? g.rel : g.fast, m, reliable);
      } else this._tx(reliable ? this.rel : this.fast, m, reliable);
    }

    _tx(c, m, reliable) {
      if (!c || !c.up) return;
      // Testing aid: Link.drop (0..1) throws away that share of fast-channel messages.
      if (!reliable && Link.drop && Math.random() < Link.drop) return;
      try { c.send(m); } catch (e) { /* channel closing */ }
    }

    // Page closing: say goodbye and drop the channels now (no later timers run).
    leave() {
      if (this.open) this.send({ t: 'bye' }, true);
      this.open = false;
      this.closed = true;
      clearInterval(this.timer);
      try { if (this.peer) this.peer.destroy(); } catch (e) { /* gone */ }
    }

    close(why) {
      if (this.closed) return;
      this.closed = true;
      clearInterval(this.timer);
      if (this.open) this.send({ t: 'bye' }, true);
      const wasOpen = this.open;
      this.open = false;
      // Let the goodbye leave before the channels drop.
      setTimeout(() => { try { if (this.peer) this.peer.destroy(); } catch (e) { /* already gone */ } }, 60);
      this.on.close(why || '', wasOpen);
    }
  }

  // ---------- lobby ----------
  // The list of open rooms: a Supabase Realtime presence channel. Everyone on the menu is
  // present; a host's entry carries its room code, so others can see it and join with a click.
  // Nothing is stored: an entry disappears the moment its browser leaves.
  const SUPABASE_LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/dist/umd/supabase.min.js';
  const SUPABASE_URL = 'https://kytbthmjithwlkcovctt.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_G9_ZbY2NE8RQKXamkuGUtg_eKo600xN';
  const LOBBY = 'roundhouse-lobby-v1';
  // 2: rooms hold two to four players (older pages only know rooms of two, so they do not see these).
  // 3: the Red Comet and the flooding cinema (an older page would play a different match).
  const LOBBY_VERSION = 3;

  let sbLoading = null;
  function loadSupabase() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve();
    if (sbLoading) return sbLoading;
    sbLoading = new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = SUPABASE_LIB;
      s.onload = () => (window.supabase && window.supabase.createClient ? ok() : fail(new Error('no supabase')));
      s.onerror = () => { sbLoading = null; fail(new Error('The room list did not load.')); };
      document.head.appendChild(s);
    });
    return sbLoading;
  }

  class Lobby {
    constructor() {
      this.id = Math.random().toString(36).slice(2, 10);
      this.state = 'off';        // off, connecting, live, down
      this.rooms = [];
      this.people = 0;
      this.me = { v: LOBBY_VERSION };
      this.channel = null;
      this.on = { change() {} };
    }

    connect() {
      if (this.state === 'connecting' || this.state === 'live') return;
      this.state = 'connecting';
      this.on.change(this);
      loadSupabase().then(() => {
        if (!this.client) this.client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
        const ch = this.channel = this.client.channel(LOBBY, { config: { presence: { key: this.id } } });
        ch.on('presence', { event: 'sync' }, () => { if (ch === this.channel) this._read(); });
        ch.subscribe((status) => {
          if (ch !== this.channel) return;
          if (status === 'SUBSCRIBED') { this.state = 'live'; this._track(); this._read(); }
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            this.state = 'down';
            this.rooms = []; this.people = 0;
            this.on.change(this);
            // Try again a little later; the list is a nicety, a code still works without it.
            clearTimeout(this.retry);
            this.retry = setTimeout(() => { if (this.state === 'down') this._reconnect(); }, 8000);
          }
        });
      }).catch(() => { this.state = 'down'; this.on.change(this); });
    }

    _reconnect() {
      const ch = this.channel;
      this.channel = null;
      if (ch && this.client) this.client.removeChannel(ch);
      this.state = 'off';
      this.connect();
    }

    _read() {
      const all = this.channel ? this.channel.presenceState() : {};
      const rooms = [];
      let people = 0;
      for (const key of Object.keys(all)) {
        const e = all[key] && all[key][0];
        if (!e) continue;
        people++;
        if (key === this.id || !e.code || !e.open || e.v !== LOBBY_VERSION) continue;
        const max = Math.min(4, Math.max(2, Number(e.max) || 2));
        rooms.push({ key, code: String(e.code), name: String(e.name || 'Someone').slice(0, 20), map: String(e.map || ''), at: Number(e.at) || Date.now(), n: Math.min(max, Math.max(1, Number(e.n) || 1)), max });
      }
      // Longest waiting first: they have been patient.
      rooms.sort((a, b) => a.at - b.at);
      this.rooms = rooms;
      this.people = people;
      this.on.change(this);
    }

    _track() {
      if (this.state !== 'live' || !this.channel) return;
      const p = this.channel.track(this.me);
      if (p && p.catch) p.catch(() => {});
    }

    // What others see of this browser: a name, and while hosting the room it is waiting in.
    set(info) {
      this.me = Object.assign({ v: LOBBY_VERSION }, info);
      this._track();
    }
  }

  // ---------- state on the wire ----------
  const P_KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'aim', 'pitch', 'hp', 'alive', 'respawn', 'score', 'cool', 'charge', 'dashT', 'dashCd', 'dashX', 'dashY', 'invuln', 'ground',
    'ads', 'bloom', 'punchP', 'punchY', 'shots', 'reload', 'pistolMag', 'blaster', 'blastCool', 'blastTotal', 'walk', 'stride', 'recoil', 'flash', 'lastHit', 'shotAt', 'shotType',
    'lastHitHead', 'fireBuf', 'semiArmed', 'jumpBuf', 'coyote', 'fireHeld', 'jumpHeld', 'dashHeld', 'swapHeld', 'reloadHeld', 'cycleHeld', 'rewarded', 'stun', 'blind', 'dance', 'danceLen', 'danceMove', 'bone', 'boneLen', 'hand',
    'active', 'switchAt', 'slot1Held', 'slot2Held', 'slow', 'linkT', 'linkBy', 'linkHits', 'flyT', 'fx0', 'fy0', 'fx1', 'fy1', 'veh', 'chute', 'chuteT', 'bleedT', 'bleedBy', 'stance', 'stanceDir', 'stanceHeld', 'low', 'stanceN', 'boost', 'jet', 'jetOn', 'air', 'swim', 'wet'];
  // Movement fields replayed by the guest's prediction.
  const MOVE_KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'aim', 'pitch', 'walk', 'stride', 'ground', 'dashT', 'dashCd', 'dashX', 'dashY', 'dashHeld', 'jumpBuf', 'jumpHeld', 'coyote', 'ads', 'flyT', 'stance', 'stanceDir', 'stanceHeld', 'low', 'stanceN', 'boost', 'jet', 'jetOn', 'jetPuff', 'swim', 'wet'];
  const r3 = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1000) / 1000 : v);

  // acks[seat]: the newest control report of that seat's guest that the host has applied.
  function snapshot(game, acks) {
    const players = game.players.map((p) => {
      const o = P_KEYS.map((k) => r3(p[k]));
      const pack = (w) => (w ? [w.type, w.ammo, w.mag] : null);
      return [o, p.slots.map(pack), p.dealt ? [r3(p.dealt.t), p.dealt.head, r3(p.dealt.dmg), p.dealt.kill, p.dealt.weapon] : null];
    });
    const shots = game.projectiles.map((b) => [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.ox, b.oy, b.oz, b.life, b.max, b.born, b.owner, b.type, b.dmg, b.n || 0].map(r3));
    const items = game.pickups.map((k) => [k.id, r3(k.x), r3(k.y), k.item, k.active ? 1 : 0, r3(k.timer), k.dropped ? 1 : 0, k.gone ? 1 : 0, k.center ? 1 : 0, k.ammo, k.mag, r3(k.ttl), r3(k.wait), r3((k.dry === undefined ? k.z : k.dry) || 0), k.sky ? 1 : 0]);
    const props = game.crates.concat(game.barrels).map((o) => (o.dead ? 1 : 0));
    const tt = game.turntable;
    return { t: 'st', ack: acks, time: r3(game.time), over: game.over, winner: game.winner, players, shots, items, props,
      tt: [r3(tt.angle), r3(tt.from), r3(tt.to), tt.state, Number.isFinite(tt.t) ? r3(tt.t) : -1, tt.turns],
      hz: game.hazardsPack ? game.hazardsPack() : null, veh: game.vehPack ? game.vehPack() : null, ld: game.leaderPack ? game.leaderPack() : null, pets: game.petPack ? game.petPack() : null };
  }

  // Writes a snapshot into the guest's copy of the match. The guest's own movement is
  // reconciled by the caller afterwards.
  function applySnapshot(game, s) {
    game.time = s.time; game.over = s.over; game.winner = s.winner;
    s.players.forEach(([o, w, d], i) => {
      const p = game.players[i];
      P_KEYS.forEach((k, j) => { if (o[j] !== null && o[j] !== undefined) p[k] = o[j]; });
      // Infinity travels as null (the Knol's endless charge).
      const unpack = (a) => (a ? { type: a[0], ammo: a[1] === null ? Infinity : a[1], mag: a[2] === null ? Infinity : a[2] } : null);
      p.slots = [unpack(w && w[0]), unpack(w && w[1])];
      p.weapon = p.slots[p.active] || null;
      p.blaster = p.slots.some((x) => x && x.type === 'knol');
      p.dealt = d ? { t: d[0], head: d[1], dmg: d[2], kill: d[3], weapon: d[4] } : null;
    });
    game.projectiles = s.shots.map((a) => ({ x: a[0], y: a[1], z: a[2], vx: a[3], vy: a[4], vz: a[5], ox: a[6], oy: a[7], oz: a[8], life: a[9], max: a[10], born: a[11], owner: a[12], type: a[13], dmg: a[14], n: a[15] || 0 }));
    game.pickups = s.items.map((a) => ({ id: a[0], x: a[1], y: a[2], item: a[3], active: !!a[4], timer: a[5], dropped: !!a[6], gone: !!a[7], center: !!a[8], ammo: a[9], mag: a[10], ttl: a[11], wait: a[12], z: a[13] || 0, sky: !!a[14] }));
    // The cinema's flood is worked out from the clock on each side: the wreck, and loot that floats.
    if (game.tideSync) { game.tideSync(); game.tideLoot(); }
    const props = game.crates.concat(game.barrels);
    s.props.forEach((dead, i) => {
      const o = props[i];
      if (o && o.dead !== !!dead) { o.dead = !!dead; if (!dead) o.hp = o.maxHp; game.worldVersion++; }
    });
    const tt = game.turntable, [angle, from, to, state, t, turns] = s.tt;
    if (tt.angle !== angle) game.deck = RH.deckObstacles(game.arena, angle);
    Object.assign(tt, { angle, from, to, state, turns, t: t < 0 ? Infinity : t });
    if (s.hz && game.hazardsUnpack) game.hazardsUnpack(s.hz);
    if (s.veh && game.vehUnpack) game.vehUnpack(s.veh);
    if (s.ld && game.leaderUnpack) game.leaderUnpack(s.ld);
    if (s.pets && game.petUnpack) game.petUnpack(s.pets);
  }

  // Only what changed: the host sends each guest the difference between this snapshot and the newest one that
  // guest has confirmed, and the guest rebuilds the whole snapshot from its own copy of that one. Most fields
  // (weapons, crates, scores, standing machines) hold still from one snapshot to the next, so a typical message
  // shrinks to a quarter or less and fits in one network packet, where a lost piece no longer loses the lot.
  // Both sides work on the JSON form (what actually travels), so the rebuilt snapshot is the same, value for value.
  // A difference is [value] for a replaced value, or an object of the keys (array indexes) that changed inside.
  function diff(a, b) {
    if (a === b) return undefined;
    if (a && b && typeof a === 'object' && typeof b === 'object') {
      const arr = Array.isArray(a);
      if (arr === Array.isArray(b) && (!arr || a.length === b.length)) {
        if (!arr) for (const k in a) if (!(k in b)) return [b];
        let out = null;
        for (const k in b) {
          const d = diff(a[k], b[k]);
          if (d !== undefined) (out || (out = {}))[k] = d;
        }
        return out || undefined;
      }
    }
    return [b];
  }
  // The other way: base with difference d laid over it. base is not changed (untouched parts are shared).
  function patch(a, d) {
    if (!d) return a;
    if (Array.isArray(d)) return d[0];
    const o = Array.isArray(a) ? a.slice() : Object.assign({}, a);
    for (const k in d) o[k] = patch(a[k], d[k]);
    return o;
  }

  // Guest controls: buttons packed into one number.
  const BUTTONS = ['fire', 'ads', 'dash', 'jump', 'swap', 'reload', 'cycle', 'slot1', 'slot2', 'stance'];
  const packButtons = (inp) => BUTTONS.reduce((n, k, i) => n | (inp[k] ? 1 << i : 0), 0);
  const unpackButtons = (n, inp) => { BUTTONS.forEach((k, i) => { inp[k] = !!(n & (1 << i)); }); return inp; };

  Object.assign(RH, { NetLink: Link, Lobby, netSnapshot: snapshot, netApply: applySnapshot, netDiff: diff, netPatch: patch, NET_MOVE_KEYS: MOVE_KEYS, packButtons, unpackButtons });
})(globalThis.RH = globalThis.RH || {});
