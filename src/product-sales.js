import fs from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import path from 'node:path';
import {config} from './config.js';
const file=path.join(path.dirname(config.app.dataStorePath),'product-sales.json');
const cat=9418;
function products(lead){
  const items=lead._embedded?.catalog_elements;
  if(!Array.isArray(items)) throw Error('missing catalog_elements');
  return items.filter(x=>x.metadata?.catalog_id===cat).map(x=>[x.id,Number(x.metadata.quantity),x.metadata.price_id||222482]).sort((a,b)=>a[0]-b[0]);
}
function total(items,prices){
  let sum=0;
  for(const [id,q,field] of items){
    const p=Number(prices.get(id+':'+field));
    if(!(q>0&&p>0&&Number.isFinite(p*q))) return null;
    sum+=Math.round(p*q*100);
  }
  return Number.isSafeInteger(sum)?sum/100:null;
}
const sig=items=>JSON.stringify(items);
const token=config.kommo.token;
async function api(path,body){
  await wait(350);
  const r=await fetch('https://nacapital.kommo.com/api/v4/'+path,{method:body?'PATCH':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(16000)});
  if(!r.ok)throw Error('HTTP '+r.status);
  if(r.status===204)return null;
  return r.json();
}
async function pages(path,key){
  const map=new Map();
  for(let i=1;i<=60;i++){
    const r=await api(path+'&limit=250&page='+i);
    if(!r)return map;
    for(const x of r._embedded[key])map.set(x.id,x);
    if(!r._links?.next)return map;
  }
  throw Error('pagination limit');
}
function save(state){
  fs.writeFileSync(file+'.tmp',JSON.stringify(state));
  fs.renameSync(file+'.tmp',file);
}
async function run(){
  const mode=fs.existsSync(file)?'sync':'init';
  const state=mode==='init'?{started:Math.floor(Date.now()/1000),links:{},issues:{}}:JSON.parse(fs.readFileSync(file));
  const leads=await pages('leads?with=catalog_elements&order[id]=asc','leads');
  if(!leads.size)throw Error('empty');
  let prices,changed=0,written=0,linked=0;
  for(const x of leads.values()){
    const items=products(x),s=sig(items),prev=state.links[x.id];
    if(items.length)linked++;
    if(prev===s)continue;
    if(mode==='init'||[142,143].includes(x.status_id)||(!prev&&(x.created_at<state.started||!items.length))){
      state.links[x.id]=s;continue;
    }
    changed++;

    if(!prices){
      prices=new Map();
      for(const p of (await pages('catalogs/9418/elements?order[id]=asc','elements')).values())
        for(const f of p.custom_fields_values??[])if(f.field_type==='price')prices.set(p.id+':'+f.field_id,f.values[0]?.value);
    }
    const read=()=>api('leads/'+x.id+'?with=catalog_elements');
    const live=await read();
    if(!live||sig(products(live))!==s||[142,143].includes(live.status_id))continue;
    const amount=total(items,prices);
    delete state.issues[x.id];
    if(amount===null)state.issues[x.id]='missing price or quantity';
    else if(!items.length&&Number(live.price)!==total(JSON.parse(prev),prices))state.issues[x.id]='manual sale preserved';
    else if(Number(live.price)!==amount){
      await api('leads/'+x.id,{price:amount});
      written++;
      const verified=await read();
      if(Number(verified.price)!==amount)state.issues[x.id]='check price precision';
    }
    state.links[x.id]=s;
    save(state);
  }
  state.last={at:new Date().toISOString(),leads:leads.size,linked,changed,written,issues:Object.keys(state.issues).length};
  save(state);
  return {at:state.last.at,written,issues:state.last.issues};
}

export let productSync={status:'off'};
export function startProductSync(){
  if(process.env.RENDER!=='true'||config.kommo.subdomain!=='nacapital'||process.env.PRODUCT_SYNC_ENABLED==='false')return;
  async function cycle(){
    try{
      fs.mkdirSync(path.dirname(file),{recursive:true});
      const result=await run();
      productSync={status:'ready',...result};
    }catch(e){
      productSync={status:'error'};
      console.error('Product sync failed',e.message);
    }finally{
      setTimeout(cycle,60000).unref();
    }
  }
  productSync={status:'starting'};
  void cycle();
}
