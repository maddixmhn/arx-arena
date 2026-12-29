import { journal, facts, compare, testTrend } from './live-core.js';
import { settings, providers } from './settings.js';
import { figure, consult } from './crew.js';
import harness from './harness.js';
import { $, el, svg, load, save, money, signed } from './core.js';
import { check } from './robot-core.js';
import { order, strokes, status, split } from './live-core.js';

const fa = new URLSearchParams(location.search).get('lang') === 'fa';
const t = (en, persian) => fa ? persian : en;
const set = (id, value) => { if ($(id).textContent !== value) $(id).textContent = value; };
document.documentElement.lang = t('en','fa');
document.documentElement.dir = t('ltr','rtl');
document.title = t('Live chart','نمودار زنده') + ' · ARX Arena';
set('desk', t('Desk','میز کار'));
set('lang', t('فارسی','English'));
$('lang').href = t('?lang=fa','?lang=en');
settings(t);
$('router').onclose=()=>{speak();};
const book=journal({symbol:'BTC',period:'5m',line:null,result:'',note:load('crewNote',''),away:[]});
const interval=()=>({'5m':300000,'15m':900000,'1h':3600000})[book.state.period];
const feed=(symbol=book.state.symbol)=>'/api/live?symbol='+symbol+'USDT&frame='+book.state.period;
let generation=0,timer,member=0,query=0;

const names = {
  trend:t('Trend','روند'), support:t('Support','حمایت'), resistance:t('Resistance','مقاومت'),
  swing:t('Swing','نوسان'), zone:t('Watch zone','محدوده')
};
const reasons = {
  trend:t('The closes are 24 bars apart.','فاصلهٔ دو قیمت پایانی ۲۴ کندل است.'),
  support:t('The lowest price in the previous 24 candles.','کمترین قیمت در ۲۴ کندل قبلی.'),
  resistance:t('The highest price in the previous 24 candles.','بیشترین قیمت در ۲۴ کندل قبلی.'),
  swing:t('Adjacent candles confirm these two turns.','کندل‌های دو طرف، این دو چرخش را تأیید می‌کنند.'),
  zone:t('I watch half an average candle range on each side of the nearer level.','دو طرف سطح نزدیک‌تر را به اندازهٔ نصف میانگین دامنهٔ کندل‌ها زیر نظر دارم.')
};
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const axis = {tickText:{color:'#aaa'},axisLine:{show:false},tickLine:{show:false}};
const chart = window.klinecharts.init($('chart'), {styles:{
  grid:{horizontal:{color:'#242424'},vertical:{show:false}},
  candle:{tooltip:{showRule:'none'},priceMark:{show:false}},
  xAxis:axis,yAxis:axis
}});
chart.setTimezone('UTC');
chart.setPriceVolumePrecision(2,2);
let reading, bars, close, failed = false, selected = 'trend', question, start, frame, pinned = false;
function explain(id) {
  const values = [...new Set(reading.lines[id].map(p => money(p.value)))];
  return names[id] + ' · ' + values.join(t(' → ',' ← ')) + ' — ' + reasons[id];
}
function answer() {
  const {daily,invalid,rising} = reading;
  const today = daily == null ? t('No midnight candle.','کندل نیمه‌شب موجود نیست.') :
    t('Since midnight UTC ','از نیمه‌شب به وقت جهانی ') + signed(daily) + '. ' + $('change').textContent;
  const wrong = (rising ? t('A close below ','بسته شدن زیر ') : t('A close above ','بسته شدن بالای ')) + money(invalid) +
    t(' would break the range against the trend.',' یعنی دامنه برخلاف روند شکسته شده است.');
  set('answer', [explain(selected),today,wrong][question] ?? '');
}
function select(id) {
  selected = id;
  set('reason', explain(id));
  for (const b of $('lines').children) b.setAttribute('aria-pressed', b.dataset.id === id);
  answer();
}
for (const id of order) {
  const choose = () => { if (!reading?.lines[id]) return; pinned = true; select(id); draw(); };
  $('lines').append(el('button',{data:{id},textContent:names[id],onclick:choose,onfocus:choose,onpointerenter:choose}));
}
function visibility(hidden) {
  $('robot').hidden = hidden;
  $('toggle').setAttribute('aria-expanded',!hidden);
  set('toggle',hidden ? t('Show robot','نمایش ربات') : t('Hide robot','پنهان کردن ربات'));
  save('liveHidden',hidden);
}
visibility(load('liveHidden',false));
$('toggle').onclick = () => visibility(!$('robot').hidden);
$('questions').append(el('b',{id:'mood'}));
[t('Why this line?','چرا این خط؟'),t('What changed today?','امروز چه تغییری کرد؟'),t('What would prove you wrong?','چه چیزی نظرت را رد می‌کند؟')].forEach((textContent,i) =>
  $('questions').append(el('button',{textContent,onclick:()=>{ question=i; pinned=true; answer(); }})));
