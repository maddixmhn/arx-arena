import { $, el, load, save } from './core.js';
import { discover, endpoint, usage, completion, local } from './router.js';

export function providers(){
  const old=load('tlModel',null);
  return load('tlModels',old?.model?[old]:[]);
}

export function settings(t) {
  const panel=$('router'), list=el('ol'), found=el('div'), status=el('p',{role:'status'});
  const button=(textContent,onclick)=>el('button',{type:'button',textContent,onclick});
  $('settings').textContent=t('Settings','تنظیمات');
  $('settings').onclick=()=>{
    render();
    panel.showModal();
    found.textContent=t('Looking for local models…','در جست‌وجوی مدل‌های محلی…');
    discover().then(models=>{
      found.textContent=models.length?t('Local models','مدل‌های محلی'):t('No local server answered.','سرور محلی پاسخ نداد.');
      for(const m of models) found.append(button(m.kind+' · '+m.model,()=>fill(m)));
    });
  };
  const presets={'OpenAI':'https://api.openai.com/v1',Anthropic:'https://api.anthropic.com/v1',
    ...Object.fromEntries(Object.entries(local).map(([k,p])=>[k,'http://127.0.0.1:'+p+'/v1'])),
    [t('Compatible / own','سازگار / شخصی')]:''};
  const kind=el('select',{},...Object.keys(presets).map(textContent=>el('option',{textContent})));
  const input=(type='text')=>el('input',{type,dir:'ltr',autocomplete:'off'});
  const url=input('url'),small=input(),large=input(),key=input('password'),limit=input('number'),price=input('number');
  limit.min=price.min='0'; price.step='any';
  const fill=m=>{
    kind.value=m.kind||'OpenAI'; url.value=m.url; small.value=m.model||'';
    large.value=key.value=limit.value=price.value='';
  };
  kind.onchange=()=>fill({kind:kind.value,url:presets[kind.value]});
  kind.onchange();
  url.oninput=()=>{key.value='';};
  function render(){
    const items=providers();
    list.replaceChildren(...items.map((m,i)=>{
      let spent;
      try {
        const u=usage(m);
        spent=u.calls+t(' calls · ',' درخواست · ')+(u.unknown?t('cost unknown','هزینه نامشخص'):'$'+Number(u.cost.toFixed(8)));
      } catch { spent=t('Invalid address','نشانی نامعتبر'); }
      const move=delta=>{
        const copy=items.slice();
        copy.splice(i,1);
        if(delta) copy.splice(i+delta,0,m);
        save('tlModels',copy); render();
      };
      return el('li',{},el('bdi',{textContent:m.model+(m.large?' / '+m.large:'')}),
        el('p',{dir:'ltr',textContent:m.url+' · '+spent+(m.limit==null?'':' · '+t('Daily limit ','سقف روزانه ')+m.limit)}),
        i>0?button(t('↑ Earlier','↑ جلوتر'),()=>move(-1)):null,
        i<items.length-1?button(t('↓ Later','↓ عقب‌تر'),()=>move(1)):null,
        button(t('Remove','حذف'),()=>move(0)),button(t('Test','آزمون'),async()=>{
          status.textContent=t('Testing…','در حال آزمون…');
          try{
            for(const model of new Set([m.model,m.large||m.model]))
              await completion({...m,model},[{role:'user',content:'Reply OK'}]);
            status.textContent=t('Connected','وصل شد');
          }catch{status.textContent=t('Failed or limit reached','اتصال ناموفق یا سقف مصرف پر شد');}
          render();
        }));
    }));
  }
  panel.addEventListener?.('close',()=>{key.value='';});
  const form=el('form');
  url.required=small.required=true;
  for(const [name,field] of [[t('Provider','سرویس'),kind],[t('Base URL including /v1','نشانی پایه با ‎/v1'),url],
    [t('Small model','مدل کوچک'),small],[t('Large model (optional)','مدل بزرگ (اختیاری)'),large],
    [t('API key (optional)','کلید سرویس (اختیاری)'),key],[t('Calls per UTC day','درخواست در هر روز جهانی'),limit],
    [t('Estimated USD per call','برآورد دلار برای هر درخواست'),price]]) form.append(el('label',{},name,field));
  form.append(el('button',{textContent:t('Save provider','ذخیرهٔ سرویس')}));
  form.onsubmit=e=>{
    e.preventDefault();
    try{
      const m={kind:kind.value,url:endpoint(url.value),model:small.value.trim(),large:large.value.trim(),key:key.value.trim(),
        limit:limit.value===''?null:+limit.value,price:price.value===''?null:+price.value};
      if(!m.model || m.key && [m.url,m.model,m.large].some(x=>x.includes(m.key))) throw Error();
      const items=providers(),index=items.findIndex(x=>x.url===m.url);
      items[index<0?items.length:index]=m;
      localStorage.setItem('tlModels',JSON.stringify(items));
      kind.onchange(); render(); status.textContent=t('Saved','ذخیره شد');
    }catch{status.textContent=t('Check the model, storage and HTTPS or local URL.','مدل، فضای ذخیره و نشانی محلی یا امن را بررسی کن.');}
  };
  panel.append(el('section',{},el('h2',{textContent:t('Settings / Router','تنظیمات / مسیریاب')}),button(t('Close','بستن'),()=>panel.close())),
    el('p',{textContent:t('Shared with Desk. Keys stay in this browser and go to the chosen address. Tests and failed attempts count. Leave limits blank for unlimited calls. Save the same URL to replace it.',
    'با میز کار مشترک است. کلید در مرورگر می‌ماند و به نشانی انتخابی می‌رود. آزمون و تلاش ناموفق هم حساب می‌شوند. سقف خالی یعنی نامحدود. ذخیره با همان نشانی جایگزین می‌کند.')}),list,status,found,form);
  if(location.hash==='#router') $('settings').click();
}
