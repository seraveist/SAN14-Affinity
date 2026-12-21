const assert=require("node:assert/strict");
const {api,id,ids,preset,field,same,available,roster}=require("./helpers/rescue-check.cjs");
require("../dist/joint.js");
require("../dist/strategy.js");
require("../dist/coalition.js");
let cases=0,plans=0,decisions=0,marriages=0,alternatives=0;
const keys=["minAttack","minDefense","attackGap","defenseGap","split","unsafe","isolated","strength","links"];
function match(actual,expected){
  for(const key of keys)assert.equal(actual[key],expected[key],key);
}
function check(list,scene,count,pins=[],full=true){
  const e=field(scene),p0=api.arrange(e,{ids:list,count,pins}),before=JSON.stringify(p0);
  const p=api.organizeCheers(e,p0);
  assert.equal(JSON.stringify(p0),before);
  same(roster(p),list);assert(available(p0).every(i=>available(p).includes(i)));
  const state=JSON.stringify(p),married=[...e.married],sworn=[...e.sworn];
  const rec=api.fieldMediation(e,p),joint=full?api.jointReport(e,p,rec):{options:[]};
  const report=api.campaign(e,p,joint,rec);
  assert.equal(JSON.stringify(p),state);
  assert.deepEqual([...e.married],married);assert.deepEqual([...e.sworn],sworn);
  const read=(mode,cap)=>report.plans[report.limits[mode][cap]];
  const pick=report.plans[report.selected];
  assert.equal(pick,report.plans[report.automatic.total]);
  assert(pick.used>=read("total",report.limits.total.length-1).used);
  for(const [mode,indices] of Object.entries(report.limits)){
    let used=report.used;
    for(const [cap,i] of indices.entries()){
      const r=report.plans[i];
      assert(r.bonds.length<=cap&&r.used>=used);used=r.used;
      if(mode!=="total")assert(r.bonds.every(b=>b.kind===mode));
      if(mode==="marriage")for(const [k,g] of r.rows.entries())same(g.ids,p.groups[k].ids);
    }
  }
  const stats=(f,rows,cheer=true)=>api.fieldSummary(rows.map(g=>f.evaluate(g.ids,cheer?g.escort:null)),p.reference);
  match(stats(e,p.groups),report.before);
  for(const r of report.plans){
    plans++;
    const all=r.rows.flatMap(g=>g.ids.concat(g.candidates,g.escort==null?[]:[g.escort]));
    assert.equal(all.length,r.used);
    same(all.concat(r.unassigned,r.rows.flatMap(g=>g.pinnedOnly)),list);
    same(all.filter(i=>!available(p).includes(i)),r.extra);
    assert(available(p).every(i=>all.includes(i)));
    assert.equal(r.rows.length,p.groups.length);
    for(const [i,k] of pins){
      const g=r.rows.find(g=>g.label===k);
      assert([...g.ids,...g.candidates,...g.pinnedOnly,g.escort].includes(i));
    }
    for(const g of r.rows){
      assert(g.ids.length<=5&&g.candidates.length+Number(g.escort!=null)<=5);
      assert(g.ids.length+g.candidates.length+Number(g.escort!=null)+g.pinnedOnly.length<=10);
      if(g.escort!=null){
        assert(e.units.get(g.escort).cheer);
        assert(!g.ids.some(i=>e.units.get(i).cheer));
      }
    }
    match(stats(e,r.rows,false),r.plain);match(stats(e,r.rows),r.initial);
    let f=e;
    for(const step of r.steps){
      decisions++;
      const {kind,ids}=step.bond;
      assert.equal(f.bondIssue(kind,ids),"");
      const row=r.rows.find(g=>g.label===step.label);
      assert(ids.every(i=>row.ids.includes(i)||(kind==="marriage"&&row.escort===i)));
      if(kind==="marriage"){
        marriages++;
        const m=step.marriage;
        same(ids,[m.woman,m.primary.id]);
        assert.equal(m.primary.attack,step.attack);
        assert.equal(m.primary.defense,step.defense);
        const home=r.rows.find(row=>row.label===step.label);
        const partners=[m.primary,...m.alternatives];
        assert.equal(new Set(partners.map(x=>x.id)).size,partners.length);
        const free=e.withBonds(r.bonds.filter(b=>b!==step.bond));
        const old=f.evaluate(home.ids,home.escort);
        for(const id of m.excluded)assert(free.relation(id,m.woman).natural);
        for(const x of partners){
          assert(x.home>=1&&x.home<=x.main&&x.main<=m.samples);
          assert(home.ids.includes(x.id)&&!m.excluded.includes(x.id));
          const pair=[m.woman,x.id];
          assert.equal(free.bondIssue("marriage",pair),"");
          assert(!free.relation(...pair).natural);
          const after=free.withBond("marriage",pair);
          const unit=f.withBond("marriage",pair).evaluate(home.ids,home.escort);
          assert.deepEqual([unit.attack-old.attack,unit.defense-old.defense],[x.attack,x.defense]);
          assert(x.attack+x.defense>0);
          const full=stats(after,r.rows);
          for(const key of ["minAttack","minDefense","attackGap","defenseGap"])assert.equal(full[key],x[key]);
          if(x===m.primary)continue;
          alternatives++;
          assert(200*full.minAttack>=199*r.after.minAttack&&200*full.minDefense>=199*r.after.minDefense);
          assert(100*(full.attackGap-r.after.attackGap)<=r.after.minAttack);
          assert(100*(full.defenseGap-r.after.defenseGap)<=r.after.minDefense);
          // Independently replay the published route, including the switch.
          let replay=e;
          for(const [k,other] of r.steps.entries()){
            replay=replay.withBond(other.bond.kind,other===step?pair:other.bond.ids);
            const live=stats(replay,k+1<r.switchAt?p.groups:r.rows);
            assert(live.minAttack>=report.before.minAttack&&live.minDefense>=report.before.minDefense);
            assert(live.split<=other.live.split&&live.unsafe<=other.live.unsafe&&live.isolated<=other.live.isolated);
          }
        }
      }else assert(!step.marriage);
      const a=f.evaluate(row.ids,row.escort);
      f=f.withBond(kind,ids);
      const b=f.evaluate(row.ids,row.escort);
      assert.equal(b.attack-a.attack,step.attack);
      assert.equal(b.defense-a.defense,step.defense);
      match(stats(f,r.rows),step.after);
      const index=r.steps.indexOf(step)+1;
      match(stats(f,index<r.switchAt?p.groups:r.rows),step.live);
      assert(step.live.minAttack>=report.before.minAttack&&step.live.minDefense>=report.before.minDefense);
    }
    assert.equal(r.steps.length,r.bonds.length);
    match(stats(f,r.rows),r.after);
    match(stats(f,r.rows,false),r.main);
    for(const g of r.rows){
      const h=f.evaluate(g.ids,g.escort);
      assert.deepEqual([h.attack,h.defense],[g.attack,g.defense]);
    }
    for(const k of ["minAttack","minDefense"]){
      assert(r.after[k]>=report.before[k]);
      assert(r.main[k]>=report.base[k]);
    }
    assert(r.main.split<=report.base.split&&r.main.unsafe<=report.base.unsafe);
  }
  cases++;
  return {e,p,read,pick,report};
}
const sun=check(preset("sun"),"01",0);
assert.equal(sun.p.groups.filter(g=>g.escort!=null).length,5);
assert.equal(sun.p.groups.find(g=>g.center===id("여몽")).escort,id("손씨"));
const one=sun.read("marriage",1);
// With joint layouts available, Ling Cao is a permanent starter. The
// pure numerical winner is still independently covered by cheer-oracle.
same(one.bonds[0].ids,ids("대교 능조"));
const da=one.steps[0].marriage;
const tae=da.alternatives.find(x=>x.id===id("태사자"));
assert(tae&&da.primary.main>tae.main);
assert.deepEqual([da.primary.main,da.samples,da.primary.defenseGap,tae.defenseGap],[7,7,159,157]);
assert.equal(da.primary.minAttack,tae.minAttack);assert.equal(da.primary.minDefense,tae.minDefense);
assert.equal(one.after.minDefense,1359);
assert.equal(sun.pick.used,33);
assert(sun.report.plans.some(t=>t.bonds.filter(b=>b.kind==="marriage").length>=2&&t.bonds.some(b=>b.kind==="oath")));
assert(sun.pick.bonds.length<=sun.read("total",sun.report.limits.total.length-1).bonds.length);
const cao=check(preset("cao"),"01",0);
assert.deepEqual([0,1,2,3].map(k=>cao.read("total",k).used),[27,29,31,32]);
const liu=check(preset("liu"),"01",0);
const gan=liu.pick.steps.find(t=>t.marriage?.woman===id("감씨")).marriage;
assert.equal(gan.primary.id,id("위연"));
same(gan.alternatives.map(x=>x.id),ids("이엄 마초 법정"));
same(gan.excluded,ids("유비"));
assert.equal(liu.pick.aided,4);assert.equal(liu.pick.used,35);
same(liu.read("total",0).extra,ids("오반"));
assert.equal(liu.pick.bonds.filter(b=>b.kind==="marriage").length,2);
assert.equal(sun.pick.bonds.length,4);
assert.equal(sun.pick.after.attackGap,79);assert.equal(sun.pick.after.defenseGap,83);
assert.equal(sun.pick.switchAt,4);
assert.equal(cao.pick.switchAt,4);
check(preset("yuan"),"01",0);
for(const key of ["liu","cao","sun","yuan"])check(preset(key),"06",0);
check(preset("sun"),"01",4,ids("육손 여몽 주연").map(i=>[i,1]));
check(preset("liu").concat(id("이회")),"01",0);
check(preset("cao").filter(i=>!ids("환씨 우금(2) 종회 등애").includes(i)).concat(ids("만총 문빙 전예 이통")),"01",0);
check(preset("sun"),"06",5,ids("손씨 오국태").map(i=>[i,3]));
check(ids("유비 제갈량 조운 위연 감씨 미씨"),"01",1,[[id("감씨"),1]]);
check(ids("장비 하후씨"),"06",3);
check(ids("조조 변씨"),"01",1);
check([id("조운")],"06",1);
let seed=4125;
function rand(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;}
for(let k=0;k<24;k++){
  const list=preset(["liu","cao","sun","yuan"][k%4]);
  for(let i=list.length-1;i>0;i--){
    const j=rand(i+1);[list[i],list[j]]=[list[j],list[i]];
  }
  const n=5+rand(14),count=1+rand(5);
  check(list.slice(0,n),k%3?"01":"06",count,list.slice(0,rand(4)).map(i=>[i,1+rand(count)]),false);
}
const army=[...new Set(["liu","sun","cao"].flatMap(k=>preset(k)))].slice(0,70);
const large=check(army,"01",10);
assert.equal(large.pick.rows.length,10);assert.equal(large.pick.aided,9);
console.log("Campaign replay",cases,"cases",plans,"plans",decisions,"cumulative steps");

console.log("Spouse comparisons",marriages,"choices",alternatives,"alternatives");
