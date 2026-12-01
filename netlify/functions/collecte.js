// Point de collecte public : visites (anonymes), messages de contact, inscriptions à la lettre, commandes de la boutique.
// Tout est validé et borné ici ; les prix des commandes sont recalculés à partir du catalogue publié (jamais repris du navigateur).
'use strict';
const crypto = require('crypto');
const { connect, store } = require('../lib/store');
let CATALOGUE = { rate: 0, livraison: 0, produits: {} };
try { CATALOGUE = require('../lib/catalogue.json'); } catch (e) { /* catalogue généré au build */ }

const json = (status, obj) => ({ statusCode: status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: status === 204 ? '' : JSON.stringify(obj) });
// texte borné, sans caractères de contrôle
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
const isEmail = v => /^[^@\s<>"]{1,64}@[^@\s<>"]{1,190}\.[a-z]{2,24}$/i.test(v);
// date du jour à Lubumbashi / Kolwezi (UTC+2)
const localDay = (d = new Date()) => new Date(d.getTime() + 2 * 3600e3).toISOString().slice(0, 10);
const rid = () => crypto.randomBytes(4).toString('hex');

async function bump(st, key, mutate) {
  // incrément concurrent sûr : écriture conditionnelle sur l'ETag, quelques essais
  for (let i = 0; i < 6; i++) {
    const cur = await st.getWithMetadata(key, { type: 'json' });
    const data = cur ? cur.data : {};
    mutate(data);
    const res = await st.setJSON(key, data, cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true });
    if (!res || res.modified !== false) return true;
  }
  return false;
}

async function visite(b) {
  const p = clean(b.p, 200);
  if (!p.startsWith('/') || /^\/(admin|\.netlify)\b/.test(p)) return json(204, {});
  const page = p.replace(/\/index\.html$/, '/').replace(/\.html$/, '');
  const ref = clean(b.r, 100).toLowerCase().replace(/[^a-z0-9.-]/g, '');
  await bump(store('visites'), 'jour/' + localDay(), d => {
    d.pv = (d.pv || 0) + 1;
    if (b.n) d.v = (d.v || 0) + 1;
    d.pages = d.pages || {};
    if (d.pages[page] || Object.keys(d.pages).length < 300) d.pages[page] = (d.pages[page] || 0) + 1;
    if (ref && b.n) { d.refs = d.refs || {}; if (d.refs[ref] || Object.keys(d.refs).length < 100) d.refs[ref] = (d.refs[ref] || 0) + 1; }
  });
  return json(204, {});
}

async function contact(b) {
  const nom = clean(b.nom, 120), email = clean(b.email, 254), message = clean(b.message, 5000);
  if (!nom || !isEmail(email) || !message) return json(400, { erreur: 'Champs manquants ou invalides' });
  const date = new Date().toISOString();
  await store('messages').setJSON(date + '-' + rid(), { date, nom, email, message, traite: false });
  return json(200, { ok: true });
}

async function newsletter(b) {
  const email = clean(b.email, 254).toLowerCase();
  if (!isEmail(email)) return json(400, { erreur: 'Adresse invalide' });
  const key = crypto.createHash('sha256').update(email).digest('hex').slice(0, 32);
  await store('abonnes').setJSON(key, { email, date: new Date().toISOString() }, { onlyIfNew: true });
  return json(200, { ok: true });
}

async function commande(b) {
  let items = [];
  try { items = JSON.parse(String(b.items || '[]')); } catch (e) { items = []; }
  if (!Array.isArray(items)) items = [];
  const lignes = [];
  for (const it of items.slice(0, 50)) {
    const prod = CATALOGUE.produits[String(it && it.id)];
    const qty = Math.floor(Number(it && it.qty));
    if (!prod || !(qty >= 1 && qty <= 999)) continue;
    lignes.push({ id: String(it.id), nom: prod.nom, unite: prod.unite, qty, prix: prod.prix });
  }
  const nom = clean(b.nom, 120), telephone = clean(b.telephone, 30);
  if (!lignes.length || !nom || !/^[+\d][\d\s().-]{5,}$/.test(telephone)) return json(400, { erreur: 'Commande incomplète' });
  const livraison = /domicile/i.test(String(b.reception || ''));
  const sousTotal = lignes.reduce((s, l) => s + l.prix * l.qty, 0);
  const remise = Math.round(sousTotal * (CATALOGUE.rate || 0));
  const frais = livraison ? (CATALOGUE.livraison || 0) : 0;
  const st = store('commandes');
  let ref = /^LUILU-\d{6}$/.test(String(b.reference || '')) ? String(b.reference) : '';
  if (!ref || await st.get(ref)) ref = 'LUILU-' + String(Date.now()).slice(-6) + '-' + rid().slice(0, 3).toUpperCase();
  const date = new Date().toISOString();
  const cmd = {
    ref, date, statut: 'nouvelle', historique: [{ date, statut: 'nouvelle' }],
    client: { nom, telephone, reception: livraison ? 'Livraison à domicile' : 'Retrait au secteur', adresse: livraison ? clean(b.adresse, 300) : '',
      operateur: clean(b.operateur, 40), numeroMobileMoney: clean(b.numero_mobile_money, 30) },
    lignes, sousTotal, remise, livraison: frais, total: sousTotal - remise + frais
  };
  await st.setJSON(ref, cmd, { onlyIfNew: true });
  return json(200, { ok: true, ref, total: cmd.total });
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { erreur: 'Méthode non autorisée' });
  if ((event.body || '').length > 20000) return json(413, { erreur: 'Trop volumineux' });
  let b;
  try { b = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : (event.body || '{}')); } catch (e) { return json(400, { erreur: 'JSON invalide' }); }
  if (!b || typeof b !== 'object') return json(400, { erreur: 'Requête invalide' });
  if (b['bot-field']) return json(200, { ok: true }); // piège anti-robots
  const ua = (event.headers && (event.headers['user-agent'] || event.headers['User-Agent'])) || '';
  try {
    connect(event);
    switch (b.type) {
      case 'visite': return /bot|crawl|spider|slurp|preview|monitor|headless/i.test(ua) ? json(204, {}) : await visite(b);
      case 'contact': return await contact(b);
      case 'newsletter': return await newsletter(b);
      case 'commande': return await commande(b);
      default: return json(400, { erreur: 'Type inconnu' });
    }
  } catch (e) {
    console.error('collecte', b.type, e && e.message);
    return json(500, { erreur: 'Enregistrement impossible' });
  }
};
