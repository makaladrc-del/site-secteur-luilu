// API du tableau de bord : réservée aux comptes Netlify Identity (invités par l'administrateur).
'use strict';
const { connect, store } = require('../lib/store');

const json = (status, obj) => ({ statusCode: status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(obj) });
const STATUTS = ['nouvelle', 'confirmee', 'payee', 'livree', 'annulee'];
const localDay = (d = new Date()) => new Date(d.getTime() + 2 * 3600e3).toISOString().slice(0, 10);

async function all(name, limit = 1000) {
  const st = store(name);
  const { blobs } = await st.list();
  const keys = blobs.map(b => b.key).sort().reverse().slice(0, limit);
  const out = [];
  for (let i = 0; i < keys.length; i += 20) {
    const part = await Promise.all(keys.slice(i, i + 20).map(async k => { const d = await st.get(k, { type: 'json' }); return d ? Object.assign({ id: k }, d) : null; }));
    out.push(...part.filter(Boolean));
  }
  return out;
}

async function resume(jours) {
  const st = store('visites');
  const days = [];
  const now = new Date();
  for (let i = jours - 1; i >= 0; i--) days.push(localDay(new Date(now.getTime() - i * 864e5)));
  const visites = await Promise.all(days.map(async d => {
    const v = await st.get('jour/' + d, { type: 'json' });
    return { jour: d, visites: (v && v.v) || 0, pages: (v && v.pv) || 0, detail: v && v.pages || {}, refs: v && v.refs || {} };
  }));
  const pages = {}, refs = {};
  visites.forEach(v => {
    Object.entries(v.detail).forEach(([k, n]) => { pages[k] = (pages[k] || 0) + n; });
    Object.entries(v.refs).forEach(([k, n]) => { refs[k] = (refs[k] || 0) + n; });
  });
  const top = o => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([cle, n]) => ({ cle, n }));
  const [commandes, messages, abonnes] = await Promise.all([all('commandes'), all('messages'), all('abonnes')]);
  commandes.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  abonnes.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return {
    periode: { debut: days[0], fin: days[days.length - 1], jours },
    visites: visites.map(v => ({ jour: v.jour, visites: v.visites, pages: v.pages })),
    topPages: top(pages), topSources: top(refs),
    commandes, messages, abonnes: abonnes.map(a => ({ email: a.email, date: a.date }))
  };
}

exports.handler = async (event, context) => {
  const user = context && context.clientContext && context.clientContext.user;
  if (!user) return json(401, { erreur: 'Connexion requise' });
  try {
    connect(event);
    if (event.httpMethod === 'GET') {
      const jours = Math.min(Math.max(parseInt((event.queryStringParameters || {}).jours, 10) || 30, 7), 90);
      return json(200, Object.assign({ utilisateur: user.email }, await resume(jours)));
    }
    if (event.httpMethod === 'POST') {
      let b = {};
      try { b = JSON.parse(event.body || '{}'); } catch (e) { return json(400, { erreur: 'JSON invalide' }); }
      if (b.action === 'statut') {
        if (!STATUTS.includes(b.statut)) return json(400, { erreur: 'Statut inconnu' });
        const st = store('commandes');
        const cmd = await st.get(String(b.ref), { type: 'json' });
        if (!cmd) return json(404, { erreur: 'Commande introuvable' });
        cmd.statut = b.statut;
        cmd.historique = (cmd.historique || []).concat({ date: new Date().toISOString(), statut: b.statut, par: user.email });
        await st.setJSON(String(b.ref), cmd);
        return json(200, { ok: true, commande: cmd });
      }
      if (b.action === 'message') {
        const st = store('messages');
        const m = await st.get(String(b.id), { type: 'json' });
        if (!m) return json(404, { erreur: 'Message introuvable' });
        m.traite = !!b.traite;
        await st.setJSON(String(b.id), m);
        return json(200, { ok: true });
      }
      return json(400, { erreur: 'Action inconnue' });
    }
    return json(405, { erreur: 'Méthode non autorisée' });
  } catch (e) {
    console.error('admin', e && e.message);
    return json(500, { erreur: 'Erreur du serveur' });
  }
};
