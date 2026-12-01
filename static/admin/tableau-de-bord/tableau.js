/* Tableau de bord du Secteur de Luilu — statistiques, commandes, messages, abonnés.
   Toutes les données venant des visiteurs sont insérées comme texte (jamais comme HTML). */
(function () {
  'use strict';
  var ID = window.netlifyIdentity;
  var app = document.getElementById('app');
  var state = { jours: 30, data: null, contenu: null, filtre: 'toutes', user: null };
  var STATUTS = [
    { k: 'nouvelle', l: 'Nouvelle' }, { k: 'confirmee', l: 'Confirmée' }, { k: 'payee', l: 'Payée' },
    { k: 'livree', l: 'Livrée / retirée' }, { k: 'annulee', l: 'Annulée' }
  ];
  var LABEL = {}; STATUTS.forEach(function (s) { LABEL[s.k] = s.l; });

  // ---------- utilitaires DOM ----------
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'text') el.textContent = v;
      else if (k === 'on') Object.keys(v).forEach(function (e) { el.addEventListener(e, v[e]); });
      else el.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c != null) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  var FC = function (n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' FC'; };
  var N = function (n) { return String(n || 0).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); };
  var D = function (iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };
  var J = function (iso) { var p = String(iso).split('-'); return p.length === 3 ? p[2] + '.' + p[1] : iso; };
  function pageName(p) {
    var map = (state.contenu && state.contenu.pages) || {};
    if (map[p]) return map[p];
    if (p === '/' || p === '/index') return 'Accueil';
    return p;
  }

  // ---------- API ----------
  function token() { return state.user ? state.user.jwt() : Promise.reject(new Error('Non connecté')); }
  function api(method, body) {
    return token().then(function (t) {
      var url = '/.netlify/functions/admin' + (method === 'GET' ? '?jours=' + state.jours : '');
      return fetch(url, { method: method, headers: { 'Authorization': 'Bearer ' + t, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.erreur || ('Erreur ' + r.status)); return j; });
    });
  }
  function load() {
    app.replaceChildren(h('p', { class: 'muted', text: 'Chargement…' }));
    Promise.all([
      api('GET'),
      fetch('/admin/contenu.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
    ]).then(function (res) { state.data = res[0]; state.contenu = res[1]; render(); })
      .catch(function (e) { app.replaceChildren(h('p', { class: 'err', text: 'Impossible de charger les données : ' + e.message })); });
  }

  // ---------- CSV ----------
  function csv(name, rows) {
    var cell = function (v) {
      var s = String(v == null ? '' : v);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // évite l'exécution de formules dans Excel
      return '"' + s.replace(/"/g, '""') + '"';
    };
    var txt = '﻿' + rows.map(function (r) { return r.map(cell).join(';'); }).join('\r\n');
    var a = h('a', { href: URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })), download: name });
    document.body.appendChild(a); a.click(); a.remove();
  }

  // ---------- graphique des visites ----------
  function chart(series) {
    var NS = 'http://www.w3.org/2000/svg';
    var W = 1000, H = 220, padL = 40, padB = 26, padT = 10;
    var max = Math.max(4, Math.max.apply(null, series.map(function (s) { return s.visites; })));
    var step = Math.pow(10, Math.floor(Math.log10(max))); var top = Math.ceil(max / step) * step; if (top / step > 6) step *= 2;
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Visites par jour sur la période');
    function el(t, a) { var e = document.createElementNS(NS, t); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); svg.appendChild(e); return e; }
    var plotH = H - padB - padT, plotW = W - padL;
    for (var v = 0; v <= top; v += step) {
      var y = padT + plotH - (v / top) * plotH;
      el('line', { x1: padL, x2: W, y1: y, y2: y, stroke: 'rgba(31,27,22,.09)', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' });
      var t = el('text', { x: padL - 8, y: y + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#766C60' }); t.textContent = v;
    }
    var bw = plotW / series.length, gap = Math.min(4, bw * 0.25);
    var tip = h('div', { class: 'tip', role: 'status' });
    series.forEach(function (s, i) {
      var bh = (s.visites / top) * plotH, x = padL + i * bw + gap / 2, w = Math.max(1, bw - gap), y0 = padT + plotH;
      if (bh > 0) {
        var r = Math.min(4, w / 2, bh);
        el('path', { d: 'M' + x + ',' + y0 + 'V' + (y0 - bh + r) + 'Q' + x + ',' + (y0 - bh) + ' ' + (x + r) + ',' + (y0 - bh) + 'H' + (x + w - r) + 'Q' + (x + w) + ',' + (y0 - bh) + ' ' + (x + w) + ',' + (y0 - bh + r) + 'V' + y0 + 'Z', fill: '#0000FD' });
      }
      var hit = el('rect', { x: padL + i * bw, y: padT, width: bw, height: plotH, fill: 'transparent' });
      hit.addEventListener('mouseenter', function () {
        tip.textContent = J(s.jour) + ' · ' + N(s.visites) + ' visite' + (s.visites > 1 ? 's' : '') + ' · ' + N(s.pages) + ' page' + (s.pages > 1 ? 's' : '') + ' vue' + (s.pages > 1 ? 's' : '');
        tip.style.left = ((padL + (i + 0.5) * bw) / W * 100) + '%'; tip.style.top = ((y0 - bh) / H * 100) + '%'; tip.style.opacity = 1;
      });
      hit.addEventListener('mouseleave', function () { tip.style.opacity = 0; });
      var every = Math.ceil(series.length / 10);
      if (i % every === 0 || i === series.length - 1) { var tx = el('text', { x: padL + (i + 0.5) * bw, y: H - 6, 'text-anchor': 'middle', 'font-size': 11, fill: '#766C60' }); tx.textContent = J(s.jour); }
    });
    var table = h('details', {}, [h('summary', { text: 'Voir les chiffres en tableau' }), h('div', { class: 'scroll' }, [h('table', {}, [
      h('thead', {}, [h('tr', {}, [h('th', { text: 'Jour' }), h('th', { text: 'Visites' }), h('th', { text: 'Pages vues' })])]),
      h('tbody', {}, series.slice().reverse().map(function (s) { return h('tr', {}, [h('td', { class: 'num', text: s.jour }), h('td', { class: 'num', text: N(s.visites) }), h('td', { class: 'num', text: N(s.pages) })]); }))
    ])])]);
    return h('div', { class: 'sec' }, [h('div', { class: 'chart' }, [svg, tip]), table]);
  }
  function rank(items, label) {
    if (!items.length) return h('p', { class: 'empty', text: 'Pas encore de données.' });
    var max = items[0].n || 1;
    return h('ol', { class: 'rank', 'aria-label': label }, items.map(function (it) {
      return h('li', {}, [h('span', { title: it.cle, text: label === 'Pages' ? pageName(it.cle) : it.cle }), h('span', { class: 'num', text: N(it.n) }),
        h('span', { class: 'bar', style: 'width:' + Math.max(2, it.n / max * 100) + '%', 'aria-hidden': 'true' })]);
    }));
  }

  // ---------- rendu ----------
  function render() {
    var d = state.data, c = state.contenu || {};
    var debut = d.periode.debut;
    var inPeriod = function (iso) { return String(iso).slice(0, 10) >= debut; };
    var cmdP = d.commandes.filter(function (o) { return inPeriod(o.date) && o.statut !== 'annulee'; });
    var ventes = cmdP.reduce(function (s, o) { return s + (o.total || 0); }, 0);
    var totV = d.visites.reduce(function (s, v) { return s + v.visites; }, 0);
    var totP = d.visites.reduce(function (s, v) { return s + v.pages; }, 0);
    var nonTraites = d.messages.filter(function (m) { return !m.traite; }).length;
    var nouvelles = d.commandes.filter(function (o) { return o.statut === 'nouvelle'; }).length;

    var seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Période' }, [7, 30, 90].map(function (j) {
      return h('button', { type: 'button', 'aria-pressed': String(state.jours === j), text: j + ' jours', on: { click: function () { state.jours = j; load(); } } });
    }));
    var kpi = function (v, l) { return h('div', { class: 'kpi' }, [h('span', { class: 'v num', text: v }), h('span', { class: 'l', text: l })]); };

    var links = [
      ['/admin/#/collections/reglages/entries/accueil', 'Bandeau d’accueil', 'Photo, titre et texte de la première section'],
      ['/admin/#/collections/realisations/new', 'Nouvelle réalisation', N(c.realisations) + ' publiées'],
      ['/admin/#/collections/videos/new', 'Nouvelle vidéo', N(c.videos) + ' publiées'],
      ['/admin/#/collections/appels/new', 'Nouvel appel d’offres', N(c.appelsOuverts) + ' ouvert(s) sur ' + N(c.appels)],
      ['/admin/#/collections/emplois/new', 'Nouvelle offre d’emploi', N(c.emploisOuverts) + ' ouverte(s) sur ' + N(c.emplois)],
      ['/admin/#/collections/annonces/new', 'Nouvelle annonce', N(c.annonces) + ' publiées'],
      ['/admin/#/collections/produits', 'Produits et prix', N(c.produits) + ' en vente · remise ' + Math.round((c.remise || 0) * 100) + ' %'],
      ['/admin/#/collections/reglages/entries/site', 'Réglages du site', 'Contact, remise, livraison, chiffres clés']
    ];

    app.replaceChildren(
      h('div', { class: 'head' }, [
        h('div', { class: 'sec', style: 'gap:8px' }, [h('h1', { class: 'serif', text: 'Tableau de bord' }),
          h('span', { class: 'muted', text: 'Du ' + d.periode.debut.split('-').reverse().join('.') + ' au ' + d.periode.fin.split('-').reverse().join('.') + (c.genere ? ' · site publié le ' + D(c.genere) : '') })]),
        seg
      ]),
      h('section', { class: 'kpis', 'aria-label': 'Indicateurs' }, [
        kpi(N(totV), 'Visites'), kpi(N(totP), 'Pages vues'), kpi(N(cmdP.length), 'Commandes (hors annulées)'),
        kpi(FC(ventes), 'Montant des commandes'), kpi(N(nouvelles), 'Commandes à traiter'), kpi(N(nonTraites), 'Messages non traités'), kpi(N(d.abonnes.length), 'Abonnés à la lettre')
      ]),
      h('section', { class: 'sec' }, [h('h2', { class: 'serif', text: 'Publier et modifier' }),
        h('p', { class: 'muted', style: 'margin:0', text: 'Chaque publication met le site à jour en 1 à 2 minutes.' }),
        h('div', { class: 'links' }, links.map(function (l) { return h('a', { href: l[0] }, [h('b', { text: l[1] }), h('span', { class: 'small', text: l[2] })]); }))]),
      h('section', { class: 'card sec' }, [h('h2', { class: 'serif', text: 'Visites par jour' }), chart(d.visites),
        h('p', { class: 'small', style: 'margin:0', text: 'Mesure anonyme, sans cookie : une visite correspond à un onglet ouvert sur le site. Les robots d’indexation sont exclus.' })]),
      h('div', { class: 'grid2' }, [
        h('section', { class: 'card sec' }, [h('h2', { class: 'serif', text: 'Pages les plus vues' }), rank(d.topPages, 'Pages')]),
        h('section', { class: 'card sec' }, [h('h2', { class: 'serif', text: 'D’où viennent les visiteurs' }), rank(d.topSources, 'Sources'),
          h('p', { class: 'small', style: 'margin:0', text: 'Sites qui ont envoyé des visiteurs (Facebook, Google, WhatsApp Web…). Les accès directs ne sont pas listés.' })])
      ]),
      orders(d.commandes),
      messages(d.messages),
      subscribers(d.abonnes)
    );
  }

  function orders(list) {
    var f = state.filtre;
    var tabs = h('div', { class: 'tabs', role: 'group', 'aria-label': 'Filtrer les commandes' },
      [{ k: 'toutes', l: 'Toutes' }].concat(STATUTS).map(function (s) {
        var n = s.k === 'toutes' ? list.length : list.filter(function (o) { return o.statut === s.k; }).length;
        return h('button', { type: 'button', 'aria-pressed': String(f === s.k), text: s.l + ' (' + n + ')', on: { click: function () { state.filtre = s.k; render(); } } });
      }));
    var rows = list.filter(function (o) { return f === 'toutes' || o.statut === f; });
    var body;
    if (!rows.length) body = h('p', { class: 'empty', text: 'Aucune commande.' });
    else body = h('div', { class: 'scroll' }, [h('table', {}, [
      h('thead', {}, [h('tr', {}, ['Date', 'Référence', 'Client', 'Articles', 'Réception', 'Total', 'Statut'].map(function (t) { return h('th', { text: t }); }))]),
      h('tbody', {}, rows.map(function (o) {
        var cl = o.client || {};
        var sel = h('select', { 'aria-label': 'Statut de la commande ' + o.ref, on: { change: function (e) {
          var v = e.target.value; e.target.disabled = true;
          api('POST', { action: 'statut', ref: o.ref, statut: v }).then(function (r) { o.statut = r.commande.statut; o.historique = r.commande.historique; render(); })
            .catch(function (err) { alert('Mise à jour impossible : ' + err.message); render(); });
        } } }, STATUTS.map(function (s) { return h('option', { value: s.k, selected: o.statut === s.k, text: s.l }); }));
        return h('tr', {}, [
          h('td', { class: 'num', text: D(o.date) }),
          h('td', { class: 'num', text: o.ref }),
          h('td', {}, [h('div', { text: cl.nom || '' }), h('div', { class: 'small num' }, [h('a', { href: 'tel:' + String(cl.telephone || '').replace(/[^\d+]/g, ''), text: cl.telephone || '' })]),
            cl.numeroMobileMoney ? h('div', { class: 'small', text: (cl.operateur || 'Mobile Money') + ' : ' + cl.numeroMobileMoney }) : null]),
          h('td', {}, (o.lignes || []).map(function (l) { return h('div', { text: l.qty + ' × ' + l.nom + ' (' + l.unite + ')' }); })),
          h('td', {}, [h('div', { text: cl.reception || '' }), cl.adresse ? h('div', { class: 'small', text: cl.adresse }) : null]),
          h('td', { class: 'num', style: 'white-space:nowrap', text: FC(o.total) }),
          h('td', {}, [h('span', { class: 'pill ' + o.statut, text: LABEL[o.statut] || o.statut }), h('div', { style: 'margin-top:8px' }, [sel])])
        ]);
      }))
    ])]);
    var exp = h('button', { type: 'button', class: 'btn', text: 'Exporter (CSV)', on: { click: function () {
      csv('commandes-luilu.csv', [['Date', 'Référence', 'Statut', 'Client', 'Téléphone', 'Réception', 'Adresse', 'Opérateur', 'Numéro Mobile Money', 'Articles', 'Sous-total', 'Remise', 'Livraison', 'Total']]
        .concat(list.map(function (o) { var cl = o.client || {}; return [D(o.date), o.ref, LABEL[o.statut] || o.statut, cl.nom, cl.telephone, cl.reception, cl.adresse, cl.operateur, cl.numeroMobileMoney,
          (o.lignes || []).map(function (l) { return l.qty + ' x ' + l.nom; }).join(', '), o.sousTotal, o.remise, o.livraison, o.total]; })));
    } } });
    return h('section', { class: 'card sec', id: 'ventes' }, [
      h('div', { class: 'head' }, [h('h2', { class: 'serif', text: 'Ventes de la boutique' }), exp]),
      h('p', { class: 'small', style: 'margin:0', text: 'Montants recalculés par le serveur à partir des prix publiés. Le paiement Mobile Money n’est pas automatique : confirmez avec le client, puis changez le statut.' }),
      tabs, body]);
  }

  function messages(list) {
    var body = list.length ? h('div', {}, list.map(function (m) {
      var cb = h('input', { type: 'checkbox', checked: !!m.traite, on: { change: function (e) {
        var v = e.target.checked;
        api('POST', { action: 'message', id: m.id, traite: v }).then(function () { m.traite = v; render(); }).catch(function (err) { alert(err.message); render(); });
      } } });
      return h('article', { class: 'msg' + (m.traite ? ' done' : '') }, [
        h('div', { class: 'small num', text: D(m.date) }),
        h('div', {}, [h('b', { text: m.nom || '' }), ' · ', h('a', { href: 'mailto:' + encodeURIComponent(m.email || '').replace(/%40/g, '@'), text: m.email || '' })]),
        h('p', { text: m.message || '' }),
        h('label', { class: 'small', style: 'display:inline-flex;gap:8px;align-items:center' }, [cb, 'Traité'])
      ]);
    })) : h('p', { class: 'empty', text: 'Aucun message pour le moment.' });
    return h('section', { class: 'card sec', id: 'messages' }, [h('h2', { class: 'serif', text: 'Messages reçus' }), body]);
  }

  function subscribers(list) {
    var exp = h('button', { type: 'button', class: 'btn', text: 'Exporter (CSV)', on: { click: function () {
      csv('abonnes-luilu.csv', [['E-mail', 'Date d’inscription']].concat(list.map(function (a) { return [a.email, D(a.date)]; })));
    } } });
    var body = list.length ? h('ul', { class: 'rank' }, list.slice(0, 50).map(function (a) { return h('li', {}, [h('span', { text: a.email }), h('span', { class: 'small num', text: D(a.date) })]); }))
      : h('p', { class: 'empty', text: 'Aucun abonné pour le moment.' });
    return h('section', { class: 'card sec' }, [h('div', { class: 'head' }, [h('h2', { class: 'serif', text: 'Abonnés à la lettre d’information' }), exp]), body,
      list.length > 50 ? h('p', { class: 'small', text: 'Les 50 plus récents sont affichés ; l’export contient la liste complète.' }) : null]);
  }

  // ---------- connexion ----------
  function showLogin() {
    document.getElementById('logout').hidden = true;
    app.replaceChildren(h('section', { class: 'login' }, [
      h('h1', { class: 'serif', text: 'Tableau de bord' }),
      h('p', { class: 'muted', text: 'Statistiques de visite, commandes de la boutique, messages et abonnés. Connectez-vous avec votre compte administrateur.' }),
      h('p', {}, [h('button', { type: 'button', class: 'btn p', text: 'Se connecter', on: { click: function () { ID.open('login'); } } })])
    ]));
  }
  function onUser(u) {
    state.user = u;
    if (!u) return showLogin();
    var lo = document.getElementById('logout'); lo.hidden = false;
    load();
  }
  document.getElementById('logout').addEventListener('click', function () { ID.logout(); });
  if (!ID) { app.replaceChildren(h('p', { class: 'err', text: 'Le module de connexion n’a pas pu être chargé.' })); return; }
  ID.on('init', onUser);
  ID.on('login', function (u) { ID.close(); onUser(u); });
  ID.on('logout', function () { onUser(null); });
  if (ID.setLocale) ID.setLocale('fr');
  // le module s'initialise seul au chargement de la page ; si c'est déjà fait, on lit l'utilisateur courant
  if (document.readyState !== 'loading') onUser(ID.currentUser());
})();
