// SkyFletch physics engine. SI units inside; x runs from the nose tip aft.
// Methods: extended Barrowman (Barrowman 1967, Galejs body lift, Niskanen 2013),
// ISA 1976 atmosphere, RK4 rigid-body flight, NACA TN 4197 fin flutter.
(function (root) {
'use strict';
const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const GAM = 1.4, RAIR = 287.053;

// density kg/m3, G = shear modulus Pa (typical published values, used for flutter only)
const MATERIALS = {
  cardboard: { n: 'Cardboard / kraft paper', d: 680, G: 0.4e9 }, bluetube: { n: 'Blue Tube', d: 1300, G: 1e9 },
  phenolic: { n: 'Kraft phenolic', d: 950, G: 1.5e9 }, quantum: { n: 'Quantum tubing', d: 1050, G: 0.9e9 },
  fiberglass: { n: 'Fiberglass (G10)', d: 1850, G: 4.1e9 }, carbon: { n: 'Carbon fiber', d: 1780, G: 5e9 },
  balsa: { n: 'Balsa', d: 170, G: 0.16e9 }, basswood: { n: 'Basswood', d: 500, G: 0.5e9 },
  plywood: { n: 'Birch plywood', d: 630, G: 0.62e9 }, lite: { n: 'Lite plywood', d: 400, G: 0.35e9 },
  polystyrene: { n: 'Polystyrene plastic', d: 1050, G: 1.1e9 }, pla: { n: 'PLA (3D print, solid)', d: 1250, G: 1.2e9 },
  abs: { n: 'ABS (3D print, solid)', d: 1050, G: 0.8e9 }, petg: { n: 'PETG (3D print, solid)', d: 1270, G: 0.75e9 },
  polycarbonate: { n: 'Polycarbonate', d: 1200, G: 0.8e9 }, aluminum: { n: 'Aluminum 6061', d: 2700, G: 26e9 },
  acrylic: { n: 'Acrylic', d: 1190, G: 1.1e9 }, foam: { n: 'Depron foam', d: 40, G: 0.01e9 }
};
const FINISHES = { rough: ['Rough, unfinished', 250e-6], unfinished: ['Unfinished', 150e-6], normal: ['Regular paint', 60e-6], smooth: ['Smooth paint', 20e-6], polished: ['Polished', 2e-6] };
const NOSES = { ogive: 'Tangent ogive', cone: 'Cone', ellipsoid: 'Ellipsoid', parabolic: 'Parabolic', haack: 'Von Kármán (Haack)', power: 'Power series (½)' };

function noseR(shape, t, R, L) { // t = 0 at tip .. 1 at base
  t = clamp(t, 0, 1);
  switch (shape) {
    case 'cone': return R * t;
    case 'ellipsoid': return R * Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)));
    case 'parabolic': return R * (2 * t - t * t);
    case 'power': return R * Math.sqrt(t);
    case 'haack': { const th = Math.acos(1 - 2 * t); return R / Math.sqrt(PI) * Math.sqrt(Math.max(0, th - Math.sin(2 * th) / 2)); }
    default: { const x = t * L; if (L <= R) return R * Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t))); const rho = (R * R + L * L) / (2 * R); return Math.sqrt(Math.max(0, rho * rho - (L - x) * (L - x))) + R - rho; }
  }
}

// ---------- layout ----------
function childLen(c) { return c.t === 'fins' ? c.root : (c.t === 'chute' || c.t === 'streamer') ? (c.pack || 0.05) : c.t === 'lug' ? (c.kind === 'button' ? 0.01 : c.len) : (c.len || 0.01); }
function layout(d) {
  const out = []; let x = 0; const P = d.parts;
  P.forEach((p, i) => {
    const prev = P[i - 1], next = P[i + 1]; let r1, r2;
    if (p.t === 'nose') { r1 = 0; r2 = (next && next.t === 'tube' ? next.dia : p.dia) / 2; }
    else if (p.t === 'tube') r1 = r2 = p.dia / 2;
    else { r1 = (prev ? (prev.t === 'trans' ? prev.dia2 : prev.dia) : p.dia2) / 2; r2 = (next && next.t === 'tube' ? next.dia : p.dia2) / 2; }
    out.push({ p, x, L: p.len, r1, r2, kids: (p.kids || []).map(c => { const l = childLen(c); return { p: c, L: l, x: c.ref === 'front' ? x + c.off : x + p.len - c.off - l, r: p.t === 'tube' ? r2 : r2 }; }) });
    x += p.len;
  });
  return { items: out, L: x, Rmax: Math.max(...out.map(o => Math.max(o.r1, o.r2))) };
}
function finGeom(f) {
  const { root: cr, span: s, sweep } = f, ct = f.shape === 'ellip' ? 0 : f.tip;
  if (f.shape === 'ellip') { const S = PI / 4 * cr * s, mac = 8 * cr / (3 * PI); return { S, mac, xle: (cr - mac) / 2, ymac: s * 4 / (3 * PI), cosG: 1, xcg: cr / 2, AR: 2 * s * s / S, ct }; }
  const S = (cr + ct) / 2 * s, l = ct / cr, mac = 2 / 3 * cr * (1 + l + l * l) / (1 + l), ymac = s / 3 * (1 + 2 * l) / (1 + l);
  const mid = sweep + ct / 2 - cr / 2, cosG = s / Math.hypot(s, mid), cosLE = s / Math.hypot(s, sweep);
  return { S, mac, xle: ymac / s * sweep, ymac, cosG, cosLE, AR: 2 * s * s / S, ct, xcg: ymac / s * sweep + mac / 2 };
}

