import { chromium } from 'playwright-core';
const b = await chromium.launch({executablePath:'/usr/bin/chromium', headless:true, args:['--no-sandbox']});
const p = await b.newPage({viewport:{width:1440,height:900}});
await p.goto('http://127.0.0.1:8799/',{waitUntil:'networkidle'});
await p.waitForTimeout(2500);
await p.locator('.row').first().click();
await p.waitForTimeout(1800);
const r=await p.evaluate(()=>{
  const m=window.__map;
  return {
    selData:m.getSource('selected')._data,
    hasHalo:!!m.getLayer('selected-halo'),
    halo:m.queryRenderedFeatures({layers:['selected-halo']}).length,
    ring:m.queryRenderedFeatures({layers:['selected-ring']}).length,
    center:m.getCenter(), zoom:m.getZoom()
  };
});
console.log(JSON.stringify(r,null,1));
await b.close();
