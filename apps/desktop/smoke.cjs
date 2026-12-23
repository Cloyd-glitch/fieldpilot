const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const windowSecurity = require('./window-security.cjs');
const timeout = setTimeout(() => {
  console.error('Desktop smoke test timed out.');
  app.exit(1);
}, 30000);
app.whenReady().then(async () => {
  try {
    const win = new BrowserWindow({ show: false, webPreferences: windowSecurity });
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(
      '<!doctype html><h1>Test receipt</h1><p>Total paid: ₱225.90</p>'));
    assert.equal(await win.webContents.executeJavaScript('typeof require'), 'undefined');
    assert.equal(await win.webContents.executeJavaScript('typeof process'), 'undefined');
    assert.match(await win.webContents.executeJavaScript('document.body.innerText'), /225\.90/);
    const pdf = await win.webContents.printToPDF({ printBackground: true });
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    assert.ok(pdf.length > 100);
    console.log('P8-4 and PDF generation smoke checks passed.');
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  } finally {
    clearTimeout(timeout);
  }
});
