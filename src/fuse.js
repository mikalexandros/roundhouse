// Models made of many small parts, drawn in a few calls.
//
// A gun on its pad, a tank or a jet is built from a hundred or more little meshes, and each one drawn on its own
// costs the processor far more than its triangles cost the graphics card. Most of them never move against their
// neighbours. Here every watched model is looked over for a moment to learn which of its nodes move; then all parts
// of one material that ride on the same moving node are joined into one mesh hung on that node, and the parts
// themselves stay in the tree, undrawn. Straight before every frame each node is checked against how it stood when
// it was joined: the moment one moves, hides, or changes its material or shape, the joined mesh is dropped and the
// parts are drawn again as before, in that same frame. So the picture is always the one the parts would give.
(function (RH) {
  'use strict';

  const LOOK = 12;      // frames a model is looked over before it is joined
  const BUDGET = 3;     // milliseconds a frame spent joining, during play
  const NS = 11;        // numbers kept per node

  // Bits src/shadowcache.js uses on whatever casts a shadow.
  const SHADOW = (1 << 29) | (1 << 30);

  let THREE = null;
  const watched = new Map();   // root -> record
  const lore = new Map();      // what is known to move or to change its look, by the shape of the model
  const made = new Map();      // joined geometry by what went into it, shared between copies of a model
  const idle = function () {};

  // How a node stands: place, turn, size and whether it shows.
  const read = (o, a, k) => {
    if (o.matrixAutoUpdate) {
      const p = o.position, q = o.quaternion, s = o.scale;
      a[k] = p.x; a[k + 1] = p.y; a[k + 2] = p.z; a[k + 3] = q._x; a[k + 4] = q._y; a[k + 5] = q._z; a[k + 6] = q._w; a[k + 7] = s.x; a[k + 8] = s.y; a[k + 9] = s.z;
    } else {
      const e = o.matrix.elements;
      a[k] = e[12]; a[k + 1] = e[13]; a[k + 2] = e[14]; a[k + 3] = e[0]; a[k + 4] = e[1]; a[k + 5] = e[2]; a[k + 6] = e[4]; a[k + 7] = e[5]; a[k + 8] = e[6]; a[k + 9] = e[8] + e[9] * 3 + e[10] * 7;
    }
    a[k + 10] = o.visible ? 1 : 0;
  };
  const now = new Float64Array(NS);
  const stands = (o, a, k) => {
    if (o.matrixAutoUpdate) {
      const p = o.position, q = o.quaternion, s = o.scale;
      return p.x === a[k] && p.y === a[k + 1] && p.z === a[k + 2] && q._x === a[k + 3] && q._y === a[k + 4] && q._z === a[k + 5] && q._w === a[k + 6] && s.x === a[k + 7] && s.y === a[k + 8] && s.z === a[k + 9] && (o.visible ? 1 : 0) === a[k + 10];
    }
    read(o, now, 0);
    for (let i = 0; i < NS; i++) if (now[i] !== a[k + i]) return false;
    return true;
  };
  const plain = (a) => a && !a.isInterleavedBufferAttribute && a.array instanceof Float32Array && a.usage === THREE.StaticDrawUsage;
  // A mesh that may be joined with others.
  function able(o) {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.customDepthMaterial || !o.frustumCulled) return false;
    const P = THREE.Object3D.prototype, g = o.geometry;
    if (o.onBeforeRender !== P.onBeforeRender || o.onAfterRender !== P.onAfterRender || (o.layers.mask & ~SHADOW) !== 1) return false;
    if (!g || !g.attributes.position || Object.keys(g.morphAttributes).length || g.drawRange.start || g.drawRange.count !== Infinity) return false;
    if (Array.isArray(o.material) || !o.material || o.material.transparent || !o.material.visible) return false;
    for (const n in g.attributes) if (!plain(g.attributes[n])) return false;
    return true;
  }

  // The nodes of a model in order. Stops at another watched model inside it, and leaves out joined meshes.
  function list(root) {
    const nodes = [], up = [];
    (function walk(o, parent) {
      if (o.isFused || (o !== root && watched.has(o))) return;
      const i = nodes.length;
      nodes.push(o); up.push(parent);
      for (const c of o.children) walk(c, i);
    })(root, -1);
    return { nodes, up };
  }
  const kids = (o) => { let n = 0; for (const c of o.children) if (!c.isFused) n++; return n; };

  function watch(root) {
    if (!THREE || !root || watched.has(root)) return;
    watched.set(root, { root, joined: null, wait: 0, nodes: null, dull: 0 });
  }

  function survey(R) {
    const { nodes, up } = list(R.root);
    R.nodes = nodes; R.up = up;
    R.was = new Float64Array(nodes.length * NS);
    R.kids = new Uint16Array(nodes.length);
    let key = '';
    nodes.forEach((o, i) => { read(o, R.was, i * NS); R.kids[i] = o.children.length; key += (o.geometry && o.geometry.attributes.position ? o.geometry.attributes.position.count : '') + (up[i] < 0 ? '' : '^' + up[i]) + ','; });
    let L = lore.get(key);
    // A model is known by its tree and the size of its parts: what one was seen to move, the next of its kind knows.
    if (!L) lore.set(key, (L = { moves: new Set(), loose: new Set(), known: false }));
    R.lore = L;
    R.wait = L.known ? 1 : LOOK;
  }

  const ident = () => new THREE.Matrix4();
  function local(o) { const m = ident(); if (o.matrixAutoUpdate) m.compose(o.position, o.quaternion, o.scale); else m.copy(o.matrix); return m; }

  function weld(parts) {
    const names = parts[0].names, indexed = parts[0].indexed;
    let sum = parts.length + '|';
    for (const p of parts) { sum += p.o.geometry.id + ':'; const e = p.m.elements; for (let i = 0; i < 16; i++) sum += Math.round(e[i] * 1e6) + ','; }
    let geo = made.get(sum);
    if (geo) return geo;
    let verts = 0, idx = 0;
    for (const p of parts) { const g = p.o.geometry; verts += g.attributes.position.count; idx += g.index ? g.index.count : 0; }
    geo = new THREE.BufferGeometry();
    const nm = new THREE.Matrix3();
    for (const n of names) {
      const s = parts[0].o.geometry.attributes[n].itemSize, out = new Float32Array(verts * s);
      let k = 0;
      for (const p of parts) {
        const a = p.o.geometry.attributes[n].array, c = p.o.geometry.attributes.position.count, e = p.m.elements;
        if (n === 'position') for (let i = 0; i < c; i++, k += 3) {
          const x = a[i * 3], y = a[i * 3 + 1], z = a[i * 3 + 2];
          out[k] = e[0] * x + e[4] * y + e[8] * z + e[12]; out[k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; out[k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        } else if (n === 'normal') {
          const w = nm.getNormalMatrix(p.m).elements;
          for (let i = 0; i < c; i++, k += 3) {
            const x = a[i * 3], y = a[i * 3 + 1], z = a[i * 3 + 2];
            const X = w[0] * x + w[3] * y + w[6] * z, Y = w[1] * x + w[4] * y + w[7] * z, Z = w[2] * x + w[5] * y + w[8] * z, l = 1 / (Math.sqrt(X * X + Y * Y + Z * Z) || 1);
            out[k] = X * l; out[k + 1] = Y * l; out[k + 2] = Z * l;
          }
        } else { out.set(c * s === a.length ? a : a.subarray(0, c * s), k); k += c * s; }
      }
      geo.setAttribute(n, new THREE.BufferAttribute(out, s, parts[0].o.geometry.attributes[n].normalized));
    }
    // Mirrored parts: three.js draws those with their winding turned; joined, the triangles themselves are turned.
    const index = verts > 65535 ? new Uint32Array(indexed ? idx : verts) : new Uint16Array(indexed ? idx : verts);
    let v0 = 0, k = 0;
    for (const p of parts) {
      const g = p.o.geometry, c = g.attributes.position.count, a = g.index && g.index.array, n = a ? g.index.count : c, turn = p.m.determinant() < 0;
      for (let i = 0; i + 2 < n; i += 3, k += 3) {
        const A = v0 + (a ? a[i] : i), B = v0 + (a ? a[i + 1] : i + 1), C = v0 + (a ? a[i + 2] : i + 2);
        index[k] = A; index[k + 1] = turn ? C : B; index[k + 2] = turn ? B : C;
      }
      v0 += c;
    }
    geo.setIndex(new THREE.BufferAttribute(k === index.length ? index : index.slice(0, k), 1));
    geo.computeBoundingSphere();
    made.set(sum, geo);
    return geo;
  }

  // R's still parts, joined. all: however long it takes. False: the shapes are not all made yet and this frame's time
  // is up; those made so far are kept, and the next try goes on from there.
  function join(R, all) {
    const { nodes, up, lore: L } = R, n = nodes.length, on = new Int32Array(n), rel = new Array(n);
    // on[i]: the moving node that i rides on; rel[i]: how i stands against it.
    const buckets = new Map();
    for (let i = 0; i < n; i++) {
      const o = nodes[i];
      // A hidden one is taken to come and go.
      if (i && !o.visible) L.moves.add(i);
      if (i === 0 || !o.visible || L.moves.has(i)) { on[i] = i; rel[i] = ident(); }
      else { on[i] = on[up[i]]; rel[i] = rel[up[i]].clone().multiply(local(o)); }
      if (L.loose.has(i) || !able(o)) continue;
      const names = Object.keys(o.geometry.attributes).sort();
      const sig = on[i] + '|' + o.material.id + '|' + names.map((k) => k + o.geometry.attributes[k].itemSize + o.geometry.attributes[k].normalized).join() + '|' + !!o.geometry.index + o.castShadow + o.receiveShadow + o.renderOrder;
      let b = buckets.get(sig);
      if (!b) buckets.set(sig, (b = []));
      b.push({ i, o, m: rel[i], names, indexed: !!o.geometry.index });
    }
    const t0 = performance.now();
    let left = 0;
    for (const b of buckets.values()) if (b.length > 1) left++;
    for (const b of buckets.values()) {
      if (b.length < 2) continue;
      b.geo = weld(b);
      if (--left && !all && performance.now() - t0 > BUDGET) return false;
    }
    const J = { parts: [], meshes: [], quiet: [] };
    const gone = new Uint8Array(n);
    for (const b of buckets.values()) {
      if (b.length < 2) continue;
      const f = b[0].o, mesh = new THREE.Mesh(b.geo, f.material);
      mesh.isFused = true;
      mesh.name = 'fused';
      mesh.castShadow = f.castShadow; mesh.receiveShadow = f.receiveShadow; mesh.renderOrder = f.renderOrder;
      nodes[on[b[0].i]].add(mesh);
      R.kids[on[b[0].i]]++;
      J.meshes.push(mesh);
      for (const p of b) {
        gone[p.i] = 1;
        J.parts.push({ i: p.i, o: p.o, geo: p.o.geometry, ver: p.o.geometry.attributes.position.version, mat: p.o.material, clear: p.o.material.transparent, cast: p.o.castShadow, recv: p.o.receiveShadow, order: p.o.renderOrder });
        p.o.layers.mask = 0;
      }
    }
    // Branches that hold nothing but joined parts need no place in the world worked out any more.
    const whole = new Uint8Array(n);
    for (let i = n - 1; i > 0; i--) {
      const o = nodes[i];
      let all = on[i] !== i && (gone[i] || o.children.length > 0);
      if (all) for (let j = i + 1; j < n; j++) if (up[j] === i && !whole[j]) { all = false; break; }
      if (all && o.children.length !== kids(o)) all = false;
      whole[i] = all ? 1 : 0;
    }
    for (let i = 1; i < n; i++) if (whole[i] && !whole[up[i]] && !Object.prototype.hasOwnProperty.call(nodes[i], 'updateMatrixWorld')) { nodes[i].updateMatrixWorld = idle; J.quiet.push(nodes[i]); }
    L.known = true;
    R.joined = J;
    // Nothing to join: look again only now and then.
    R.dull = J.meshes.length ? 0 : 240;
    return true;
  }

  // Back to separate parts.
  function part(R) {
    const J = R.joined;
    if (!J) return;
    for (const o of J.quiet) { delete o.updateMatrixWorld; o.updateMatrixWorld(true); }
    for (const p of J.parts) p.o.layers.mask = 1;
    for (const m of J.meshes) if (m.parent) { const i = R.nodes ? R.nodes.indexOf(m.parent) : -1; if (i >= 0) R.kids[i]--; m.parent.remove(m); }
    R.joined = null;
  }
  function release(root) {
    const R = watched.get(root);
    if (R) { part(R); watched.delete(root); }
  }

  // Checks one model against how it stood. Notes what moved; true when all is as it was.
  function same(R) {
    const { nodes, was, lore: L } = R;
    let ok = true, grown = false;
    for (let i = 0; i < nodes.length; i++) {
      const o = nodes[i];
      if (o.children.length !== R.kids[i] || (i && o.parent !== nodes[R.up[i]])) { grown = true; break; }
      // The root and whatever is known to move carry their joined parts with them.
      if (i && !stands(o, was, i * NS)) {
        read(o, was, i * NS);
        if (!L.moves.has(i)) { L.moves.add(i); ok = false; }
      }
    }
    if (grown) { part(R); R.nodes = null; return false; }
    const J = R.joined;
    if (J && ok) for (const p of J.parts) {
      const o = p.o;
      if (o.geometry !== p.geo || p.geo.attributes.position.version !== p.ver || o.material !== p.mat || p.mat.transparent !== p.clear || !p.mat.visible || o.castShadow !== p.cast || o.receiveShadow !== p.recv || o.renderOrder !== p.order || o.layers.mask !== 0) { L.loose.add(p.i); ok = false; }
    }
    return ok;
  }
  const shown = (o) => { for (; o; o = o.parent) { if (!o.visible) return false; if (o.isScene) return true; } return false; };

  // Straight before the frame is drawn. all: no limit on the time taken (while a map loads).
  function step(all) {
    if (!THREE) return;
    let spent = 0;
    for (const R of watched.values()) {
      if (!shown(R.root)) continue;
      if (!R.nodes) survey(R);
      if (R.dull > 0 && --R.dull > 0) continue;
      if (!same(R)) {
        part(R);
        if (R.nodes) R.wait = LOOK;
        continue;
      }
      if (R.joined && R.joined.meshes.length) continue;
      if (R.joined) part(R);
      if (--R.wait > 0) continue;
      if (!all && spent > BUDGET) { R.wait = 1; continue; }
      const t = performance.now();
      try { if (!join(R, all)) R.wait = 1; } catch (err) { console.error(err); part(R); watched.delete(R.root); }
      spent += performance.now() - t;
    }
  }

  // A new map: models that went with the old one are forgotten, and the joined shapes only they used.
  function sweep(keep) {
    for (const [root, R] of watched) if (!keep.has(root)) { part(R); watched.delete(root); }
    const used = new Set();
    for (const R of watched.values()) if (R.joined) for (const m of R.joined.meshes) used.add(m.geometry);
    for (const [k, g] of made) if (!used.has(g)) { g.dispose(); made.delete(k); }
  }

  RH.fuse = { start(three) { THREE = /[?&]nofuse\b/.test((globalThis.location && location.search) || '') ? null : three; }, watch, release, step, sweep, watched };
})(globalThis.RH = globalThis.RH || {});