// ---------- mass ----------
function massProps(d) {
  const lay = layout(d), list = [];
  const add = (id, m, x, L, r, r0) => list.push({ id, m, x, Ix: m * (r * r + (r0 || 0) * (r0 || 0)) / 2, Iy: m * ((r * r + (r0 || 0) * (r0 || 0)) / 4 + L * L / 12) });
  for (const o of lay.items) {
    const p = o.p, rho = MATERIALS[p.mat].d; let m = 0, mx = 0;
    if (p.t === 'tube') { const ri = o.r2 - p.wall; m = rho * PI * (o.r2 * o.r2 - ri * ri) * o.L; mx = m * (o.x + o.L / 2); }
    else {
      const N = 80, dx = o.L / N;
      for (let i = 0; i < N; i++) {
        const f = u => p.t === 'nose' ? noseR(p.shape, u, o.r2, o.L) : lerp(o.r1, o.r2, u), a = f(i / N), b = f((i + 1) / N), r = (a + b) / 2;
        const w = p.solid ? r : Math.min(r, p.wall * Math.hypot(1, (b - a) / dx)), dm = rho * PI * (r * r - (r - w) * (r - w)) * dx;
        m += dm; mx += dm * (o.x + (i + .5) * dx);
      }
      if (p.shoulder) { const ro = o.r2 - 0.0005 - (d.parts[d.parts.indexOf(p) + 1] ? d.parts[d.parts.indexOf(p) + 1].wall || 0 : 0), ri = Math.max(0, ro - p.wall), ms = rho * PI * (ro * ro - ri * ri) * p.shoulder; m += ms; mx += ms * (o.x + o.L + p.shoulder / 2); }
    }
    let cg = m ? mx / m : o.x + o.L / 2; if (p.ovr != null) m = p.ovr;
    add(p.id, m, cg, o.L, Math.max(o.r1, o.r2), p.t === 'tube' ? o.r2 - p.wall : 0);
    for (const k of o.kids) {
      const c = k.p, ri = p.t === 'tube' ? o.r2 - p.wall : o.r2 * .7; let cm = 0, cx = k.x + k.L / 2, cr = ri * .6;
      if (c.t === 'fins') { const g = finGeom(c); cm = MATERIALS[c.mat].d * g.S * c.thick * c.n * (c.xs === 'airfoil' ? .85 : c.xs === 'rounded' ? .99 : 1); cx = k.x + g.xcg; cr = o.r2 + c.span / 2; }
      else if (c.t === 'mount') {
        const a = c.dia / 2 + c.wall, b = c.dia / 2, n = c.n || 1; cm = n * MATERIALS[c.mat].d * PI * (a * a - b * b) * c.len;
        cm += (c.rings || 0) * MATERIALS[c.ringMat || 'plywood'].d * PI * Math.max(0, ri * ri - n * a * a) * (c.ringT || .003); cr = a;
      }
      else if (c.t === 'bulk') { cm = MATERIALS[c.mat].d * PI * ri * ri * c.len; cr = ri; }
      else if (c.t === 'chute') { cm = PI / 4 * c.dia * c.dia * (c.gsm || 67) / 1000 + (c.lines || 6) * c.dia * 1.2 * 0.0018; }
      else if (c.t === 'streamer') { cm = c.slen * c.width * (c.gsm || 67) / 1000; }
      else if (c.t === 'mass') { cm = c.mass; }
      else if (c.t === 'lug') { cm = c.kind === 'button' ? c.n * 0.0025 : (c.n || 1) * 680 * PI * (Math.pow(c.dia / 2 + .0004, 2) - c.dia * c.dia / 4) * c.len; cr = o.r2; }
      if (c.ovr != null) cm = c.ovr;
      add(c.id, cm, cx, k.L, cr);
    }
  }
  let M = 0, X = 0; list.forEach(i => { M += i.m; X += i.m * i.x; }); let cg = M ? X / M : 0;
  if (d.massOvr != null) { M = d.massOvr; } if (d.cgOvr != null) cg = d.cgOvr;
  const k = d.massOvr != null ? d.massOvr / list.reduce((a, i) => a + i.m, 0) : 1; let Ix = 0, Iy = 0;
  list.forEach(i => { Ix += i.Ix * k; Iy += (i.Iy + i.m * (i.x - cg) * (i.x - cg)) * k; });
  return { m: M, cg, Ix, Iy, list, lay };
}

