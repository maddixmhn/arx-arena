import { el, put, tool, money, zone, plot } from './core.js';
import { plan, trade, stats, readBackup, toCSV } from './journal-core.js';

const button = (label, onclick) => el('button', { type: 'button', className: 'chip', onclick }, label);
const field = (label, control) => el('label', {}, label, control);
const grid = (...children) => el('div', { className: 'field' }, ...children);
const number = (value = '') => el('input', { type: 'number', step: 'any', value, dir: 'ltr' });
const select = choices => el('select', {}, choices.map(([value, label]) => el('option', { value }, label)));
const status = () => el('p', { role: 'status', className: 'dim' });
const line = (...children) => el('div', { style: 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:6px 0;border-bottom:1px solid var(--line)' }, children.map(c => typeof c === 'string' || typeof c === 'number' ? el('span', {}, String(c)) : c));
const result = n => el('bdi', { className: n < 0 ? 'down' : 'up', dir: 'ltr' }, (n > 0 ? '+' : '') + money(n) + ' R');

function bilingual(title, render) {
  return (body, ctx) => {
    let api, fa = ctx.state.fa ?? document.documentElement.lang === 'fa';
    const draw = () => {
      api?.stop?.();
      const heading = body.parentElement?.querySelector('h2');
      if (heading) heading.textContent = title[fa ? 1 : 0];
      const root = el('section', { lang: fa ? 'fa' : 'en', dir: fa ? 'rtl' : 'ltr', className: 'ledger' });
      put(body, button(fa ? 'English' : 'فارسی', () => {
        ctx.state.fa = fa = !fa;
        ctx.changed();
        draw();
      }), root);
      api = render(root, ctx, (en, persian) => fa ? persian : en) || {};
    };
    draw();
    return { market: () => api.market?.(), stop: () => api.stop?.() };
  };
}

const rows = () => JSON.parse(localStorage.getItem('tlJournal') || '[]');
function write(list) {
  if (list.length > 5000) throw Error('capacity');
  localStorage.setItem('tlJournal', JSON.stringify(list));
  window.dispatchEvent(new Event('journal-change'));
}

function editor(ctx, tr, sizing) {
  const fields = {
    market: el('input', { value: ctx.symbol(), maxLength: 40 }),
    side: select([['long', tr('Long','خرید')], ['short', tr('Short','فروش')]]),
    entry: number(), stop: number(), target: number(), fee: number(0),
    why: el('input', { maxLength: 600 }), tag: el('input', { maxLength: 60 }),
    ...(sizing ? { equity: number(1000), risk: number(1) } : { size: number(), exit: number() }),
  };
  if (sizing && ctx.state.size) {
    const saved = ctx.state.size;
    for (const key of ['entry','stop','target','risk','fee','side','equity']) {
      const value = saved[key] ?? (key === 'equity' ? saved.account : undefined);
      if (value != null) fields[key].value = value;
    }
  }
  const names = {
    market: tr('Market','بازار'), side: tr('Side','جهت'), entry: tr('Entry','ورود'), stop: tr('Stop','حد ضرر'),
    target: tr('Target (optional)','هدف (اختیاری)'), fee: tr('Fee per side (%)','کارمزد هر طرف (٪)'),
    why: tr('Reason','دلیل'), tag: tr('Tag','برچسب'), equity: tr('Account','موجودی'), risk: tr('Risk (%)','ریسک (٪)'),
    size: tr('Units','تعداد'), exit: tr('Exit if closed','خروج در صورت بستن'),
  };
  const errors = {
    long: tr('For a long trade, set the stop below entry.','برای خرید، حد ضرر را پایین‌تر از ورود بگذارید.'),
    short: tr('For a short trade, set the stop above entry.','برای فروش، حد ضرر را بالاتر از ورود بگذارید.'),
    risk: tr('Enter a positive balance and risk above 0% and up to 5%.','موجودی مثبت و ریسک بیشتر از صفر تا ۵٪ وارد کنید.'),
    fee: tr('Use a fee from 0% to 5%.','کارمزد باید بین صفر و ۵٪ باشد.'),
    target: tr('The target must leave a gain after fees.','هدف باید پس از کارمزد سود داشته باشد.'),
    invalid: tr('Enter a market, positive prices and a positive size.','بازار، قیمت‌ها و تعداد را با مقدار مثبت وارد کنید.'),
  };
  const read = () => {
    const values = Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.type === 'number' ? f.valueAsNumber : f.value.trim()]));
    if (!fields.target.value) values.target = null;
    const t = Date.now(), calculation = sizing ? plan(values) : null;
    if (sizing) values.size = calculation.size;
    else if (!fields.exit.value) delete values.exit;
    else values.closed = t;
    return { item: trade({ ...values, t }), calculation };
  };
  const message = status(), output = el('div');
  const submit = el('button', { className: 'chip' }, sizing ? tr('Save to journal','ثبت در دفتر') : tr('Add trade','ثبت معامله'));
  const form = el('form', { onsubmit(e) {
    e.preventDefault();
    try {
      const { item } = read();
      write([item, ...rows()]);
      submit.disabled = true;
      message.textContent = tr('Saved in this browser.','در این مرورگر ذخیره شد.');
    } catch (e) { message.textContent = errors[e.message] || tr('Could not save. Check browser storage.','ذخیره نشد. فضای مرورگر را بررسی کنید.'); }
  } }, grid(Object.entries(fields).map(([key, control]) => field(names[key], control))), output, submit, message);
  form.oninput = () => {
    submit.disabled = false;
    message.textContent = '';
    if (!sizing) return;
    ctx.state.size = Object.fromEntries(['entry','stop','target','risk','fee','side','equity'].map(k => [k, fields[k].value]));
    ctx.changed();
    put(output);
    try {
      const { calculation: p } = read();
      const values = [[names.size, money(p.size)], [tr('Value','ارزش'), money(p.notional)], [tr('Leverage','اهرم'), '×' + money(p.leverage)],
        [tr('At stop','در حد ضرر'), money(-p.budget)]];
      if (p.reward != null) values.push([tr('At target','در هدف'), money(p.reward)], [tr('Break-even wins','نرخ برد سربه‌سر'), money(p.breakeven) + '%']);
      put(output, el('dl', { className: 'kv' }, values.map(([k,v]) => el('div', {}, el('dt', {}, k), el('dd', { dir:'ltr' }, v)))));
    } catch (e) { if (e.message !== 'invalid') message.textContent = errors[e.message]; }
  };
  if (sizing && ctx.state.size) form.oninput();
  return { form, market() { fields.market.value = ctx.symbol(); form.oninput(); } };
}

