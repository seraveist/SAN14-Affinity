// Run from project root. Optional argument is an alternate checkout to compare.
// Timings include response cloning, but exclude hashing and model setup outside the worker.
const root=require('path').resolve(process.argv[2]||'.'),hash=x=>require('crypto').createHash('sha256').update(JSON.stringify(x)).digest('hex');
let out;
global.self=global;
global.importScripts=(...files)=>files.forEach(f=>require(root+'/dist/'+f));
global.postMessage=r=>{out=structuredClone(r)};
require(root+'/dist/worker.js');
const {id,preset,api}=require(root+'/test/helpers/rescue-check.cjs');
function send(data){
  const t=performance.now();self.onmessage({data});if(out.task==='error')throw Error(out.message);return Math.round(performance.now()-t);
}
for(const scene of ['01','06'])for(const key of ['liu','cao','sun','yuan',...(scene==='01'?['liu+','cao*','sun!']:[])]){
  let ids=preset(key==='yuan'?key:key.slice(0,3)),pins=[];
  if(key==='liu+')ids.push(id('이회'));
  if(key==='cao*')ids=ids.filter(i=>!['환씨','우금(2)','종회','등애'].map(id).includes(i)).concat(['만총','문빙','전예','이통'].map(id));
  if(key==='sun!')pins=['육손','여몽','주연'].map(i=>[id(i),1]);
  const plan=send({task:'plan',scene,ids,pins,count:pins.length?4:0}),p=out.plan,body={task:'bonds',locked:p.lockedIds};
  const cold=send(body),stamp=hash(out),j=out.joint,repeat=send(body);
  if(stamp!==hash(out))throw Error("repeat "+key);
  const e=api.createFieldModel(SAN14_DATA,api.createModel(SAN14_DATA),scene);
  if(process.env.SAN14_DETAIL==="yes"){
    const name=i=>e.units.get(i)?.name;
    const summarize=t=>t?.rows.map(g=>({ids:g.ids.map(name),oath:g.oath?.map(name),attack:g.attack,defense:g.defense,candidates:g.candidates.map(name)}));
    const stages=t=>t?.steps?.map(o=>[o.bond.kind,o.bond.ids.map(name),o.plan.minAttack,o.plan.minDefense,o.plan.used,o.plan.split]);
    const x=j.expansion;
    console.error(JSON.stringify({scene,key,base:p.metrics,unassigned:p.unassigned.map(name),
      groups:p.groups.map(g=>[g.ids.map(name),g.candidates.map(c=>name(c.id)),g.contingency.covered.map(name),g.contingency.exposedCuts.map(name)]),
      expand:x&&[x.cost,x.before,x.after,stages(x),summarize(x.after)],
      options:j.options.map(t=>[t.cost,t.used,stages(t),summarize(t),t.unassigned.map(name)])}));
  }
  const report=j.campaign,selected=report?.plans[report.selected];
  const nameOf=i=>e.units.get(i).name;
  const stats=t=>[t.minAttack,t.minDefense,t.attackGap,t.defenseGap,t.links,t.split];
  const campaign=report&&{cost:selected.bonds.length,switchAt:selected.switchAt,used:selected.used,covered:selected.aided,main:stats(report.base),
    before:stats(report.before),after:stats(selected.after),plain:stats(selected.main),
    rescued:selected.extra.map(nameOf),free:report.plans[report.limits.total[0]].extra.map(nameOf),
    spare:selected.unassigned.map(nameOf),live:selected.steps.map(k=>stats(k.live)),steps:selected.steps.map(k=>[k.bond.kind,k.bond.ids.map(nameOf),k.label,k.attack,k.defense,k.live.split,k.live.minAttack<report.before.minAttack||k.live.minDefense<report.before.minDefense]),
    teams:selected.rows.map(g=>[g.ids.map(nameOf),g.escort==null?null:nameOf(g.escort),g.candidates.map(nameOf),g.attack,g.defense]),
    budgets:report.limits.total.map(i=>{const t=report.plans[i];return [t.bonds.length,t.used,...stats(t.after)];})};
  console.log(JSON.stringify({campaign,scene,key,n:new Set(ids).size,g:p.groups.length,plan,cold,repeat,stamp,h:hash(p),x:j.expansion?.cost,mix:j.mixed?.length||0,used:p.groups.flatMap(k=>k.ids.concat(k.candidates)).length,
    rows:j.options.map(x=>[x.rows.length,x.cost,x.used,x.minAttack,x.minDefense,x.attackGap,x.defenseGap,x.links,x.split,x.strength,api.jointRating(e,x.rows,x.strength).merit])}));
}
