const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
test('desktop keeps renderer isolated and sandboxed', () => {
  const main = fs.readFileSync(__dirname + '/main.cjs', 'utf8');
  assert.match(main, /contextIsolation: true/);
  assert.match(main, /nodeIntegration: false/);
  assert.match(main, /sandbox: true/);
});