$('questions').append(el('a',{href:'/arena',textContent:t('Open game','بازی')}));

function draw() {
  if (!reading) return;
  cancelAnimationFrame(frame);
  const elapsed = performance.now()-start;
  const visible = strokes(reading.lines,elapsed,motion.matches || pinned);
  const active = visible.at(-1)?.id;
  if (!pinned && active && selected !== active) select(active);
  const shapes = [];
  let tip;
  for (const {id,progress} of visible) {
    const [a,b] = chart.convertToPixel(reading.lines[id],{paneId:'candle_pane'});
    if (!a || !b) continue;
    const x = a.x+(b.x-a.x)*progress, y = a.y+(b.y-a.y)*progress;
    const style = {stroke:'#fff','stroke-width':id === selected ? 2 : 1,opacity:id === selected ? 1 : .6};
    if (id === 'zone') shapes.push(svg('rect',{...style,x:a.x,y:b.y,width:x-a.x,height:a.y-b.y,fill:'#ffffff18'}));
    else shapes.push(svg('line',{...style,x1:a.x,y1:a.y,x2:x,y2:y,'stroke-dasharray':['support','resistance'].includes(id)?'5 4':'none'}));
    if(id===selected && progress<1) tip={x,y:id==='zone'?b.y:y};
    if (id === selected) shapes.push(svg('circle',{cx:x,cy:id==='zone'?b.y:y,r:5,stroke:'#111',fill:'white'}));
  }
  if(book.state.line!=null){
    const y=chart.convertToPixel([{timestamp:bars.at(-1).time,value:book.state.line}],{paneId:'candle_pane'})[0]?.y;
    if(Number.isFinite(y)) shapes.push(svg('line',{x1:0,x2:'100%',y1:y,y2:y,stroke:'white','stroke-dasharray':'2 4','stroke-width':2}));
  }
  walk(tip,shapes);
  $('ink').replaceChildren(...shapes);
  if (!motion.matches && !pinned && elapsed < 8600) frame=requestAnimationFrame(draw);
}
function fit() {
  chart.resize();
  if (!bars) return;
  chart.setOffsetRightDistance(14);
  chart.setBarSpace(Math.min(40, ($('stage').clientWidth-92)/bars.length));
  chart.scrollToRealTime();
  requestAnimationFrame(draw);
}
new ResizeObserver(fit).observe($('stage'));
motion.onchange = draw;
function refreshStatus() {
  const message = status(close,Date.now(),failed,fa,interval());
  set('status',message);
  set('empty',close ? '' : t('Waiting for closed candles','در انتظار کندل‌های بسته‌شده'));
  const asleep=!close || failed || Date.now() >= close+interval()+30000;
  document.body.classList.toggle('asleep',asleep);
  document.body.classList.toggle('broken',!!reading?.broken);
  set('mood',asleep ? t('[– –] Paused','[– –] مکث') :
    reading?.broken ? t('[! !] Break','[! !] شکست') : t('[• •] Watching','[• •] در حال بررسی'));
}
const memory = {support:{},resistance:{}};
async function update(data,version) {
  const next = data.bars.at(-1).time+interval();
  if (next <= close) return;
  const previous = reading;
  if (previous && !motion.matches) {
    // Wipe the old marks before changing the candle coordinates.
    await $('ink').animate([{clipPath:'inset(0 0 0 0)'},{clipPath:'inset(0 100% 0 0)'}],
      {duration:420,easing:'ease-in'}).finished.catch(()=>{});
    if(version!==generation) return;
    $('ink').replaceChildren();
  }
  pinned = $('lines').contains(document.activeElement);
  bars = data.bars;
  reading = data.reading;
  const changes = [];
  for (const id of ['support','resistance']) {
    const level = reading.lines[id][0].value;
    const result = await check({kind:'price',above:id==='resistance',level},async()=>({bars,market:{name:book.state.symbol}}),memory[id]);
    if (result.ring || memory[id].hit)
      changes.push(names[id] + t(' broke at ',' شکسته شد در ') + money(level));
    else if (previous && previous.lines[id][0].value !== level)
      changes.push(names[id] + ' ' + money(previous.lines[id][0].value) + t(' → ',' ← ') + money(level));
  }
  set('change',changes.join(' · ') || t('The close stayed inside the previous range.','قیمت پایانی در دامنهٔ قبلی ماند.'));
  close = next;
  set('price',money(bars.at(-1).close));
  const {up,down,share} = split(reading.votes);
  $('balance').hidden = $('tools').hidden = false;
  set('buyers',t('Buyers · higher closes ','خریداران · پایان بالاتر ') + up);
  set('sellers',t('Sellers · lower closes ','فروشندگان · پایان پایین‌تر ') + down);
  $('green').style.width = share*100+'%';
  $('stage').style.setProperty('--share',share*100+'%');
  speak(true);
  for (const b of $('lines').children) {
    b.hidden = !reading.lines[b.dataset.id];
    if (!b.hidden) b.setAttribute('aria-label',explain(b.dataset.id));
  }
  chart.applyNewData(bars.map(b=>({...b,timestamp:b.time})));
  start = performance.now();
  select(pinned && reading.lines[selected] ? selected : 'trend');
  fit();
}
async function poll(version=generation) {
  try {
    const r = await fetch(feed(),{signal:AbortSignal.timeout(14000)});
    if (!r.ok) throw Error();
    const data=await r.json();
    if(version!==generation) return;
    await update(data,version);
    failed = false;
  } catch { if(version===generation) failed = true; }
  if(version!==generation) return;
  refreshStatus();
  timer=setTimeout(()=>poll(version),15000);
}

