// Sample designs. Lengths in metres, masses in kg.
(function (root) {
let n = 0; const id = () => 'c' + (++n);
const mk = o => { const f = a => a.forEach(p => { p.id = id(); if (p.kids) f(p.kids); }); f(o.parts); return o; };
const env = o => Object.assign({ rail: 1, angle: 2, head: 0, wind: 2.5, windDir: 270, turb: .1, temp: 20, elev: 20, lat: 30 }, o);
root.PRESETS = {
  sport: () => mk({ name: 'Sparrow trainer', finish: 'normal', color: ['#f2b61f', '#2f6ea5', '#f2b61f'], motor: 'Estes/C6', delay: 5, launch: env({}), goal: {}, parts: [
    { t: 'nose', shape: 'ogive', len: .1, dia: .0249, wall: .0015, mat: 'polystyrene', shoulder: .02, kids: [] },
    { t: 'tube', len: .33, dia: .0249, wall: .00035, mat: 'cardboard', kids: [
      { t: 'fins', shape: 'trap', n: 3, root: .05, tip: .03, span: .045, sweep: .03, thick: .0024, xs: 'rounded', mat: 'balsa', cant: 0, ref: 'aft', off: 0 },
      { t: 'mount', len: .07, dia: .018, wall: .0004, mat: 'cardboard', n: 1, rings: 2, ringT: .005, ringMat: 'cardboard', over: .006, ref: 'aft', off: 0 },
      { t: 'chute', dia: .3, cd: .8, gsm: 40, lines: 6, pack: .06, trig: 'eject', ref: 'front', off: .04 },
      { t: 'mass', name: 'Shock cord', mass: .003, len: .03, dia: .015, ref: 'front', off: .11 },
      { t: 'lug', kind: 'lug', n: 1, len: .05, dia: .0044, ref: 'aft', off: .1 }] }] }),
  mid: () => mk({ name: 'Kestrel 54', finish: 'smooth', color: ['#e8472b', '#f4f1ea', '#e8472b'], motor: 'AeroTech/G80T', delay: 10, launch: env({ rail: 1.8, wind: 3 }), goal: {}, parts: [
    { t: 'nose', shape: 'ogive', len: .22, dia: .0574, wall: .002, mat: 'polystyrene', shoulder: .05, kids: [] },
    { t: 'tube', len: .45, dia: .0574, wall: .0012, mat: 'phenolic', kids: [
      { t: 'mass', name: 'Altimeter and battery', mass: .06, len: .08, dia: .035, ref: 'front', off: .08 },
      { t: 'chute', dia: .7, cd: .8, gsm: 45, lines: 8, pack: .12, lag: 0, trig: 'apogee', ref: 'front', off: .2 },
      { t: 'mass', name: 'Shock cord', mass: .04, len: .06, dia: .03, ref: 'front', off: .34 }] },
    { t: 'tube', len: .4, dia: .0574, wall: .0012, mat: 'phenolic', kids: [
      { t: 'fins', shape: 'trap', n: 3, root: .13, tip: .06, span: .075, sweep: .07, thick: .0048, xs: 'rounded', mat: 'plywood', cant: 0, ref: 'aft', off: .005 },
      { t: 'mount', len: .2, dia: .029, wall: .0008, mat: 'phenolic', n: 1, rings: 3, ringT: .005, ringMat: 'plywood', over: .008, ref: 'aft', off: 0 },
      { t: 'lug', kind: 'button', n: 2, len: .01, dia: .01, ref: 'aft', off: .08 }] }] }),
  high: () => mk({ name: 'Osprey dual deploy', finish: 'smooth', color: ['#f4f4f0', '#c9302c', '#23323f'], motor: 'AeroTech/J350W', delay: 'P', launch: env({ rail: 2.4, wind: 4, elev: 100 }), goal: {}, parts: [
    { t: 'nose', shape: 'ogive', len: .4, dia: .1016, wall: .003, mat: 'fiberglass', shoulder: .1, kids: [] },
    { t: 'tube', len: .6, dia: .1016, wall: .0021, mat: 'bluetube', kids: [
      { t: 'chute', name: 'Main chute out', dia: 1.8, cd: 1.5, gsm: 45, lines: 12, pack: .22, trig: 'alt', alt: 200, ref: 'front', off: .14 },
      { t: 'mass', name: 'Main harness', mass: .25, len: .1, dia: .07, ref: 'front', off: .38 }] },
    { t: 'tube', len: .25, dia: .1016, wall: .0021, mat: 'bluetube', kids: [{ t: 'mass', name: 'Avionics bay', mass: .6, len: .2, dia: .09, ref: 'front', off: .02 }] },
    { t: 'tube', len: .8, dia: .1016, wall: .0021, mat: 'bluetube', kids: [
      { t: 'chute', name: 'Drogue out', dia: .45, cd: 1.2, gsm: 45, lines: 8, pack: .1, trig: 'apogee', lag: 0, ref: 'front', off: .1 },
      { t: 'mass', name: 'Drogue harness', mass: .25, len: .1, dia: .07, ref: 'front', off: .22 },
      { t: 'fins', shape: 'trap', n: 3, root: .24, tip: .1, span: .12, sweep: .12, thick: .0048, xs: 'rounded', mat: 'fiberglass', cant: 0, ref: 'aft', off: .02 },
      { t: 'mount', len: .4, dia: .038, wall: .0015, mat: 'phenolic', n: 1, rings: 3, ringT: .012, ringMat: 'plywood', over: .01, ref: 'aft', off: 0 },
      { t: 'lug', kind: 'button', n: 2, len: .01, dia: .012, ref: 'aft', off: .15 }] }] }),
  mach: () => mk({ name: 'Needle Mach', finish: 'polished', color: ['#1c1f24', '#1c1f24', '#e8472b'], motor: 'Cesaroni/2372K1440-17A', delay: 'P', launch: env({ rail: 3, wind: 3, elev: 700, angle: 3 }), goal: {}, parts: [
    { t: 'nose', shape: 'haack', len: .32, dia: .0572, wall: .002, mat: 'fiberglass', shoulder: .08, kids: [{ t: 'mass', name: 'GPS tracker', mass: .15, len: .1, dia: .03, ref: 'aft', off: .02 }] },
    { t: 'tube', len: .55, dia: .0572, wall: .0015, mat: 'fiberglass', kids: [
      { t: 'chute', name: 'Main chute out', dia: 1.2, cd: 1.5, gsm: 40, lines: 10, pack: .2, trig: 'alt', alt: 250, ref: 'front', off: .1 },
      { t: 'chute', name: 'Drogue out', dia: .3, cd: 1.2, gsm: 40, lines: 8, pack: .06, trig: 'apogee', lag: 1, ref: 'front', off: .32 },
      { t: 'mass', name: 'Avionics bay', mass: .35, len: .12, dia: .05, ref: 'aft', off: .03 }] },
    { t: 'tube', len: .75, dia: .0572, wall: .0015, mat: 'fiberglass', kids: [
      { t: 'fins', shape: 'trap', n: 3, root: .16, tip: .06, span: .065, sweep: .1, thick: .0045, xs: 'airfoil', mat: 'carbon', cant: 0, ref: 'aft', off: .01 },
      { t: 'mount', len: .6, dia: .054, wall: .0001, mat: 'fiberglass', n: 1, rings: 0, over: .01, ref: 'aft', off: 0 },
      { t: 'lug', kind: 'button', n: 2, len: .01, dia: .01, ref: 'aft', off: .2 }] }] })
};
if (typeof module !== 'undefined') module.exports = root.PRESETS;
})(typeof window !== 'undefined' ? window : globalThis);
