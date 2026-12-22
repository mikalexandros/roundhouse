// Grid navigation: walkability per turntable position (if the map has one), A*, and path smoothing.
(function (RH) {
  'use strict';

  // The most a path climbs from one cell to the next: a stair tread or a raked row, with a little slack.
  const STEP_UP = 13;

  class Nav {
    constructor(arena) {
      this.arena = arena;
      this.cell = RH.CELL;
      this.cols = Math.floor(arena.w / this.cell);
      this.rows = Math.floor(arena.h / this.cell);
      this.size = this.cols * this.rows;
      this.cache = new Map();
      this.statics = new Uint8Array(this.size);
      const R = RH.PLAYER_R + 2;
      for (let k = 0; k < this.size; k++) {
        const x = this.cx(k), y = this.cy(k);
        let ok = Math.abs(x) <= arena.w / 2 - R && Math.abs(y) <= arena.h / 2 - R;
        // Lintels and other raised solids are walked under; floors to stand on (raked rows, stairs) are walked over.
        if (ok) for (const o of arena.statics) if (o.move && !o.walk && !(o.base >= (RH.BODY || 74)) && RH.circleTouches(x, y, R, o)) { ok = false; break; }
        this.statics[k] = ok ? 1 : 0;
      }
      // Two plates, one over the other (Plumb): a grid for each, and layer says which one the walker is on. On the
      // upper one everything is turned over (src/gravity.js), so what stands there starts at 0.
      this.layer = 0;
      this.plates = null;
      const G = arena.plumb;
      if (G) {
        const inside = (S, x, y) => Math.abs(x) < S.x - R && Math.abs(y) < S.y - R && Math.abs(x) + Math.abs(y) < S.x + S.y - S.cut - R * 1.42 && RH.hypot(x, y) > G.well + R;
        this.plates = [G.low, G.up].map((S, up) => {
          const own = arena.statics.filter((o) => (up ? G.ceil - o.height : o.base || 0) < 74), grid = new Uint8Array(this.size);
          for (let k = 0; k < this.size; k++) {
            const x = this.cx(k), y = this.cy(k);
            grid[k] = inside(S, x, y) && !own.some((o) => RH.circleTouches(x, y, R, o)) ? 1 : 0;
          }
          return grid;
        });
      }
      // Floor height per cell where the map has floors to stand on: a path may step up only a stair's
      // height from one cell to the next (any drop is fine), so bots take the steps and the aisles.
      this.floor = null;
      const walk = arena.statics.filter((o) => o.walk && !(o.base > 0));
      if (walk.length) {
        const f = (this.floor = new Float32Array(this.size));
        for (const o of walk) {
          const b = o.bbox, i0 = this.index(b[0], b[1]), i1 = this.index(b[2], b[3]);
          for (let j = Math.floor(i0 / this.cols); j <= Math.floor(i1 / this.cols); j++) {
            for (let i = i0 % this.cols; i <= i1 % this.cols; i++) {
              const k = j * this.cols + i, x = this.cx(k), y = this.cy(k);
              if (o.height > f[k] && (o.circle ? RH.hypot(x - o.x, y - o.y) < o.r : RH.pointInPts(x, y, o.pts))) f[k] = o.height;
            }
          }
        }
      }
      this.g = new Float32Array(this.size);
      this.from = new Int32Array(this.size);
      this.mark = new Int32Array(this.size);
      this.done = new Int32Array(this.size);
      this.stamp = 0;
      this.heapK = new Int32Array(4096);
      this.heapF = new Float64Array(4096);
      this.heapN = 0;
    }

    cx(k) { return -this.arena.w / 2 + ((k % this.cols) + 0.5) * this.cell; }
    cy(k) { return -this.arena.h / 2 + (Math.floor(k / this.cols) + 0.5) * this.cell; }

    index(x, y) {
      const i = RH.clamp(Math.floor((x + this.arena.w / 2) / this.cell), 0, this.cols - 1);
      const j = RH.clamp(Math.floor((y + this.arena.h / 2) / this.cell), 0, this.rows - 1);
      return j * this.cols + i;
    }

    // Walkability for the current deck position and surviving crates.
    grid(game) {
      if (game !== this.owner) { this.cache.clear(); this.owner = game; }
      const tt = game.turntable, def = this.arena.turntable;
      const step = def ? def.step * Math.PI / 180 : 1;
      const moving = !!def && tt.state === 'turn';
      const slot = moving ? -1 : Math.round(tt.angle / step);
      const layer = this.plates ? this.layer : 0, key = slot + ':' + game.worldVersion + ':' + layer;
      let grid = this.cache.get(key);
      if (grid) return grid;
      if (this.cache.size > 40) this.cache.clear();
      grid = (this.plates ? this.plates[layer] : this.statics).slice();
      const R = RH.PLAYER_R + 2;
      const angle = slot * step;
      const deck = moving ? [] : RH.deckObstacles(this.arena, angle);
      const extra = game.crates.concat(game.barrels).filter((o) => !o.dead).concat(deck, game.shipSolids || [], game.loose ? game.loose.filter((o) => o.up === layer || o.falling) : []);
      for (const o of extra) {
        const i0 = this.index(o.bbox[0] - R, o.bbox[1] - R), i1 = this.index(o.bbox[2] + R, o.bbox[3] + R);
        for (let j = Math.floor(i0 / this.cols); j <= Math.floor(i1 / this.cols); j++) {
          for (let i = i0 % this.cols; i <= i1 % this.cols; i++) {
            const k = j * this.cols + i;
            // The ferry's stern hangs over the stage: a body walks under where it fits.
            if (o.ship && o.base - (this.floor ? this.floor[k] : 0) >= RH.BODY + 4) continue;
            if (grid[k] && RH.circleTouches(this.cx(k), this.cy(k), R, o)) grid[k] = 0;
          }
        }
      }
      for (let k = 0; def && k < this.size; k++) {
        if (!grid[k]) continue;
        const x = this.cx(k), y = this.cy(k);
        if (RH.hypot(x, y) < def.radius + 6 && (moving || !RH.onDeck(def, x, y, angle, 10))) grid[k] = 0;
      }
      this.cache.set(key, grid);
      return grid;
    }

    nearest(grid, x, y) {
      const k = this.index(x, y);
      if (grid[k]) return k;
      const ci = k % this.cols, cj = Math.floor(k / this.cols);
      for (let r = 1; r < 12; r++) {
        let best = -1, bd = Infinity;
        for (let dj = -r; dj <= r; dj++) {
          for (let di = -r; di <= r; di++) {
            if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
            const i = ci + di, j = cj + dj;
            if (i < 0 || j < 0 || i >= this.cols || j >= this.rows) continue;
            const n = j * this.cols + i;
            if (!grid[n]) continue;
            const d = (this.cx(n) - x) ** 2 + (this.cy(n) - y) ** 2;
            if (d < bd) { bd = d; best = n; }
          }
        }
        if (best >= 0) return best;
      }
      return -1;
    }

    // The heap: cells by what the way through them would cost, cheapest first. In flat arrays, grown when full.
    push(k, f) {
      let i = this.heapN++;
      if (i === this.heapK.length) {
        const K2 = new Int32Array(i * 2), F2 = new Float64Array(i * 2);
        K2.set(this.heapK); F2.set(this.heapF);
        this.heapK = K2; this.heapF = F2;
      }
      const K = this.heapK, F = this.heapF;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (F[p] <= f) break;
        K[i] = K[p]; F[i] = F[p]; i = p;
      }
      K[i] = k; F[i] = f;
    }

    pop() {
      const K = this.heapK, F = this.heapF, n = --this.heapN;
      const top = K[0], k = K[n], f = F[n];
      if (n) {
        let i = 0;
        for (;;) {
          let c = i * 2 + 1;
          if (c >= n) break;
          if (c + 1 < n && F[c + 1] < F[c]) c++;
          if (F[c] >= f) break;
          K[i] = K[c]; F[i] = F[c]; i = c;
        }
        K[i] = k; F[i] = f;
      }
      return top;
    }

    // Per cell of a grid: 1 where something stands right beside it (a path keeps off it a little).
    tight(grid) {
      if (grid.tight) return grid.tight;
      const t = (grid.tight = new Uint8Array(this.size)), cols = this.cols;
      for (let j = 1; j < this.rows - 1; j++) for (let i = 1; i < cols - 1; i++) { const n = j * cols + i; if (!grid[n - 1] || !grid[n + 1] || !grid[n - cols] || !grid[n + cols]) t[n] = 1; }
      return t;
    }

    // Returns [[x,y],...] from start to goal, or null. extra(k) adds danger cost.
    path(game, x0, y0, x1, y1, extra) {
      const S = this.seek(game, x0, y0, x1, y1, extra, this);
      this.search(S, Infinity);
      return this.route(S, x0, y0);
    }

    // Room for a search of its own, for one that goes on beside others.
    desk() {
      return { g: new Float32Array(this.size), from: new Int32Array(this.size), mark: new Int32Array(this.size), done: new Int32Array(this.size), stamp: 0,
        heapK: new Int32Array(4096), heapF: new Float64Array(4096), heapN: 0, push: this.push, pop: this.pop };
    }

    // A search in parts: seek starts one, search goes on with it for so many cells (true: it is over), route reads
    // the way it found. D: whose arrays it uses (this, or a desk).
    seek(game, x0, y0, x1, y1, extra, D) {
      const grid = this.grid(game), start = this.nearest(grid, x0, y0), goal = this.nearest(grid, x1, y1);
      const S = { D, grid, tight: this.tight(grid), extra, goal, stamp: ++D.stamp, found: false, over: start < 0 || goal < 0 };
      if (S.over) return S;
      D.heapN = 0;
      D.g[start] = 0; D.mark[start] = S.stamp; D.from[start] = -1;
      D.push(start, 0);
      return S;
    }
    search(S, cells) {
      if (S.over) return true;
      const cols = this.cols, rows = this.rows, fl = this.floor, { D, grid, tight, extra, goal, stamp } = S, { g, from, mark, done } = D;
      const gi = goal % cols, gj = Math.floor(goal / cols);
      while (D.heapN) {
        const k = D.pop();
        if (done[k] === stamp) continue;
        done[k] = stamp;
        if (k === goal) { S.found = true; break; }
        const i = k % cols, j = (k - i) / cols;
        for (let dj = -1; dj <= 1; dj++) {
          for (let di = -1; di <= 1; di++) {
            if (!di && !dj) continue;
            const ni = i + di, nj = j + dj;
            if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
            const n = nj * cols + ni;
            if (!grid[n] || done[n] === stamp) continue;
            if (fl && fl[n] - fl[k] > STEP_UP) continue;
            if (di && dj && (!grid[j * cols + ni] || !grid[nj * cols + i])) continue;
            let c = di && dj ? 1.414 : 1;
            if (tight[n]) c *= 1.25;
            if (extra) c *= 1 + extra(n);
            const ng = g[k] + c;
            if (mark[n] !== stamp || ng < g[n]) {
              mark[n] = stamp; g[n] = ng; from[n] = k;
              const dx = ni > gi ? ni - gi : gi - ni, dy = nj > gj ? nj - gj : gj - nj;
              D.push(n, ng + (dx + dy - 0.586 * (dx < dy ? dx : dy)));
            }
          }
        }
        if (--cells <= 0) return false;
      }
      S.over = true;
      return true;
    }
    // late: the walker has gone on since the search began, so the way is joined where it is nearest to (x0, y0).
    route(S, x0, y0, late) {
      if (!S.found) return null;
      const cells = [], from = S.D.from;
      for (let k = S.goal; k >= 0; k = from[k]) cells.push(k);
      cells.reverse();
      const pts = cells.map((k) => [this.cx(k), this.cy(k)]);
      if (pts.length > 1) pts.shift();
      if (late) {
        let at = 0, best = Infinity;
        for (let i = 0; i < pts.length && i < 24; i++) { const d = RH.hypot(pts[i][0] - x0, pts[i][1] - y0); if (d < best && this.walkLine(S.grid, x0, y0, pts[i][0], pts[i][1])) { best = d; at = i; } }
        pts.splice(0, at);
      }
      return this.smooth(S.grid, x0, y0, pts, S.extra);
    }

    walkLine(grid, x0, y0, x1, y1) {
      const d = RH.hypot(x1 - x0, y1 - y0);
      const n = Math.ceil(d / 8), fl = this.floor;
      let last = fl ? fl[this.index(x0, y0)] : 0;
      for (let s = 1; s <= n; s++) {
        const k = this.index(x0 + ((x1 - x0) * s) / n, y0 + ((y1 - y0) * s) / n);
        if (!grid[k]) return false;
        if (fl) { if (fl[k] - last > STEP_UP) return false; last = fl[k]; }
      }
      return true;
    }

    // String-pull, but keep the detours that a danger cost asked for.
    smooth(grid, x0, y0, pts, extra) {
      const out = [];
      let ax = x0, ay = y0, i = 0;
      const reach = extra ? 6 : 40;
      while (i < pts.length) {
        let j = Math.min(pts.length - 1, i + reach);
        while (j > i && !this.walkLine(grid, ax, ay, pts[j][0], pts[j][1])) j--;
        out.push(pts[j]);
        ax = pts[j][0]; ay = pts[j][1];
        i = j + 1;
      }
      return out;
    }

    length(x, y, path) {
      let d = 0;
      for (const p of path) { d += RH.hypot(p[0] - x, p[1] - y); x = p[0]; y = p[1]; }
      return d;
    }
  }

  RH.Nav = Nav;
})(globalThis.RH = globalThis.RH || {});
