// Sign-up, saved rockets and the public gallery. Data lives in the site owner's own Supabase project (see README.md).
(function () {
const $ = i => document.getElementById(i), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), A = ASC;
const C = window.SITE || {}, framed = !window.claude && window.top !== window.self, on = !framed && /^https:\/\/[\w.-]+$/.test((C.supabaseUrl || '').replace(/\/+$/, '')) && !!C.supabaseKey && !/^sb_secret_/.test(C.supabaseKey) && !window.claude;
const LIB = 'vendor/supabase.js', SRI = 'sha384-FwcSWLQVADltHPNUvAcFYVAWQOxfo21+ooyn1d4/w2k41CctUzs4Fn9o3nO11RE7';
let sb = null, user = null, name = '', mode = 'up', mine = null, sort = 'updated_at', page = 0, shared = [], wantNew = false, ready = null;
const COLS = 'id,name,design,altitude_m,motor,is_public,updated_at,user_id', PER = 24;

// Links in emails come back with a token after the #. Take it before the page switcher rewrites the address.
const back = /access_token=|error_description=/.test(location.hash) ? new URLSearchParams(location.hash.slice(1)) : null;
if (back) history.replaceState(null, '', location.pathname + '#account');

const start = () => ready || (ready = new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB; s.integrity = SRI; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = no; document.head.append(s); }).then(async () => {
  sb = supabase.createClient(C.supabaseUrl.replace(/\/+$/, ''), C.supabaseKey, { auth: { detectSessionInUrl: false, flowType: 'implicit' } });
  if (back && back.get('access_token')) { const r = await sb.auth.setSession({ access_token: back.get('access_token'), refresh_token: back.get('refresh_token') || '' }); if (!r.error && back.get('type') === 'recovery') wantNew = true; }
  const { data } = await sb.auth.getSession(); await setUser(data.session && data.session.user);
  sb.auth.onAuthStateChange((ev, s) => { const u = s && s.user; if ((u && u.id) !== (user && user.id)) setTimeout(() => setUser(u), 0); });
}).catch(e => { ready = null; throw e; }));

async function setUser(u) { const was = user; user = u || null; mine = null; name = ''; if (user) { const r = await sb.from('profiles').select('username').eq('id', user.id).maybeSingle(); name = r.data ? r.data.username : 'My account'; } badge(); if (!$('account').hidden && (user || was)) account(); }
function badge() { const b = $('acct'); b.textContent = user ? name : 'Sign up'; b.title = user ? 'My account' : 'Create an account'; $('login').hidden = !!user; }

const why = e => { const m = (e && e.message || '') + ' ' + (e && e.code || '');
  if (/invalid login|invalid_credentials/i.test(m)) return 'That email and password do not match.';
  if (/not confirmed/i.test(m)) return 'Open the link in your confirmation email first, then log in.';
  if (/already registered|user_already_exists/i.test(m)) return 'That email already has an account. Log in instead.';
  if (/database error saving/i.test(m)) return 'That username was just taken. Try another.';
  if (/not authorized/i.test(m)) return 'This site cannot send email to that address yet. Its owner needs to connect an email sender.';
  if (/rate limit|too many|429/i.test(m)) return 'Too many tries. Wait a few minutes, then try again.';
  if (/weak|should be at least|pwned/i.test(m)) return 'Choose a longer or less common password.';
  if (/same.password|different from the old/i.test(m)) return 'Choose a password you have not used here before.';
  if (/limit_reached/.test(m)) return 'You have 50 saved rockets, which is the most an account holds. Delete one to make room.';
  if (/fetch|network/i.test(m)) return 'No connection. Check your internet and try again.';
  return 'That did not work. Try again in a moment.'; };
const msg = (t, bad) => { const m = $('amsg'); if (m) { m.textContent = t; m.className = bad ? 'bad' : 'good'; } };

