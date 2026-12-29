const reel = document.getElementById('reel');
for (const names of [['desk', 'phone', 'century', 'phone-decision', 'robots'], ['desk-dark', 'phone-decision', 'connect', 'phone', 'desk']]) {
  const line = document.createElement('div');
  for (const n of [...names, ...names]) { const f = document.createElement('figure'), i = new Image(); i.src = `/shots/${n}.webp`; i.alt = ''; f.append(i); line.append(f); }
  reel.append(line);
}
document.getElementById('host').textContent = location.origin;
const body = document.querySelector('#live tbody');
try {
  const r = await fetch('/api/scan?frame=1d'); if (!r.ok) throw 0;
  body.replaceChildren(...(await r.json()).rows.filter((x) => x.action !== 'no data').slice(0, 7).map((x) => {
    const tr = document.createElement('tr'), a = document.createElement('a'), why = document.createElement('small'), tag = document.createElement('span');
    a.href = `/desk#${encodeURIComponent(x.market.symbol)}/1d`; a.textContent = x.market.name; why.textContent = x.why; tag.className = `tag ${x.action}`; tag.textContent = x.action;
    tr.insertCell().append(a, why); tr.insertCell().append(tag); return tr;
  }));
} catch { body.rows[0].cells[0].textContent = 'The price sources did not answer. Open the desk to try again.'; }