export const sizeBox = bilingual(['Position size','حجم معامله'], (root, ctx, tr) => {
  const edit = editor(ctx, tr, true);
  root.append(el('p', {}, tr('Size includes entry and exit fees.','حجم با کارمزد ورود و خروج محاسبه می‌شود.')), edit.form);
  return edit;
});

function download(name, data, type) {
  const href = URL.createObjectURL(new Blob([data], { type }));
  el('a', { download: name, href }).click();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}

export const journalBox = bilingual(['Journal','دفتر معاملات'], (root, ctx, tr) => {
  const edit = editor(ctx, tr, false), summary = el('div'), list = el('div'), message = status();
  const locale = root.lang === 'fa' ? 'fa-IR' : 'en-GB';
  const day = t => new Date(t).toLocaleDateString(locale, { ...zone(), weekday: 'long' });
  const file = el('input', { type: 'file', accept: '.json', hidden: true, async onchange() {
    try {
      const source = file.files[0];
      if (!source || source.size > 12000000) throw Error();
      const data = readBackup(await source.text());
      if (confirm(tr('Replace this journal with the backup?','دفتر فعلی با نسخهٔ پشتیبان جایگزین شود؟'))) {
        write(data);
        message.textContent = tr('Restored.','بازیابی شد.');
      }
    } catch { message.textContent = tr('Could not restore. Check the file and browser storage.','بازیابی نشد. فایل و فضای مرورگر را بررسی کنید.'); }
    file.value = '';
  } });
  const quickR = number(), quickWhy = el('input', { maxLength: 200 });
  const quick = el('form', { onsubmit(e) {
    e.preventDefault();
    try {
      const item = trade({ t: Date.now(), market: quickMarket.value, side: quickSide.value, r: quickR.valueAsNumber, why: quickWhy.value });
      write([item, ...rows()]);
      quickR.value = quickWhy.value = '';
      message.textContent = tr('Saved in this browser.','در این مرورگر ذخیره شد.');
    } catch { message.textContent = tr('Check the result and browser storage.','نتیجه و فضای مرورگر را بررسی کنید.'); }
  } });
  const quickMarket = el('input', { value: ctx.symbol(), required: true, maxLength: 40 });
  const quickSide = select([['long', tr('Long','خرید')], ['short', tr('Short','فروش')]]);
  quick.append(grid(field(tr('Market','بازار'), quickMarket), field(tr('Side','جهت'), quickSide),
    field(tr('Result in R','نتیجه به R'), quickR), field(tr('Reason','دلیل'), quickWhy)), el('button', { className: 'chip' }, tr('Add','ثبت')));
  root.append(summary, el('details', {}, el('summary', {}, tr('Add a plan or closed trade','ثبت برنامه یا معاملهٔ بسته')), edit.form),
    el('details', {}, el('summary', {}, tr('Log a result in R','ثبت نتیجه به R')), quick),
    line(button('CSV', () => download('arena.csv', toCSV(rows()), 'text/csv;charset=utf-8')),
      button(tr('Back up','پشتیبان‌گیری'), () => download('arena.json', JSON.stringify({ app: 'ARX-Arena', trades: rows() }), 'application/json')),
      button(tr('Restore','بازیابی'), () => file.click()), file), message, list);
  function draw() {
    let data;
    try { data = rows(); if (!Array.isArray(data)) throw Error(); }
    catch { message.textContent = tr('Cannot read this journal.','دفتر خوانده نشد.'); return; }
    const { n, wins, total, dd, groups } = stats(data, day);
    const names = { tag: tr('By tag','برچسب'), market: tr('By market','بازار'), weekday: tr('By closing day','روز بستن معامله') };
    let sum = 0;
    const points = data.filter(t => t.r != null).sort((a,b) => (a.closed ?? a.t) - (b.closed ?? b.t)).map((t,i) => [i, sum += t.r]);
    put(summary, line(tr('Closed','بسته'), n, tr('Won','برد'), n ? Math.round(100*wins/n) + '%' : '—', tr('Total','مجموع'), result(total)),
      line(tr('Largest fall','بیشترین افت'), result(-dd || 0)),
      n > 1 && plot([{ points }], { h: 85, zero: true, y: v => money(v) + ' R' }),
      n > 0 && Object.entries(groups).map(([key, map]) => el('details', {}, el('summary', {}, names[key]),
        ...Array.from(map, ([name, group]) => line(el('bdi', {}, name), '×' + group.n, result(group.total))))));
    put(list, !data.length && tr('No trades yet.','هنوز معامله‌ای ثبت نشده است.'), data.map((t,i) => {
      const exit = number(), done = t.r != null;
      function change(remove) {
        try {
          if (JSON.stringify(rows()) !== JSON.stringify(data)) { draw(); return; }
          const next = data.slice();
          if (remove) next.splice(i, 1);
          else next[i] = trade({ ...t, exit: exit.valueAsNumber, closed: Date.now() });
          write(next);
          message.textContent = '';
        } catch { message.textContent = tr('Check the exit price and browser storage.','قیمت خروج و فضای مرورگر را بررسی کنید.'); }
      }
      return el('article', {}, line(el('bdi', {}, t.market), t.side === 'long' ? tr('Long','خرید') : tr('Short','فروش'),
        new Date(t.t).toLocaleDateString(locale, zone()), done ? result(t.r) : tr('Planned','برنامه'),
        button(tr('Delete','حذف'), () => change(true))),
        t.entry != null && el('p', {}, tr('Entry','ورود'), ' ', money(t.entry), ' · ', tr('Stop','حد ضرر'), ' ', money(t.stop),
          ' · ', tr('Target','هدف'), ' ', money(t.target), ' · ', tr('Units','تعداد'), ' ', money(t.size), ' · ', tr('Fee','کارمزد'), ' ', t.fee, '%',
          done && (' · ' + tr('Exit','خروج') + ' ' + money(t.exit) + ' · ' + tr('Net','خالص') + ' ' + money(t.net))),
        el('bdi', {}, [t.tag, t.why].filter(Boolean).join(' · ')),
        !done && grid(field(tr('Exit price','قیمت خروج'), exit), button(tr('Close trade','بستن معامله'), () => change(false))));
    }));
  }
  draw();
  window.addEventListener('journal-change', draw);
  window.addEventListener('storage', draw);
  return { market() { edit.market(); quickMarket.value = ctx.symbol(); }, stop() { window.removeEventListener('journal-change', draw); window.removeEventListener('storage', draw); } };
});

