// Accès au stockage Netlify Blobs (en ligne) ou à un dossier local (tests : variable LOCAL_BLOBS).
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');

function connect(event) {
  if (process.env.LOCAL_BLOBS) return;
  require('@netlify/blobs').connectLambda(event);
}

function localStore(name) {
  const dir = path.join(process.env.LOCAL_BLOBS, name);
  fs.mkdirSync(dir, { recursive: true });
  const file = k => path.join(dir, encodeURIComponent(k));
  const etagOf = txt => crypto.createHash('md5').update(txt).digest('hex');
  return {
    async get(key, opts) {
      if (!fs.existsSync(file(key))) return null;
      const t = fs.readFileSync(file(key), 'utf8');
      return opts && opts.type === 'json' ? JSON.parse(t) : t;
    },
    async getWithMetadata(key, opts) {
      if (!fs.existsSync(file(key))) return null;
      const t = fs.readFileSync(file(key), 'utf8');
      return { data: opts && opts.type === 'json' ? JSON.parse(t) : t, etag: etagOf(t), metadata: {} };
    },
    async setJSON(key, data, opts = {}) {
      const exists = fs.existsSync(file(key));
      if (opts.onlyIfNew && exists) return { modified: false };
      if (opts.onlyIfMatch && (!exists || etagOf(fs.readFileSync(file(key), 'utf8')) !== opts.onlyIfMatch)) return { modified: false };
      const t = JSON.stringify(data);
      fs.writeFileSync(file(key), t);
      return { modified: true, etag: etagOf(t) };
    },
    async list(opts = {}) {
      const keys = fs.readdirSync(dir).map(decodeURIComponent).filter(k => !opts.prefix || k.startsWith(opts.prefix));
      return { blobs: keys.map(k => ({ key: k, etag: '' })), directories: [] };
    },
    async set(key, data) { fs.writeFileSync(file(key), String(data)); return { modified: true }; },
    async delete(key) { if (fs.existsSync(file(key))) fs.unlinkSync(file(key)); }
  };
}

function store(name) {
  if (process.env.LOCAL_BLOBS) return localStore(name);
  return require('@netlify/blobs').getStore(name);
}

module.exports = { connect, store };
