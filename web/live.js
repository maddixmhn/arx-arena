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
set('frame', t('5 min · Binance','۵ دقیقه · بایننس'));
const names = {
  trend:t('Trend','روند'), support:t('Support','حمایت'), resistance:t('Resistance','مقاومت'),
  swing:t('Swing','نوسان'), zone:t('Watch zone','محدوده')
};
const reasons = {
  trend:t('The two closes are two hours apart.','فاصلهٔ این دو قیمت پایانی دو ساعت است.'),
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
  for (const {id,progress} of visible) {
    const [a,b] = chart.convertToPixel(reading.lines[id],{paneId:'candle_pane'});
    if (!a || !b) continue;
    const x = a.x+(b.x-a.x)*progress, y = a.y+(b.y-a.y)*progress;
    const style = {stroke:'#fff','stroke-width':id === selected ? 2 : 1,opacity:id === selected ? 1 : .6};
    if (id === 'zone') shapes.push(svg('rect',{...style,x:a.x,y:b.y,width:x-a.x,height:a.y-b.y,fill:'#ffffff18'}));
    else shapes.push(svg('line',{...style,x1:a.x,y1:a.y,x2:x,y2:y,'stroke-dasharray':['support','resistance'].includes(id)?'5 4':'none'}));
    if (id === selected) shapes.push(svg('circle',{cx:x,cy:id==='zone'?b.y:y,r:5,stroke:'#111',fill:'white'}));
  }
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
  const message = status(close,Date.now(),failed,fa);
  set('status',message);
  set('empty',close ? '' : t('BTC / USDT · Waiting for closed candles','در انتظار کندل‌های بسته‌شدهٔ بیت‌کوین'));
  set('mood',failed || Date.now() >= close+330000 ? t('[– –] Paused','[– –] مکث') :
    reading?.broken ? t('[! !] Break','[! !] شکست') : t('[• •] Watching','[• •] در حال بررسی'));
}
const memory = {support:{},resistance:{}};
async function update(data) {
  const next = data.bars.at(-1).time+300000;
  if (next <= close) return;
  const previous = reading;
  if (previous && !motion.matches) {
    // Wipe the old marks before changing the candle coordinates.
    await $('ink').animate([{clipPath:'inset(0 0 0 0)'},{clipPath:'inset(0 100% 0 0)'}],
      {duration:420,easing:'ease-in'}).finished.catch(()=>{});
    $('ink').replaceChildren();
  }
  pinned = $('lines').contains(document.activeElement);
  bars = data.bars;
  reading = data.reading;
  const changes = [];
  for (const id of ['support','resistance']) {
    const level = reading.lines[id][0].value;
    const result = await check({kind:'price',above:id==='resistance',level},async()=>({bars,market:{name:'BTC'}}),memory[id]);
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
  for (const b of $('lines').children) {
    b.hidden = !reading.lines[b.dataset.id];
    if (!b.hidden) b.setAttribute('aria-label',explain(b.dataset.id));
  }
  chart.applyNewData(bars.map(b=>({...b,timestamp:b.time})));
  start = performance.now();
  select(pinned && reading.lines[selected] ? selected : 'trend');
  fit();
}
async function poll() {
  try {
    const r = await fetch('/api/live',{signal:AbortSignal.timeout(14000)});
    if (!r.ok) throw Error();
    await update(await r.json());
    failed = false;
  } catch { failed = true; }
  refreshStatus();
  setTimeout(poll,15000);
}
refreshStatus();
setInterval(refreshStatus,5000);
poll();
