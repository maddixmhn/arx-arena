export const order = ['trend','support','resistance','swing','zone'];
export function split(votes) {
  const up = votes.filter(x => x > 0).length, down = votes.filter(x => x < 0).length;
  return { up, down, share: up + down ? up / (up + down) : 0.5 };
}
export function status(close, now, failed, fa) {
  if (!close) return failed ? (fa ? 'داده در دسترس نیست. دوباره تلاش می‌کنم.' : 'No data. Retrying.') : (fa ? 'در انتظار قیمت…' : 'Waiting for prices…');
  const stale = failed || now >= close + 330000;
  const stamp = new Date(close).toISOString().slice(0,16).replace('T',' ');
  return (stale ? (fa ? 'بدون دادهٔ تازه از ' : 'No new data since ') : (fa ? 'آخرین بسته شدن ' : 'Last close ')) + '\u2066' + stamp + ' UTC\u2069';
}
export function strokes(lines, elapsed, reduced) {
  return order.flatMap((id,i) => {
    const progress = reduced ? 1 : Math.min(1, (elapsed-i*1800)/1250);
    return lines[id] && progress > 0 ? [{ id, progress }] : [];
  });
}
