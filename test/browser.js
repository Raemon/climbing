// Shared Playwright bootstrap: opens the built page with three.js served from vendor/.
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
async function open(opts) {
  opts = opts || {};
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: opts.w || 1280, height: opts.h || 720 }, deviceScaleFactor: 1 });
  const logs = [];
  page.on('console', (m) => { const t = m.text(); logs.push(m.type() + ': ' + t); if (opts.verbose || m.type() === 'error' || m.type() === 'warning') console.log('[page ' + m.type() + ']', t.slice(0, 1500)); });
  page.on('pageerror', (e) => { logs.push('pageerror: ' + e.message); console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); });
  await page.route('**/*', (route) => {
    const u = route.request().url();
    if (u.includes('three.min.js')) return route.fulfill({ path: path.join(ROOT, 'vendor', 'three.min.js'), contentType: 'application/javascript' });
    if (u.startsWith('file:')) return route.continue();
    return route.abort();
  });
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForFunction(() => window.PA && (window.PA.game || document.getElementById('fatal').style.display === 'flex'), null, { timeout: 60000 });
  return { browser, page, logs, shot: (name) => page.screenshot({ path: path.join(ROOT, 'test', 'out', name + (process.env.ERA ? '_' + process.env.ERA : '') + '.png'), timeout: 120000 }) };
}
module.exports = { open, ROOT };
