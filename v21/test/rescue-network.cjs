const assert=require("node:assert/strict");
const {api,id,ids,preset,field,same,available,check}=require("./helpers/rescue-check.cjs");
const liu=preset("liu"),ma=ids("마초 마대 마운록"),zhao=id("조운");
const isolated=liu.filter(i=>i!==zhao);
const auto=(e,roster)=>api.arrange(e,{ids:roster,count:0});
const choice=(e,p)=>api.fieldMediation(e,p).networkPlans.find(r=>ma.every(i=>r.choices[0].network.members.includes(i)));
const stamp=g=>[g.attack,g.defense,g.links.length];
for(const scene of ["01","06"]){
  const e=field(scene),p=auto(e,liu),g=p.groups[1];
  assert.equal(p.groups.length,4);
  assert.equal(g.guard,zhao);
  assert.equal(e.relation(ma[2],zhao).ab,true);
  assert.equal(e.relation(ma[2],zhao).ba,false);
  assert(e.bondIssue("oath",ma));
  for(const i of liu)for(const j of liu)if(i!==j&&e.relation(i,j).natural)assert(e.mayLink(i,j));
  assert.deepEqual(stamp(g),[1286,1286,5]);
  const row=choice(e,p),c=row.choices[0];
  same(c.network.unit,ma);same(c.network.bridge,[ma[2],zhao]);
  same(c.network.alreadyUsable,ma);same(c.network.alreadyActive,[ma[0],ma[2]]);
  same(c.ids,ids("제갈량 조운 마초"));same(c.out,ids("강유"));same(c.incoming,ids("마대"));
  const q=check(e,p,row),after=q.groups[1];
  assert.deepEqual(stamp(after),[1354,1354,7]);
  assert.deepEqual(stamp(e.evaluate(after.ids,[])),[1267,1267,5]);
  const keep=e.withBond("oath",c.ids).evaluate(g.ids,[]);
  assert.deepEqual(stamp(keep),[1372,1372,7]);
  assert.deepEqual(row.keep,{attack:keep.attack,defense:keep.defense,links:keep.links.length});
  assert.equal(row.used,34);same(q.unassigned,p.unassigned);
  assert.equal(q.metrics.minAttack,p.metrics.minAttack);
  assert.equal(q.metrics.minDefense,p.metrics.minDefense);
  assert.equal(q.metrics.links,25);
  assert.equal(c.newLinks,2);assert.equal(c.bond.attack,87);
  assert(after.candidates.some(b=>b.id===id("강유")&&b.type==="swap"));
  const lostBridge=auto(e,isolated);
  assert(ma.every(i=>lostBridge.unassigned.includes(i)));
  assert.equal(available(lostBridge).length,29);
  const other=choice(e,lostBridge),move=other.choices[0];
  assert.equal(move.network.bridge,null);
  same(move.network.unit,ma);same(move.incoming,ma);same(move.ids,ids("제갈량 이엄 마초"));
  const restored=check(e,lostBridge,other);
  assert.equal(restored.groups[3].frontCount,4);assert.equal(restored.groups[3].holdCount,3);
  assert.deepEqual(stamp(lostBridge.groups[3]),[1280,1350,5]);
  assert.deepEqual(stamp(restored.groups[3]),[1303,1379,6]);
  assert.equal(other.used,33);same(restored.unassigned,ids("진도"));
  assert(available(restored).includes(id("황월영")));
  assert.deepEqual(other.newCandidates,[{id:id("황월영"),label:4,type:"swap",out:id("마운록")}]);
  assert.deepEqual(row.newCandidates,[]);
  assert.throws(()=>api.previewRescue(e,lostBridge,[{...move,ids:ma}]));
  // Two distinct locked homes cannot be hidden by promoting a pinned-only officer.
  const pins={...lostBridge,groups:lostBridge.groups.map((h,k)=>({...h,pinnedOnly:k<2?[ma[k]]:[]})),
    lockedIds:ma.slice(0,2),unassigned:lostBridge.unassigned.filter(i=>!ma.slice(0,2).includes(i))};
  assert.throws(()=>api.previewRescue(e,pins,[move]));
  assert(!choice(e,pins));
  assert.equal(api.fieldMediation(e,p,ids("유비 관우")).networkPlans.length,0);
}
// Real links, no officer-name exceptions. One retained officer can connect a quartet.
// A larger component must explicitly identify the subset that can deploy.
for(const [extra,size,num] of [["이회",4,4],["천만",4,3],["아귀 천만",5,4]]){
  const e=field("01"),p=api.arrange(e,{ids:isolated.concat(ids(extra)),count:4});
  const row=choice(e,p),c=row.choices[0];
  assert.equal(c.network.members.length,size);assert.equal(c.network.unit.length,num);
  const q=check(e,p,row);
  assert(q.groups.find(g=>g.label===c.label).ids.length===5);
}
console.log("PASS · Liu 35, one outside edge, Liu 34 fully isolated, separate pins, 4/5 member components");
