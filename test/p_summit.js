// the scripted climber on every link of one place, in the real page, for several seeds (no drawing)
const inject = require('./gbot');
const PLACE = process.env.PLACE || 'summit', SEEDS = (process.env.SEEDS || '1,2,3,4,5,6,7,8').split(',').map(Number);
module.exports = async (page) => {
  await page.evaluate(() => { PA.debug.run(1); PA.debug.step(3); });
  await inject(page);
  for (const seed of SEEDS) {
    const r = await page.evaluate(({ seed, PLACE }) => {
      PA.debug.run(seed); PA.debug.step(3); PA.debug.place(PLACE); PA.debug.step(3);
      const out = [], n = PA.game.level.route.length;
      for (let i = 0; i < n; i++) {
        if (PA.game.state !== 'play') { PA.debug.run(seed); PA.debug.step(3); PA.debug.place(PLACE); PA.debug.step(3); }
        const q = window.__link(i); if (q.why) out.push(i + ':' + q.type + ':' + q.why);
        if (PA.game.level.route[i].type === 'gate') continue;
      }
      return { seed, n, fails: out };
    }, { seed, PLACE });
    console.log(JSON.stringify(r));
  }
};
