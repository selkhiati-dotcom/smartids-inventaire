/* Pont Electron -> API Capacitor Filesystem (sous-ensemble utilise par www/app.js).
   DATA      -> %APPDATA%\SmartIDS-Inventaire   (etat, journal, .bak, reglages)
   DOCUMENTS -> dossier Documents Windows reel  (copie visible SmartIDS\, exports, backups)

   Operations SYNCHRONES (renvoyees sous forme de promesses) : quand l'app recoit la
   reponse, l'ecriture est DEJA faite. Une fermeture brutale de la fenetre juste apres
   un scan ne peut donc pas perdre la ligne de journal correspondante.
   Les erreurs REJETTENT la promesse : les fallbacks de l'app fonctionnent comme sur Android.
   Necessite sandbox:false (voir main.js). */
'use strict';
const { contextBridge, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');

function arg(name) {
  const p = '--' + name + '=';
  for (const a of process.argv) { if (a.indexOf(p) === 0) return a.slice(p.length); }
  return '';
}
const DATA_DIR = arg('smartids-data') ||
  path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'SmartIDS-Inventaire');
const DOCS_DIR = arg('smartids-docs') || path.join(os.homedir(), 'Documents');
try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) {}

function resolve(dir, p) {
  const base = path.resolve(dir === 'DOCUMENTS' ? DOCS_DIR : DATA_DIR);
  const full = path.resolve(base, String(p || ''));
  if (full !== base && full.indexOf(base + path.sep) !== 0) throw new Error('Chemin hors zone autorisee');
  return full;
}
function run(fn) {
  try { return Promise.resolve(fn()); } catch (e) { return Promise.reject(e); }
}

const Filesystem = {
  writeFile: function (o) {
    return run(function () {
      const f = resolve(o.directory, o.path);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, String(o.data), 'utf8');
      return { uri: f };
    });
  },
  appendFile: function (o) {
    return run(function () {
      const f = resolve(o.directory, o.path);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.appendFileSync(f, String(o.data), 'utf8');
    });
  },
  readFile: function (o) {
    return run(function () { return { data: fs.readFileSync(resolve(o.directory, o.path), 'utf8') }; });
  },
  deleteFile: function (o) { return run(function () { fs.unlinkSync(resolve(o.directory, o.path)); }); },
  mkdir: function (o) { return run(function () { fs.mkdirSync(resolve(o.directory, o.path), { recursive: !!o.recursive }); }); },
  rename: function (o) {
    return run(function () { fs.renameSync(resolve(o.directory, o.from), resolve(o.toDirectory || o.directory, o.to)); });
  },
  getUri: function (o) { return run(function () { return { uri: resolve(o.directory, o.path) }; }); },
  stat: function (o) {
    return run(function () {
      const s = fs.statSync(resolve(o.directory, o.path));
      return { type: s.isDirectory() ? 'directory' : 'file', size: s.size, mtime: s.mtimeMs };
    });
  }
};

contextBridge.exposeInMainWorld('Capacitor', {
  isDesktop: true,
  Plugins: { Filesystem: Filesystem }
});
/* Apres un export : ouvre l'Explorateur sur le fichier (uniquement sous Documents). */
contextBridge.exposeInMainWorld('SmartIDSDesktop', {
  reveal: function (p) {
    if (process.env.SMARTIDS_SELFTEST) return;
    try { const f = path.resolve(String(p)); if (f.indexOf(path.resolve(DOCS_DIR) + path.sep) === 0) shell.showItemInFolder(f); } catch (e) {}
  },
  dataDir: DATA_DIR,
  docsDir: DOCS_DIR
});
