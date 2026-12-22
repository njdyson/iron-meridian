// Desktop window for the game. The game itself is the same index.html the browser runs.
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!app.requestSingleInstanceLock()) app.quit();
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  const w = new BrowserWindow({ width: 1440, height: 860, minWidth: 900, minHeight: 600, backgroundColor: '#000000', title: 'Iron Meridian', show: false, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  w.once('ready-to-show', () => { w.maximize(); w.show(); });
  w.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && k.key === 'F11') { w.setFullScreen(!w.isFullScreen()); e.preventDefault(); } });
  w.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  w.webContents.on('will-navigate', e => e.preventDefault());
  w.loadFile(path.join(__dirname, 'index.html'), process.env.IM_STILL ? { query: { still: '1' } } : undefined);
  app.on('second-instance', () => { if (w.isMinimized()) w.restore(); w.focus(); });
});
app.on('window-all-closed', () => app.quit());
