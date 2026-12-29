// Standalone, offline browser fixture. Run from repository root.
import { readFileSync, writeFileSync } from 'node:fs';
import { study } from '../engine/live.mjs';
const read=file=>readFileSync('web/'+file,'utf8');
const now=Math.floor(Date.now()/300000)*300000;
const bars=Array.from({length:48},(_,i)=>{
  const open=100+i/12+Math.sin(i*.65),close=100+(i+1)/12+Math.sin((i+1)*.65);
  return {time:now-(48-i)*300000,open,close,high:Math.max(open,close)+.25,low:Math.min(open,close)-.25,volume:i};
});
const data={bars,reading:study(bars)};
const modules=['core','robot-core','live-core','router','settings','crew','live'];
const code=modules.map(name=>{
  const file=read(name+'.js');
  const names=[...file.matchAll(/export (?:async )?(?:function|const|let|class) (\w+)/g)].map(m=>m[1]);
  return 'modules["'+name+'"]=(()=>{\n'+file.replace(/^import (.*) from '\.\/(.*)\.js';/gm,'const $1=modules["$2"];').replace(/^export /gm,'')+'\nreturn {'+names+'}})();';
}).join('\n');
const html=read('live.html').replace('/mark.svg','data:image/svg+xml;base64,'+Buffer.from(read('mark.svg')).toString('base64'))
  .replace(/<link[^>]+>/g,'').replace('/vendor/klinecharts.js','data:text/javascript;base64,'+Buffer.from(read('vendor/klinecharts.js')).toString('base64'))
  .replace('<body>','<style>'+[read('base.css'),read('live.css')].join('\n').replace(/url\(\/(.*?)\)/g,(_,p)=>'url(data:font/woff2;base64,'+Buffer.from(readFileSync('web/'+p)).toString('base64')+')')+'</style><body><small>DEMO · نمایشی</small>')
  .replace('<script type="module" src="/live.js"></script>',()=>`<script type="module">
const modules={harness:null};
const localStorage={getItem(k){return this[k]??null},setItem(k,v){this[k]=v}};
const fetch=async path=>{if(path.startsWith('/api/live'))return Response.json(${JSON.stringify(data)});
if(path.startsWith('/api/news'))return Response.json({items:[{source:'Demo',title:'Demo'}]});throw Error()};
${code}
</script>`);
writeFileSync('crew-demo.html',html);
