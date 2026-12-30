import test from 'node:test';
import assert from 'node:assert/strict';
import { plan, pnl, touched, trade, stats, toCSV, readBackup } from '../web/journal-core.js';

const base = { market: 'XYZ', t: 100, side: 'long', entry: 100, stop: 98, target: 104, equity: 1000, risk: 1, fee: 0, size: 5 };
const legacy = { t: 10, market: 'XYZ', side: 'short', r: 2, why: 'gap' };

test('sizing and net return include both fees for either direction', () => {
  for (const d of [1,-1]) {
    const p = plan({ ...base, side: d === 1 ? 'long' : 'short', stop: 100-2*d, target: 100+4*d, fee: 0.1 });
    assert.equal(p.budget, 10);
    assert.ok(Math.abs(pnl(p,p.stop)+10) < 1e-10);
    assert.equal(p.reward, pnl(p,p.target));
    assert.equal(p.notional, p.size*100);
    assert.equal(p.leverage, p.notional/1000);
    assert.equal(p.breakeven, 1000/(10+p.reward));
    assert.equal(touched(p,p.stop), 'stop');
    assert.equal(touched(p,p.target+d), 'target');
    assert.equal(touched(p,100), null);
    assert.equal(trade({ ...base, ...p, closed: 101, exit: p.stop }).r, -1);
  }
  const open = plan({ ...base, target: null });
  assert.equal(open.size, 5);
  assert.equal(open.reward, null);
  assert.equal(touched(open,200), null);
});
test('reject wrong side, invalid prices, fees, risk and unprofitable target', () => {
  for (const patch of [{side:'short'}, {side:'buy'}, {stop:100}, {stop:101}, {entry:0}, {stop:-1}, {target:99}, {target:101,fee:1}, {equity:0}, {risk:6}, {risk:0}, {fee:-1}, {fee:6}, {fee:NaN}])
    assert.throws(() => plan({ ...base, ...patch }));
  assert.throws(() => touched(base,0));
});
test('legacy and new results share chronological drawdown and safe grouping', () => {
  const loss = trade({ ...base, closed: 150, exit:98, tag:'__proto__' });
  const s = stats([loss, trade(base), legacy, {...legacy,t:200,r:-2}], t => t < 100 ? 'Mon' : 'Tue');
  assert.deepEqual([s.n,s.wins,s.total,s.dd],[3,1,-1,3]);
  assert.deepEqual(s.groups.tag.get('__proto__'), {n:1,total:-1});
  assert.equal(s.groups.market.get('XYZ').n,3);
  assert.equal(s.groups.weekday.get('Tue').total,-3);
  assert.equal(stats([]).dd,0);
});
test('restore only known fields, recalculate returns, reject malformed files atomically', () => {
  const restore = (...trades) => readBackup(JSON.stringify({app:'ARX-Arena',trades}));
  const [old, item] = restore(legacy, {...base,why:[],tag:'x'.repeat(70),net:90,r:90,exit:104,closed:120,unknown:true});
  assert.equal(old.r,2);
  assert.equal(item.net,20);
  assert.equal(item.r,2);
  assert.equal(item.tag.length,60);
  assert.equal(item.why,'');
  assert.ok(!('unknown' in item));
  assert.deepEqual(restore(trade(base)),[trade(base)]);
  for (const patch of [{t:-1},{market:[]},{size:'1'},{exit:1},{closed:1,exit:2},{entry:'1'},{fee:'1'}])
    assert.throws(() => restore(legacy,{...base,...patch}));
  for (const raw of ['{','{}','[]','null']) assert.throws(() => readBackup(raw));
  assert.throws(() => restore({...legacy,r:'1'}));
  assert.throws(() => restore(...Array(5001).fill(legacy)));
});
test('CSV quotes free text and blocks formulas without changing numeric losses', () => {
  const csv = toCSV([{...legacy,why:' =A1,"x"\n',tag:'+formula',r:-1}]);
  assert.ok(csv.includes('"\' =A1,""x""\n"'));
  assert.ok(csv.includes('"\'+formula"'));
  assert.ok(csv.endsWith(',-1'));
  assert.match(csv,/1970-01-01T/);
});
