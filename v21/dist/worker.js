self.window=self;
importScripts("data.js","model.js","field-model.js","metrics.js","refine.js","balance.js","planner.js","mediation.js","joint.js","strategy.js","coalition.js","desk.js");
const model=SAN14.createModel(SAN14_DATA);
let lastPlan, lastEngine;
// The same IDs can belong to different groups after a search. Never carry
// a cached recommendation from one plan to the next.
const recent=new Map();
function bondGrades(candidate) {
  const [a,b]=candidate.ids;
  return [lastEngine.relation(a,b),lastEngine.relation(b,a)].map(prior=>
    [prior.grade,lastEngine.projectRelation(prior,candidate.kind).grade]);
}
self.onmessage=({data})=>{
  if(data.task==="search"||data.task==="partner"){
    SAN14.desk(data,model,msg=>self.postMessage({serial:data.serial,...msg}));
    return;
  }
  try {
    if(data.task==="bonds"){
      if(!lastPlan)throw Error("먼저 편성을 검색하세요.");
      const current={...lastPlan,lockedIds:data.locked??lastPlan.lockedIds};
      const key=JSON.stringify([...new Set(current.lockedIds)].sort((a,b)=>a-b));
      if(recent.has(key)){
        self.postMessage(recent.get(key));return;
      }
      const rec=SAN14.fieldMediation(lastEngine,current);
      const joint=SAN14.jointReport(lastEngine,current,rec);
      const expansion=SAN14.expansion(lastEngine,current,joint);
      joint.campaign=SAN14.campaign(lastEngine,current,joint,rec);
      SAN14.journeys(lastEngine,current,joint,expansion);
      if(expansion){
        const {reference,...summary}=expansion;
        joint.expansion=summary;
      }
      const sections=Object.keys(SAN14.fieldBondSections);
      const rows=sections.flatMap(key=>(rec[key]||[]).slice(0,2).map(r=>({
        key,kind:r.kind,ids:r.ids,bridge:r.bridge,move:r.move,rotation:r.rotation,net:r.net,local:r.local,potential:r.potential,
        grades:r.kind==="marriage"?bondGrades(r):null
      })));
      const set=rec.oathSet;
      const bundle=set?.choices.length>1?{trios:set.choices.map(r=>r.ids),rescued:set.rescued,
        minAttack:set.after.minAttack-lastPlan.metrics.minAttack,
        minDefense:set.after.minDefense-lastPlan.metrics.minDefense}:null;
      const response={task:"bonds",joint,rows,bundle,rescues:rec.rescuePlans,networks:rec.networkPlans};
      if(recent.size>=3)recent.delete(recent.keys().next().value);
      recent.set(key,response);
      self.postMessage(response);return;
    }
    const engine=SAN14.createFieldModel(SAN14_DATA,model,data.scene);
    const plan=SAN14.organizeCheers(engine,SAN14.arrange(engine,{...data,previous:lastPlan}));
    // Annotate only the displayed solution. Each row lists its own incoming effects.
    for(const group of plan.groups){
      group.contingency=SAN14.contingencies(engine,group);
      const active=SAN14.deployed(group);
      for(const row of group.rows){
        row.sources=active.filter(id=>id!==row.id&&engine.relation(row.id,id).buff).map(id=>{
          const r=engine.relation(row.id,id);
          return {id,grade:r.grade,assist:r.assist};
        });
        const unit=engine.units.get(row.id);
        row.lead=unit.lead;
        row.base=SAN14.indexBase(unit.base);
        row.available=unit.forms;
      }
    }
    recent.clear();
    lastEngine=engine;
    lastPlan=plan;
    self.postMessage({task:"plan",plan:lastPlan});
  } catch(error){ self.postMessage({task:"error",message:error.message}); }
};