const crew=[t('Watcher','دیده‌بان'),t('Reader','خبرخوان'),t('Doubter','منتقد'),t('Risk','ریسک'),t('Coach','مربی')];
const engine=t('Engine only','فقط موتور داخلی');
const symbols=['BTC','ETH','SOL'];
const stamp=time=>new Date(time).toISOString().slice(0,16).replace('T',' ')+' UTC';
const button=(textContent,onclick)=>el('button',{textContent,onclick});
function walk(tip,shapes){
  const w=$('track').clientWidth;
  const moving=tip && !motion.matches && !$('walker').hidden && !document.body.classList.contains('asleep');
  const position=(fa?4-member:member)+.5;
  const x=Math.max(0,Math.min(w-46,moving?tip.x-32:w*position/5-22));
  $('walker').classList.toggle('drawing',!!moving);
  $('walker').style.left=x+'px';
  if(moving) shapes.push(svg('path',{d:'M'+(x+32)+' 0 L'+tip.x+' '+tip.y,stroke:'#fff','stroke-width':1,opacity:.48}));
}
function speak(refresh=false){
  query++;
  const active=member>=0;
  $('walker').hidden=$('away').hidden=$('askCrew').hidden=!active;
  set('speaker',active?crew[member]:'');
  set('voice',active?engine+' · '+facts(member,reading,book.state.headline,t):t('Call a robot by name.','یک ربات را با نام صدا کن.'));
  $('askCrew').hidden=!active || !providers().length || !reading;
  for(const [i,b] of [...$('crew').children].entries()){
    b.setAttribute('aria-pressed',i===member);
    b.firstChild.style.visibility=book.state.away.includes(i)?'hidden':'';
  }
  $('walker').replaceChildren(active?figure(member):'');
  walk();
  if(!refresh || ![3,4].includes(member) || !$('actions').contains(document.activeElement)) actions();
}
crew.forEach((name,i)=>{
  const b=button(name,()=>{
    member=i;
    set('result',[book.state.result,book.state.note].filter(Boolean).join(' · '));
    if(book.state.away.includes(i)) act(t('Call ','فراخوانی ')+name,{away:book.state.away.filter(n=>n!==i)});
    else speak();
  });
  b.prepend(figure(i));
  $('crew').append(b);
});
set('away',t('Send away','مرخص کن'));
$('away').onclick=()=>{
  const away=[...book.state.away,member],name=crew[member];
  member=crew.findIndex((_,i)=>!away.includes(i));
  act(t('Sent away ','مرخص شد ')+name,{away});
};
set('askCrew',t('Ask model','از مدل بپرس'));
$('askCrew').onclick=async()=>{
  const id=++query;
  set('voice',t('Checking…','در حال بررسی…'));
  // Give the critic the opposing case before a choice, as in TradingAgents.
  const choices=[facts(member,reading,book.state.headline,t),explain(selected),facts(2,reading,book.state.headline,t),$('change').textContent];
  try{
    const reply=await consult(providers(),crew[member],choices,member===2||member===3,harness);
    if(query===id) set('voice',reply.by+' · '+reply.text);
  }catch{if(query===id) speak();}
};
function act(label,patch){
  const old=book.state;
  book.act(crew[member] && !patch.away?crew[member]+' · '+label:label,patch);
  render(old);
}
set('undo',t('↶ Undo','↶ واگرد'));
$('undo').onclick=()=>{
  const old=book.state;
  book.undo();
  if(old.away!==book.state.away) member=old.away.find(n=>!book.state.away.includes(n))??crew.findIndex((_,i)=>!book.state.away.includes(i));
  render(old);
};
function render(old={}){
  const s=book.state;
  save('crewNote',s.note);
  $('history').replaceChildren(...book.history.reverse().map(textContent=>el('li',{textContent})));
  $('undo').disabled=!book.history.length;
  set('result',[s.result,s.note].filter(Boolean).join(' · '));
  if(old.symbol!==s.symbol || old.period!==s.period){
    clearTimeout(timer); generation++;
    cancelAnimationFrame(frame);
    reading=bars=close=null; failed=false;
    memory.support={}; memory.resistance={};
    $('tools').hidden=$('balance').hidden=true;
    $('ink').replaceChildren();
    $('stage').style.setProperty('--share','50%');
    chart.clearData();
    document.querySelector('h1').textContent=s.symbol+' / USDT';
    set('price','');
    set('frame',({'5m':t('5 min','۵ دقیقه'),'15m':t('15 min','۱۵ دقیقه'),'1h':t('1 hour','۱ ساعت')})[s.period]+t(' · Binance',' · بایننس'));
    refreshStatus();
    poll();
  } else draw();
  speak();
}
async function request(path,apply){
  const before=book.state,caller=member;
  set('result',t('Checking…','در حال بررسی…'));
  try{
    const r=await fetch(path,{signal:AbortSignal.timeout(14000)});
    if(!r.ok) throw Error();
    const data=await r.json();
    if(before===book.state && caller===member) apply(data);
  }catch{if(before===book.state && caller===member) set('result',t('No data. Try again.','داده نرسید. دوباره تلاش کن.'));}
}
function actions(){
  const area=$('actions'),s=book.state;
  area.replaceChildren();
  if(member<0) return;
  const add=(label,fn)=>area.appendChild(button(label,fn));
  if(member===0){
    for(const symbol of symbols) add(symbol,()=>act(symbol,{symbol,line:null,result:''})).disabled=s.symbol===symbol;
    for(const [period,label] of [['5m',t('5 min','۵ دقیقه')],['15m',t('15 min','۱۵ دقیقه')],['1h',t('1 hour','۱ ساعت')]])
      add(label,()=>act(label,{period,line:null,result:''})).disabled=s.period===period;
    if(bars) add(t('Mark close','خط قیمت پایانی'),()=>{
      const line=bars.at(-1).close;
      act(t('Marked ','خط در ')+money(line),{line});
    });
  }
  if(member===1) add(t('Read crypto news','اخبار رمزارز'),()=>request('/api/news?topic=crypto',data=>{
    const item=data.items[0];
    act(t('Read ','خواندم ')+item.source,{headline:item,result:item.source+' · '+item.title});
  }));
  if(member===2 && bars){
    add(t('Test trend','آزمون روند'),()=>{
      const {hits,total}=testTrend(bars);
      act(t('Tested trend','آزمون روند'),{result:t('Same direction on the next bar, hits / forecasts: ','ادامهٔ جهت در کندل بعدی، درست از کل پیش‌بینی‌ها: ')+hits+' / '+total+' · '+stamp(close)});
    });
    for(const symbol of symbols.filter(x=>x!==s.symbol))
      add(t('Compare ','مقایسه با ')+symbol,()=>request(feed(symbol),data=>{
        const pair=compare(bars,data.bars);
        if(!pair) throw Error();
        act(s.symbol+' / '+symbol,{result:s.symbol+' '+signed(pair[0])+' · '+symbol+' '+signed(pair[1])+' · '+stamp(pair[2])+' → '+stamp(pair[3])});
      }));
  }
  if(member===3 && reading){
    const label=t('Units','تعداد واحد'),units=el('input',{type:'number',min:0,step:'any',ariaLabel:label,placeholder:label});
    area.append(units);
    add(t('Calculate loss','محاسبهٔ زیان'),()=>{
      const size=units.valueAsNumber,loss=size*Math.abs(bars.at(-1).close-reading.invalid);
      if(!(size>0 && Number.isFinite(loss))) {set('result',t('Enter a positive size.','تعداد مثبت وارد کن.'));units.focus();return;}
      act(size+' × '+s.symbol,{result:t('Before costs at ','پیش از هزینه در ')+money(reading.invalid)+' · −'+money(loss)+' USDT'});
    });
  }
  if(member===4){
    const label=t('Private note','یادداشت شخصی'),note=el('input',{ariaLabel:label,placeholder:label,maxLength:500,value:s.note});
    area.append(note);
    add(t('Save note','ذخیرهٔ یادداشت'),()=>{if(note.value.trim()) act(label,{note:note.value.trim()});});
  }
}
render();
setInterval(refreshStatus,5000);
