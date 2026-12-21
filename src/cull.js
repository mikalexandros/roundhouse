// Off-screen skinned bodies skipped, never a visible one.
//
// A skinned mesh's vertices are moved by its bones on the graphics card, so three.js cannot know where they
// end up and these meshes were drawn with frustum culling off: every fighter (tens of thousands of triangles
// each) and the Leader went through the whole vertex work every frame even when behind the camera.
// Here each one gets a bounding ball worked out from its bones as they stand at the moment the renderer
// checks it. For every bone we know, from the bind pose, the farthest any vertex it moves can lie from its
// joint; a skinned vertex is a weighted mix of those per-bone positions, so it always lies inside the ball
// that holds every bone's joint with that reach round it. The ball can be loose but never too small: what
// the camera can see is drawn exactly as before.
(function (RH) {
  'use strict';

  // Each bone's reach (bone space, bind pose), kept per skeleton (one per mesh) with the geometry and bind
  // matrix it was worked out for. null when it cannot be worked out.
  const reachCache = new WeakMap();
  function reachOf(THREE, geo, skel, bindMatrix) {
    const had = reachCache.get(skel);
    if (had && had.geo === geo && had.bind.equals(bindMatrix)) return had.reach;
    let out = null;
    const pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
    // Morph targets move vertices too: such a mesh keeps drawing the old way.
    const morph = geo.morphAttributes && Object.keys(geo.morphAttributes).some((k) => geo.morphAttributes[k] && geo.morphAttributes[k].length);
    if (pos && si && sw && !morph) {
      const n = skel.bones.length, inv = skel.boneInverses, reach = new Float64Array(n);
      const v = new THREE.Vector3(), q = new THREE.Vector3();
      let ok = true;
      for (let i = 0; i < pos.count && ok; i++) {
        // The shader starts from bindMatrix * position, then each bone's boneInverse.
        v.fromBufferAttribute(pos, i).applyMatrix4(bindMatrix);
        for (let j = 0; j < 4; j++) {
          if (!(sw.getComponent(i, j) > 0)) continue;
          const b = si.getComponent(i, j);
          if (b < 0 || b >= n || !inv[b]) { ok = false; break; }
          const d = q.copy(v).applyMatrix4(inv[b]).length();
          if (d > reach[b]) reach[b] = d;
        }
      }
      if (ok) out = reach;
    }
    reachCache.set(skel, { geo, bind: bindMatrix.clone(), reach: out });
    return out;
  }

  // Turns frustum culling on for a skinned mesh, with a ball that follows its bones. Returns false (and leaves
  // the mesh as it was) if the mesh is not one this can bound.
  function skinned(THREE, mesh) {
    if (!mesh || !mesh.isSkinnedMesh || !mesh.skeleton) return false;
    const w = new THREE.Vector3(), c = new THREE.Vector3(), lo = new THREE.Vector3(), hi = new THREE.Vector3();
    const inv = new THREE.Matrix4(), ball = new THREE.Sphere();
    const read = () => {
      const geo = mesh.geometry, skel = mesh.skeleton;
      const reach = geo && skel ? reachOf(THREE, geo, skel, mesh.bindMatrix) : null;
      // Unknown shape: fall back to drawing it always (an endless ball).
      if (!reach || reach.length !== skel.bones.length) { ball.center.set(0, 0, 0); ball.radius = Infinity; return ball; }
      const bones = skel.bones;
      // Each bone's joint in the world, and how far its vertices can reach from it (scaled with the bone).
      lo.set(Infinity, Infinity, Infinity); hi.set(-Infinity, -Infinity, -Infinity);
      for (let i = 0; i < bones.length; i++) {
        const m = bones[i].matrixWorld, r = reach[i] * m.getMaxScaleOnAxis();
        w.setFromMatrixPosition(m);
        lo.min(c.set(w.x - r, w.y - r, w.z - r)); hi.max(c.set(w.x + r, w.y + r, w.z + r));
      }
      c.addVectors(lo, hi).multiplyScalar(0.5);
      let R = c.distanceTo(hi);
      if (!Number.isFinite(R)) { ball.center.set(0, 0, 0); ball.radius = Infinity; return ball; }
      // Back into the mesh's own space (the renderer applies matrixWorld again when it checks).
      inv.copy(mesh.matrixWorld).invert();
      ball.center.copy(c).applyMatrix4(inv);
      ball.radius = R * inv.getMaxScaleOnAxis();
      return ball;
    };
    // The default attached mode: the shader's result, in the world, depends only on the bones (it undoes
    // matrixWorld itself), which is what the ball is built from.
    if (mesh.bindMode !== 'attached' && mesh.bindMode !== THREE.AttachedBindMode) return false;
    // Read fresh every time: the renderer updates the bones' world matrices just before it culls.
    Object.defineProperty(mesh, 'boundingSphere', { configurable: true, get: read, set() {} });
    mesh.frustumCulled = true;
    return true;
  }

  RH.cull = { skinned };
})(globalThis.RH = globalThis.RH || {});
