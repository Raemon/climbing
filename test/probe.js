// usage: node test/probe.js <script.js>  — the script exports async (page, shot, util) => {}
'use strict';
const path = require('path');
const { open } = require('./browser');
(async () => {
  const { browser, page, shot } = await open({ verbose: !!process.env.VERBOSE, w: +process.env.W || 1280, h: +process.env.H || 720 });
  try { await require(path.resolve(process.argv[2]))(page, shot); } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