// ---------- account page ----------
const fld = (id, label, type, ac, extra = '') => `<label class="af" for="${id}">${label}<input id="${id}" type="${type}" autocomplete="${ac}" required ${extra}></label>`;
function account() {
  const el = $('acc'); if (user && wantNew) { el.innerHTML = `<div class="abox"><h1>Choose a new password</h1><form id="af">${fld('apw', 'New password', 'password', 'new-password', 'minlength="8"')}<button class="go cta">Save password</button><p id="amsg" role="status"></p></form></div>`; $('af').onsubmit = e => go(e, async () => { const r = await sb.auth.updateUser({ password: $('apw').value }); if (r.error) throw r.error; wantNew = false; account(); msg('Your new password is saved.'); }); return; }
  if (user) return dash(el);
  const up = mode === 'up', re = mode === 'reset';
  el.innerHTML = `<div class="asplit"><div class="abox"><h1>${up ? 'Create your account' : re ? 'Reset your password' : 'Welcome back'}</h1>
  <p class="dim">${up ? 'Keep your rockets in one place and open them on any computer.' : re ? 'Enter your email and we will send you a link to choose a new one.' : 'Log in to open your saved rockets.'}</p>
  ${on ? '' : '<p class="off"><b>Sign-up is not open yet.</b> It opens once this site is on its own web address with accounts switched on. Until then, your rockets save in this browser.</p>'}
  <form id="af"><fieldset ${on ? '' : 'disabled'}>${up ? fld('aun', 'Username', 'text', 'username', 'pattern="[A-Za-z0-9_]{3,20}" maxlength="20" title="3 to 20 letters, numbers or underscores"') + '<p class="hint">Shown on rockets you share. Do not use your full name.</p>' : ''}${fld('aem', 'Email', 'email', 'email')}${re ? '' : fld('apw', 'Password', 'password', up ? 'new-password' : 'current-password', up ? 'minlength="8"' : '')}${up ? '<p class="hint">At least 8 characters.</p><label class="row agree"><input type="checkbox" id="aok" required>I am 13 or older</label>' : ''}
  <button class="go cta">${up ? 'Create account' : re ? 'Send the link' : 'Log in'}</button></fieldset><p id="amsg" role="status"></p></form>
  <p>${up ? 'Already have an account? <button class="tl" data-m="in">Log in</button>' : re ? '<button class="tl" data-m="in">Back to log in</button>' : 'New here? <button class="tl" data-m="up">Create an account</button><br><button class="tl" data-m="reset">Forgot your password?</button>'}</p></div>
  <aside><img src="img-hero.jpg" alt="" ><div><h2>With an account you can</h2><ul><li>Save up to 50 rockets and open them anywhere</li><li>Share a rocket in the gallery, if you choose to</li><li>Open other people’s rockets and change your own copy</li></ul><h3>What is kept</h3><p>Your email, username and saved rockets. Only your username and the rockets you share are public. Your email is used to log in and reset your password. You can delete your account and everything in it at any time.</p></div></aside></div>`;
  el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; account(); });
  $('af').onsubmit = e => go(e, async () => {
    const email = $('aem').value.trim(), to = location.origin + location.pathname; let r;
    if (up) { const un = $('aun').value.trim(), t = await sb.from('profiles').select('id').ilike('username', un.replace(/_/g, '\\_')).limit(1); if (t.data && t.data.length) return msg('That username is taken. Try another.', 1);
      r = await sb.auth.signUp({ email, password: $('apw').value, options: { data: { username: un }, emailRedirectTo: to } }); if (r.error) throw r.error; if (!r.data.session) { $('af').querySelector('fieldset').disabled = true; msg('Almost done. Open the link we sent to ' + email + ' to finish.'); } }
    else if (re) { r = await sb.auth.resetPasswordForEmail(email, { redirectTo: to }); if (r.error) throw r.error; msg('If that email has an account, a link is on its way.'); }
    else { r = await sb.auth.signInWithPassword({ email, password: $('apw').value }); if (r.error) throw r.error; } });
  if (back && back.get('error_description')) msg('That link has expired or was already used. Ask for a new one.', 1);
}
async function go(e, f) { e.preventDefault(); const b = e.target.querySelector('.go'); b.disabled = true; msg('One moment…'); try { await start(); await f(); if ($('amsg') && $('amsg').textContent === 'One moment…') msg(''); } catch (x) { msg(why(x), 1); } if (b.isConnected) b.disabled = false; }

// ---------- pictures of designs ----------
function pic(d) { try { const L = A.layout(d), c = d.color || ['#e8472b', '#f4f1ea', '#1c2b39']; let R = 0, s = '', maxS = 0; for (const o of L.items) R = Math.max(R, o.r1, o.r2);
  for (const o of L.items) for (const k of o.p.kids || []) if (k.t === 'fins') { maxS = Math.max(maxS, k.span); const x = k.ref === 'front' ? o.x + k.off : o.x + o.L - k.off - k.root, t = k.shape === 'ellip'; for (const y of [1, -1]) s += t ? `<path d="M${x} ${y * o.r1}a${k.root / 2} ${k.span} 0 0 ${y > 0 ? 0 : 1} ${k.root} 0z" fill="${c[2]}"/>` : `<path d="M${x} ${y * o.r1}L${x + k.sweep} ${y * (o.r1 + k.span)}h${k.tip}L${x + k.root} ${y * o.r1}z" fill="${c[2]}"/>`; }
  for (const o of L.items) { const n = o.p.t === 'nose', x = o.x, y = x + o.L; s += n ? `<path d="M${x} 0Q${x + o.L * .45} ${-o.r2} ${y} ${-o.r2}V${o.r2}Q${x + o.L * .45} ${o.r2} ${x} 0z" fill="${c[0]}"/>` : `<path d="M${x} ${-o.r1}L${y} ${-o.r2}V${o.r2}L${x} ${o.r1}z" fill="${c[1]}"/>`; }
  const T = L.L, h = Math.max(2.3 * (R + maxS), T * .3); return `<svg viewBox="${-T * .06} ${-h / 2} ${T * 1.12} ${h}" stroke="#17212b" stroke-width="${T * .002}" stroke-linejoin="round" aria-hidden="true">${s}</svg>`; } catch (e) { return ''; } }
