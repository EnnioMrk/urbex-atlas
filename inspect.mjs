import { chromium } from 'playwright-core';
const b = await chromium.launch({executablePath:'/usr/bin/chromium', headless:true, args:['--no-sandbox']});
const p = await b.newPage({viewport:{width:1440,height:900}});
p.on('console',m=>console.log('console',m.type(),m.text().slice(0,200)));
p.on('pageerror',e=>console.log('pageerror',String(e).slice(0,300)));
await p.goto('http://127.0.0.1:8799/',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(3000);
const r = await p.evaluate(()=>{
  const m=window.__map, s=window.__state;
  return {
    filtered:s.filtered.length,
    features:m.getSource('sites')?._data?.features?.length ?? null,
    layers:m.getStyle().layers.map(l=>l.id),
    clusters:m.queryRenderedFeatures({layers:['clusters']}).length,
    points:m.queryRenderedFeatures({layers:['points']}).length,
    zoom:m.getZoom(), center:m.getCenter()
  };
});
console.log(JSON.stringify(r,null,1));
await b.close();
