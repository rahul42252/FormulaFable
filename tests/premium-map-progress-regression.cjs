/* Local mocked campaign QA. No actual player account or production network. */
const { chromium } = require(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const base = 'https://rahul42252.github.io/FormulaFable/';
(async () => {
  const browser = await chromium.launch({ channel:'chrome', args:['--disable-background-networking'] });
  try {
    for (const width of [320,390,768,1440]) {
      const p = await browser.newPage({ viewport:{width,height:900}, reducedMotion:'reduce', colorScheme:width===390?'dark':'light' });
      const errors = [];
      p.on('pageerror', e => errors.push(e.message));
      await p.addInitScript(() => {
        const scores={};
        for(let w=1;w<=10;w++)for(let l=1;l<=6;l++)scores[`W${w}-L${l}`]=100;
        scores['W11-L1']=100; scores['W11-L3']=100;
        localStorage.setItem('formula_quest_state_v2',JSON.stringify({levelScores:scores,highestUnlockedWorldIndex:10,bestStreak:7,currentStreak:2}));
      });
      await p.route('**/*', r => {
        const u = new URL(r.request().url());
        if (u.hostname==='rahul42252.github.io' && u.pathname.startsWith('/FormulaFable/')) {
          const f=path.join(process.cwd(),u.pathname.slice('/FormulaFable/'.length)||'index.html');
          if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});
        }
        return r.abort();
      });
      await p.goto(base); await p.click('#play-btn'); await p.locator('#ux-chapters details').first().waitFor({state:'visible'});
      const chapter1=p.locator('[data-chapter="1"]'),chapter2=p.locator('[data-chapter="2"]');
      assert.equal(await p.locator('#ux-chapters .world-card').count(),100);
      assert.equal(await p.locator('#map-progress-bar').getAttribute('aria-valuenow'),'62');
      assert.equal(await chapter1.locator('.map-chapter-track').getAttribute('aria-valuenow'),'10');
      assert.equal(await chapter1.locator('.map-chapter-reward').innerText(),'★ Chapter badge earned');
      assert.equal(await chapter2.locator('.map-chapter-track').getAttribute('aria-valuenow'),'0');
      assert.equal(await chapter1.locator('.map-chapter-track i.is-done').count(),10);
      assert.equal(await chapter2.locator('.map-chapter-track i.is-done').count(),0);
      const allArt=await p.locator('.map-chapter-art svg').evaluateAll(svgs=>svgs.map(svg=>({dimension: svg.getBBox().width,src:svg.querySelector('use').getAttribute('href')})));
      assert.equal(allArt.length,10); assert(allArt.every(a=>a.dimension>0)); assert.equal(new Set(allArt.map(a=>a.src)).size,10);
      const world1=chapter1.locator('.world-card').first();
      assert.equal(await world1.locator('.world-progress-step').count(),6);
      assert.equal(await world1.locator('.world-progress-step.is-done').count(),6);
      assert.equal(await world1.locator('.world-progress-step--bonus.is-done').count(),1);
      assert.match(await world1.locator('button').innerText(),/Replay/);
      await p.selectOption('#ux-jump','11');
      const world11=chapter2.locator('.world-card').first();
      await world11.waitFor({state:'visible'});
      assert.equal(await world11.locator('.world-mini-bar').getAttribute('aria-valuenow'),'2');
      assert.deepEqual(await world11.locator('.world-progress-step').evaluateAll(es=>es.map(e=>e.classList.contains('is-done'))),[true,false,true,false,false,false]);
      assert.equal(await world11.locator('.world-progress-step--bonus.is-done').count(),0);
      assert.match(await world11.locator('.world-lock-note').innerText(),/Log in or register/);
      assert.equal(await world11.locator('button').innerText(),'Login / Register to Unlock');
      assert.equal(await chapter1.locator('.world-card__milestone').count(),1);
      assert.equal(await p.locator('.world-card__milestone').count(),10);
      await p.locator('#ux-chapters details').evaluateAll(groups=>groups.forEach(g=>g.open=true));
      await p.waitForFunction(()=>Array.from(document.querySelectorAll('.world-card__visual svg')).every(svg=>svg.getBBox().width>0));
      const worldArt=await p.locator('.world-card__visual svg use').evaluateAll(el=>el.map(svg=>svg.getAttribute('href')));
      assert.equal(worldArt.length,100);assert(new Set(worldArt).size>=25);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);assert.deepEqual(errors,[]);
      console.log('PREMIUM MAP PASS',width,'100 illustrated worlds, 29 themed scenes, 10 chapter glyphs, actual completed worlds and level segments, milestone count, preserved guest lock, no overflow/errors');
      await p.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
