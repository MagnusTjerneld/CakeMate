// The 3D models: every piece and the board, built as real geometry (no image files).
// One chess square is 1 unit. Pieces stand on y = 0 and face the viewer at +z.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const { PI, sin, cos, sqrt, abs, min, max, hypot } = Math, TAU = PI * 2;
const C = {
  cream: '#fff0d2', sponge: '#fbdfa6', vanilla: '#ffe9bd', biscuit: '#c98a4b', choc: '#5a2a1a', dark: '#40190f', milk: '#9a5f42',
  pink: '#f47d92', rose: '#ff9db0', blush: '#ffdcd6', mint: '#9fdcb4', sky: '#8fc0f0', lilac: '#c79be6', yellow: '#ffd44f', outline: '#3b150b',
};

/* ---------- The painted look ----------
   Light is mixed the way a background painter would: a warm, more saturated shadow colour instead of grey,
   a glow where light turns to shade, brush streaks, pigment gathering at the edges, and highlights laid on
   as soft dabs. Contours are coloured ink, heavier underneath and thinning out on the lit side. */
const NOISE = `
float hash3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
// A slightly unsteady hand: fixed per spot, so contours never flicker
const WOBBLE = `
  vec3 wob = vec3(noise3(position * 5.), noise3(position * 5. + 31.), noise3(position * 5. + 67.)) - .5;
  transformed += wob * .0075;
