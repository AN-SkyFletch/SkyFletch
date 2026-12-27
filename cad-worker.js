// Turns STEP, IGES and BREP files into triangles, away from the page so it stays responsive.
// Uses occt-import-js (Open CASCADE), LGPL-2.1. See vendor/occt-license.txt.
importScripts('vendor/occt-import-js.js');
onmessage = async e => {
  try {
    const occt = await occtimportjs({ locateFile: f => new URL('vendor/' + f, self.location.href).href });
    postMessage({ stage: 'reading' });
    const r = occt.ReadFile(e.data.format, new Uint8Array(e.data.buffer), { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: .0005, angularDeflection: .15 });
    if (!r || !r.success) return postMessage({ error: 'read' });
    let n = 0; for (const m of r.meshes) n += m.index.array.length; const T = new Float64Array(n * 3); let q = 0;
    for (const m of r.meshes) { const p = m.attributes.position.array; for (const i of m.index.array) { T[q++] = p[i * 3]; T[q++] = p[i * 3 + 1]; T[q++] = p[i * 3 + 2]; } }
    postMessage({ tri: T, names: r.meshes.map(m => String(m.name || '').slice(0, 120)) }, [T.buffer]);
  } catch (x) { postMessage({ error: String(x && x.message || x) }); }
};
