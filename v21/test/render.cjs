const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
global.self=global;
global.importScripts=(...files)=>files.forEach(f=>require('../dist/'+f));
let result;
global.postMessage=m=>{if(m.task==="error")throw Error(m.message);if(m.result)result=m.result;};
require('../dist/worker.js');
require('../dist/catalog-model.js');
const {preset}=require('./helpers/rescue-check.cjs');
const elements=new Map();
const document={getElementById(k){
  if(!elements.has(k))elements.set(k,{add(){},addEventListener(){},value:'',innerHTML:''});
  return elements.get(k);
}};
const ui=vm.createContext({window:{SAN14_DATA},document,Option:class{},assert});
for(const file of ['roster','relations','board'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/'+file+'.js'),'utf8'),ui);
let states=0;
for(const scene of ['01','06'])for(const key of ['liu','sun','cao','yuan']){
 const ids=preset(key);
 self.onmessage({data:{task:'search',scene,count:0,ids,pins:[],done:[]}});
 const catalog=SAN14.makeCatalog(SAN14_DATA,scene);
 for(const plan of result.plans){
   for(const current of [...plan.stages,plan.final]){
     const roster=catalog.placements(current);
     assert.deepEqual(new Set(roster.keys()),new Set(ids));
     for(const team of current.teams){
       for(const row of team.buffs){
         const member=roster.get(row.id);
         assert.equal(member.group,team.label);
         assert.equal(member.role,"주력");
         assert.equal(member.buff.r,row.from.length*10);
         assert.equal(member.buff.A,row.A);
         assert.equal(member.buff.D,row.D);
       }
       if(team.escort!=null)assert.equal(roster.get(team.escort).role,"동행");
       for(const id of team.candidates)assert.equal(roster.get(id).role,"후보");
     }
   }
 }
 Object.assign(ui,{report:{...result,size:ids.length},sceneKey:scene,presetKey:key,expected:ids,pins:new Map(),executing:false,progress:0,signature:()=>'',searchKey:''});
 states+=vm.runInContext(`(()=>{
   scene.value=sceneKey;
   assert.equal(readRoster(expected.map(who).join(" ")).ids.join(','),expected.join(','));
   assert.equal(readRoster('유비 유비 장포').issues.length,1);
   let count=0;
   for(const [m,indices] of Object.entries(report.limits)){
     mode.value=m;
     for(const [k,index] of [...indices.entries(),['auto',report.auto[m]]]){
       cap.value=String(k);
       const r=report.plans[index];
       comparisons(r);
       for(const key of ['first','zero','now','final']){
         globalThis.viewKey=key;
         const v=key==='first'?report.first:key==='zero'?report.plans[indices[0]].final:key==='now'?r.stages[0]:r.final;
         globalThis.displayed=v;
         summary(v,r);
         const html=$('headline').innerHTML+$('compare').innerHTML+board(v,r)+orders(r);
         assert(!/undefined|NaN/.test(html));
         assert(html.includes("공방 비교"));
         assert(!board(v,r).includes('class="stats"'));
         assert(!orders(r).includes("최저 공 / 방"));
         assert.equal((html.match(/data-low=/g)||[]).length,2);
         assert(html.includes(fmt(v.metrics.minAttack)));
         assert(html.includes(fmt(v.metrics.minDefense)));
         for(const team of v.teams)for(const [i,id] of team.ids.entries()){
           assert(inspect(team,i,who).includes(who(id)));
           assert.equal((spokes(team,i).match(/<path /g)||[]).length,team.edges.filter(([a,b])=>a===i||b===i).length);
         }
         count++;
       }
     }
   }
   return count;
 })()`,ui);
}
console.log("PASS · live UI combinations",states);
