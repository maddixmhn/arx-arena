export const order = ['trend','support','resistance','swing','zone'];
export function split(votes) {
  const up = votes.filter(x => x > 0).length, down = votes.filter(x => x < 0).length;
  return { up, down, share: up + down ? up / (up + down) : 0.5 };
}
export function status(close, now, failed, fa, interval=300000) {
  if (!close) return failed ? (fa ? 'داده در دسترس نیست. دوباره تلاش می‌کنم.' : 'No data. Retrying.') : (fa ? 'در انتظار قیمت…' : 'Waiting for prices…');
  const stale = failed || now >= close + interval + 30000;
  const stamp = new Date(close).toISOString().slice(0,16).replace('T',' ');
  return (stale ? (fa ? 'بدون دادهٔ تازه از ' : 'No new data since ') : (fa ? 'آخرین بسته شدن ' : 'Last close ')) + '\u2066' + stamp + ' UTC\u2069';
}
export function strokes(lines, elapsed, reduced) {
  return order.flatMap((id,i) => {
    const progress = reduced ? 1 : Math.min(1, (elapsed-i*1800)/1250);
    return lines[id] && progress > 0 ? [{ id, progress }] : [];
  });
}

export function journal(initial) {
  const entries = [];
  let state = initial;
  return {
    get state(){return state;},
    get history(){return entries.map(x=>x.label);},
    act(label,patch){entries.push({label,state}); state={...state,...patch};},
    undo(){state=entries.pop()?.state ?? state;}
  };
}

// A one-step persistence test. A tie gives no forecast.
export function testTrend(bars) {
  let hits=0, total=0;
  for(let i=2;i<bars.length;i++){
    const prediction=Math.sign(bars[i-1].close-bars[i-2].close);
    if (!prediction) continue;
    total++;
    if (prediction===Math.sign(bars[i].close-bars[i-1].close)) hits++;
  }
  return {hits,total};
}
export function compare(a,b) {
  const other=new Map(b.map(x=>[x.time,x.close]));
  const common=a.filter(x=>other.has(x.time));
  if(common.length<2) return null;
  const first=common[0],last=common.at(-1);
  return [last.close/first.close-1,other.get(last.time)/other.get(first.time)-1,first.time,last.time];
}
export function facts(i,r,headline,t) {
  if(i===1) return headline ? headline.source+' · '+headline.title : t('I have no headline.','خبری در دست ندارم.');
  if(i===4) return t('Set a ten-minute timer. Write down what would change your mind.','ده دقیقه وقت بگذار. بنویس چه چیزی نظرت را عوض می‌کند.');
  if(!r) return t('Waiting for closed candles.','منتظر کندل بسته‌شده‌ام.');
  if(i===2) return (r.rising?t('What if we close below ','اگر پایین‌تر از این سطح بسته شویم چه؟ '):t('What if we close above ','اگر بالاتر از این سطح بسته شویم چه؟ '))+r.invalid+' USDT';
  if(i===3) return t('Loss per unit at the opposite level, before costs: ','زیان هر واحد تا سطح مقابل، پیش از هزینه‌ها: ')+
    Number(Math.abs(r.lines.trend[1].value-r.invalid).toPrecision(6))+' USDT';
  const {up,down}=split(r.votes);
  return t('I counted higher / lower closes: ','تعداد پایان‌های بالاتر و پایین‌تر: ')+up+' ↑ · '+down+' ↓';
}
