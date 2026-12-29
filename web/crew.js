import { svg } from './core.js';
import { chain, completion } from './router.js';

export function figure(i) {
  const part=(d,fill='none',stroke='currentColor')=>svg('path',{d,fill,stroke,'stroke-width':2,'stroke-linejoin':'round'});
  const shells=['M6 17Q6 6 22 6T38 17V26Q22 34 6 26Z','M4 10H40V28H4Z','M5 16L12 6H32L39 16L33 29H11Z','M3 9H41V21L22 33L3 21Z','M9 29V15A13 13 0 0 1 35 15V29Z'];
  const faces=['M15 18a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M22 15v6',
    'M8 15h12v8H8zM24 15h12v8H24zM20 18h4','M11 17l8 3m6-4 8-3M16 21v3m12-5v4','M12 15h20l-5 5H17z',
    'M15 17l3-3 3 3m2 0 3-3 3 3M18 22q4 4 8 0'];
  return svg('svg',{viewBox:'0 0 44 44',width:44,height:44,'aria-hidden':true,class:'bot b'+i},
    part('M14 30v6h16v-6M17 36l-4 5h-4M27 36l4 5h4'),
    svg('g',{class:'head'},part(['M22 7V1m-3 0h6','M8 10V4h22v6','M16 6l-4-5M28 6l4-5','M8 9V5h28v4','M4 18h5m26 0h5'][i]),
      part(shells[i],'currentColor'),part(faces[i],'none','var(--eye,#101010)')));
}

// The model can select a verified sentence. It cannot supply copy or actions.
export async function consult(list,role,choices,large,sdk=null){
  const models=list.map(m=>({...m,model:large && m.large || m.model}));
  const prompt='Choose the most useful fact for '+role+'. Reply only with its index. '+JSON.stringify(choices.map((s,i)=>[i,s]));
  const ask=async m=>{
    const invoke=async input=>(await completion(m,[{role:'user',content:input}])).content.trim();
    const id=sdk ? await sdk.choose(role,prompt,invoke) : await invoke(prompt);
    if(!/^\d+$/.test(id) || !choices[id]) throw Error();
    return choices[id];
  };
  return chain(models,[],null,()=>{},ask);
}