const okay = r => { const d = JSON.parse(JSON.stringify(r.design)); return APP.valid(d) ? d : null; };
const facts = r => [r.altitude_m ? APP.alt(r.altitude_m) : '', r.motor || ''].filter(Boolean).map(esc).join(', ');
function open(r) { const d = okay(r); if (!d) return alert('This rocket could not be opened.'); d.name = r.name; try { A.layout(d); } catch (e) { return alert('This rocket could not be opened.'); } APP.load(d); APP.show('build'); }

// ---------- my rockets ----------
async function getMine() { const r = await sb.from('designs').select(COLS).eq('user_id', user.id).order('updated_at', { ascending: false }).limit(60); if (r.error) throw r.error; return mine = r.data; }
async function dash(el) {
  el.innerHTML = `<div class="hd"><div><h1>My rockets</h1><p class="dim">Signed in as ${esc(name)}</p></div><button id="aout">Log out</button></div><div class="row" style="margin:16px 0"><button class="go" id="asave">Save ${esc(APP.D.name)}</button><button id="agal">See the gallery</button></div><p id="amsg" role="status"></p><div class="gal" id="amine"><p class="dim">Loading your rockets…</p></div><details style="margin-top:44px"><summary>Delete my account</summary><p style="margin:8px 0">This removes your account, your saved rockets and anything you shared. It cannot be undone.</p><button id="adel">Delete everything</button></details>`;
  $('aout').onclick = async () => { await sb.auth.signOut(); mode = 'in'; await setUser(null); }; $('agal').onclick = () => APP.show('gallery');
  $('asave').onclick = async e => { const b = e.currentTarget; b.disabled = true; try { await cloud(); await list(); msg('Saved ' + APP.D.name + '.'); } catch (x) { msg(why(x), 1); } b.disabled = false; };
  let sure = false; $('adel').onclick = async e => { if (!sure) { sure = true; e.target.textContent = 'Yes, delete everything for good'; e.target.classList.add('go'); return; } const r = await sb.rpc('delete_my_account'); if (r.error) return msg(why(r.error), 1); await sb.auth.signOut({ scope: 'local' }); mode = 'up'; await setUser(null); msg('Your account and rockets are deleted.'); };
  try { await list(); } catch (x) { const q = $('amine'); if (q) q.innerHTML = '<p>Your rockets did not load. Check your connection and open this page again.</p>'; }
}
async function list() { await getMine(); const el = $('amine'); if (!el) return; el.innerHTML = mine.length ? mine.map((r, i) => `<article><button class="pc" data-o="${i}" aria-label="Open ${esc(r.name)}">${pic(okay(r))}</button><div><b>${esc(r.name)}</b><p class="dim">${facts(r) || '&nbsp;'}</p><label class="row"><input type="checkbox" data-p="${i}" ${r.is_public ? 'checked' : ''}>Show in the gallery</label><div class="row"><button data-o="${i}">Open</button><button data-d="${i}">Delete</button></div></div></article>`).join('') : '<p>No saved rockets yet. Save the one you are working on, or start a new one in Build.</p>';
  el.onclick = async e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.o) open(mine[b.dataset.o]); if (b.dataset.d) { if (!b.classList.contains('go')) { b.classList.add('go'); b.textContent = 'Really delete?'; return; } const r = await sb.from('designs').delete().eq('id', mine[b.dataset.d].id); if (r.error) return msg(why(r.error), 1); msg('Deleted.'); list().catch(() => { }); } };
  el.onchange = async e => { const i = e.target.dataset.p; if (i == null) return; const v = e.target.checked, r = await sb.from('designs').update({ is_public: v }).eq('id', mine[i].id); if (r.error) { e.target.checked = !v; return msg(why(r.error), 1); } mine[i].is_public = v; msg(v ? mine[i].name + ' is in the gallery. Anyone can open a copy.' : mine[i].name + ' is private again.'); }; }
