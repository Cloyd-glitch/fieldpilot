const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: {
    contextIsolation: true, nodeIntegration: false, sandbox: true,
  } });
  try {
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(
      '<!doctype html><h1>Test receipt</h1><p>Total paid: ₱225.90</p>'));
    assert.equal(await win.webContents.executeJavaScript('typeof require'), 'undefined');
    assert.match(await win.webContents.executeJavaScript('document.body.innerText'), /225\.90/);
    const pdf = await win.webContents.printToPDF();
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    console.log('P8-4 and PDF generation smoke checks passed.');
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
});
