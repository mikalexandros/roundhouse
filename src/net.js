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

  const OTHER_VERSION = 'That room runs another version of the game. Reload the page on both sides and try again.';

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
  // 'fast' (unordered) for controls and snapshots, where only the newest matters.
  // PeerJS cannot make a channel that gives lost data up: its 'fast' one sends everything again until it arrives,
  // so one lost packet holds up what comes after. Once 'fast' stands, both ends therefore add a channel of their
  // own to the same connection ('raw': unordered, nothing sent twice, the number agreed beforehand). It takes over
  // from 'fast' as soon as something has come in over it, and 'fast' takes over again if it falls silent.
  // The host takes up to three guests (seats 1 to 3; the host is seat 0), each with its own pair.
  // Guest side: `rel` / `fast` are the two channels to the host. Host side: `guests` holds one
  // record per guest, { id, seat, rel, fast, raw, rawAt, open, heard, name }.
  // grace (on either record): until then silence is no reason to let go, the other end is building its match (src/game.js).
  const RAW_ID = 100, RAW_QUIET = 4000;
  // ms without a word before the other end counts as gone. Who leaves says so at once; this is for a crash or a dead
  // line, and a slow computer that holds still for a few seconds must not be thrown out for it.
  const QUIET = 12000;
  // PeerJS refuses JSON messages of 16300 bytes and up: longer ones go in parts. (s: escaped once more on the way.)
  const PART = 9000, BIG = 15000;
  // More than this still waiting to leave: the line is full, and one more snapshot would only wait behind the rest.
  const BACKLOG = 4000;
  // ms a room may take to open, or a connection to come up, before we say so instead of waiting for ever.
  const PATIENCE = 20000;
  const NO_BROKER = 'Could not reach the matchmaking server.', NO_WAY = 'Could not connect to that room. Try again, or open the room on the other side.';
  class Link {
    constructor() {
      this.peer = null; this.rel = null; this.fast = null; this.raw = null; this.rawAt = -1e9; this.role = '';
      this.open = false; this.closed = false; this.heard = 0;
      this.guests = []; this.max = 2; this.locked = false;
      this.on = { message() {}, ready() {}, close() {}, join() {}, leave() {} };
    }

    host(onCode) {
      this.role = 'host';
      setTimeout(() => { if (!this.code) this.close(NO_BROKER); }, PATIENCE);
      return loadPeer().then(() => { if (!this.closed) this._host(onCode, 0); });
    }

    // The broker only introduces browsers to each other. When the line to it drops, the ones already joined play on,
    // and it is called again, each time after a longer wait, so that a room still open can be found.
    _again(peer) {
      if (this.closed || peer !== this.peer || this.againT) return;
      const n = (this.calls = (this.calls || 0) + 1);
      this.againT = setTimeout(() => {
        this.againT = 0;
        if (!this.closed && peer === this.peer && peer.disconnected !== false && !peer.destroyed) { try { peer.reconnect(); } catch (err) { /* gone */ } }
      }, Math.min(15000, 250 * 2 ** (n - 1)));
    }

    _host(onCode, tries) {
      const code = newCode();
      const peer = this.peer = new window.Peer(PREFIX + code);
      // (Said again each time the broker is back: the room itself opens once.)
      peer.on('open', () => { this.calls = 0; if (this.code || this.closed) return; this.code = code; onCode(code); });
      peer.on('connection', (c) => this._incoming(c));
      peer.on('error', (e) => {
        if (this.closed) return;
        // A broker hiccup must not end a match that is already running between the browsers, nor close a room.
        if (this.code) return;
        if (e.type === 'unavailable-id' && tries < 4) { peer.destroy(); this._host(onCode, tries + 1); return; }
        this._fail(e);
      });
      peer.on('disconnected', () => { if (this.code) this._again(peer); });
    }

    // A guest's channel arrives (two per guest, told apart by label and by the guest's peer id).
    _incoming(c) {
      const slot = c.label === 'fast' ? 'fast' : 'rel';
      let g = this.guests.find((q) => q.id === c.peer);
      if (!g) {
        const seat = this._freeSeat();
        // Full, or the match has begun: turn this browser away.
        if (this.locked || seat < 0) { c.on('open', () => { try { c.send({ t: 'full' }); } catch (e) { /* closing */ } setTimeout(() => c.close(), 200); }); return; }
        g = { id: c.peer, seat, rel: null, fast: null, raw: null, rawAt: -1e9, open: false, heard: performance.now(), name: '' };
        this.guests.push(g);
        // A guest that never gets both channels up gives its seat back.
        setTimeout(() => { if (!g.open) this._drop(g, 'The connection did not come up.'); }, 12000);
      }
      if (g[slot] && g[slot].up) { c.close(); return; }
      g[slot] = c;
      this._wire(c, g);
    }

    _freeSeat() {
      // Counted as well: after the host took a seat away, somebody can sit in a higher one.
      if (this.guests.length + 1 >= this.max) return -1;
      for (let s = 1; s < this.max; s++) if (!this.guests.some((g) => g.seat === s)) return s;
      return -1;
    }

    join(code) {
      this.role = 'guest';
      code = String(code || '').toUpperCase().replace(/[^A-Z]/g, '');
      setTimeout(() => { if (!this.open) this.close(NO_WAY); }, PATIENCE);
      return loadPeer().then(() => {
        if (this.closed) return;
        const peer = this.peer = new window.Peer();
        peer.on('open', () => {
          if (this.rel || this.closed) return;
          this.rel = peer.connect(PREFIX + code, { label: 'rel', reliable: true, serialization: 'json' });
          this.fast = peer.connect(PREFIX + code, { label: 'fast', reliable: false, serialization: 'json' });
          this._wire(this.rel, null); this._wire(this.fast, null);
        });
        // Once both channels stand, whatever goes wrong with the broker is no concern of the match.
        peer.on('error', (e) => { if (!this.open) this._fail(e); });
      });
    }

    // g: the guest record on the host side, null on a guest.
    _wire(c, g) {
      c.on('open', () => {
        // Marked here: PeerJS can announce 'open' before its own flag is set.
        c.up = true;
        if (c.label === 'fast') this._addRaw(c, g || this, g);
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
      c.on('data', (m) => this._take(m, g));
      c.on('close', () => { c.up = false; if (g) this._drop(g, 'The other player left.'); else this.close(this.open ? 'The host left.' : NO_WAY); });
      c.on('error', (e) => {
        // A message PeerJS would not take is lost; the connection itself is fine.
        if (e && (e.type === 'message-too-big' || e.type === 'not-open-yet')) return;
        if (g) this._drop(g, 'The connection broke.'); else this.close(this.open ? 'The connection broke.' : NO_WAY);
      });
    }

    // A message in, from whichever channel. g: the guest it came from, null on a guest.
    _take(m, g) {
      const end = g || this;
      end.heard = performance.now();
      if (!m || typeof m !== 'object' || m.t === 'ping') return;
      if (m.t === 'part') {
        const all = end.parts || (end.parts = new Map());
        let q = all.get(m.id);
        if (!q) { all.set(m.id, q = { left: m.n, s: [] }); if (all.size > 6) all.delete(all.keys().next().value); }
        if (q.s[m.i] === undefined) { q.s[m.i] = m.s; q.left--; }
        if (q.left > 0) return;
        all.delete(m.id);
        try { m = JSON.parse(q.s.join('')); } catch (e) { return; }
        if (!m || typeof m !== 'object') return;
      }
      if (m.t === 'bye') { if (g) this._drop(g, 'The other player left.'); else this.close('The host left.'); return; }
      if (m.t === 'full') { this.close('That room just filled up. Pick another one.'); return; }
      if (m.t === 'ver') { this.close(OTHER_VERSION); return; }
      if (g) this.on.message(m, g.seat); else this.on.message(m);
    }

    // The lossy channel, on the connection under c. end: the record it belongs to (a guest's, or this link itself).
    _addRaw(c, end, g) {
      let dc;
      try {
        dc = c.peerConnection.createDataChannel('raw', { ordered: false, maxRetransmits: 0, negotiated: true, id: RAW_ID });
      } catch (e) { return; }
      end.raw = dc;
      dc.onmessage = (e) => {
        end.rawAt = performance.now();
        let m;
        try { m = JSON.parse(e.data); } catch (err) { return; }
        this._take(m, g);
      };
      dc.onclose = () => { if (end.raw === dc) end.raw = null; };
      // The other end may not have made its half yet, and any of these can be lost: a few in a row, then with every beat.
      for (const t of [0, 60, 150, 300, 600]) setTimeout(() => this._hi(end), t);
      dc.onopen = () => this._hi(end);
    }
    _hi(end) {
      try { if (end.raw && end.raw.readyState === 'open') end.raw.send('{"t":"ping"}'); } catch (e) { /* closing */ }
    }
    _rawUp(end) { return !!end.raw && end.raw.readyState === 'open' && performance.now() - end.rawAt < RAW_QUIET; }

    // Is the way to that end (the guest in seat `seat`, or the host) still full of what was sent before?
    behind(seat) {
      const end = this.role === 'host' ? this.guests.find((g) => g.seat === seat) : this;
      if (!end) return false;
      if (this._rawUp(end)) return end.raw.bufferedAmount > BACKLOG;
      const c = end.fast;
      return !!c && (c.bufferSize > 0 || (!!c.dataChannel && c.dataChannel.bufferedAmount > BACKLOG));
    }

    // Host: a last word to one guest, and out.
    turnAway(g, m) {
      this._tx(g, m, true);
      this._drop(g, '', 250);
    }

    // One heartbeat for every open connection: ping, and give up on a silent one.
    _beat() {
      if (this.timer) return;
      this.timer = setInterval(() => {
        const now = performance.now();
        // This page itself was held up (a map being built): what came in meanwhile is still waiting to be read, so nobody
        // is judged silent this time round.
        const held = now - (this.beatAt || now) > 3000;
        this.beatAt = now;
        if (this.role === 'host') {
          for (const g of this.guests.slice()) {
            if (!g.open) continue;
            this.send({ t: 'ping' }, true, g.seat);
            this._hi(g);
            if (!held && now - g.heard > QUIET && now > (g.grace || 0)) this._drop(g, 'The other player stopped answering.');
          }
        } else {
          this.send({ t: 'ping' }, true);
          this._hi(this);
          if (!held && now - this.heard > QUIET && now > (this.grace || 0)) this.close('The host stopped answering.');
        }
      }, 1000);
    }

    // Host: one guest is gone; the match carries on with the rest.
    _drop(g, why, wait) {
      const i = this.guests.indexOf(g);
      if (i < 0) return;
      this.guests.splice(i, 1);
      const was = g.open;
      g.open = false;
      for (const c of [g.rel, g.fast]) { if (c) { c.up = false; setTimeout(() => { try { c.close(); } catch (e) { /* gone */ } }, wait || 60); } }
      this.open = this.guests.some((q) => q.open);
      if (was) this.on.leave(g.seat, why, g);
    }

    _fail(e) {
      const why = e && e.type === 'peer-unavailable' ? 'No game with that code. Check it and try again.'
        : e && (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') ? NO_BROKER
          : e && e.type === 'browser-incompatible' ? 'This browser cannot play online.'
            : 'Online play failed' + (e && e.type ? ` (${e.type}).` : '.');
      this.close(why);
    }

    // reliable: the ordered channel; otherwise the fast one. On the host: to every guest, or only
    // to the guest in seat `seat`.
    send(m, reliable, seat) {
      if (this.role === 'host') {
        for (const g of this.guests) if (g.open && (seat === undefined || g.seat === seat)) this._tx(g, m, reliable);
      } else this._tx(this, m, reliable);
    }

    // end: the record with the channels (a guest's, or this link itself).
    _tx(end, m, reliable) {
      // Testing aid: Link.drop (0..1) throws away that share of fast-channel messages.
      if (!reliable && Link.drop && Math.random() < Link.drop) return;
      try {
        if (!reliable && this._rawUp(end)) { end.raw.send(JSON.stringify(m)); return; }
        const c = reliable ? end.rel : end.fast;
        if (!c || !c.up) return;
        if (m.t === 'st' || m.t === 'sd' || m.t === 'skin' || m.t === 'start' || (m.t === 'ev' && m.e.length > 30)) {
          const s = JSON.stringify(m);
          if (s.length >= BIG) {
            const id = this.partNo = (this.partNo || 0) + 1, n = Math.ceil(s.length / PART);
            for (let i = 0; i < n; i++) c.send({ t: 'part', id, i, n, s: s.slice(i * PART, (i + 1) * PART) });
            return;
          }
        }
        c.send(m);
      } catch (e) { /* channel closing */ }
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
  // 4: movement commands and the lossy channel (another page's host would not understand this one's guest).
  // 5: Die Groene (an older page has no such gun, and no goo).
  // 6: Plumb, where a fighter may stand on the ceiling.
  // 7: burning drums and the unicorn tank, whose shells an older page has never heard of.
  // 8: the Beerput and the second makes of the guns.
  // 9: the lightning cloud and the Leader's new moves.
  // 10: the new walk, which the leg hitboxes follow.
  // 11: the new way the jets fly, which a guest works out for itself.
  // 12: the aim (src/aim.js): commands carry where the sights were at the click.
  // 13: the room and its rules (kills, guns, machines), which a guest plays by too.
  // 15: ladders, and the launcher that locks on, which a guest works out for itself.
  // 18: Cloudhouse and the spirit, /tp, boss levels, and skins people made themselves.
  // 19: the height a throw starts from.
  // 20: what they carry can turn to cloud (Cloudhouse).
  const LOBBY_VERSION = 20;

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
  // ep counts the times the host itself put a fighter somewhere and faced it (a spawn, into a machine, out of one).
  const P_KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'aim', 'pitch', 'hp', 'alive', 'respawn', 'score', 'cool', 'charge', 'spin', 'dashT', 'dashCd', 'dashX', 'dashY', 'dashV0', 'invuln', 'ground',
    'ads', 'bloom', 'punchP', 'punchY', 'shots', 'reload', 'pistolMag', 'blaster', 'blastCool', 'blastTotal', 'walk', 'stride', 'recoil', 'flash', 'lastHit', 'shotAt', 'shotType',
    'lastHitHead', 'fireBuf', 'semiArmed', 'jumpBuf', 'coyote', 'fireHeld', 'jumpHeld', 'dashHeld', 'swapHeld', 'reloadHeld', 'cycleHeld', 'rewarded', 'stun', 'blind', 'muck', 'muckT', 'pv', 'dance', 'danceLen', 'danceMove', 'bone', 'boneLen', 'goo', 'gooLen', 'gooOut', 'hand',
    'active', 'switchAt', 'slot1Held', 'slot2Held', 'slow', 'linkT', 'linkBy', 'linkHits', 'flyT', 'selfFly', 'fx0', 'fy0', 'fz0', 'fx1', 'fy1', 'veh', 'chute', 'chuteT', 'bleedT', 'bleedBy', 'vapT', 'bare', 'stance', 'stanceDir', 'stanceHeld', 'low', 'stanceN', 'boost', 'storm', 'stormCd', 'tp', 'tpCd', 'jet', 'jetOn', 'air', 'swim', 'wet', 'ep', 'inv', 'lift', 'grip',
    'ladder', 'ladderYaw', 'ladderTop', 'ladderCd', 'mantle', 'mantleDir', 'mtx0', 'mty0', 'mtz0', 'mtx1', 'mty1', 'mtz1', 'soft', 'softT'];
  // What a guest's replay starts from: a thousandth off in one of these grows into a step you can see (a dash
  // goes 860 a second, a throw further), so they travel with two digits more.
  const P_FINE = new Set(['dashT', 'dashCd', 'dashX', 'dashY', 'fireBuf', 'jumpBuf', 'coyote', 'stun', 'dance', 'bone', 'goo', 'slow', 'flyT', 'low', 'ads', 'stride', 'cool', 'charge', 'spin', 'reload', 'ladderCd', 'mantle', 'softT']);
  const r3 = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1000) / 1000 : v);
  const r5 = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100000) / 100000 : v);
  const P_ROUND = P_KEYS.map((k) => (P_FINE.has(k) ? r5 : r3));
  const P_AT = {};
  P_KEYS.forEach((k, i) => { P_AT[k] = i; });

  // acks[seat]: the newest command of that seat's guest that the host has dealt with.
  function snapshot(game, acks) {
    const pack = (w) => (w ? [w.type, w.ammo, w.mag, w.v || 0] : null);
    const players = game.players.map((p) => {
      const o = P_KEYS.map((k, i) => P_ROUND[i](p[k]));
      return [o, p.slots.map(pack), p.dealt ? [r3(p.dealt.t), p.dealt.head, r3(p.dealt.dmg), p.dealt.kill, p.dealt.weapon] : null, p.sm ? p.sm.map(r3) : null];
    });
    const shots = game.projectiles.map((b) => [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.ox, b.oy, b.oz, b.life, b.max, b.born, b.owner, b.type, b.dmg, b.n || 0, b.id].map(r3));
    const items = game.pickups.map((k) => [k.id, r3(k.x), r3(k.y), k.item, k.active ? 1 : 0, r3(k.timer), k.dropped ? 1 : 0, k.gone ? 1 : 0, k.center ? 1 : 0, k.ammo, k.mag, r3(k.ttl), r3(k.wait), r3((k.dry === undefined ? k.z : k.dry) || 0), k.sky ? 1 : 0, k.up ? 1 : 0, k.v ? 1 : 0]);
    const props = game.crates.concat(game.barrels).map((o) => (o.dead ? 1 : o.lit ? 2 : 0)); // 2: a drum that burns
    const tt = game.turntable;
    return { t: 'st', ack: acks, time: r3(game.time), over: game.over, winner: game.winner, players, shots, items, props,
      tt: [r5(tt.angle), r5(tt.from), r5(tt.to), tt.state, Number.isFinite(tt.t) ? r3(tt.t) : -1, tt.turns],
      hz: game.hazardsPack ? game.hazardsPack() : null, veh: game.vehPack ? game.vehPack() : null, ld: game.leaderPack ? game.leaderPack() : null, pets: game.petPack ? game.petPack() : null, goos: game.gooPack ? game.gooPack() : null, xt: game.xPack ? game.xPack() : null, sp: game.spiritPack ? game.spiritPack() : null, tps: game.tpPack ? game.tpPack() : null };
  }

  // v as it looks once it has travelled as JSON (Infinity as null, nothing left undefined), as a copy of its own.
  function plain(v) {
    if (v === undefined || v === null) return null;
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    if (typeof v !== 'object') return v;
    if (Array.isArray(v)) { const o = new Array(v.length); for (let i = 0; i < v.length; i++) o[i] = plain(v[i]); return o; }
    const o = {};
    for (const k in v) if (v[k] !== undefined) o[k] = plain(v[k]);
    return o;
  }

  // Where a snapshot has every fighter but the one in seat `me`, for drawing them between two of them. The
  // fourth part of an entry evens out a fighter that moves in hops (an online guest's, see src/game.js).
  const POSE = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'walk', 'low', 'aim', 'pitch', 'stride', 'alive', 'veh', 'ep', 'inv'];
  function poses(s, me) {
    return s.players.map((e, i) => {
      if (i === me) return null;
      const q = {}, m = e[3];
      for (const k of POSE) q[k] = e[0][P_AT[k]];
      if (m) { q.x += m[0]; q.y += m[1]; q.z += m[2]; q.walk += m[3]; q.stride = (q.stride + m[4] + 1) % 1; }
      return q;
    });
  }

  // Writes a snapshot into the guest's copy of the match. The guest's own movement is reconciled by the caller
  // afterwards. The clock is the caller's too: a guest's game.time runs on evenly and is only set here when the
  // match is over; a clock a little ahead of the snapshot carries the shots in flight along to where they are by then.
  // Everything keeps its object from one snapshot to the next (shots by b.id, pickups by k.id), so what is drawn
  // for it need not be made again.
  const unpack = (a, was) => {
    if (!a) return null;
    // Infinity travels as null (the Knol's endless charge).
    const w = was && was.type === a[0] ? was : { type: a[0] };
    w.v = a[3] || 0;
    w.ammo = a[1] === null ? Infinity : a[1]; w.mag = a[2] === null ? Infinity : a[2];
    return w;
  };
  function applySnapshot(game, s) {
    if (!game.guest || s.over) game.time = s.time;
    game.over = s.over; game.winner = s.winner;
    s.players.forEach(([o, w, d], i) => {
      const p = game.players[i];
      if (!p) return;
      for (let j = 0; j < P_KEYS.length; j++) if (o[j] !== null && o[j] !== undefined) p[P_KEYS[j]] = o[j];
      p.slots[0] = unpack(w && w[0], p.slots[0]); p.slots[1] = unpack(w && w[1], p.slots[1]);
      p.weapon = p.slots[p.active] || null;
      p.blaster = p.slots.some((x) => x && x.type === 'knol');
      if (!d) p.dealt = null;
      else if (!p.dealt || p.dealt.t !== d[0] || p.dealt.dmg !== d[2]) p.dealt = { t: d[0], head: d[1], dmg: d[2], kill: d[3], weapon: d[4] };
    });
    const late = game.guest ? RH.clamp(game.time - s.time, -0.1, 0.35) : 0;
    const shots = new Map();
    for (const b of game.projectiles) shots.set(b.id, b);
    game.projectiles = s.shots.map((a) => {
      const b = shots.get(a[16]) || { id: a[16] };
      b.x = a[0]; b.y = a[1]; b.z = a[2]; b.vx = a[3]; b.vy = a[4]; b.vz = a[5]; b.ox = a[6]; b.oy = a[7]; b.oz = a[8];
      b.life = a[9]; b.max = a[10]; b.born = a[11]; b.owner = a[12]; b.type = a[13]; b.dmg = a[14]; b.n = a[15] || 0;
      // Never back past the muzzle.
      if (late) game.flyShot(b, Math.max(late, b.born - s.time));
      return b;
    });
    const items = new Map();
    for (const k of game.pickups) items.set(k.id, k);
    game.pickups = s.items.map((a) => {
      const k = items.get(a[0]) || { id: a[0] };
      k.x = a[1]; k.y = a[2]; k.item = a[3]; k.active = !!a[4]; k.timer = a[5]; k.dropped = !!a[6]; k.gone = !!a[7]; k.center = !!a[8]; k.ammo = a[9]; k.mag = a[10];
      k.ttl = a[11]; k.wait = a[12]; k.z = a[13] || 0; k.sky = !!a[14]; k.up = !!a[15]; k.v = a[16] || 0;
      k.dry = undefined;
      return k;
    });
    // The cinema's flood is worked out from the clock on each side: the wreck, and loot that floats.
    if (game.tideSync) { game.tideSync(); game.tideLoot(); }
    if (game.plumb) game.gravSync();
    const props = game.crates.concat(game.barrels);
    s.props.forEach((v, i) => {
      const o = props[i], dead = v === 1;
      if (o && v !== 1) o.lit = v === 2;
      if (o && o.dead !== !!dead) { o.dead = !!dead; if (!dead) o.hp = o.maxHp; game.worldVersion++; }
    });
    const tt = game.turntable, [angle, from, to, state, t, turns] = s.tt;
    const table = { angle, from, to, state, turns, t: t < 0 ? Infinity : t };
    // A guest shows the table where it is when its own steps on it count (src/game.js puts it there from this).
    if (game.guest) game.ttNet = Object.assign(table, { at: s.time });
    else {
      if (tt.angle !== angle) game.deck = RH.deckObstacles(game.arena, angle);
      Object.assign(tt, table);
    }
    if (s.hz && game.hazardsUnpack) game.hazardsUnpack(s.hz);
    if (s.veh && game.vehUnpack) game.vehUnpack(s.veh);
    if (s.ld && game.leaderUnpack) game.leaderUnpack(s.ld);
    if (s.pets && game.petUnpack) game.petUnpack(s.pets);
    if (s.goos && game.gooUnpack) game.gooUnpack(s.goos);
    if (s.xt && game.xUnpack) game.xUnpack(s.xt);
    if (s.sp && game.spiritUnpack) game.spiritUnpack(s.sp);
    if (s.tps && game.tpUnpack) game.tpUnpack(s.tps);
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
  const BUTTONS = ['fire', 'ads', 'dash', 'jump', 'swap', 'reload', 'cycle', 'slot1', 'slot2', 'stance', 'storm', 'thumb', 'tp'];
  const packButtons = (inp) => BUTTONS.reduce((n, k, i) => n | (inp[k] ? 1 << i : 0), 0);
  const unpackButtons = (n, inp) => { for (let i = 0; i < BUTTONS.length; i++) inp[BUTTONS[i]] = !!(n & (1 << i)); return inp; };

  // One movement command: what a guest pressed during one step of its own match, and how long that step was. The
  // guest steps its fighter with exactly the numbers that travel (rounded here, before use), so the host, running
  // the same command, comes to the same result. { s: number, dt, a: aim, p: pitch, mx, my, b: buttons, v: the
  // host time the guest saw the others at (-1: not yet), la, lp: how far off that aim a shot goes, by the kick on the
  // guest's own screen and by when in the step the click came }.
  const Q = 100000, OFF = 0.4;
  // (+ 0: JSON has no minus nought.)
  const whole = (v, q) => Math.round((v || 0) * q) / q + 0;
  const command = (s, dt, inp, view) => ({ s, dt: Math.max(1, Math.round(dt * Q)) / Q, a: whole(inp.aim, Q), p: whole(inp.pitch, Q), mx: whole(inp.mx, 1000), my: whole(inp.my, 1000), b: packButtons(inp), v: view, la: whole(RH.clamp(inp.la || 0, -OFF, OFF), Q), lp: whole(RH.clamp(inp.lp || 0, -OFF, OFF), Q) });
  // A row of them, each number one up from the last, as whole numbers in one flat list: nine each.
  const CMD = 9;
  function packCommands(list) {
    const c = [];
    for (const m of list) c.push(Math.round(m.dt * Q), Math.round(m.a * Q), Math.round(m.p * Q), Math.round(m.mx * 1000), Math.round(m.my * 1000), m.b, m.v >= 0 ? Math.round(m.v * 1000) : -1, Math.round((m.la || 0) * Q), Math.round((m.lp || 0) * Q));
    return c;
  }
  function unpackCommands(first, c) {
    const out = [];
    if (!Array.isArray(c) || !Number.isInteger(first) || first < 1) return out;
    for (let i = 0; i + CMD <= c.length && out.length < 128; i += CMD) {
      for (let j = 0; j < CMD; j++) if (!Number.isInteger(c[i + j])) return out;
      // No step is longer than a sixtieth and a bit.
      out.push({ s: first + out.length, dt: RH.clamp(c[i], 1, 1800) / Q, a: c[i + 1] / Q, p: c[i + 2] / Q, mx: c[i + 3] / 1000, my: c[i + 4] / 1000, b: c[i + 5] & ((1 << BUTTONS.length) - 1), v: c[i + 6] < 0 ? -1 : c[i + 6] / 1000,
        la: RH.clamp(c[i + 7] / Q, -OFF, OFF), lp: RH.clamp(c[i + 8] / Q, -OFF, OFF) });
    }
    return out;
  }

  Object.assign(RH, { NetLink: Link, Lobby, NET_VERSION: LOBBY_VERSION, NET_OTHER_VERSION: OTHER_VERSION, netSnapshot: snapshot, netApply: applySnapshot, netPlain: plain, netPoses: poses, netDiff: diff, netPatch: patch,
    NET_BUTTONS: BUTTONS, packButtons, unpackButtons, netCommand: command, packCommands, unpackCommands });
})(globalThis.RH = globalThis.RH || {});
