// One quota per provider URL, including retries, probes with prompts and tool turns.
export function endpoint(raw) {
  const u = new URL(raw);
  if (u.username || u.password || u.search || u.hash ||
      !(u.protocol==='https:' || (u.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(u.hostname))))
    throw Error('Invalid model address');
  return u.href.replace(/\/+$/,'');
}

export function reserve(m, storage, day = new Date().toISOString().slice(0,10)) {
  const id = 'arx.calls.' + endpoint(m.url);
  const old = JSON.parse(storage.getItem(id) || 'null');
  const usage = old?.day===day ? old : {day,calls:0,cost:0,unknown:0};
  if (usage.calls >= (m.limit ?? Infinity)) throw Error('Daily limit reached');
  usage.calls++;
  if (m.price == null) usage.unknown++;
  else usage.cost += m.price;
  storage.setItem(id,JSON.stringify(usage));
  return usage;
}

export function usage(m) {
  const old = JSON.parse(localStorage.getItem('arx.calls.'+endpoint(m.url)) || 'null');
  return old?.day===new Date().toISOString().slice(0,10) ? old : {calls:0,cost:0};
}

export async function completion(m,messages,tools,send=fetch) {
  try {
    const url = endpoint(m.url), anthropic = m.kind==='Anthropic';
    const headers = {'content-type':'application/json'};
    let body = {model:m.model,messages,tools};
    if (anthropic) {
      Object.assign(headers,{'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true','x-api-key':m.key});
      body = {model:m.model,max_tokens:1024,system:messages.filter(x=>x.role==='system').map(x=>x.content).join('\n'),
        messages:messages.filter(x=>x.role!=='system').map(({role,content})=>({role,content}))};
    } else if (m.key) headers.authorization='Bearer '+m.key;
    const take = () => reserve(m,localStorage);
    if (globalThis.navigator?.locks) await navigator.locks.request('arx.calls',take);
    else take();
    const r = await send(url+(anthropic?'/messages':'/chat/completions'),{
      method:'POST',headers,body:JSON.stringify(body),redirect:'error',credentials:'omit',signal:AbortSignal.timeout(30000)});
    if (!r.ok) throw Error();
    const data = await r.json();
    const reply = anthropic ? {role:'assistant',content:data.content.find(x=>x.type==='text')?.text} : data.choices[0].message;
    const secrets = [m.key,...JSON.parse(localStorage.getItem('tlModels')||'[]').map(x=>x.key)];
    if (secrets.some(k=>k && JSON.stringify(reply).includes(k)) ||
        !(typeof reply.content==='string' && reply.content.trim() || tools && reply.tool_calls?.length)) throw Error();
    return reply;
  } catch { throw Error('Model unavailable or daily limit reached'); }
}

export const local = {Ollama:11434,'LM Studio':1234,'llama.cpp':8080};
export async function discover(send=fetch) {
  return (await Promise.all(Object.entries(local).map(async ([kind,port])=>{
    const url='http://127.0.0.1:'+port+'/v1';
    try {
      const r=await send(url+'/models',{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(1800)});
      if (r.ok) return (await r.json()).data.filter(x=>typeof x.id==='string' && x.id).map(x=>({kind,url,model:x.id}));
    } catch { /* A closed port is normal. */ }
    return [];
  }))).flat();
}

const wait = new Map();
/** Tries the connected models in order. One that is busy, out of credit or away is passed over for a minute, then tried again. */
export async function chain(list, talk, desk, step, ask) {
  const now = Date.now(), ready = list.filter((m) => !(wait.get(m.url + m.model) > now)), order = ready.length ? ready : list; let last;
  for (const m of order) try { const text = await ask(m, talk, desk, step); wait.delete(m.url + m.model); return { text, by: m.model }; } catch (e) { if (e.stay) throw e; last = e; wait.set(m.url + m.model, now + 60000); if (m !== order.at(-1)) step(`${m.model} did not answer. Switching…`); }
  throw last;
}