// ---------- motor ----------
function findMount(d) { for (const p of d.parts) for (const c of p.kids || []) if (c.t === 'mount') return { tube: p, c }; return null; }
function motorState(mt, frac) { return mt.prop * (1 - frac); }
function prepMotor(raw) { // raw: compact record
  if (!raw) return null; const s = raw.s, t = [], f = []; if (s[0][0] > 0) { t.push(0); f.push(0); }
  for (const [a, b] of s) { t.push(a); f.push(b); }
  const cum = [0]; for (let i = 1; i < t.length; i++) cum.push(cum[i - 1] + (t[i] - t[i - 1]) * (f[i] + f[i - 1]) / 2);
  return { raw, t, f, cum, I: cum[cum.length - 1], tb: t[t.length - 1], prop: raw.pw / 1000, tot: raw.tw / 1000, len: raw.l / 1000, dia: raw.d / 1000, max: Math.max(...f) };
}
function thrustAt(m, t) {
  if (t < 0 || t >= m.tb) return [0, t < 0 ? 0 : 1]; let a = 0, b = m.t.length - 1; while (b - a > 1) { const c = (a + b) >> 1; if (m.t[c] <= t) a = c; else b = c; }
  const u = (t - m.t[a]) / (m.t[b] - m.t[a] || 1), F = lerp(m.f[a], m.f[b], u); return [F, clamp((m.cum[a] + (t - m.t[a]) * (m.f[a] + F) / 2) / m.I, 0, 1)];
}

// ---------- atmosphere ----------
function atmos(h, dT) {
  dT = dT || 0; let T, P; h = Math.max(-500, h);
  if (h < 11000) { T = 288.15 - .0065 * h; P = 101325 * Math.pow(T / 288.15, 5.25588); }
  else if (h < 20000) { T = 216.65; P = 22632.06 * Math.exp(-(h - 11000) * 9.80665 / (RAIR * T)); }
  else if (h < 32000) { T = 216.65 + .001 * (h - 20000); P = 5474.889 * Math.pow(T / 216.65, -34.1632); }
  else { T = 228.65 + .0028 * (Math.min(h, 47000) - 32000); P = 868.02 * Math.pow(T / 228.65, -12.2011); }
  T += dT; return { T, P, rho: P / (RAIR * T), a: Math.sqrt(GAM * RAIR * T), nu: 1.458e-6 * Math.pow(T, 1.5) / (T + 110.4) / (P / (RAIR * T)) };
}