async function cloud(pub) { const D = APP.D, s = APP.sim(), m = APP.motor(), row = { name: D.name.slice(0, 60), design: JSON.parse(JSON.stringify(D)), altitude_m: s && s.ok && isFinite(s.apogee) ? Math.max(0, s.apogee) : null, motor: m ? m.id.slice(0, 59) : null }; if (pub) row.is_public = true; await getMine(); const old = mine.find(x => x.name === row.name), r = old ? await sb.from('designs').update(row).eq('id', old.id) : await sb.from('designs').insert(row); if (r.error) throw r.error; }

// ---------- gallery ----------
async function gallery(more) {
  const g = $('gal'), n = $('galn'); if (!on) { g.innerHTML = ''; n.innerHTML = '<b>The gallery is not open yet.</b> It opens once this site is on its own web address with accounts switched on. Then rockets people share will show up here.'; $('galm').hidden = true; return; }
  if (!more) { page = 0; shared = []; g.innerHTML = ''; } n.textContent = 'Loading rockets…';
  try { await start(); let q = sb.from('designs').select(COLS + ',profiles(username)').eq('is_public', true).eq('hidden', false); const t = $('galq').value.trim(); if (t) q = q.ilike('name', '%' + t.replace(/[%_\\]/g, '\\$&') + '%'); const r = await q.order(sort, { ascending: false, nullsFirst: false }).order('id').range(page * PER, page * PER + PER - 1); if (r.error) throw r.error; page++; const k = shared.length, add = r.data.filter(x => okay(x)); shared.push(...add);
    g.insertAdjacentHTML('beforeend', add.map((r, i) => `<article><button class="pc" data-o="${k + i}" aria-label="Open ${esc(r.name)}">${pic(okay(r))}</button><div><b>${esc(r.name)}</b><p class="dim">${facts(r) || '&nbsp;'}</p><p>by ${esc(r.profiles ? r.profiles.username : 'someone')}</p><div class="row"><button data-o="${k + i}">Open a copy</button>${user && r.user_id === user.id ? '' : `<button class="tl" data-rp="${k + i}">Report</button>`}</div></div></article>`).join(''));
    n.textContent = shared.length ? '' : t ? 'No shared rockets match that name.' : 'No rockets here yet. Share yours and be the first.'; $('galm').hidden = r.data.length < PER; } catch (x) { n.textContent = 'The gallery did not load. ' + why(x); }
}
$('gal').onclick = async e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.o) open(shared[b.dataset.o]); if (b.dataset.rp) { if (!user) { mode = 'in'; APP.show('account'); return msg('Log in to report a rocket.', 1); } const r = await sb.from('reports').insert({ design_id: shared[b.dataset.rp].id }); b.disabled = true; b.textContent = r.error && r.error.code !== '23505' ? 'Not sent' : 'Reported'; } };
let qt; $('galq').oninput = () => { clearTimeout(qt); qt = setTimeout(() => gallery(), 350); }; $('gals').onchange = e => { sort = e.target.value; gallery(); }; $('galm').onclick = () => gallery(true);
$('galshare').onclick = async e => { if (!user) { mode = 'up'; return APP.show('account'); } const b = e.currentTarget; b.disabled = true; try { await cloud(true); await gallery(); $('galn').textContent = APP.D.name + ' is now in the gallery.'; } catch (x) { $('galn').textContent = why(x); } b.disabled = false; };

// ---------- the Designs window ----------
$('dacct').onclick = async e => { const b = e.target.closest('button'); if (!b) return; if (!user) { $('dfile').close(); mode = 'up'; return APP.show('account'); } b.disabled = true; try { await cloud(); $('fmsg').textContent = 'Saved ' + APP.D.name + ' to your account.'; } catch (x) { $('fmsg').textContent = why(x); } b.disabled = false; };
$('acct').onclick = () => { if (!user) mode = 'up'; APP.show('account'); };
$('login').onclick = () => { mode = 'in'; APP.show('account'); };
window.ACCT = { show(t) { if (t === 'account') { account(); if (on) start().catch(() => msg('Accounts did not load. Check your connection and reload.', 1)); } if (t === 'gallery') gallery(); }, dlg() { $('dacct').innerHTML = user ? '<button class="go">Save to my account</button>' : '<button>Sign up to save it to an account</button>'; } };
if (!$('account').hidden) ACCT.show('account'); if (!$('gallery').hidden) ACCT.show('gallery');
if (on) { let had = !!back; try { had = had || Object.keys(localStorage).some(k => /^sb-.*-auth-token/.test(k)); } catch (e) { } if (had) start().catch(() => { }); }
})();
