// Secteur de Luilu — génération du site statique à partir des gabarits (src/) et du contenu géré dans l'admin (content/).
// Lancé par Netlify à chaque publication : `npm run build` → dossier dist/.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src'), CONTENT = path.join(ROOT, 'content'), STATIC = path.join(ROOT, 'static'), OUT = path.join(ROOT, 'dist');
let sharp = null;
try { sharp = require('sharp'); } catch (e) { console.warn('sharp absent : les photos envoyées seront publiées sans optimisation.'); }

// ---------- utilitaires ----------
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
// texte inséré directement dans un gabarit : on neutralise aussi les accolades des {{trous}}
const tx = s => esc(s).replace(/\{/g, '&#123;').replace(/\}/g, '&#125;');
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const isoOk = d => /^\d{4}-\d{2}-\d{2}/.test(d || '');
const fmt = d => isoOk(d) ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4) : '';
const longDate = d => { if (!isoOk(d)) return ''; const x = new Date(d.slice(0, 10) + 'T12:00:00Z'); return JOURS[x.getUTCDay()] + ' ' + x.getUTCDate() + ' ' + MOIS[x.getUTCMonth()] + ' ' + x.getUTCFullYear(); };
const byDateDesc = k => (a, b) => (b[k] || '').localeCompare(a[k] || '') || a._file.localeCompare(b._file);
function readDir(dir) {
  const d = path.join(CONTENT, dir);
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter(f => f.endsWith('.json')).map(f => {
    try { return Object.assign(JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')), { _file: f.replace(/\.json$/, '') }); }
    catch (e) { console.warn('Fichier ignoré (JSON invalide) : ' + dir + '/' + f); return null; }
  }).filter(o => o && o.publie !== false);
}
function copyDir(a, b) {
  fs.mkdirSync(b, { recursive: true });
  for (const f of fs.readdirSync(a)) {
    const s = path.join(a, f), t = path.join(b, f);
    if (fs.statSync(s).isDirectory()) copyDir(s, t); else fs.copyFileSync(s, t);
  }
}
const safeUrl = u => /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(String(u || '').trim()) ? String(u).trim() : '';

// ---------- images ----------
const IMG_EXT = /\.(jpe?g|png|webp|gif|avif|tiff?)$/i;
const done = new Map();
async function img(p) {
  if (!p) return '';
  p = String(p).trim();
  if (/^https?:\/\//i.test(p)) return p;
  const rel = p.replace(/^\/+/, '');
  if (!rel.startsWith('uploads/') || !IMG_EXT.test(rel)) return rel;
  if (done.has(rel)) return done.get(rel);
  const src = path.join(STATIC, rel);
  let out = rel;
  if (sharp && fs.existsSync(src)) {
    out = rel.replace(IMG_EXT, '') + '.webp';
    try {
      await sharp(src).rotate().resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toFile(path.join(OUT, out));
    } catch (e) { console.warn('Optimisation impossible pour ' + rel + ' : ' + e.message); out = rel; }
  }
  done.set(rel, out);
  return out;
}
function youtubeId(u) {
  const m = String(u || '').match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live|v)\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : '';
}
async function ytThumb(id) {
  const remote = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg';
  const rel = 'uploads/youtube-' + id + '.webp';
  try {
    const r = await fetch(remote);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    if (sharp) await sharp(buf).resize({ width: 1280, withoutEnlargement: true }).webp({ quality: 78 }).toFile(path.join(OUT, rel));
    else { fs.writeFileSync(path.join(OUT, rel.replace('.webp', '.jpg')), buf); return rel.replace('.webp', '.jpg'); }
    return rel;
  } catch (e) { return remote; }
}

// ---------- markdown très simple et sûr (pas de HTML brut) ----------
function inline(s) {
  return tx(s)
    .replace(/\*\*(.+?)\*\*/g, '<span style="font-weight: 500">$1</span>')
    .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => {
      const url = safeUrl(u.replace(/&amp;/g, '&'));
      return url ? '<a class="lnk" href="' + esc(url) + '"' + (/^https?:/i.test(url) ? ' target="_blank" rel="noopener"' : '') + '>' + t + '</a>' : t;
    });
}
function markdown(md) {
  return String(md || '').replace(/\r/g, '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map(b => {
    if (/^>\s?/.test(b)) return '<blockquote class="serif" style="margin: 16px 0; padding: 0 0 0 24px; box-shadow: inset 2px 0 0 #0000FD; font-size: 26px; line-height: 1.4; color: #1F1B16">' + inline(b.replace(/^>\s?/gm, '')).replace(/\n/g, '<br>') + '</blockquote>';
    if (/^###\s/.test(b)) return '<h3 style="margin: 8px 0 0; font-size: 20px; font-weight: 500; line-height: 1.35">' + inline(b.replace(/^###\s+/, '')) + '</h3>';
    if (/^##?\s/.test(b)) return '<h2 class="serif" style="margin: 16px 0 0; font-weight: 400; font-size: 28px; line-height: 1.2">' + inline(b.replace(/^##?\s+/, '')) + '</h2>';
    if (b.split('\n').every(l => /^\s*[-*]\s+/.test(l))) return '<ul style="margin: 0; padding-left: 22px; display: flex; flex-direction: column; gap: 8px">' + b.split('\n').map(l => '<li>' + inline(l.replace(/^\s*[-*]\s+/, '')) + '</li>').join('') + '</ul>';
    return '<p style="margin: 0">' + inline(b).replace(/\n/g, '<br>') + '</p>';
  }).join('\n');
}

// ---------- gabarits ----------
function parts(file) {
  const s = fs.readFileSync(path.join(SRC, file), 'utf8');
  const js = s.split('data-dc-script')[1].split('>').slice(1).join('>').split('</script>')[0];
  let body = s.split('<x-dc>')[1].split('</x-dc>')[0];
  const helmet = body.split('<helmet>')[1].split('</helmet>')[0];
  body = body.split('</helmet>')[1];
  return { js, body, helmet };
}
function fix(str) {
  return str
    .replace(/\/_blob\/([0-9a-f]{32})/g, 'assets/$1.webp')
    .replace("return '/_blob/' + id;", "return 'assets/' + id + '.webp';")
    .replace(/Main\.dc\.html/g, 'index.html');
}
function patch(s, pairs) {
  for (const [a, b] of pairs) {
    if (typeof a === 'string') { if (!s.includes(a)) throw new Error('Motif introuvable dans le gabarit : ' + a.slice(0, 80)); s = s.split(a).join(b); }
    else { if (!a.test(s)) throw new Error('Motif introuvable dans le gabarit : ' + a); s = s.replace(a, b); }
  }
  return s;
}

// ---------- moteur de rendu (identique dans le navigateur et au build) ----------
const EXPAND = `
function __get(sc, p) { return p.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, sc); }
function __esc(v) { return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/\{/g, '&#123;').replace(/\}/g, '&#125;'); }
function __expand(tpl, scope, EV) {
  var out = '', i = 0, re = /<sc-(for|if)\\s([^>]*)>/g;
  while (true) {
    re.lastIndex = i; var m = re.exec(tpl); if (!m) { out += tpl.slice(i); break; }
    out += tpl.slice(i, m.index);
    var tag = 'sc-' + m[1], d = 1, j = m.index + m[0].length, ro = new RegExp('<' + tag + '\\\\s|</' + tag + '>', 'g');
    while (d) { ro.lastIndex = j; var n = ro.exec(tpl); if (n[0].charAt(1) === '/') d--; else d++; j = n.index + n[0].length; }
    var inner = tpl.slice(m.index + m[0].length, j - ('</' + tag + '>').length);
    var at = {}; m[2].replace(/([\\w-]+)="([^"]*)"/g, function (_, k, v) { at[k] = v; });
    var v = __get(scope, (at.value || at.list).replace(/[{}\\s]/g, ''));
    if (m[1] === 'if') { if (v) out += __expand(inner, scope, EV); }
    else (v || []).forEach(function (it) { var sc = Object.create(scope); sc[at.as] = it; out += __expand(inner, sc, EV); });
    i = j;
  }
  out = out.replace(/on(Click|Change|Submit|MouseEnter|MouseLeave)="{{\\s*([\\w.]+)\\s*}}"/g, function (_, e, k) {
    var f = __get(scope, k); if (typeof f !== 'function') return '';
    EV.push(f); return 'data-ev-' + e.toLowerCase() + '="' + (EV.length - 1) + '"';
  });
  return out.replace(/{{\\s*([\\w.]+)\\s*}}/g, function (_, k) { var v = __get(scope, k); return v == null || typeof v === 'function' ? '' : __esc(v); });
}`;

const RUNTIME = `/* Secteur de Luilu — runtime du site (rendu + événements). morphdom © Patrick Steele-Idem, licence MIT */
(function () {
// lien d'invitation ou de réinitialisation du mot de passe de l'admin : on l'ouvre dans /admin/
if (/(invite|recovery|confirmation|email_change)_token=/.test(location.hash)) { location.replace('/admin/' + location.hash); return; }
var pend = false, EV = [], comp, TPL, root;
window.DCLogic = function (props) { this.props = props || {}; this.state = {}; };
window.DCLogic.prototype.setState = function (o) { Object.assign(this.state, o); schedule(); };
${EXPAND}
window.sendForm = function (name, data) {
  var body = new URLSearchParams(Object.assign({ 'form-name': name }, data)).toString();
  return fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body }).catch(function () {});
};
function render() {
  pend = false; EV = [];
  var html = '<div id="root">' + __expand(TPL, comp.renderVals(), EV) + '</div>';
  morphdom(root, html, { onBeforeElUpdated: function (from, to) {
    if (from.tagName === 'TEXTAREA' && from === document.activeElement) to.value = from.value;
    return true;
  } });
}
function schedule() { if (!pend) { pend = true; (window.requestAnimationFrame || setTimeout)(render); } }
function handler(type, attr) {
  document.addEventListener(type, function (e) {
    var el = e.target;
    while (el && el !== document) {
      var k = el.getAttribute && el.getAttribute('data-ev-' + attr);
      if (k != null) { var f = EV[+k]; if (f) f(e); return; }
      if (type === 'mouseenter' || type === 'mouseleave') return;
      el = el.parentNode;
    }
  }, true);
}
window.mountDC = function (Component, tpl) {
  if (!document.getElementById('root')) return;
  TPL = tpl; root = document.getElementById('root'); comp = new Component({});
  handler('click', 'click'); handler('input', 'change'); handler('change', 'change'); handler('submit', 'submit');
  handler('mouseenter', 'mouseenter'); handler('mouseleave', 'mouseleave');
  render();
  if (comp.componentDidMount) setTimeout(function () { comp.componentDidMount(); }, 0);
};
})();
`;

function prerender(js, body) {
  const f = new Function('DCLogic', 'document', 'window', 'navigator', EXPAND + '\n' + js + '\n; return { C: Component, x: __expand };');
  class DCLogic { constructor(p) { this.props = p || {}; this.state = {}; } setState(o) { Object.assign(this.state, o); } }
  const { C, x } = f(DCLogic, { getElementById: () => null }, {}, {});
  return x(body, new C({}).renderVals(), []).replace(/ data-ev-\w+="\d+"/g, '');
}

const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https://i.ytimg.com; connect-src 'self'; form-action 'self'; base-uri 'self'; object-src 'none'; upgrade-insecure-requests";
const NOSCRIPT = '<noscript><style>.rv .st,.w,.lt,.meta{opacity:1 !important;transform:none !important;animation:none !important}.draw{transform:none !important}</style></noscript>';
const FONTS = '<link rel="preload" href="assets/fonts/inter-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>\n<link rel="preload" href="assets/fonts/inter-tight-latin-600-normal.woff2" as="font" type="font/woff2" crossorigin>\n<link rel="stylesheet" href="assets/fonts/fonts.css">\n';
const FORMS = `<!-- Formulaires déclarés pour Netlify Forms (détectés au déploiement) -->
<form name="contact" data-netlify="true" netlify-honeypot="bot-field" hidden><input name="bot-field"><input name="nom"><input name="email"><textarea name="message"></textarea></form>
<form name="newsletter" data-netlify="true" netlify-honeypot="bot-field" hidden><input name="bot-field"><input name="email"></form>
<form name="commande" data-netlify="true" netlify-honeypot="bot-field" hidden><input name="bot-field"><input name="reference"><input name="nom"><input name="telephone"><input name="reception"><input name="adresse"><input name="operateur"><input name="numero_mobile_money"><textarea name="articles"></textarea><input name="total"></form>`;

function page(p, out, meta, withForms) {
  const js = p.js, body = p.body;
  const helmet = FONTS + fix(p.helmet).replace(/<link[^>]*fonts\.(googleapis|gstatic)\.com[^>]*>\s*/g, '');
  const pre = prerender(js, body);
  const app = js + '\nmountDC(Component, ' + JSON.stringify(body).replace(/</g, '\\u003c') + ');\n';
  const base = 'app-' + out.replace('.html', '');
  const appName = base + '.' + crypto.createHash('sha256').update(app).digest('hex').slice(0, 10) + '.js';
  fs.writeFileSync(path.join(OUT, 'assets', appName), app);
  const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<title>${esc(meta.title)}</title>
<meta name="description" content="${esc(meta.desc)}">
<meta name="theme-color" content="#141210">
<link rel="icon" type="image/webp" href="assets/d8fe3bad72e2dea5241bcea2ebae5e46.webp">
<meta property="og:type" content="${meta.type || 'website'}">
<meta property="og:locale" content="fr_CD">
<meta property="og:title" content="${esc(meta.title)}">
<meta property="og:description" content="${esc(meta.desc)}">
<meta property="og:image" content="${esc(meta.image)}">
${helmet.trim()}
${NOSCRIPT}
</head>
<body>
<div id="root">${pre}</div>
${withForms ? FORMS : ''}
<script src="assets/morphdom.min.js"></script>
<script src="assets/runtime.js"></script>
<script src="assets/${appName}"></script>
</body>
</html>
`;
  fs.writeFileSync(path.join(OUT, out), html);
  return html.length;
}

// ---------- programme principal ----------
(async function main() {
  fs.rmSync(OUT, { recursive: true, force: true });
  copyDir(STATIC, OUT);
  fs.mkdirSync(path.join(OUT, 'uploads'), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'assets', 'runtime.js'), RUNTIME);

  const R = fs.existsSync(path.join(CONTENT, 'reglages.json')) ? JSON.parse(fs.readFileSync(path.join(CONTENT, 'reglages.json'), 'utf8')) : {};
  const SITE = String(R.url_site || 'https://secteurdeluilu.cd').replace(/\/+$/, '');
  const absUrl = u => /^https?:/i.test(u) ? u : SITE + '/' + String(u).replace(/^\/+/, '');

  // --- réalisations ---
  const mainP = parts('Main.dc.html');
  const FILTERS = (() => { const m = mainP.js.match(/var FILTERS = (\[[\s\S]*?\]);/); return new Function('return ' + m[1])(); })();
  const catLabel = k => (FILTERS.find(f => f.key === k) || { label: k || '' }).label;
  const reals = readDir('realisations').sort(byDateDesc('date'));
  const ARTICLES = [];
  for (const r of reals) {
    const cats = Array.isArray(r.categories) && r.categories.length ? r.categories : ['vielocale'];
    const hasPage = !!String(r.corps || '').trim() || (r.galerie || []).length > 0;
    r._page = hasPage ? 'realisation-' + r._file + '.html' : '';
    r._img = await img(r.image);
    ARTICLES.push({ cats, cat: catLabel(cats[0]), date: fmt(r.date), place: r.localite || '', img: r._img, pos: r.cadrage || 'center',
      url: r._page || safeUrl(r.lien) || '#realisations', title: r.title || '', alt: r.alt || r.title || '', excerpt: r.resume || '' });
  }
  let HERO = reals.map((r, i) => r.a_la_une ? i : -1).filter(i => i > -1).slice(0, 4);
  if (!HERO.length) HERO = ARTICLES.slice(0, 4).map((a, i) => i);

  // --- vidéos ---
  const vids = readDir('videos').sort(byDateDesc('date'));
  const VIDEOS = [];
  for (const v of vids) {
    const id = youtubeId(v.lien);
    const cover = v.couverture ? await img(v.couverture) : (id ? await ytThumb(id) : 'assets/fafbda97c68f162f15328d76401c51f5.webp');
    VIDEOS.push({ img: cover, date: fmt(v.date) || v.rubrique || '', pos: v.cadrage || 'center', url: safeUrl(v.lien) || R.chaine_youtube || '#multimedia',
      title: v.title || '', alt: v.alt || v.title || '', resume: v.resume || '' });
  }

  // --- annonces ---
  const ANNONCES = readDir('annonces').sort(byDateDesc('date')).map(n => ({ date: fmt(n.date), tag: n.rubrique || '', url: safeUrl(n.lien) || '#annonces', title: n.title || '', text: n.resume || '' }));

  // --- appels d'offres ---
  const AOS = [];
  for (const o of readDir('appels').sort(byDateDesc('date_publication'))) {
    const doc = o.document ? String(o.document).replace(/^\/+/, '') : '';
    AOS.push({ type: o.type || 'TRAVAUX', ref: o.reference || '', url: doc || safeUrl(o.lien) || '#appels', doc: !!doc, title: o.title || '', text: o.resume || '',
      pub: fmt(o.date_publication), limite: isoOk(o.date_limite) ? o.date_limite.slice(0, 10) : '', limiteTxt: fmt(o.date_limite) });
  }
  const nb = t => AOS.filter(o => o.type === t).length;
  const plural = (n, s, p) => n + ' ' + (n > 1 ? p : s);
  const AO_COUNT = [plural(AOS.length, 'avis', 'avis'), nb('TRAVAUX') && plural(nb('TRAVAUX'), 'travaux', 'travaux'), nb('FOURNITURES') && plural(nb('FOURNITURES'), 'fourniture', 'fournitures'), nb('SERVICES') && plural(nb('SERVICES'), 'service', 'services')].filter(Boolean).join(' · ');

  // --- page d'accueil ---
  const J = v => JSON.stringify(v, null, 1);
  let js = patch(mainP.js, [
    [/var ARTICLES = \[[\s\S]*?\n\];/, () => 'var ARTICLES = ' + J(ARTICLES) + ';'],
    [/var HERO = \[[^\]]*\];/, () => 'var HERO = ' + JSON.stringify(HERO) + ';'],
    [/var VIDEOS = \[[\s\S]*?\n\];/, () => 'var VIDEOS = ' + J(VIDEOS) + ';'],
    [/var ANNONCES = \[[\s\S]*?\n\];/, () => 'var ANNONCES = ' + J(ANNONCES) + ';'],
    [/var AOS = \[[\s\S]*?\n\];/, () => 'var AOS = ' + J(AOS) + ';\nvar AO_COUNT = ' + JSON.stringify(AO_COUNT) + ';\nvar CHAINE = ' + JSON.stringify(safeUrl(R.chaine_youtube) || '#multimedia') + ';'],
    // compteurs : ~20 mises à jour au lieu de 60/s, plus léger sur les petits téléphones
    ['if (p < 1) self.raf = requestAnimationFrame(tick);', 'if (p < 1) self.raf = setTimeout(tick, 60);'],
    ['clearTimeout(this.timer); cancelAnimationFrame(this.raf);', 'clearTimeout(this.timer); clearTimeout(this.raf);'],
    // formulaires -> Netlify Forms
    ['self.setState({ cSent: true }); }', "{ sendForm('contact', { nom: st.cName, email: st.cMail, message: st.cMsg }); self.setState({ cSent: true }); } }"],
    ['self.setState({ sent: true }); },', "{ sendForm('newsletter', { email: st.email }); self.setState({ sent: true }); } },"],
    ["self.setState({ step: 'done', err: '', order: {\n          ref: 'LUILU-' + String(Date.now()).slice(-6),",
     "var ref = 'LUILU-' + String(Date.now()).slice(-6);\n        sendForm('commande', { reference: ref, nom: st.oName, telephone: st.oPhone, reception: st.delivery ? 'Livraison à domicile' : 'Retrait au secteur', adresse: st.delivery ? st.oAddr : '', operateur: opName, numero_mobile_money: st.oMM, articles: lines.map(function (p) { return cart[p.id] + ' × ' + p.name + ' (' + p.unit + ')'; }).join(', '), total: FC(total) });\n        self.setState({ step: 'done', err: '', order: {\n          ref: ref,"]
  ]);
  console.log('index.html', page({ js: fix(js), body: fix(mainP.body), helmet: mainP.helmet }, 'index.html',
    { title: 'Secteur de Luilu — Les réalisations du secteur, localité par localité',
      desc: 'Site officiel du Secteur de Luilu (Lualaba, RD Congo) : réalisations par localité, annonces, appels d’offres, boutique en ligne et reportages vidéo.',
      image: ARTICLES[0] ? absUrl(ARTICLES[0].img) : '' }, true));

  // --- pages réalisation ---
  const artP = parts('Article.dc.html');
  const artNav = [
    ['var MNAV = [', "var HREF = { 'Accueil': 'index.html', 'Réalisations': 'index.html#realisations', 'Boutique': 'index.html#boutique', 'Vidéos': 'index.html#multimedia', 'Annonces': 'index.html#annonces', 'Appels d’offres': 'index.html#appels', 'Découvrir': 'index.html#decouvrir', 'À propos': 'index.html#histoire' };\nvar MNAV = ["],
    ['return { label: l, dl:', 'return { href: HREF[l], label: l, dl:']
  ];
  const artBodyNav = [
    ['<a class="navl" href="Main.dc.html" aria-current="{{l.current}}"', '<a class="navl" href="{{l.href}}" aria-current="{{l.current}}"'],
    ['<a href="Main.dc.html" class="rowh mi" aria-current="{{l.current}}"', '<a href="{{l.href}}" class="rowh mi" aria-current="{{l.current}}"'],
    ['<a class="btnp hide-sm" href="Main.dc.html"', '<a class="btnp hide-sm" href="Main.dc.html#contact"'],
    ['<a href="Main.dc.html" class="lnk" style="color: #5E554A">Réalisations</a>', '<a href="Main.dc.html#realisations" class="lnk" style="color: #5E554A">Réalisations</a>'],
    ['<a href="Main.dc.html" class="lnk" style="font-weight: 500; font-size: 15px"><svg class="arr"', '<a href="Main.dc.html#realisations" class="lnk" style="font-weight: 500; font-size: 15px"><svg class="arr"']
  ];
  const row = (k, v) => '<div style="display: flex; flex-direction: column; gap: 2px; padding: 12px 0; border-bottom: 1px solid rgba(31,27,22,.09)"><dt style="font-size: 13px; color: #766C60">' + tx(k) + '</dt><dd style="margin: 0; font-size: 15px">' + tx(v) + '</dd></div>';
  const redirects = [];
  for (const r of reals.filter(x => x._page)) {
    const a = ARTICLES[reals.indexOf(r)];
    const gal = [];
    for (const g of (r.galerie || [])) { const s = await img(typeof g === 'string' ? g : (g && (g.photo || g.image))); if (s) gal.push(s); }
    const url = absUrl(r._page), enc = encodeURIComponent(url);
    const words = String(r.corps || '').split(/\s+/).filter(Boolean).length;
    const others = ARTICLES.filter(x => x !== a).slice(0, 3).map(x => ({ cat: x.cat, place: x.place, date: x.date, img: x.img, alt: x.alt, title: x.title, url: x.url }));
    const dl = [row('Date', longDate(r.date_evenement || r.date)), r.localite ? row('Lieu', r.localite) : ''].concat((r.infos || []).filter(i => i && i.label && i.valeur).map(i => row(i.label, i.valeur))).join('\n');
    let body = patch(artP.body, artBodyNav.concat([
      ['<span style="color: #1F1B16">Éducation</span>\n</nav>', '<span style="color: #1F1B16">' + tx(a.cat) + '</span>\n</nav>'],
      ['<span style="color: #1F1B16; font-weight: 500">Mwanfwe</span><span>· 10.09.2026 · Éducation · Lecture 2 min</span>',
       (a.place ? '<span style="color: #1F1B16; font-weight: 500">' + tx(a.place) + '</span>' : '') + '<span>' + (a.place ? '· ' : '') + tx(a.date + ' · ' + a.cat + ' · Lecture ' + Math.max(1, Math.round(words / 200)) + ' min') + '</span>'],
      [/<h1 class="serif" aria-label="[^"]*"/, () => '<h1 class="serif" aria-label="' + tx(r.title) + '"'],
      [/(<p style="margin: 0; font-size: 19px; line-height: 1\.6; color: #5E554A">)[\s\S]*?(<\/p>)/, (m, x, y) => x + tx(r.chapo || r.resume || '') + y],
      [/<img class="settle" src="[^"]*" alt="[^"]*"/, () => '<img class="settle" src="' + esc(a.img) + '" alt="' + tx(a.alt) + '"'],
      [/(<figcaption class="num"[^>]*>)[\s\S]*?(<\/figcaption>)/, (m, x, y) => x + tx(r.legende || [r.localite, fmt(r.date_evenement || r.date)].filter(Boolean).join(', ')) + y],
      [/(line-height: 1\.75">\n)[\s\S]*?(\n<\/div>\n<aside)/, (m, x, y) => x + markdown(r.corps) + y],
      [/(<dl style="margin: 0; display: flex; flex-direction: column; border-top: 1px solid rgba\(31,27,22,\.09\)">\n)[\s\S]*?(\n<\/dl>)/, (m, x, y) => x + dl + y],
      [/https:\/\/www\.facebook\.com\/sharer\/sharer\.php\?u=[^"]*/, () => 'https://www.facebook.com/sharer/sharer.php?u=' + enc],
      [/https:\/\/wa\.me\/\?text=[^"]*/, () => 'https://wa.me/?text=' + enc],
      ['>6 photos</span>', '>' + gal.length + ' photo' + (gal.length > 1 ? 's' : '') + '</span>'],
      ['{{lbNum}} / 6</span>', '{{lbNum}} / ' + gal.length + '</span>']
    ]));
    if (!gal.length) body = body.replace(/<!-- ============ GALERIE ============ -->[\s\S]*?(?=<!-- ============)/, '');
    let ajs = patch(artP.js, artNav.concat([
      [/var G = \[[\s\S]*?\];/, () => 'var G = ' + JSON.stringify(gal) + ';'],
      [/var RELATED = \[[\s\S]*?\n\];/, () => 'var RELATED = ' + J(others) + ';'],
      [/var TITLE = '[^']*';/, () => 'var TITLE = ' + JSON.stringify(r.title || '') + ';'],
      ["' de la distribution de kits scolaires'", "' sur ' + n"],
      [/navigator\.clipboard\.writeText\('[^']*'\)/, () => 'navigator.clipboard.writeText(' + JSON.stringify(url) + ')']
    ]));
    page({ js: fix(ajs), body: fix(body), helmet: artP.helmet }, r._page,
      { title: r.title + ' — Secteur de Luilu', desc: r.chapo || r.resume || '', image: absUrl(a.img), type: 'article' }, false);
    if (/mwanfwe-kabange-et-kasola/.test(r._file)) redirects.push('/article.html  /' + r._page + '  301');
  }
  fs.writeFileSync(path.join(OUT, '_redirects'), redirects.join('\n') + '\n');

  // les originaux envoyés via l'admin qui ont été convertis en WebP ne sont pas publiés en double
  for (const [rel, out] of done) if (out !== rel) fs.rmSync(path.join(OUT, rel), { force: true });

  console.log('Réalisations : ' + ARTICLES.length + ' (' + reals.filter(x => x._page).length + ' page(s) détaillée(s)) · vidéos : ' + VIDEOS.length + ' · annonces : ' + ANNONCES.length + ' · appels d’offres : ' + AOS.length);
})().catch(e => { console.error(e); process.exit(1); });
