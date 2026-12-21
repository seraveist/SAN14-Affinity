// Browser boundary regression checks. Always use the real worker entry point.
const assert=require('node:assert/strict');
global.self=global;
global.importScripts=(...files)=>files.forEach(f=>require('../dist/'+f));
let messages=[],serial=0;
global.postMessage=o=>messages.push(structuredClone(o));
require('../dist/worker.js');
const {field,preset,id,ids}=require('./helpers/rescue-check.cjs');
function send(payload){
  messages=[];self.onmessage({data:{serial:++serial,...payload}});
  assert(messages.length&&messages.every(x=>x.serial===serial));
  return messages.at(-1);
}
function run(roster,params={}){
  const q={task:'search',ids:roster,scene:'01',count:0,pins:[],done:[],...params};
  const {result:r,message}=send(q);assert(r,message);
  assert.deepEqual(messages.map(x=>x.task),['initial','progress','result']);
  assert.deepEqual(messages[0].first,r.first);
  const e=field(q.scene).withBonds(q.done);
  function verify(v,f){
    const used=new Map();
    for(const t of v.teams){
      const group=f.evaluate(t.ids,t.escort);
      const members=t.ids.concat(t.candidates,t.pinnedOnly,t.escort==null?[]:[t.escort]);
      assert(members.length<=10&&t.ids.length<=5&&t.candidates.length+Number(t.escort!=null)<=5);
      for(const i of members){assert(!used.has(i));used.set(i,t.label);}
      assert.equal(t.attack,group.attack);assert.equal(t.defense,group.defense);
      assert.equal(t.edges.length,group.links.length);
      for(const o of t.buffs){
        assert.equal(10*o.from.length,o.r);
        assert.deepEqual([2,3].map(k=>Math.min(50,o.auras.reduce((s,a)=>s+a[k],0))),[o.a,o.d]);
      }
    }
    for(const [i,k] of q.pins)assert.equal(used.get(i),k);
    assert.deepEqual([...used.keys(),...v.unassigned].sort(),[...roster].sort());
  }
  verify(r.first,e);
  for(const p of r.plans){
    let f=e;verify(p.stages[0],e);
    for(const [k,s] of p.steps.entries()){
      f=f.withBonds([s.bond]);verify(p.stages[k+1],f);
      assert.deepEqual(s.live,p.stages[k+1].metrics);
    }
    verify(p.final,f);
    assert.deepEqual(p.stages.at(-1).metrics,p.final.metrics);
    for(const [j,s] of p.steps.entries())for(const alt of s.marriage?.alternatives||[]){
      const msg=send({task:"partner",index:p.index,choices:{[j]:alt.id}});
      assert.equal(msg.task,"changed",msg.message);
      assert.equal(msg.route.final.metrics.minAttack,alt.minAttack);
      assert.equal(msg.route.final.metrics.minDefense,alt.minDefense);
      verify(msg.route.final,e.withBonds(msg.route.steps.map(x=>x.bond)));
    }
  }
  return r;
}
const liu=run(preset("liu")),main=liu.plans[liu.auto.total];
assert.deepEqual([main.final.metrics.minAttack,main.final.metrics.minDefense,main.switchAt],[1561,1540,2]);
const clan=main.final.teams.find(t=>t.ids.includes(id("관우")));
assert(clan.kin&&clan.edges.length===10&&clan.buffs.every(b=>b.r===40));
assert.equal(clan.buffs.find(b=>b.id===id("관은병")).a,30);
assert.equal(clan.buffs.find(b=>b.id===id("관우")).a,10);
const sun=run(preset("sun")),wu=sun.plans[sun.auto.total],match=sun.plans[sun.limits.marriage[1]];
assert.deepEqual([wu.final.used,wu.steps.length,wu.final.metrics.attackGap,wu.final.metrics.defenseGap],[33,4,79,83]);
assert.equal(match.steps[0].marriage.primary.id,id("능조"));
const alt=send({task:"partner",index:match.index,choices:{0:id("태사자")}}).route;
assert(alt.steps[0].bond.ids.includes(id("태사자")));
assert.equal(send({task:"partner",index:match.index,choices:{0:id("유비")}}).task,"error");
run(preset("sun"),{done:[alt.steps[0].bond]});
run(preset("liu"),{pins:[[id("관우"),3]],count:4});
run(preset("cao"),{scene:"06"});
run(preset("yuan"));
run(ids("장포(2) 조운 관우"),{count:10});
run(ids("미씨 감씨"),{count:1});
assert.equal(send({task:"search",scene:"01",count:1,ids:preset("liu"),pins:preset("liu").slice(0,11).map(i=>[i,1])}).task,"error");
console.log("PASS · live stages, buffs, ceilings, fixed homes, marriage alternatives, existing bonds and incomplete groups");
