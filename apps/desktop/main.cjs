const { app, BrowserWindow, dialog, ipcMain, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');

const origin = 'http://localhost:3000';
const receipt = /^\/finance\/receipt\/[0-9a-f-]{36}$/i;
function allowed(raw) {
  try { return new URL(raw).origin === origin; } catch { return false; }
}
app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 1200, height: 800, backgroundColor: '#0f141b',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true,
      nodeIntegration: false, sandbox: true, webSecurity: true },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('did-finish-load', () => {
    if (allowed(win.webContents.getURL())) void win.webContents.executeJavaScript("document.documentElement.dataset.theme = 'dark'");
  });
  win.webContents.on('will-navigate', (event, url) => { if (!allowed(url)) event.preventDefault(); });
  win.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  ipcMain.handle('fieldpilot:save-receipt', async (event) => {
    const url = event.senderFrame?.url;
    if (event.sender !== win.webContents || !url || !allowed(url) || !receipt.test(new URL(url).pathname)) {
      throw new Error('Receipt page required');
    }
    const choice = await dialog.showSaveDialog(win, { defaultPath: 'fieldpilot-receipt.pdf',
      filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (choice.canceled || !choice.filePath) return false;
    const pdf = await win.webContents.printToPDF({ printBackground: true });
    await fs.writeFile(choice.filePath, pdf);
    return true;
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'FieldPilot', submenu: [{ role: 'reload' }, { role: 'quit' }] },
    { label: 'Navigate', submenu: [{ label: 'Finance console', accelerator: 'CommandOrControl+1',
      click: () => win.loadURL(origin + '/finance') }] },
  ]));
  win.loadURL(origin + '/developer');
});
app.on('window-all-closed', () => app.quit());