// ---------- aerodynamics ----------
const NOSE_TAB = { // wave drag at fineness 3 (published NACA/Stoney data as tabulated by Niskanen)
  ellipsoid: [[1.2, .11], [1.25, .128], [1.3, .14], [1.4, .148], [1.6, .152], [2, .159], [2.4, .162]],
  power: [[1.2, .14], [1.3, .156], [1.4, .169], [1.6, .192], [1.8, .206], [2.2, .227], [2.6, .241], [3, .249], [3.6, .252]],
  haack: [[.9, 0], [.95, .01], [1, .027], [1.05, .055], [1.1, .07], [1.2, .081], [1.4, .095], [1.6, .097], [2, .091], [3, .083]],
  parabolic: [[.95, 0], [.975, .016], [1, .041], [1.05, .092], [1.1, .109], [1.2, .119], [1.4, .113], [1.7, .108]]
};
const tab = (T, x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) return lerp(T[i - 1][1], T[i][1], (x - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); return T[T.length - 1][1]; };
const cdStag = M => .85 * (M <= 1 ? 1 + M * M / 4 + M ** 4 / 40 : 1.84 - .76 / M ** 2 + .166 / M ** 4 + .035 / M ** 6);
const cdBase = M => M <= 1 ? .12 + .13 * M * M : .25 / M;
function coneCD(phi, M) {
  const s = Math.sin(phi), sup = m => 2.1 * s * s + .5 * s / Math.sqrt(m * m - 1);
  if (M >= 1.3) return sup(M); if (M >= 1) { const t = (M - 1) / .3; return lerp(s, sup(1.3), t * t * (3 - 2 * t)); }
  const a = .8 * s * s; if (M < .8) return a; const t = (M - .8) / .2; return a + (s - a) * t * t * t;
}
function noseCD(o, M) {
  const L = o.L, R = o.r2, fn = L / (2 * R), phi = Math.atan(R / L), sh = o.p.shape;
  if (sh === 'cone') return coneCD(phi, M);
  if (sh === 'ogive') { if (M < .8) return 0; const c = coneCD(phi, M), t = clamp((M - .8) / .2, 0, 1); return c * t * t * t; }
  const T = NOSE_TAB[sh], c3 = M < T[0][0] ? T[0][1] * Math.pow(clamp((M - .8) / (T[0][0] - .8), 0, 1), 3) : tab(T, M); if (c3 <= 0) return 0;
  const a = cdStag(M), b = Math.log(a / c3) / Math.log(4); return a / Math.pow(fn + 1, b);
}
function prepAero(d) {
  const lay = layout(d), Rref = lay.Rmax, A = PI * Rref * Rref, g = { lay, Rref, A, dref: 2 * Rref, L: lay.L, body: [], fins: [], lugs: [], wet: 0, plan: 0, planX: 0, Rs: FINISHES[d.finish || 'normal'][1], cdMul: d.cdMul || 1, cdOvr: d.cdOvr };
  for (const o of lay.items) {
    const N = 60; let V = 0, S = 0, pl = 0, plx = 0, r0 = o.r1; const dx = o.L / N;
    for (let i = 1; i <= N; i++) { const r1 = o.p.t === 'nose' ? noseR(o.p.shape, i / N, o.r2, o.L) : lerp(o.r1, o.r2, i / N); V += PI * dx * (r0 * r0 + r0 * r1 + r1 * r1) / 3; S += PI * (r0 + r1) * Math.hypot(dx, r1 - r0); pl += (r0 + r1) * dx; plx += (r0 + r1) * dx * (o.x + (i - .5) * dx); r0 = r1; }
    const A0 = PI * o.r1 * o.r1, A1 = PI * o.r2 * o.r2, dA = A1 - A0; g.wet += S; g.plan += pl; g.planX += plx;
    if (Math.abs(dA) > 1e-9) g.body.push({ cna: 2 * dA / A, x: o.x + (o.L * A1 - V) / dA });
    for (const k of o.kids) {
      if (k.p.t === 'fins') { const f = k.p, G = finGeom(f), n = f.n, inter = n <= 4 ? 1 : n === 5 ? .948 : n === 6 ? .913 : n === 7 ? .854 : .81; g.fins.push({ f, G, x: k.x, r: o.r2, n, k: (n <= 2 ? n * .5 : n / 2) * inter * (1 + o.r2 / (f.span + o.r2)) }); }
      if (k.p.t === 'lug') g.lugs.push(k.p);
    }
  }
  g.planX /= g.plan || 1; const last = lay.items[lay.items.length - 1]; g.baseA = PI * last.r2 * last.r2; return g;
}
function finCNa(F, M, A) { // single fin, then cluster factor k
  const G = F.G, s = F.f.span, sub = m => { const b2 = 1 - m * m; return 2 * PI * s * s / A / (1 + Math.sqrt(1 + b2 * (s * s / (G.S * G.cosG)) ** 2)); };
  const sup = m => { const b = Math.sqrt(m * m - 1), k1 = 2 / b; /* flat-plate linear theory with Mach-cone tip loss */ const tipc = Math.max(0, 1 - 1 / (2 * b * Math.max(.4, G.AR))); return 2 * G.S / A * k1 / 2 * tipc * 1; };
  if (M <= .9) return sub(M) * F.k; if (M >= 1.5) return sup(M) * F.k;
  const a = sub(.9), b = sup(1.5), da = (a - sub(.89)) / .01 * .6, db = (sup(1.51) - b) / .01 * .6, t = (M - .9) / .6, t2 = t * t, t3 = t2 * t;
  return Math.max(0, (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * da + (-2 * t3 + 3 * t2) * b + (t3 - t2) * db) * F.k;
}
function finX(F, M) { // center of pressure moves from 25% to ~50% MAC through transonic
  const G = F.G, sup = m => { const b = Math.sqrt(m * m - 1), q = G.AR * b; return q > 1 ? clamp((q - .67) / (2 * q - 1), .25, .5) : .25; };
  let c; if (M <= .5) c = .25; else if (M >= 2) c = sup(M); else { const t = (M - .5) / 1.5; c = lerp(.25, sup(2), t * t * t * (t * (6 * t - 15) + 10)); } return F.x + G.xle + c * G.mac;
}
function aero(g, M, V, nu, alpha, thrusting) {
  let cna = 0, mx = 0; const parts = [], sa = Math.sin(Math.min(alpha, PI / 2)), sinc = alpha > 1e-4 ? sa / alpha : 1;
  for (const b of g.body) { const c = b.cna * sinc; cna += c; mx += c * b.x; parts.push(c, b.x); }
  for (const F of g.fins) { const c = finCNa(F, M, g.A) * (alpha > .35 ? .35 / alpha : 1), x = finX(F, M); cna += c; mx += c * x; parts.push(c, x); }
  const cb = 1.1 * g.plan / g.A * sa * sinc; cna += cb; mx += cb * g.planX; parts.push(cb, g.planX);
  // skin friction
  const Re = Math.max(1, V * g.L / nu); let cf = Re < 1e4 ? .0148 : 1 / (1.5 * Math.log(Re) - 5.6) ** 2; const comp = M < .9 ? 1 - .1 * M * M : M > 1.1 ? 1 / Math.pow(1 + .15 * M * M, .58) : lerp(1 - .081, 1 / Math.pow(1.1815, .58), (M - .9) / .2);
  cf *= comp; const rl = g.Rs / g.L; if (Re > 51 * Math.pow(rl, -1.039)) cf = Math.max(cf, .032 * Math.pow(rl, .2) * (M < .9 ? 1 - .1 * M * M : M > 1.1 ? 1 / (1 + .18 * M * M) : lerp(.919, 1 / 1.2178, (M - .9) / .2)));
  const fB = g.L / g.dref; let friB = cf * (1 + 1 / (2 * fB)) * g.wet / g.A, friF = 0, prF = 0, prB = 0, par = 0; const st = cdStag(M), bd = cdBase(M);
  for (const o of g.lay.items) {
    if (o.p.t === 'nose') prB += noseCD(o, M) * PI * o.r2 * o.r2 / g.A;
    else if (o.p.t === 'trans') { const dA = PI * (o.r2 * o.r2 - o.r1 * o.r1); if (dA > 0) prB += coneCD(Math.atan((o.r2 - o.r1) / o.L), M) * dA / g.A; else if (dA < 0) { const q = o.L / (2 * (o.r1 - o.r2)); prB += -dA / g.A * bd * (q <= 1 ? 1 : q >= 3 ? 0 : (3 - q) / 2); } }
  }
  for (const F of g.fins) {
    const f = F.f, t = f.thick, G = F.G; friF += cf * (1 + 2 * t / G.mac) * 2 * F.n * G.S / g.A;
    const front = F.n * t * f.span / g.A, c2 = f.shape === 'ellip' ? .6 : G.cosLE ** 2; let le = f.xs === 'square' ? st : M < .9 ? Math.pow(1 - M * M, -.417) - 1 : M < 1 ? 1 - 1.785 * (M - .9) : 1.214 - .502 / M ** 2 + .1095 / M ** 4;
    prF += front * (le * c2 + (f.xs === 'square' ? bd : f.xs === 'rounded' ? bd / 2 : 0));
  }
  for (const l of g.lugs) par += l.kind === 'button' ? (.3 + .2 * (l.n - 1)) * l.dia * .0085 * (st / .85) / g.A : (l.n || 1) * st * Math.max(1.3 - .3 * l.len / l.dia, 1) * PI * (l.dia / 2 + .0004) ** 2 / g.A * (1 - .75 * Math.min(1, l.len / l.dia / 20));
  const base = bd * g.baseA / g.A; let cd = friB + friF + prB + prF + par + base; const o = g.cdOvr != null; if (o) cd = g.cdOvr; cd *= g.cdMul;
  return { cna, cp: cna ? mx / cna : 0, cd, friB, friF, prB, prF, par, base, parts };
}
function axialMul(a) { const d = a * 180 / PI; if (d < 17) { const t = d / 17; return 1 + .3 * t * t * (3 - 2 * t); } const t = Math.min(1, (d - 17) / 73); return 1.3 * (1 - t * t * (3 - 2 * t)); }

// ---------- whole-vehicle state ----------
function assemble(d, motorRaw) {
  const mp = massProps(d), g = prepAero(d), mt = prepMotor(motorRaw), mount = findMount(d), n = mount ? (mount.c.n || 1) : 1; let mx = mp.lay.L;
  if (mount && mt) { for (const o of mp.lay.items) for (const k of o.kids) if (k.p === mount.c) mx = k.x + k.L + (mount.c.over || 0); mx -= mt.len / 2; }
  const at = frac => { let mm = mt ? n * (mt.tot - mt.prop * frac) : 0; if (mt && d.motorDryOvr != null) mm = d.motorDryOvr + n * mt.prop * (1 - frac); const M = mp.m + mm, cg = (mp.m * mp.cg + mm * mx) / M, Iy = mp.Iy + mp.m * (mp.cg - cg) ** 2 + mm * ((mt ? mt.len * mt.len / 12 : 0) + (mx - cg) ** 2); return { m: M, cg, Iy }; };
  const a0 = aero(g, .3, 100, 1.46e-5, 0), full = at(0), dry = at(1);
  return { d, mp, g, mt, n, at, motorX: mx, a0, full, dry, cal: (a0.cp - full.cg) / g.dref, calDry: (a0.cp - dry.cg) / g.dref };
}
function rng(s) { s = (s >>> 0) || 1; return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * PI * r());

function chutes(d) { const o = []; d.parts.forEach(p => (p.kids || []).forEach(c => { if (c.t === 'chute') o.push({ c, CdA: c.cd * PI / 4 * c.dia * c.dia, D: c.dia }); if (c.t === 'streamer') o.push({ c, CdA: (c.cd || .034 * (((c.gsm || 67) / 1000 + .025) / .105) * (c.slen + 1) / c.slen) * c.slen * c.width, D: c.width }); })); return o; }

// ---------- flight ----------
function simulate(V, env, opt) {
  opt = opt || {}; const { g, mt, d } = V, thrMul = opt.thr || 1, r = rng(opt.seed || env.seed || 7), S = [], ev = [], add = (n, t, h, v, id) => ev.push({ n, t, h, v, id });
  const Fmul = thrMul, el = env.elev || 0, dT = (env.temp != null ? env.temp + 273.15 : 288.15 - .0065 * el) - (288.15 - .0065 * el);
  const wd = (env.windDir || 0) * PI / 180, ang = (env.angle || 0) * PI / 180, hd = (env.head || 0) * PI / 180; // windDir: where it blows FROM, clockwise from north (+y)
  const W = env.wind || 0, sig = W * (env.turb != null ? env.turb : .1), sh = env.shear != null ? env.shear : 1 / 7; let g1 = 0, g2 = 0;
  const wind = z => { const u = W * (sh ? Math.pow(clamp(z, 1, 600) / 10, sh) : 1) + g1; return [-Math.sin(wd) * u + Math.cos(wd) * g2 * .6, -Math.cos(wd) * u - Math.sin(wd) * g2 * .6]; };
  // state: x y z vx vy vz nx ny nz wx wy wz
  const n0 = [Math.sin(ang) * Math.sin(hd), Math.sin(ang) * Math.cos(hd), Math.cos(ang)];
  let s = [0, 0, 0, 0, 0, 0, ...n0, 0, 0, 0], t = 0, phase = 'rail', roll = 0, rr = 0, maxV = 0, maxA = 0, maxM = 0, maxQ = 0, apo = 0, tApo = 0, lifted = false, burned = false, ejT = null, qS = 0, minCal = 9, vDep = 0, vRail = 0, railT = 0, calRail = null, maxAl = 0, twr = 0, apoed = false;
  const lat = (env.lat != null ? env.lat : 30) * PI / 180, g0 = 9.780327 * (1 + .0053024 * Math.sin(lat) ** 2), ch = chutes(d).map(c => ({ ...c, st: 0, t0: 0 })), rail = env.rail || 1.5, tb = mt ? mt.tb : 0, dt0 = opt.dt || .005; let next = 0, landed = false, open = false;
  let last = null, tEject = mt && d.delay !== 'P' && d.delay != null ? tb + (+d.delay) + (opt.dDelay || 0) : null; const maxT = opt.maxT || 1500;
  const cantF = g.fins.find(F => F.f.cant);
  for (let step = 0; step < 400000 && t < maxT; step++) {
    const Vx = s[3], Vy = s[4], Vz = s[5], at = atmos(el + s[2], dT), w = wind(s[2]); const ux = Vx - w[0], uy = Vy - w[1], uz = Vz, sp = Math.sqrt(ux * ux + uy * uy + uz * uz), M = sp / at.a;
    const [F0, fr] = mt ? thrustAt(mt, t) : [0, 1], st = V.at(fr), al = sp > .05 ? Math.acos(clamp((ux * s[6] + uy * s[7] + uz * s[8]) / sp, -1, 1)) : 0;
    const ae = aero(g, M, sp, at.nu, al, F0 > 0); const G = g0 * (1 - 2 * (el + s[2]) / 6.371e6), cal = (ae.cp - st.cg) / g.dref;
    let damp = 0; for (let i = 0; i < ae.parts.length; i += 2) damp += Math.abs(ae.parts[i]) * (ae.parts[i + 1] - st.cg) ** 2;
    const vel = Math.sqrt(Vx * Vx + Vy * Vy + Vz * Vz), wn = Math.sqrt(Math.abs(.5 * at.rho * sp * sp * g.A * ae.cna * (ae.cp - st.cg)) / st.Iy); let CdA = 0;
    for (const c of ch) if (c.st === 2) CdA += c.CdA * clamp((t - c.t0) / Math.max(.15, 6 * c.D / Math.max(4, c.v0)), .02, 1);
    let dt = open ? clamp(.25 * 2 * st.m / (at.rho * Math.max(CdA, 1e-4) * Math.max(1, sp)), .002, opt.fast ? .1 : .04) : clamp(.25 / Math.max(.1, wn), .001, dt0); if (phase === 'rail') dt = Math.min(dt, .002);
    if (mt && t < tb && t + dt > tb) dt = tb - t + 1e-6;
    // turbulence: first-order gust with ~4 s memory
    if (sig) { const k = Math.exp(-dt / 4), q = sig * Math.sqrt(1 - k * k); g1 = g1 * k + q * gauss(r); g2 = g2 * k + q * gauss(r); }
    const mfr = mt && F0 > 0 ? V.n * mt.prop * (F0 / mt.I) : 0, jet = mfr * (V.mp.lay.L - st.cg) ** 2;
    const der = (y, tt) => {
      const wx = y[3] - w[0], wy = y[4] - w[1], wz = y[5], v = Math.sqrt(wx * wx + wy * wy + wz * wz), q = .5 * at.rho * v * v; const out = [y[3], y[4], y[5], 0, 0, 0, 0, 0, 0, 0, 0, 0];
      if (open) { const k = .5 * at.rho * v * CdA / st.m; out[3] = -k * wx; out[4] = -k * wy; out[5] = -G - k * wz; return out; }
      const F = mt ? thrustAt(mt, tt)[0] * V.n * Fmul : 0, nx = y[6], ny = y[7], nz = y[8], par = wx * nx + wy * ny + wz * nz;
      const a = v > .05 ? Math.acos(clamp(par / v, -1, 1)) : 0, CA = ae.cd * axialMul(Math.min(a, PI - a)) * (par < 0 ? -1 : 1), ax = (F - q * g.A * CA) / st.m;
      if (phase === 'rail') { const acc = Math.max(ax - G * n0[2], s[2] <= 0 && !lifted ? 0 : -1e9); out[3] = acc * nx; out[4] = acc * ny; out[5] = acc * nz; return out; }
      let px = wx - par * nx, py = wy - par * ny, pz = wz - par * nz; const pm = Math.sqrt(px * px + py * py + pz * pz), sal = v > .05 ? pm / v : 0; let N = 0;
      if (pm > 1e-6) { N = q * g.A * ae.cna * (al > 1e-4 ? Math.min(a, 1.2) : sal); px /= pm; py /= pm; pz /= pm; }
      out[3] = ax * nx - N * px / st.m; out[4] = ax * ny - N * py / st.m; out[5] = ax * nz - N * pz / st.m - G;
      const arm = st.cg - ae.cp, k = -N * arm; // torque = arm*n x (-N p)
      const D = .5 * at.rho * v * g.A * damp + jet;
      out[9] = (k * (ny * pz - nz * py) - D * y[9]) / st.Iy; out[10] = (k * (nz * px - nx * pz) - D * y[10]) / st.Iy; out[11] = (k * (nx * py - ny * px) - D * y[11]) / st.Iy;
      out[6] = y[10] * nz - y[11] * ny; out[7] = y[11] * nx - y[9] * nz; out[8] = y[9] * ny - y[10] * nx; return out;
    };
    const k1 = der(s, t), k2 = der(s.map((v, i) => v + k1[i] * dt / 2), t + dt / 2), k3 = der(s.map((v, i) => v + k2[i] * dt / 2), t + dt / 2), k4 = der(s.map((v, i) => v + k3[i] * dt), t + dt);
    const acc = Math.hypot(k1[3], k1[4], k1[5]); if (!twr && mt && t >= 0) twr = 1;
    if (t >= next || landed) { S.push({ t, x: s[0], y: s[1], z: s[2], vx: Vx, vy: Vy, vz: Vz, v: vel, a: acc * (k1[5] < 0 && Vz > 0 && !open ? -1 : 1), M, q: .5 * at.rho * sp * sp, al: open ? 0 : al * 180 / PI, cal, cp: ae.cp, cg: st.cg, m: st.m, F: F0 * V.n * Fmul, D: open ? .5 * at.rho * sp * sp * CdA : .5 * at.rho * sp * sp * g.A * ae.cd, cd: ae.cd, n: [s[6], s[7], s[8]], roll, rr, open, wind: Math.hypot(...w), T: at.T, P: at.P, rho: at.rho }); next = t + (t < 3 ? .01 : open ? .1 : .02) * (opt.fast ? 10 : 1); }
    const os = s; s = s.map((v, i) => v + dt * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]) / 6); const nn = Math.hypot(s[6], s[7], s[8]); s[6] /= nn; s[7] /= nn; s[8] /= nn; t += dt;
    if (cantF && !open && phase !== 'rail') { const f = cantF, ym = f.r + f.G.ymac, rss = sp * Math.sin(f.f.cant * PI / 180) / ym, k = .5 * at.rho * sp * g.A * finCNa(f, Math.min(M, .85), g.A) * 2 * ym * ym / Math.max(1e-7, V.mp.Ix); rr += (rss - rr) * (1 - Math.exp(-k * dt)); } roll += rr * dt;
    if (!lifted && s[2] > .001) { lifted = true; add('Liftoff', t, s[2], vel); }
    if (!lifted) { if (mt ? t > tb : t > .5) break; if (s[2] < 0) s = os.slice(); continue; }
    const dist = Math.hypot(s[0], s[1], s[2]);
    if (phase === 'rail' && dist >= rail) { phase = 'free'; vRail = vel; railT = t; const w2 = Math.hypot(ux, uy, uz); calRail = (ae.cp - st.cg) / g.dref; const a0 = aero(g, M, sp, at.nu, 0); calRail = (a0.cp - st.cg) / g.dref; add('Rail exit', t, s[2], vel); }
    if (!open && phase !== 'rail') { if (Vz > 5) { minCal = Math.min(minCal, cal); if (t > railT + .3 && vel > 15) maxAl = Math.max(maxAl, al * 180 / PI); } }
    maxV = Math.max(maxV, vel); maxM = Math.max(maxM, M); if (!open) maxA = Math.max(maxA, acc); const qq = .5 * at.rho * sp * sp; if (qq > maxQ && !open) { maxQ = qq; qS = t; }
    if (!burned && mt && t >= tb) { burned = true; add('Burnout', t, s[2], vel); }
    if (s[2] > apo) { apo = s[2]; tApo = t; }
    if (!apoed && s[5] < 0 && lifted && phase !== 'rail') { apoed = true; add('Apogee', t, s[2], vel); }
    for (const c of ch) {
      const C = c.c; if (c.st === 0) { let go = false; if (C.trig === 'apogee') go = apoed && t >= tApo + (C.lag || 0); else if (C.trig === 'alt') go = apoed && s[2] <= C.alt; else { go = tEject != null && t >= tEject; }
        if (go && !(opt.failChute)) { c.st = 2; c.t0 = t; c.v0 = vel; if (!open) vDep = vel; open = true; add(C.name || (C.t === 'chute' ? 'Parachute out' : 'Streamer out'), t, s[2], vel, C.id); } }
    }
    if (!isFinite(s[2])) break; last = s;
    if (s[2] <= 0 && t > railT && (phase !== 'rail')) { landed = true; const v = Math.hypot(s[3], s[4], s[5]); add('Landing', t, 0, v); S.push({ ...S[S.length - 1], t, x: s[0], y: s[1], z: 0, vz: s[5], v, open }); break; }
  }
  const e = S[S.length - 1] || {}, land = ev.find(x => x.n === 'Landing'); let vLand = Math.abs(e.vz || 0);
  return { S, ev, ok: lifted, apogee: apo, tApo, maxV, maxM, maxA, maxQ, tQ: qS, vRail, calRail, minCal, maxAl, vDep, deployed: open, time: land ? land.t : e.t, landed, vLand, drift: Math.hypot(e.x || 0, e.y || 0), lx: e.x || 0, ly: e.y || 0, optDelay: mt ? tApo - tb : null };
}
// corrected NACA TN 4197 form (Bennett 2023)
function flutter(f, h, dT) { const a = atmos(h, dT), G = finGeom(f), AR = f.span * f.span / G.S, l = f.shape === 'ellip' ? .4 : f.tip / f.root, tc = f.thick / f.root; return a.a * Math.sqrt(MATERIALS[f.mat].G / (1.337 * AR ** 3 * a.P * (l + 1) / (tc ** 3 * (AR + 2)))); }

root.ASC = { MATERIALS, FINISHES, NOSES, noseR, layout, finGeom, massProps, prepAero, aero, assemble, simulate, atmos, prepMotor, thrustAt, findMount, childLen, flutter, chutes, rng, gauss, clamp };
if (typeof module !== 'undefined') module.exports = root.ASC;
})(typeof window !== 'undefined' ? window : globalThis);
