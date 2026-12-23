const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const windowSecurity = require('./window-security.cjs');
test('desktop keeps renderer isolated and sandboxed', () => {
  const main = fs.readFileSync(__dirname + '/main.cjs', 'utf8');
  assert.deepEqual(windowSecurity, {
    contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true,
  });
  assert.match(main, /\.\.\.windowSecurity/);
  assert.match(main, /require\('\.\/window-security\.cjs'\)/);
});
