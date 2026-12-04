#!/usr/bin/env node
// #129 Replace ONE figure of a library batch in place (same Drive id, the batch JSON untouched), e.g. a redrawn figure:
//   node tools/replace_figure.mjs "<project folder>/data/library" OLD2 OLD2-7-14_f1.png [--dry]
// The app caches a figure by its Drive id for up to 6 h, so the new picture shows within 6 h.
// (Below: the login + Drive helpers of upload_library.mjs.)
// Layout on Drive (spec v1.1 §6.1):  questions/<BATCH>.json  ·  figures/<BATCH>/<qid>_f<n>.png
// Each figure in the uploaded JSON gets its Drive file id (drive_id); a file this tool uploaded before is replaced in place
// (same id). The local files are never changed. Uses the clasp login in ~/.clasprc.json (scope drive.file: it only sees
// files and folders it created itself). NEVER put library files in the repo: they hold questions + answer keys.
// Afterwards the Sheet picks the batch up at the next deploy, or in the Apps Script editor: run syncLibrary.
import fs from 'fs'; import os from 'os'; import path from 'path';

const LIBRARY_FOLDER = '1kv4i4SLgFFJDOBztZdYt6OFN3EPsQI81'; // My Drive › 📚 Academics › SAT › SAT Math Lib › SAT Math Lib - Library
const args = process.argv.slice(2), dry = args.includes('--dry');
const [lib, ...batches] = args.filter(a => a !== '--dry');
if (!lib || batches.length !== 2) { console.error('usage: node tools/replace_figure.mjs <data/library> BATCH FILE.png [--dry]'); process.exit(2); }

const rcFile = process.env.CLASPRC || path.join(os.homedir(), '.clasprc.json');
const rc = JSON.parse(fs.readFileSync(rcFile, 'utf8'));
const tok = (rc.tokens && (rc.tokens.default || Object.values(rc.tokens)[0])) || rc.token || rc;
let access = null;
async function token() {
  if (access) return access;
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: tok.client_id || rc.oauth2ClientSettings?.clientId, client_secret: tok.client_secret || rc.oauth2ClientSettings?.clientSecret,
                                refresh_token: tok.refresh_token, grant_type: 'refresh_token' }) });
  const j = await r.json(); if (!j.access_token) throw new Error('Google login refused: ' + JSON.stringify(j));
  return (access = j.access_token);
}
async function api(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + await token(), ...(opts.headers || {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(r.status + ' ' + url.split('?')[0] + ': ' + t.slice(0, 300));
  return t ? JSON.parse(t) : {};
}
const q = s => encodeURIComponent(s);
async function find(name, parent, folder) {
  const mt = folder ? " and mimeType = 'application/vnd.google-apps.folder'" : " and mimeType != 'application/vnd.google-apps.folder'";
  const r = await api(`https://www.googleapis.com/drive/v3/files?q=${q(`name = '${name.replace(/'/g, "\\'")}' and '${parent}' in parents and trashed = false${mt}`)}&fields=files(id,name)&pageSize=10`);
  return (r.files || [])[0] || null;
}
async function folder(name, parent) {
  const f = await find(name, parent, true);
  if (f) return f.id;
  if (dry) return 'DRY-' + name;
  const r = await api('https://www.googleapis.com/drive/v3/files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, parents: [parent], mimeType: 'application/vnd.google-apps.folder' }) });
  return r.id;
}
async function put(name, parent, mime, body) {
  const old = await find(name, parent, false);
  if (dry) return old ? old.id : 'DRY';
  const b = 'sml' + Date.now();
  const meta = old ? { name } : { name, parents: [parent], mimeType: mime };
  const head = Buffer.from(`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${mime}\r\n\r\n`);
  const data = Buffer.concat([head, Buffer.isBuffer(body) ? body : Buffer.from(body), Buffer.from(`\r\n--${b}--`)]);
  const url = old ? `https://www.googleapis.com/upload/drive/v3/files/${old.id}?uploadType=multipart&fields=id` : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';
  const r = await api(url, { method: old ? 'PATCH' : 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body: data });
  return r.id;
}


const fRoot = await folder('figures', LIBRARY_FOLDER), fFolder = await folder(batches[0], fRoot);
const name = batches[1], file = path.join(lib, 'figures', batches[0], name);
const old = await find(name, fFolder, false);
if (!old) throw new Error('not on Drive: ' + name);
const id = await put(name, fFolder, 'image/png', fs.readFileSync(file));
console.log(`${dry ? '[dry] ' : ''}replaced figures/${batches[0]}/${name} in place: ${old.id === id ? 'same id' : 'NEW id ' + id}`);
