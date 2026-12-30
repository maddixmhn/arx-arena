import test from 'node:test';
import assert from 'node:assert/strict';

class Node {
  constructor(tag) { this.tag = tag; }
  children = []; style = {}; value = ''; textContent = '';
  get valueAsNumber() { return this.value === '' ? NaN : Number(this.value); }
  setAttribute() {}
  append(...kids) {
    this.children.push(...kids);
    if (this.tag === 'select') this.value = this.children[0].value;
  }
  replaceChildren(...kids) { this.children = kids; }
  get text() { return this.textContent + this.children.map(c => c instanceof Node ? c.text : c).join(''); }
  all(tag) { return [this,...this.children.flatMap(c => c instanceof Node ? c.all(tag) : [])].filter(n => n.tag === tag); }
  click() { this.onclick?.(); }
  press(text) { this.all('button').find(b => b.text === text).click(); }
  submit(i = 0) { return this.all('form')[i].onsubmit({ preventDefault() {} }); }
}

globalThis.window = new EventTarget();
globalThis.document = { documentElement: {}, createElement: tag => new Node(tag), createElementNS: (_,tag) => new Node(tag) };
globalThis.localStorage = { getItem(k) { return this[k]; }, setItem(k,v) { this[k] = v; } };
const { boxes } = await import('../web/boxes.js');
const { understand } = await import('../web/brain.js');
function mount(key, extra = {}) {
  const body = new Node('div');
  body.api = boxes[key].make(body, { state: {}, symbol: () => 'ABC', changed() {}, ...extra });
  return body;
}

test('31 boxes, four bilingual panels and both agent shortcuts', () => {
  assert.equal(Object.keys(boxes).length,31);
  for (const name of ['size','journal','screen','filings']) {
    const box = mount(name);
    box.press('فارسی');
    assert.equal(box.all('section')[0].dir,'rtl');
    assert.match(box.all('label')[0].text,/[آ-ی]/);
    box.press('English');
    assert.equal(box.all('section')[0].dir,'ltr');
    box.api.stop();
  }
  assert.equal(understand('SEC filings').symbol, undefined);
  for (const [query,key] of [['screener','screen'],['غربالگر','screen'],['SEC filings','filings'],['گزارش‌های SEC','filings']])
    assert.equal(understand(query).box,key);
});

test('plan validates, saves once, updates an open journal, closes, deletes and restores', async t => {
  const journal = mount('journal'), size = mount('size',{state:{size:{account:1000,risk:1,entry:100,stop:102,target:104}}});
  t.after(() => journal.api.stop());
  size.submit();
  assert.match(size.text,/below entry/);
  assert.equal(localStorage.tlJournal,undefined);
  size.all('input')[2].value = 98;
  size.all('form')[0].oninput();
  size.submit();
  assert.ok(size.all('button').at(-1).disabled);
  assert.match(journal.text,/Planned/);
  journal.all('input').at(-1).value = 104;
  journal.press('Close trade');
  assert.equal(JSON.parse(localStorage.tlJournal)[0].r,2);
  assert.match(journal.text,/100%/);
  journal.all('form')[1].all('input')[1].value = -1;
  journal.submit(1);
  assert.match(journal.text,/50%/);
  const backup = localStorage.tlJournal;
  const downloads = [];
  t.mock.method(URL,'createObjectURL',blob => { downloads.push(blob); return 'blob:test'; });
  t.mock.method(globalThis,'setTimeout',fn => fn());
  journal.press('Back up');
  journal.press('CSV');
  assert.equal(JSON.stringify(JSON.parse(await downloads[0].text()).trades),backup);
  assert.match(await downloads[1].text(),/market,side/);
  journal.press('Delete');
  assert.equal(JSON.parse(localStorage.tlJournal).length,1);
  const file = journal.all('input').find(f => f.type === 'file');
  globalThis.confirm = () => true;
  file.files = [downloads[1]];
  await file.onchange();
  assert.equal(JSON.parse(localStorage.tlJournal).length,1);
  file.files = [downloads[0]];
  await file.onchange();
  assert.equal(localStorage.tlJournal,backup);
});
test('market buttons open the daily chart and SEC refusal is distinct from empty results', async t => {
  const actions = [];
  const screen = mount('screen',{pick:s=>actions.push(s),open:(...args)=>actions.push(args)});
  t.mock.method(globalThis,'fetch',async url => {
    if (url.includes('screen')) return Response.json({rows:[{symbol:'ABC',status:'no answer'}]});
    if (url.includes('ABC')) return Response.json({error:'SEC refused the request.'},{status:400});
    return Response.json({rows:[]});
  });
  await screen.submit();
  assert.match(screen.text,/No answer/);
  screen.press('ABC');
  assert.deepEqual(actions,['ABC',['chart',{symbol:'ABC',frame:'1d'}]]);
  const filings = mount('filings');
  filings.all('input')[0].value = 'ABC';
  await filings.submit();
  assert.match(filings.text,/SEC refused/);
  filings.all('input')[0].value = 'DEF';
  await filings.submit();
  assert.match(filings.text,/No filings/);
});