`;
export function paintMaterial({ gloss = 0, map = null, strokes = 1, still = false, color = '#ffffff' } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: !map && color === '#ffffff', map, color });
  m.customProgramCacheKey = () => `paint${gloss}${!!map}${strokes}${still}`;
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute float ao; varying float vAo; varying vec3 vObj; ${NOISE}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vObj = position; vAo = ${map || color !== '#ffffff' ? '1.' : 'ao'}; ${still ? '' : WOBBLE}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying float vAo; varying vec3 vObj; ${NOISE}`)
      .replace('#include <opaque_fragment>', `
      vec3 base = diffuseColor.rgb, V = normalize(vViewPosition), L = directionalLights[0].direction;
      float streak = noise3(vObj * vec3(7., 38., 7.) + noise3(vObj * 9.) * 2.5) - .5, blot = noise3(vObj * 6.5 + 11.) - .5, fine = noise3(vObj * 70.) - .5;
      vec3 N = normalize(normal + (vec3(blot, streak, fine) * .22) * ${strokes.toFixed(2)});
      float lit = 1.;
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        vec4 sc = vDirectionalShadowCoord[0]; sc.xy += vec2(blot, streak) * .0035 * sc.w;
        DirectionalLightShadow ds = directionalLightShadows[0];
        if (receiveShadow) lit = getShadow(directionalShadowMap[0], ds.shadowMapSize, ds.shadowIntensity, ds.shadowBias, ds.shadowRadius, sc);
      #endif
      float ndl = dot(N, L), ndv = clamp(dot(N, V), 0., 1.);
      float open = smoothstep(.0, 1., vAo + streak * .18);
      float k = smoothstep(-.45, .8, ndl + blot * .18 + streak * .12) * mix(.3, 1., lit) * mix(.35, 1., open);
      float lum = dot(base, vec3(.3, .59, .11));
      vec3 shade = pow(base, vec3(1.22)) * mix(vec3(.5, .27, .24), vec3(.74, .47, .42), smoothstep(.05, .7, lum));
      vec3 glow = base * mix(vec3(1.06, .72, .66), vec3(1.02, .84, .7), smoothstep(.1, .7, lum));
      vec3 bright = base * vec3(1.05, 1.035, .98) + .018;
      vec3 c = k < .5 ? mix(shade, glow, smoothstep(0., 1., k * 2.)) : mix(glow, bright, smoothstep(0., 1., k * 2. - 1.));
      c *= 1. + (streak * .13 + blot * .1 + fine * .05) * ${strokes.toFixed(2)};
      c = mix(c, shade * .9, pow(1. - ndv, 2.6) * .55);                       // pigment gathers at the edge
      c += base * vec3(.5, .75, .68) * pow(1. - ndv, 2.) * clamp(-N.y * .6 + .25, 0., 1.) * .22; // mint bounce from the table
      vec3 H = normalize(L + V); float h = dot(N, H);
      float dab = smoothstep(.955, .985, h + streak * .035 + blot * .02), sheen = smoothstep(.62, 1., h);
      vec3 lift = mix(base * 2.1 + vec3(.1, .045, .02), vec3(1., .965, .9), smoothstep(.04, .5, lum));
      c = mix(c, lift, sheen * sheen * .34 * ${gloss.toFixed(2)} * lit * open);
      c = mix(c, mix(lift, vec3(1., .94, .86), .55), (dab * .78) * ${gloss.toFixed(2)} * lit * open);
      c = mix(c, bright * 1.04, sheen * .22 * ${(1 - gloss).toFixed(2)} * lit);
      outgoingLight = c;
      #include <opaque_fragment>`);
  };
  return m;
}
const inkMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
inkMaterial.onBeforeCompile = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
    attribute vec3 out3; attribute float weight; ${NOISE}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex> ${WOBBLE}
    vec3 wn = normalize(mat3(modelMatrix) * out3);
    float press = smoothstep(.12, .8, noise3(position * 6. + 90.)); // pen pressure
    float side = .85 - .5 * dot(wn, vec3(-.49, .8, .35)); // heavier underneath, lighter towards the lamp
    transformed += out3 * weight * (.45 + .6 * press) * side;`);
};
const mats = { matte: paintMaterial(), gloss: paintMaterial({ gloss: 1 }), line: inkMaterial };

// Ink takes the hue of what it surrounds, only darker and richer
function inkFor(color) {
  const c = new THREE.Color(color), h = {}; c.getHSL(h, THREE.SRGBColorSpace);
  return new THREE.Color().setHSL(h.h, min(.75, h.s * .8 + .1), h.l * .36, THREE.SRGBColorSpace).lerp(new THREE.Color('#4a1c0e'), .42);
}

/* ---------- Geometry helpers ---------- */

const rng = seed => () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Collects coloured parts, then bakes them to at most three meshes: matte, glossy and the drawn outline
class Parts {
  matte = []; gloss = []; hull = [];
  add(geo, color, { gloss = false, line = true } = {}) {
    const groove = geo.userData.groove; // 0 in a valley, 1 on a ridge
    for (const n of Object.keys(geo.attributes)) if (n !== 'position' && n !== 'normal') geo.deleteAttribute(n);
    if (!geo.index) geo = mergeVertices(geo);
    if (line) {
      let h = geo.clone(); h.deleteAttribute('normal'); h = mergeVertices(h, 1e-4); h.computeVertexNormals();
      h.setAttribute('color', fill(h, inkFor(color))); this.hull.push(h);
    }
    geo.setAttribute('color', fill(geo, new THREE.Color(color)));
    if (groove) { const a = geo.attributes.color.array; groove.forEach((g, i) => { const k = (1 - g) ** 1.6; a[i * 3] *= 1 - .3 * k; a[i * 3 + 1] *= 1 - .5 * k; a[i * 3 + 2] *= 1 - .52 * k; }); }
    this[gloss ? 'gloss' : 'matte'].push(geo);
    return this;
  }
  bake(width = .0135, seed = 1, warp = .02) {
    const g = new THREE.Group(), all = [...this.matte, ...this.gloss];
    // Nothing made by hand is perfectly round: bend the whole piece a little
    const bend = (x, y, z, k) => warp * (sin(x * 6.1 + y * 4.3 + seed + k * 2.1) * .5 + sin(z * 7.3 - y * 5.7 + seed * 1.7 + k * 3.3) * .5) * min(1, y * 4);
    if (warp) for (const q of [...all, ...this.hull]) { const p = q.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x + bend(x, y, z, 0), y + bend(x, y, z, 1) * .5, z + bend(x, y, z, 2)); } }
    const shade = crowding(all);
    for (const k of ['matte', 'gloss']) if (this[k].length) {
      const q = mergeGeometries(this[k]); q.setAttribute('ao', shade(q));
      const m = new THREE.Mesh(q, mats[k]); m.name = k; m.castShadow = m.receiveShadow = true; g.add(m);
    }
    if (this.hull.length && width) {
      const h = mergeGeometries(this.hull); h.setAttribute('out3', h.attributes.normal); h.deleteAttribute('normal');
      h.setAttribute('weight', new THREE.BufferAttribute(new Float32Array(h.attributes.position.count).fill(width), 1));
      const m = new THREE.Mesh(h, mats.line); m.name = 'outline'; g.add(m);
    }
    return g;
  }
}
const fill = (geo, c) => { const n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); return new THREE.BufferAttribute(a, 3); };

// Soft shade where surfaces crowd together: count surface area in a coarse grid, blur it, and look it up just outside each point
function crowding(geos) {
  const h = .045, box = new THREE.Box3(); for (const g of geos) { g.computeBoundingBox(); box.union(g.boundingBox); }
  const lo = box.min.subScalar(.2), n = box.max.addScalar(.2).clone().sub(lo).divideScalar(h).ceil(), nx = n.x + 1, ny = n.y + 1, nz = n.z + 1;
  if (nx * ny * nz > 400000) return g => new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1);
  let d = new Float32Array(nx * ny * nz); const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const g of geos) { const p = g.attributes.position, I = g.index.array; for (let i = 0; i < I.length; i += 3) {
    a.fromBufferAttribute(p, I[i]); b.fromBufferAttribute(p, I[i + 1]); c.fromBufferAttribute(p, I[i + 2]);
    const x = (a.x + b.x + c.x) / 3, y = (a.y + b.y + c.y) / 3, z = (a.z + b.z + c.z) / 3, area = b.sub(a).cross(c.sub(a)).length() / 2;
    d[Math.round((x - lo.x) / h) + nx * (Math.round((y - lo.y) / h) + ny * Math.round((z - lo.z) / h))] += area / (h * h);
  } }
  for (let pass = 0; pass < 2; pass++) for (const s of [1, nx, nx * ny]) { const o = new Float32Array(d.length); for (let i = s; i < d.length - s; i++) o[i] = (d[i - s] + d[i] * 1.4 + d[i + s]) / 3.4; d = o; }
  const get = (x, y, z) => { const fx = (x - lo.x) / h, fy = (y - lo.y) / h, fz = (z - lo.z) / h, i = fx | 0, j = fy | 0, k = fz | 0, u = fx - i, v = fy - j, w = fz - k; let t = 0;
    for (let q = 0; q < 8; q++) t += (q & 1 ? u : 1 - u) * (q & 2 ? v : 1 - v) * (q & 4 ? w : 1 - w) * (d[i + (q & 1) + nx * (j + (q >> 1 & 1) + ny * (k + (q >> 2)))] || 0); return t; };
  return g => { const p = g.attributes.position, m = g.attributes.normal, o = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) { const e = .1; o[i] = max(0, min(1, 1.12 - 2.1 * get(p.getX(i) + m.getX(i) * e, p.getY(i) + m.getY(i) * e, p.getZ(i) + m.getZ(i) * e))); }
    return new THREE.BufferAttribute(o, 1); };
}

// Surface from f(u, v) -> [x, y, z]; u wraps around, v runs from one end to the other
function surf(f, nu, nv, { wrapV = false } = {}) {
  const pos = [], idx = [], rows = wrapV ? nv : nv + 1;
  for (let j = 0; j < rows; j++) for (let i = 0; i < nu; i++) pos.push(...f(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * nu + i, b = j * nu + (i + 1) % nu, k = (j + 1) % rows * nu, c = k + i, d = k + (i + 1) % nu;
    idx.push(a, c, b, b, c, d);
  }
  // Measure the enclosed volume; if it is negative the faces point inwards, so turn them round
  const m = [0, 1, 2].map(k => pos.reduce((t, p, i) => i % 3 === k ? t + p : t, 0) * 3 / pos.length), q = (i, k) => pos[i * 3 + k] - m[k];
  let vol = 0;
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = idx.slice(i, i + 3); vol += q(a, 0) * (q(b, 1) * q(c, 2) - q(b, 2) * q(c, 1)) + q(a, 1) * (q(b, 2) * q(c, 0) - q(b, 0) * q(c, 2)) + q(a, 2) * (q(b, 0) * q(c, 1) - q(b, 1) * q(c, 0)); }
  if (vol < 0) idx.reverse();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// Phones that cannot draw the full models get the same shapes with fewer facets
let detail = 1;
export const simplify = () => { detail = .55; };
const facets = n => max(6, Math.round(n * detail));

// Turned shape from a profile of [radius, height], bottom to top
const turn = (pts, seg = 36) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(max(p[0], 1e-4), p[1])), facets(seg));

// Round slab with soft edges; r1 is the top radius when it tapers
function slab(r0, y0, y1, { r1 = r0, edge = .02, seg = 36 } = {}) {
  const e = min(edge, (y1 - y0) / 2), pts = [[0, y0], [r0 - e * 1.6, y0]];
  for (let i = 0; i <= 3; i++) { const a = i / 3 * PI / 2; pts.push([r0 - e + e * sin(a), y0 + e - e * cos(a)]); }
  for (let i = 1; i < 3; i++) pts.push([r0 + (r1 - r0) * i / 3, y0 + e + (y1 - y0 - 2 * e) * i / 3]);
  for (let i = 0; i <= 3; i++) { const a = i / 3 * PI / 2; pts.push([r1 - e + e * cos(a), y1 - e + e * sin(a)]); }
  pts.push([r1 - e * 1.6, y1], [0, y1]);
  return turn(pts, seg);
}

const ball = (r, x = 0, y = 0, z = 0, seg = 18) => new THREE.SphereGeometry(r, facets(seg), Math.ceil(facets(seg) * .7)).translate(x, y, z);
const place = (g, { s = [1, 1, 1], r = [0, 0, 0], t = [0, 0, 0] }) =>
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...t), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)));

// Piped cream ring: a tube with ridges that twist as it goes round
function rope(R, r, y, { lobes = 3, twist = 10, seg = 104, squash = .85 } = {}) {
  const groove = [], g = surf((u, v) => {
    const a = u * TAU, b = v * TAU, rr = r * (.6 + .46 * abs(cos((b * lobes + a * twist) / 2)) ** .55);
    groove.push(abs(cos((b * lobes + a * twist) / 2)) ** .55);
    return [cos(a) * (R + rr * cos(b)), y + rr * sin(b) * squash, sin(a) * (R + rr * cos(b))];
  }, facets(seg), facets(13), { wrapV: true });
  g.userData.groove = groove; return g;
}

// The same twist along a curve lying in the xy plane, for manes
function braid(points, radius, { lobes = 2, twist = 9, seg = 56, depth = 1.25, locks = 5 } = {}) {
  const c = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], 0)));
  const groove = [], g = surf((v, u) => {
    const p = c.getPoint(u), t = c.getTangent(u), b = v * TAU, end = sqrt(max(0, 1 - (2 * u - 1) ** 8));
    const rr = radius(u) * end * (.9 + .14 * abs(sin(u * PI * locks))) * (.72 + .36 * sqrt(abs(cos((b * lobes + u * twist * PI) / 2))));
    groove.push(abs(cos((b * lobes + u * twist * PI) / 2)) ** .5);
    return [p.x - t.y * rr * cos(b), p.y + t.x * rr * cos(b), rr * sin(b) * depth];
  }, facets(18), facets(seg));
  g.userData.groove = groove; return g;
}

// Icing poured over an edge: flat top, rounded lip and drips of different length
function drip(r, y, color, parts, { n = 9, len = .1, seed = 1, skirt = .045 } = {}) {
  const rand = rng(seed), drops = Array.from({ length: n }, (_, i) => ({ a: (i + .25 + rand() * .5) / n * TAU, w: .55 * PI / n + rand() * .08, l: len * (.35 + .65 * rand()) }));
  const d = a => {
    let m = 0;
    for (const o of drops) { const x = abs(((a - o.a + PI * 3) % TAU) - PI) / o.w; if (x < 1) m = max(m, o.l * sqrt(1 - x * x)); else if (x < 1.5) m = max(m, 0); }
    return skirt + m;
  };
  parts.add(surf((u, v) => {
    const a = u * TAU, k = d(a), pts = [[0, 0], [r - .05, 0], [r - .012, -.006], [r + .01, -.026], [r + .016, -.03 - k * .4], [r + .02, -.022 - k * .8], [r + .016, -.03 - k], [r - .012, -.03 - k]];
    const p = pts[Math.round(v * 7)];
    return [cos(a) * p[0], y + p[1], sin(a) * p[0]];
  }, facets(96), 7), color, { gloss: true });
}

// Little dots lying on a sphere or around a cylinder
function dots(parts, color, n, seed, size, at, o = {}) {
  const rand = rng(seed), up = new THREE.Vector3(0, 0, 1), gs = [];
  for (let i = 0; i < n; i++) {
    const [p, nrm] = at(rand, i), s = size * (.6 + rand() * .8);
    gs.push(new THREE.IcosahedronGeometry(1, 0).applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(up, nrm), new THREE.Vector3(s, s, s * (o.flat ?? .35)))));
  }
  parts.add(mergeGeometries(gs), color, { line: false, ...o });
}
const onBall = (r, y, low = -.5, high = 1) => rand => {
  const h = low + (high - low) * rand(), a = rand() * TAU, q = sqrt(max(0, 1 - h * h)), n = new THREE.Vector3(q * cos(a), h, q * sin(a));
  return [n.clone().multiplyScalar(r).setY(n.y * r + y), n];
};
const onSide = (r, y0, y1) => rand => { const a = rand() * TAU, n = new THREE.Vector3(cos(a), 0, sin(a)); return [n.clone().multiplyScalar(r).setY(y0 + (y1 - y0) * rand()), n]; };

function leaf(L, w, bend = .03) {
  return surf((v, u) => { const s = sin(PI * u) ** .75 * (1 - .25 * u), a = v * TAU; return [cos(a) * w * s, sin(PI * u) * bend + sin(a) * .01 * s, u * L]; }, 10, 10);
}

function pearls(parts, color, n, R, y, r = .028, turnBy = .35) {
  for (let i = 0; i < n; i++) { const a = PI / 2 + turnBy + i / n * TAU; parts.add(ball(r, cos(a) * R, y + (i % 2) * .012, sin(a) * R, 9), color, { gloss: true }); }
}

/* ---------- Pawns: macarons with a truffle and a topping ---------- */

const GREEN = '#6fae3a';
// shell, truffle, freckle and pearl colours by file, a to h
const FLAVOURS = [
  ['#a8704f', '#6b3623', '#4a2013', '#8d5638'], ['#f5788c', '#f8899a', '#d84a66', '#f79aaa'], ['#8288e6', '#8c93ee', '#5a5fc4', '#a49ae8'], ['#efb667', '#ffefd0', '#c98f4e', '#d9a04f'],
  ['#a9c463', '#b3cd70', '#7f9f36', '#a8b83e'], ['#ffd23f', '#ffdc52', '#e0a81c', '#f0b84a'], ['#ff9d57', '#ffab68', '#e57b30', '#ffb25e'], ['#cc8fe2', '#d39cea', '#a266c0', '#b79af0'],
];
// Optional colours: the macaron and the piping show the side, white or dark chocolate; the ball, its topping and the filling show the file
const BODY = {
  white: { shell: '#fff2dd', rope: '#fff3dc', pearl: '#fffdf6' },
  brown: { shell: '#653020', rope: '#87492f', pearl: '#b87655' },
};
// ball, freckle and filling colours by file, a to h. The filling matches the ball, except where that would not
// show: milk chocolate for the chocolate pawn, and the caramel of the biscuit for the cream-coloured ball
const TWO_TONE = [
  ['#6b3623', '#4a2013', '#a9694a'], ['#f8899a', '#d84a66', '#f8899a'], ['#8c93ee', '#5a5fc4', '#8c93ee'], ['#ffefd0', '#c98f4e', '#e9a548'],
  ['#b3cd70', '#7f9f36', '#b3cd70'], ['#ffdc52', '#e0a81c', '#ffdc52'], ['#ffab68', '#e57b30', '#ffab68'], ['#d39cea', '#a266c0', '#d39cea'],
];
const TOP = .872; // top of the truffle

const TOPPINGS = [
  p => { // chocolate curls
    const tube = (L, r) => turn([[r * .55, -L / 2], [r * .9, -L / 2], [r, -L / 2 + .012], [r, L / 2 - .012], [r * .9, L / 2], [r * .55, L / 2], [r * .5, L / 2 - .02], [r * .5, -L / 2 + .02], [r * .55, -L / 2]], 22);
    p.add(place(tube(.23, .058), { r: [.25, .35, 1.25], t: [.02, TOP + .035, .03] }), '#6e3723', { gloss: true });
    p.add(place(tube(.17, .034), { r: [-.1, -.5, 1.5], t: [-.03, TOP + .01, .1] }), C.choc, { gloss: true });
  },
  p => { // strawberry
    const berry = new Parts(), prof = [[0, 0], [.03, .006], [.062, .045], [.088, .1], [.092, .14], [.07, .175], [.03, .185], [0, .18]];
    const m = { r: [-.35, 0, -.5], t: [-.05, TOP - .05, .11] };
    p.add(place(turn(prof, 26), m), '#e8303f', { gloss: true });
    const seeds = [], rand = rng(5);
    for (let i = 0; i < 34; i++) { const t = .15 + .7 * rand(), a = i * 2.4, r = t < .5 ? .03 + .116 * t : .09; seeds.push(place(new THREE.IcosahedronGeometry(.0065, 0), { s: [.8, 1.5, .8], t: [cos(a) * (r + .004), t * .17, sin(a) * (r + .004)] })); }
    p.add(place(mergeGeometries(seeds), m), '#ffd98a', { line: false });
    for (let i = 0; i < 5; i++) p.add(place(place(leaf(.1, .026, .02), { r: [-.25, i / 5 * TAU, 0], t: [0, .178, 0] }), m), GREEN);
    p.add(place(new THREE.CylinderGeometry(.009, .012, .05, 8).translate(0, .2, 0), m), GREEN);
  },
  p => { // blueberries
    for (const [x, y, z, r] of [[-.055, .03, .07, .072], [.075, .04, .02, .068], [.0, .03, -.075, .062]]) {
      p.add(ball(r, x, TOP + y, z), '#4a5fb8', { gloss: true });
      p.add(place(new THREE.TorusGeometry(.02, .009, 6, 10), { r: [-.7, x * 2, 0], t: [x * 1.05, TOP + y + r * .68, z + r * .72] }), '#2b3672', { line: false });
    }
    p.add(place(leaf(.16, .042), { r: [-.35, -1.9, 0], t: [-.03, TOP + .05, -.01] }), GREEN);
    p.add(place(leaf(.15, .04), { r: [-.9, -2.9, 0], t: [.01, TOP + .05, -.02] }), GREEN);
  },
  p => { // biscuit and crumbs
    const m = { r: [-.18, -.2, -.3], t: [.055, TOP + .065, -.02] };
    p.add(place(new RoundedBoxGeometry(.19, .2, .035, 2, .012), m), '#e9a548');
    const g = []; for (let i = 0; i < 9; i++) g.push(new THREE.SphereGeometry(.008, 6, 5).translate((i % 3 - 1) * .05, ((i / 3 | 0) - 1) * .052, .017));
    p.add(place(mergeGeometries(g), m), '#a8642a', { line: false });
    dots(p, '#8a4a28', 26, 9, .021, onBall(.215, .665, .62, .97), { flat: .9 });
    dots(p, '#b97a45', 34, 3, .01, onBall(.215, .665, .25, .8));
  },
  p => { // pistachios
    p.add(place(ball(.1), { s: [.58, .5, 1], r: [-.35, .75, 0], t: [-.045, TOP + .035, 0] }), '#86ab3a', { gloss: true });
    p.add(place(ball(.095), { s: [.6, .52, 1], r: [-.1, -.7, .1], t: [.075, TOP + .02, .05] }), '#edc491', { gloss: true });
    p.add(place(ball(.08), { s: [.2, .6, 1], r: [-.1, -.7, .1], t: [.078, TOP + .026, .055] }), '#8f9f45', { line: false });
    dots(p, '#7d9130', 22, 4, .019, onBall(.215, .665, .45, .9), { flat: .9 });
  },
  p => { // lemon slice
    const half = (r, d, hole) => {
      const s = new THREE.Shape(); s.absarc(0, 0, r, PI, TAU, false); s.lineTo(-r, 0);
      if (hole) { const h = new THREE.Path(); h.absarc(0, -.008, hole, PI, TAU, false); h.lineTo(-hole, -.008); s.holes.push(h); }
      return new THREE.ExtrudeGeometry(s, { depth: d, bevelSize: .005, bevelThickness: .005, bevelSegments: 2, curveSegments: 20 }).translate(0, 0, -d / 2);
    };
    const m = { r: [-.28, -.18, .42], t: [.03, TOP + .1, .03] };
    p.add(place(half(.15, .042, .134), m), '#ffc51f', { gloss: true, line: false });
    p.add(place(half(.14, .034), m), '#fff6d8');
    for (let i = 0; i < 4; i++) {
      const a = PI + (i + .5) * PI / 4, s = new THREE.Shape(), q = .31; s.moveTo(0, 0); s.absarc(0, 0, .09, a - q, a + q, false); s.lineTo(0, 0);
      p.add(place(new THREE.ExtrudeGeometry(s, { depth: .044, bevelSize: .006, bevelThickness: .004, bevelSegments: 2, curveSegments: 6 }).translate(cos(a) * .026, sin(a) * .026 - .003, -.022), m), '#ffdd3c', { gloss: true, line: false });
    }
  },
  p => { // mango cubes
    for (const [x, y, z, r] of [[-.075, .005, .05, .3], [.02, .0, .1, -.25], [.085, .005, .01, .5], [-.01, .01, -.06, .1], [.0, .085, .025, -.5]])
      p.add(place(new RoundedBoxGeometry(.085, .08, .085, 2, .014), { r: [0, r, 0], t: [x, TOP + y + .012, z] }), '#ffbf2e', { gloss: true });
    p.add(place(leaf(.17, .045), { r: [-.3, 1.35, 0], t: [.09, TOP + .05, -.02] }), GREEN);
  },
  p => { // lavender sprig, laid across the truffle
    const c = new THREE.CatmullRomCurve3([[-.14, .7, .215], [-.05, .84, .175], [.05, .935, .075], [.2, 1.05, -.02]].map(v => new THREE.Vector3(...v)));
    p.add(new THREE.TubeGeometry(c, 14, .011, 7), '#6b8f46');
    for (let i = 0; i < 26; i++) {
      const t = .42 + i / 26 * .58, q = c.getPoint(t), a = i * 2.3, s = 1.1 - .45 * (i / 26);
      const o = new THREE.Vector3(cos(a), .5, sin(a)).normalize(), d = o.clone().add(c.getTangent(t)).normalize();
      const g = ball(.02 * s, 0, 0, 0, 8).scale(1, 1.9, 1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)).translate(q.x + o.x * .028 * s, q.y + o.y * .022, q.z + o.z * .028 * s);
      p.add(g, i % 3 ? '#8a6ad0' : '#a78be6');
    }
    p.add(place(leaf(.1, .018), { r: [-.6, 2.4, 0], t: [-.11, .76, .205] }), '#6b8f46');
  },
];

function pawn(white, f, two) {
  const p = new Parts(), side = white ? BODY.white : BODY.brown, [truffle, freckle, filling] = two ? TWO_TONE[f] : FLAVOURS[f].slice(1);
  const { shell, rope: cream, pearl } = two ? side : { shell: FLAVOURS[f][0], rope: white ? C.cream : '#8a4d33', pearl: white ? FLAVOURS[f][3] : '#b87655' };
  const foot = y => surf((u, v) => {
    const a = u * TAU, b = v * TAU, w = 1 + .34 * sin(a * 23) * sin(a * 9 + 1) + .22 * sin(a * 37 + 2 * b);
    return [cos(a) * (.352 + .028 * w * cos(b)), y + .024 * w * sin(b), sin(a) * (.352 + .028 * w * cos(b))];
  }, 92, 5, { wrapV: true });
  p.add(turn([[0, 0], [.22, 0], [.29, .008], [.345, .036], [.375, .078], [.382, .115], [.365, .14], [0, .142]]), shell);
  p.add(foot(.146), shell, { line: false });
  if (two) p.add(slab(.392, .142, .252, { edge: .045 }), filling, { gloss: true }); // plump enough to see from above
  else p.add(slab(.362, .145, .25, { edge: .045 }), white ? C.cream : C.dark, { gloss: !white });
  p.add(foot(.248), shell, { line: false });
  p.add(turn([[0, .25], [.365, .252], [.384, .275], [.382, .32], [.362, .37], [.315, .415], [.24, .442], [.12, .452], [0, .454]]), shell);
  p.add(rope(.168, .098, .488, { twist: 7 }), cream, { gloss: !white });
  pearls(p, pearl, 7, .225, .55, .021);
  p.add(ball(.215, 0, .665, 0, 28), truffle, { gloss: true });
  if (f) dots(p, freckle, 46, 20 + f, .0062, onBall(.215, .665, -.5, .9));
  else for (let i = -3; i < 4; i++) { const d = i * .054, r = sqrt(.215 * .215 - d * d); p.add(place(new THREE.TorusGeometry(r, .0085, 6, 40).translate(0, 0, d), { r: [1.15, .5, 0], t: [0, .665, 0] }), '#d09a74', { line: false }); }
  TOPPINGS[f](p);
  return p;
}

/* ---------- Cake bases shared by the back row ---------- */

function cake(p, white, icing, seed) {
  if (white) {
    p.add(slab(.405, 0, .05, { edge: .022 }), C.biscuit);
    p.add(slab(.385, .045, .165, { edge: .03 }), C.vanilla);
    p.add(slab(.378, .155, .19, { edge: .012 }), C.pink, { gloss: true });
    p.add(slab(.382, .182, .32, { edge: .03 }), C.sponge);
    drip(.388, .35, icing, p, { seed, n: 10, len: .1 });
  } else {
    p.add(slab(.405, 0, .05, { edge: .022 }), '#7a4029');
    p.add(slab(.388, .045, .16, { edge: .02 }), C.dark);
    dots(p, '#1f0a05', 46, seed + 3, .009, onSide(.386, .06, .145));
    p.add(slab(.39, .15, .205, { edge: .024 }), C.pink, { gloss: true });
    p.add(slab(.384, .2, .32, { edge: .02 }), C.dark);
    drip(.388, .35, '#6b3422', p, { seed, n: 11, len: .055 });
  }
  p.add(rope(.215, .09, .385), C.blush);
  pearls(p, white ? C.rose : C.lilac, 7, .265, .445, .025);
}

/* ---------- Back row ---------- */

function battlements(p, y, rIn, rOut, h, wall, cap) {
  const n = 6, gap = .2;
  for (let i = 0; i < n; i++) {
    const a0 = i / n * TAU + gap + PI / 2 - PI / n, a1 = (i + 1) / n * TAU - gap + PI / 2 - PI / n;
    const s = new THREE.Shape(); s.absarc(0, 0, rOut - .01, a0, a1, false); s.absarc(0, 0, rIn + .01, a1, a0, true); s.closePath();
    const block = (y0, y1, c) => p.add(new THREE.ExtrudeGeometry(s, { depth: y1 - y0 - .02, bevelSize: .01, bevelThickness: .01, bevelSegments: 3, curveSegments: 8 }).rotateX(-PI / 2).translate(0, y0 + .01, 0), c, { gloss: true });
    if (cap !== wall) { block(y - .02, y + h - .035, wall); block(y + h - .045, y + h, cap); } else block(y - .02, y + h, wall);
  }
}
const cup = (y0, y1, rIn, rOut, rBase, floor) => turn([[0, y0], [rBase - .02, y0], [rBase, y0 + .015], [rOut - .006, y1 - .06], [rOut, y1 - .03], [rOut - .012, y1], [rIn + .012, y1], [rIn, y1 - .012], [rIn - .01, floor], [0, floor]]);

function rook(white, f) {
  const p = new Parts(), side = f ? 2 : 1;
  if (white) {
    const trim = f ? C.mint : C.pink;
    p.add(slab(.405, 0, .05, { edge: .022 }), C.biscuit);
    p.add(slab(.388, .045, .14, { edge: .03 }), C.vanilla);
    p.add(slab(.386, .13, .185, { edge: .025 }), C.pink, { gloss: true });
    p.add(turn([[0, .175], [.37, .178], [.39, .21], [.385, .27], [.35, .335], [.3, .37], [0, .375]]), C.cream);
    p.add(slab(.292, .365, .43, { r1: .275, edge: .02 }), C.pink, { gloss: true });
    p.add(slab(.265, .42, .74, { r1: .25, edge: .02 }), C.vanilla);
    drip(.262, .745, C.mint, p, { seed: 11 * side, n: 8, len: .12 });
    p.add(cup(.72, .9, .215, .31, .27, .8), C.vanilla);
    battlements(p, .9, .215, .31, .13, C.vanilla, trim);
  } else {
    cake(p, false, 0, 60 + side);
    p.add(slab(.225, .4, .72, { r1: .25, edge: .02 }), C.choc);
    drip(.262, .735, C.mint, p, { seed: 7 * side, n: 8, len: .12 });
    p.add(cup(.7, .87, .215, .31, .27, .77), C.mint, { gloss: true });
    p.add(new THREE.CircleGeometry(.205, 30).rotateX(-PI / 2).translate(0, .776, 0), C.dark, { line: false });
    battlements(p, .87, .215, .31, .14, C.mint, C.mint);
  }
  return p;
}

const EGG = new THREE.SplineCurve([[.12, 0], [.19, .07], [.235, .21], [.225, .35], [.175, .49], [.11, .61], [.05, .7], [.03, .735]].map(v => new THREE.Vector2(...v)));
function bishop(white, f) {
  const p = new Parts(), y0 = .4, body = white ? (f === 2 ? C.pink : C.sky) : C.choc;
  cake(p, white, C.pink, 30 + f);
  const prof = EGG.getPoints(40);
  p.add(turn(prof.map(q => [q.x, q.y + y0]), 40), body, { gloss: true });
  // One broad stripe of icing that winds round the egg
  const radius = y => { let i = 1; while (i < prof.length - 1 && prof[i].y < y) i++; const a = prof[i - 1], b = prof[i]; return a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y); };
  p.add(surf((v, u) => {
    const a = PI * 1.42 - u * TAU * 1.15, mid = .12 + u * .5, w = .068 * sin(PI * min(1, .12 + u * 1.0)) ** .5 * (1 - .35 * u);
    const q = v * TAU, y = mid + w * cos(q), r = radius(y) + .004 + .006 * sin(q);
    return [cos(a) * r, y0 + y, sin(a) * r];
  }, 12, 72), C.cream, { gloss: true, line: false });
  p.add(ball(.07, 0, y0 + .785, 0, 16), white ? (f === 2 ? C.rose : C.sky) : C.lilac, { gloss: true });
  return p;
}

function queen(white) {
  const p = new Parts(), gold = white ? C.vanilla : '#6e3823', tip = white ? C.rose : C.lilac;
  cake(p, white, C.yellow, 41);
  // A tall, slim body carries the crown well above the rest of the back row
  const up = .2, body = white ? C.sponge : C.dark;
  p.add(slab(.215, .4, .585, { r1: .195, edge: .02 }), body);
  p.add(slab(.205, .575, .635, { edge: .022 }), white ? C.pink : C.lilac, { gloss: true });
  p.add(slab(.19, .625, .66 + up, { r1: .172, edge: .02 }), body);
  drip(.2, .69 + up, white ? C.pink : C.lilac, p, { seed: 4, n: 8, len: .1 });
  // The crown has broad, rounded scallops and thick walls, like moulded chocolate
  const n = 6, wave = u => (.5 - .5 * cos(u * n * TAU)) ** .85, R = y => .17 + (y - .68) * .3 + (y - .68) ** 2 * .3, peak = 1.02;
  p.add(surf((u, v) => {
    const a = u * TAU + PI / 2 - PI / n, top = .885 + (peak - .885) * wave(u), k = Math.round(v * 11), h = top - .68;
    const q = [[.68, 0], [.68 + h * .33, .004], [.68 + h * .66, .004], [top - .03, .002], [top - .009, -.005], [top, -.024], [top - .009, -.043], [top - .03, -.05], [.68 + h * .66, -.05], [.77, -.05], [.765, -.06], [.765, -9]][k];
    const r = q[1] < -1 ? 0 : R(q[0]) + q[1];
    return [cos(a) * r, q[0], sin(a) * r];
  }, n * 18, 11).translate(0, up, 0), gold, { gloss: true });
  for (let i = 0; i < n; i++) { const a = PI / 2 + i / n * TAU, r = R(peak) - .022; p.add(ball(.056, cos(a) * r, peak + .036 + up, sin(a) * r, 16), tip, { gloss: true }); }
  p.add(rope(.06, .065, .8 + up, { twist: 6, seg: 50 }), C.blush);
  p.add(ball(.05, 0, .87 + up, 0, 14), tip, { gloss: true });
  return p;
}

function king(white) {
  const p = new Parts(), body = white ? C.sponge : C.dark;
  cake(p, white, C.pink, 52);
  p.add(slab(.185, .4, .52, { edge: .015 }), body);
  p.add(slab(.195, .51, .575, { edge: .02 }), C.pink, { gloss: true });
  p.add(slab(.19, .565, .89, { r1: .265, edge: .02 }), body);
  drip(.272, .93, C.sky, p, { seed: 9, n: 8, len: .12 });
  p.add(rope(.135, .078, .965, { twist: 8 }), C.blush);
  p.add(slab(.13, .95, 1.03, { edge: .03 }), C.blush, { line: false });
  pearls(p, white ? C.rose : C.lilac, 5, .18, 1.02, .022);
  const a = .046, L = .135, s = new THREE.Shape([[-a, 0], [a, 0], [a, .16], [L, .16], [L, .16 + 2 * a], [a, .16 + 2 * a], [a, .37], [-a, .37], [-a, .16 + 2 * a], [-L, .16 + 2 * a], [-L, .16], [-a, .16]].map(v => new THREE.Vector2(...v)));
  p.add(new THREE.ExtrudeGeometry(s, { depth: .06, bevelSize: .014, bevelThickness: .014, bevelSegments: 3 }).translate(0, 1, -.03), white ? '#6e3823' : '#7a4029', { gloss: true });
  return p;
}

/* ---------- Knights: sculpted as a distance field, then turned into a mesh ---------- */

const mix = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k / 4; };
// Distance to a limb that goes from a to b and changes thickness on the way
function limb(x, y, z, ax, ay, ra, bx, by, rb, flat) {
  const dx = bx - ax, dy = by - ay, t = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return hypot(x - ax - dx * t, y - ay - dy * t, z * flat) - (ra + (rb - ra) * t);
}
function horse(x, y, z) {
  let d = limb(x, y, z, .045, .4, .19, .07, .66, .15, 1.1);
  d = mix(d, limb(x, y, z, .07, .66, .15, .01, .92, .13, 1.1), .09);
  d = mix(d, limb(x, y, z, -.02, .93, .135, -.14, .85, .1, 1.1), .05);
  d = mix(d, limb(x, y, z, -.14, .85, .09, -.265, .745, .084, 1.0), .06);
  d = mix(d, limb(x, y, z, -.04, .84, .08, -.09, .8, .07, 1.3), .06);
  return d;
}
// Surface nets: one vertex per cell the surface passes through
function sculpt(f, lo, hi, h) {
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / h) + 1), [nx, ny, nz] = n, at = (i, j, k) => i + nx * (j + ny * k);
  const val = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], idx = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) val[at(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const corner = [0, 1, 2, 3, 4, 5, 6, 7].map(c => [c & 1, c >> 1 & 1, c >> 2]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let c = 0, sx = 0, sy = 0, sz = 0;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
      if (a & bit) continue; const A = corner[a], B = corner[a | bit];
      const va = val[at(i + A[0], j + A[1], k + A[2])], vb = val[at(i + B[0], j + B[1], k + B[2])];
      if (va < 0 === vb < 0) continue; const t = va / (va - vb);
      sx += A[0] + (B[0] - A[0]) * t; sy += A[1] + (B[1] - A[1]) * t; sz += A[2] + (B[2] - A[2]) * t; c++;
    }
    if (!c) continue;
    const x = lo[0] + (i + sx / c) * h, y = lo[1] + (j + sy / c) * h, z = lo[2] + (k + sz / c) * h, e = .003;
    const g = new THREE.Vector3(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize();
    id[at(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(g.x, g.y, g.z);
  }
  const quad = (a, b, c, d, flip) => { if (min(a, b, c, d) < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = val[at(i, j, k)] < 0;
    if (v !== val[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !v);
    if (v !== val[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !v);
    if (v !== val[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !v);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}

// Slice of a mesh within w of the plane nx*x + ny*y = d, puffed out a little so it sits on top
function band(geo, nx, ny, d, w) {
  const P = geo.attributes.position, M = geo.attributes.normal, I = geo.index.array, pos = [], nor = [];
  const cut = (poly, side) => { // keep the part where side * (distance - d) <= w
    const out = [], h = v => side * (v[0] * nx + v[1] * ny - d) - w;
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length], ha = h(a), hb = h(b);
      if (ha <= 0) out.push(a);
      if (ha <= 0 !== hb <= 0) out.push(a.map((q, k) => q + (b[k] - q) * ha / (ha - hb)));
    });
    return out;
  };
  for (let i = 0; i < I.length; i += 3) {
    let poly = [0, 1, 2].map(k => { const v = I[i + k]; return [P.getX(v), P.getY(v), P.getZ(v), M.getX(v), M.getY(v), M.getZ(v)]; });
    poly = cut(cut(poly, 1), -1);
    for (let k = 1; k < poly.length - 1; k++) for (const v of [poly[0], poly[k], poly[k + 1]]) { pos.push(v[0] + v[3] * .006, v[1] + v[4] * .006, v[2] + v[5] * .006); nor.push(v[3], v[4], v[5]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

function face(p, x, y, z, nx, ny, nz) {
  for (const s of [1, -1]) {
    p.add(place(ball(.032, 0, 0, 0, 14), { s: [.85, 1.15, .7], t: [x, y, s * z] }), '#2a0f08', { gloss: true, line: false });
    p.add(ball(.0105, x - .009, y + .014, s * (z + .02), 8), '#ffffff', { line: false });
    p.add(ball(.011, nx, ny, s * nz, 8), '#2a0f08', { line: false });
  }
}

function knight(white, f) {
  const p = new Parts();
  cake(p, white, C.pink, 20 + f);
  if (white && f === 6) { cookieHorse(p); return p; }
  const coat = white ? '#ffe7b8' : C.choc;
  const body = sculpt(horse, [-.38, .36, -.2], [.28, 1.1, .2], detail < 1 ? .036 : .026);
  p.add(body.clone(), coat, { gloss: !white });
  if (white) for (const [nx, ny, d, w] of [[-.1, 1, .475, .026], [.28, .96, .665, .024], [-.62, -.78, -.562, .021]]) {
    const len = hypot(nx, ny); // jam bands
    p.add(band(body, nx / len, ny / len, d, w), C.pink, { gloss: true, line: false });
  }
  for (const s of [1, -1]) {
    p.add(place(new THREE.ConeGeometry(.055, .2, 14), { s: [1, 1, .62], r: [s * .2, 0, .1], t: [-.045, 1.1, s * .072] }), coat, { gloss: !white });
    p.add(place(new THREE.ConeGeometry(.033, .14, 10), { s: [1, 1, .5], r: [s * .2, 0, .1], t: [-.062, 1.09, s * .092] }), white ? C.rose : '#8a4d33', { line: false });
  }
  face(p, -.1, .93, .098, -.318, .76, .052);
  const mane = white ? C.blush : '#6b3321';
  p.add(braid([[.0, 1.03], [.045, 1.085], [.11, 1.06], [.17, .96], [.215, .82], [.235, .67], [.225, .53]], u => .05 + .035 * sin(PI * min(1, u * 1.15)), { twist: 11 }), mane, { gloss: !white });
  p.add(braid([[.03, 1.03], [.12, .97], [.165, .84], [.18, .7], [.17, .56]], () => .07, { twist: 9, depth: 1.75, seg: 44 }), mane, { gloss: !white });
  p.add(braid([[.01, 1.08], [-.07, 1.085], [-.125, 1.03], [-.14, .985]], u => .042 * (1 - .5 * u), { twist: 4, seg: 20, depth: 1.1 }), mane, { gloss: !white });
  for (const [x, y, z] of [[.07, 1.09, .065], [.19, .95, .09], [.235, .8, .1], [.24, .64, .095], [.07, 1.09, -.065], [.19, .95, -.09], [.235, .8, -.1], [.24, .64, -.095]]) p.add(ball(.023, x, y, z, 12), C.rose, { gloss: true });
  return p;
}

// The h-side white knight is an iced gingerbread biscuit
function cookieHorse(p) {
  const outline = k => {
    const s = new THREE.Shape(), q = (x, y) => new THREE.Vector2((x + .01) * k - .01, (y - .74) * k + .74), v = a => a.map(t => q(...t));
    const st = q(-.14, .36); s.moveTo(st.x, st.y);
    s.splineThru(v([[-.1, .5], [-.1, .62], [-.15, .665], [-.25, .64], [-.33, .69], [-.335, .77], [-.25, .88], [-.16, .97], [-.11, 1.02]]));
    s.splineThru(v([[-.095, 1.1], [-.06, 1.17], [-.01, 1.11], [.02, 1.045]]));
    s.splineThru(v([[.13, 1.0], [.22, .88], [.265, .7], [.255, .52], [.22, .36]]));
    return s;
  };
  const sheet = (k, d, b) => new THREE.ExtrudeGeometry(outline(k), { depth: d, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 6 }).translate(0, 0, -d / 2);
  p.add(sheet(1, .085, .014), '#a8652f');
  p.add(sheet(.9, .125, .012), C.cream, { gloss: true });
  const curl = (x, y, r, a0, turns, dir) => Array.from({ length: 16 }, (_, i) => { const t = i / 15, a = a0 + dir * t * turns * TAU, q = r * (1 - .78 * t); return [x + cos(a) * q, y + sin(a) * q]; });
  for (const s of [1, -1]) {
    for (const c of [curl(.1, .88, .07, -1.2, 1.1, 1), curl(.13, .72, .065, 2, 1.1, -1), curl(.05, .6, .06, -1, 1.1, 1), curl(.15, .54, .05, 1.4, 1, -1)])
      p.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c.map(([x, y]) => new THREE.Vector3(x, y, s * .077))), 30, .011, 6), C.pink, { gloss: true, line: false });
    for (const [x, y] of [[.02, .78], [.19, .8], [.0, .5], [.06, .71]]) p.add(ball(.014, x, y, s * .077, 8), C.rose, { gloss: true, line: false });
    p.add(place(new THREE.ConeGeometry(.02, .08, 10), { s: [1, 1, .4], r: [0, 0, .05], t: [-.045, 1.085, s * .074] }), C.rose, { line: false });
  }
  face(p, -.115, .88, .07, -.275, .745, .072);
}

/* ---------- Public: pieces and board ---------- */

export const HEIGHT = { p: 1, r: 1.03, n: 1.16, b: 1.25, q: 1.31, k: 1.39 };
const MAKE = { p: pawn, r: rook, n: knight, b: bishop, q: queen, k: king };
const cache = {};
// type: p n b r q k; file 0-7 picks the flavour; two gives the pawns their optional colours
export function makePiece(type, white, file, two = false) {
  const id = type + (white ? 'w' : 'b') + file, key = id + (two && type === 'p' ? '*' : '');
  cache[key] ??= MAKE[type](white, file, two).bake(undefined, id.charCodeAt(0) + id.charCodeAt(2) * 3.1);
  const g = cache[key].clone(); g.name = id;
  return g;
}

export function makeBoard() {
  const g = new THREE.Group(), p = new Parts(), H = 4.5, c = .32;
  const plate = (h, r, y0, y1, color) => {
    const s = new THREE.Shape(); s.absarc(h - r, h - r, r, 0, PI / 2); s.absarc(r - h, h - r, r, PI / 2, PI); s.absarc(r - h, r - h, r, PI, PI * 1.5); s.absarc(h - r, r - h, r, PI * 1.5, TAU);
    p.add(new THREE.ExtrudeGeometry(s, { depth: y1 - y0 - .06, bevelSize: .03, bevelThickness: .03, bevelSegments: 4, curveSegments: 10 }).rotateX(-PI / 2).translate(0, y0 + .03, 0), color);
  };
  plate(H + .04, c + .04, -.42, -.13, '#6b3320'); plate(H, c, -.16, -.012, '#87482f');
  // Piped border: a wave that follows the rounded edge
  const E = H - .19, R = c - .05, side = 2 * (E - R), arc = R * PI / 2, total = 4 * (side + arc), waves = 76;
  const at = t => {
    let d = t * total; const k = Math.floor(d / (side + arc)) % 4; d -= Math.floor(d / (side + arc)) * (side + arc);
    let x, y, n;
    if (d < side) { x = E; y = d - side / 2; n = 0; } else { n = (d - side) / R; x = E - R + R * cos(n); y = side / 2 + R * sin(n); }
    const w = sin(t * TAU * waves) * .038, a = k * PI / 2; x += cos(n) * w; y += sin(n) * w;
    return new THREE.Vector3(x * cos(a) - y * sin(a), .012, x * sin(a) + y * cos(a));
  };
  const path = new THREE.Curve(); path.getPoint = at; path.getPointAt = at;
  path.getTangent = path.getTangentAt = t => at((t + .0002) % 1).sub(at((t + .9998) % 1)).normalize();
  const piping = surf((v, u) => { const q = at(u % 1), t = path.getTangent(u % 1), b = v * TAU; return [q.x + t.z * .058 * cos(b), q.y + .05 * sin(b), q.z - t.x * .058 * cos(b)]; }, facets(10), waves * (detail < 1 ? 5 : 7), { wrapV: true });
  p.add(piping, '#ffe6bb', { gloss: true });
  g.add(p.bake(.02, 1, 0));
  g.traverse(o => { if (o.name !== 'outline') o.receiveShadow = true; });

  // Squares: one painted sheet, so the grain and the coordinates come along
  const cv = document.createElement('canvas'), N = cv.width = cv.height = 2048, S = N / 8, x = cv.getContext('2d', { willReadFrequently: detail < 1 });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-PI / 2), paintMaterial({ map: tex, strokes: .35, still: true }));
  top.position.y = .002; top.receiveShadow = true; g.add(top);
  const paint = flipped => {
    const rand = rng(7);
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const light = (r + f) % 2, X = f * S, Y = (7 - r) * S; // a1 is dark, as the rules want
      const base = light ? [251, 227, 184] : [142, 76, 52], tone = (rand() - .5) * 12;
      x.save(); x.beginPath(); x.rect(X, Y, S, S); x.clip();
      x.fillStyle = `rgb(${base.map(b => b + tone)})`; x.fillRect(X, Y, S, S);
      x.lineCap = 'round';
      for (let i = 0; i < 46; i++) { // overlapping brush strokes, all leaning the same way
        const k = (rand() - .5) * (light ? 26 : 34), w = 10 + rand() * 30, px = X + rand() * S, py = Y + rand() * S, L = 50 + rand() * 120, a = -.35 + (rand() - .5) * .5;
        x.strokeStyle = `rgba(${base.map((b, j) => Math.round(b + k * [1, 1.1, 1.3][j]))},.3)`; x.lineWidth = w;
        x.beginPath(); x.moveTo(px - cos(a) * L / 2, py - sin(a) * L / 2); x.quadraticCurveTo(px, py + (rand() - .5) * 22, px + cos(a) * L / 2, py + sin(a) * L / 2); x.stroke();
      }
      const wash = x.createRadialGradient(X + S * .42, Y + S * .4, S * .2, X + S / 2, Y + S / 2, S * .78);
      wash.addColorStop(0, light ? 'rgba(255,250,228,.45)' : 'rgba(190,112,78,.22)'); wash.addColorStop(1, light ? 'rgba(214,150,84,.3)' : 'rgba(70,24,12,.34)');
      x.fillStyle = wash; x.fillRect(X, Y, S, S);
      // edges drawn freehand, so they swell and thin out
      for (const [x0, y0, x1, y1] of [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]]) for (let i = 0; i < 12; i++) {
        const t = i / 12, u = (i + 1.3) / 12; x.strokeStyle = light ? 'rgba(150,84,40,.5)' : 'rgba(58,18,8,.5)'; x.lineWidth = 2 + rand() * 6;
        x.beginPath(); x.moveTo(X + (x0 + (x1 - x0) * t) * S, Y + (y0 + (y1 - y0) * t) * S); x.lineTo(X + (x0 + (x1 - x0) * u) * S, Y + (y0 + (y1 - y0) * u) * S); x.stroke();
      }
      x.restore();
      x.fillStyle = light ? '#94512f' : '#ffe0ad'; x.font = '600 46px Figtree, sans-serif';
      const write = (t, px, py) => { x.save(); x.translate(px, py); if (flipped) x.rotate(PI); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, 0); x.restore(); };
      if (r === (flipped ? 7 : 0)) write('abcdefgh'[f], flipped ? X + 26 : X + S - 26, flipped ? Y + 28 : Y + S - 28);
      if (f === (flipped ? 7 : 0)) write(r + 1, flipped ? X + S - 24 : X + 24, flipped ? Y + S - 28 : Y + 28);
    }
    tex.needsUpdate = true;
  };
  paint(false);
  return { group: g, paint, sheet: tex };
}
