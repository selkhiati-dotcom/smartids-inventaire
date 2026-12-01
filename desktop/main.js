/* SmartIDS Inventaire — wrapper Electron (Windows).
   Charge le meme www/ que l'app Android. La persistance fichier est fournie par
   preload.js qui emule window.Capacitor.Plugins.Filesystem avec l'API Node fs.

   IMPORTANT : sandbox:false est OBLIGATOIRE. Depuis Electron 20 le preload est
   sandboxe par defaut et ne peut pas charger 'fs' : en v1.3.0 le pont fichier ne se
   chargeait pas et l'app retombait silencieusement sur le stockage navigateur.
   Le contenu charge est uniquement local (www/), contextIsolation reste actif. */
'use strict';
const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');

/* Une seule instance : deux fenetres ecrivant le meme inventaire = risque de conflit. */
if (!app.requestSingleInstanceLock()) { app.quit(); }

/* Racine de test isolee (auto-test) : ne touche JAMAIS les vrais dossiers de l'utilisateur. */
const TEST_ROOT = process.env.SMARTIDS_TEST_ROOT || '';
if (TEST_ROOT) app.setPath('userData', path.join(TEST_ROOT, 'profile'));
function docsDir() { return TEST_ROOT ? path.join(TEST_ROOT, 'Documents') : app.getPath('documents'); }
function dataDir() { return TEST_ROOT ? path.join(TEST_ROOT, 'AppData') : path.join(app.getPath('appData'), 'SmartIDS-Inventaire'); }

let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1000,
    height: 720,
    minWidth: 480,
    minHeight: 600,
    autoHideMenuBar: true,
    show: !process.env.SMARTIDS_SELFTEST,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      /* chemins Windows reels (gere Documents redirige vers OneDrive) */
      additionalArguments: [
        '--smartids-docs=' + docsDir(),
        '--smartids-data=' + dataDir()
      ]
    }
  });
  Menu.setApplicationMenu(null);
  win.webContents.on('preload-error', function (e, p, err) {
    console.error('PRELOAD-ERROR:', err && err.message);
  });
  win.loadFile(path.join(__dirname, 'www', 'index.html'));

  /* Auto-test (CI / maintenance) : SMARTIDS_SELFTEST=1 -> verifie le pont fichier. */
  if (process.env.SMARTIDS_SELFTEST) {
    win.webContents.on('did-finish-load', function () {
      win.webContents.executeJavaScript(process.env.SMARTIDS_SELFTEST_JS || 'JSON.stringify({fs:!!(window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.Filesystem)})')
        .then(function (r) { console.log('SELFTEST:', r); app.quit(); })
        .catch(function (e) { console.log('SELFTEST-ERROR:', e && e.message); app.exit(1); });
    });
  }
}

app.on('second-instance', function () { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(createWindow);
app.on('window-all-closed', function () { app.quit(); });