function query(root, tr, controls, label, run) {
  const output = el('div', { ariaLive: 'polite' }), submit = el('button', { className: 'chip' }, label);
  root.append(el('form', { async onsubmit(e) {
    e.preventDefault();
    submit.disabled = true;
    put(output, tr('Loading…','در حال دریافت…'));
    try { put(output, await run()); }
    catch (e) {
      const error = e.message;
      put(output, error.includes('Enter its CIK') ? tr('This company is not in the short list here. Enter its CIK, the company number at sec.gov.','این شرکت در فهرست کوتاه اینجا نیست. شمارهٔ CIK آن را از sec.gov وارد کنید.') : error.includes('SEC refused') ? tr('SEC refused the request.','SEC درخواست را رد کرد.') :
        /ticker|Unknown US/.test(error) ? tr('Check the US ticker or CIK.','نماد آمریکایی یا شناسهٔ CIK را بررسی کنید.') :
        /screen rule/.test(error) ? tr('Check the limits.','محدوده‌ها را بررسی کنید.') : tr('No answer. Try again.','پاسخی نرسید. دوباره تلاش کنید.'));
    } finally { submit.disabled = false; }
  } }, controls, submit), output);
}

export const screenBox = bilingual(['Screener','غربال بازارها'], (root, ctx, tr) => {
  const any = ['', tr('Any','همه')];
  const price = () => select([any, ['above', tr('Above','بالاتر')], ['below', tr('Below','پایین‌تر')]]);
  const options = {
    rsiAbove: [tr('RSI above','RSI بالاتر از'), number()], rsiBelow: [tr('RSI below','RSI پایین‌تر از'), number()],
    ema50: [tr('Price vs EMA 50','قیمت نسبت به EMA 50'), price()], ema200: [tr('Price vs EMA 200','قیمت نسبت به EMA 200'), price()],
    nearHigh: [tr('Max % below 52-week high','حداکثر فاصله از سقف ۵۲ هفته (٪)'), number()],
    volume: [tr('Min volume × 20-day mean','حداقل حجم به نسبت میانگین ۲۰ روز'), number()],
    change: [tr('Min daily change (%)','حداقل تغییر روزانه (٪)'), number()],
    trend: [tr('Structure','ساختار'), select([any, ['up',tr('Up','صعودی')], ['down',tr('Down','نزولی')]])],
  };
  root.append(el('p', {}, tr('All rules must hold at the last daily close. Leave unused fields blank.','همهٔ شرط‌ها برای آخرین روز بسته‌شده بررسی می‌شوند. فیلدهای اضافی را خالی بگذارید.')));
  query(root, tr, grid(Object.values(options).map(pair => field(...pair))), tr('Screen markets','غربال بازارها'), async () => {
    const input = Object.fromEntries(Object.entries(options).map(([k,[,f]]) => [k, f.value]));
    const { rows } = await tool('screen', input);
    const labels = { match: tr('Match','مطابق'), 'no match': tr('No match','نامطابق'), 'no answer': tr('No answer','بدون پاسخ') };
    return Object.keys(labels).flatMap(key => rows.filter(r => r.status === key).map(({symbol}) =>
      line(button(symbol, () => { ctx.pick(symbol); ctx.open('chart', { symbol, frame: '1d' }); }), labels[key])));
  });
});

export const filingsBox = bilingual(['SEC filings','گزارش‌های SEC'], (root, ctx, tr) => {
  const symbol = el('input', { required: true, maxLength: 10, dir: 'ltr' });
  query(root, tr, grid(field(tr('US ticker or CIK','نماد آمریکایی یا شناسهٔ CIK'), symbol)), tr('Find filings','گزارش‌های SEC'), async () => {
    const { rows } = await tool('filings', { symbol: symbol.value.trim() });
    return rows.length ? rows.map(r => line(el('time', { dir: 'ltr' }, r.date),
      el('a', { href: r.link, target: '_blank', rel: 'noopener noreferrer', dir: 'ltr' }, r.form))) : tr('No filings found.','گزارشی پیدا نشد.');
  });
});
