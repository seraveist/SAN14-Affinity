/* Compare only plans with the same number of new bonds. Never change the
   displayed deployment or apply a hypothetical decision to the user's roster. */
(()=>{
  "use strict";
  const api=globalThis.SAN14;
  const mains=p=>p.groups.flatMap(g=>g.ids);
  const ready=p=>p.groups.flatMap(g=>g.ids.concat(g.candidates.map(c=>c.id)));
  const roster=p=>p.groups.flatMap(api.members).concat(p.unassigned).sort((a,b)=>a-b);
  const homes=p=>p.groups.flatMap(g=>api.members(g).filter(i=>p.lockedIds.includes(i)).map(i=>[i,g.label]));
  function compact(p){
    const m=p.metrics;
    return {count:p.groups.length,used:ready(p).length,main:mains(p).length,
      minAttack:m.minAttack,minDefense:m.minDefense,attackGap:m.attackGap,defenseGap:m.defenseGap,
      links:m.links,unsafe:m.unsafe,isolated:m.isolated,split:m.split,strength:m.strength,
      unassigned:p.unassigned.slice(),rows:p.groups.map(g=>({label:g.label,ids:g.ids.slice(),
        attack:g.attack,defense:g.defense,candidates:g.candidates.map(c=>c.id),pinnedOnly:g.pinnedOnly.slice()}))};
  }
  function bondsOf(r){
    return r.rows.filter(g=>g.oath).map(g=>({kind:"oath",ids:g.oath.slice()}));
  }
  function covered(a,b){
    if(a.used<b.used||a.unassigned.some(i=>!b.unassigned.includes(i)))return false;
    if(!a.rows||!b.rows)return true;
    // Home-only pins are not practical deployments, even when the overall
    // headcount is unchanged and nobody moved into the unassigned list.
    const active=new Set(a.rows.flatMap(g=>g.ids.concat(g.candidates)));
    return b.rows.every(g=>g.ids.concat(g.candidates).every(i=>active.has(i)));
  }
  function expansionOK(r,b){
    return !r.split&&!r.unsafe&&!r.isolated&&covered(r,b)&&
      100*r.minAttack>=95*b.minAttack&&100*r.minDefense>=95*b.minDefense&&
      20*(r.attackGap-b.attackGap)<=b.minAttack&&20*(r.defenseGap-b.defenseGap)<=b.minDefense;
  }
  api.expansionOK=expansionOK;
  api.expansion=(engine,p,joint)=>{
    const count=p.groups.length,ids=roster(p);
    if(!p.automatic||count>=10||ids.length<5*(count+1))return null;
    const refs=joint.options.filter(r=>r.rows.length===count&&r.cost>0);
    if(!refs.length)return null;
    const next=api.arrange(engine,{ids,count:count+1,pins:homes(p)});
    if(next.groups.some(g=>g.ids.length!==5))return null;
    const rec=api.fieldMediation(engine,next);
    const trials=api.jointPlans(engine,next,rec);
    for(const t of trials){
      const b=refs.find(x=>x.cost===t.cost);
      if(!b||!expansionOK(t,b))continue;
      const q=api.previewJoint(engine,next,t.rows).plan;
      const a=compact(q);
      if(!expansionOK(a,b)||a.main!==5*(count+1))continue;
      return {cost:t.cost,after:a,bonds:bondsOf(t),before:{count,main:count*5,used:b.used,unassigned:b.unassigned,
        minAttack:b.minAttack,minDefense:b.minDefense,attackGap:b.attackGap,defenseGap:b.defenseGap,
        links:b.links,strength:b.strength},reference:next};
    }
    return null;
  };
  const raw=rows=>rows.map(g=>({ids:g.ids,label:g.label}));
  const rowsKey=rows=>rows.map(g=>g.ids.join(".")).join("/");
  const floor=a=>Math.min(a.minAttack,a.minDefense);
  const desc=(a,b)=>api.compareRank(b.rank,a.rank);
  const toPlan=(e,p,rows)=>api.previewJoint(e,p,raw(rows)).plan;

  // A target is fixed for the whole route. A prefix may rearrange unlocked
  // officers, but can never revoke a marriage or change an earlier triple.
  function route(engine,p,goal,decisions,seeds){
    if(!decisions.length)return [];
    const full=(1<<decisions.length)-1,start=compact(p);
    const pool=[goal,...seeds,p.groups];
    const lists=goal.map((g,k)=>{
      const seen=new Set();
      return pool.map(layout=>layout[k]).filter(row=>{
        if(!row||row.label!==g.label||row.ids.length!==5)return false;
        const key=row.ids.join(".");
        if(seen.has(key))return false;
        seen.add(key);return true;
      });
    });
    const family=api.familyFront(engine,p.groups);
    function stage(mask){
      const done=decisions.filter((d,i)=>mask&(1<<i)),e=engine.withBonds(done);
      if(mask===full)return compact(toPlan(e,p,goal));
      const options=lists.map((list,k)=>{
        const required=done.filter(d=>d.ids.every(i=>goal[k].ids.includes(i)));
        return list.filter(g=>required.every(d=>d.ids.every(i=>g.ids.includes(i))))
          .map(r=>({...e.evaluate(r.ids,[]),label:r.label}))
          .filter(g=>api.fieldRisk(g)<=api.fieldRisk(p.groups[k])&&g.exposed.length<=p.groups[k].exposed.length&&
            (g.label!==family?.label||family.ids.every(i=>g.ids.includes(i))&&g.attack>=family.attack&&g.defense>=family.defense));
      });
      const chosen=[],taken=new Set(),best=[];
      let budget=1800;
      function join(k){
        if(k===options.length){
          const s=api.fieldSummary(chosen,p.reference);
          const rank=[-s.unsafe,-s.split,-s.isolated,floor(s),s.minAttack+s.minDefense,s.links,
            api.jointRating(e,chosen,s.strength).value];
          best.push({rows:chosen.slice(),rank});best.sort(desc);if(best.length>4)best.pop();
          return;
        }
        for(const g of options[k]){
          if(--budget<0)return;
          if(g.ids.some(i=>taken.has(i)))continue;
          g.ids.forEach(i=>taken.add(i));chosen.push(g);join(k+1);
          chosen.pop();g.ids.forEach(i=>taken.delete(i));
        }
      }
      join(0);
      const checked=best.map(t=>{
        const q=toPlan(e,p,t.rows),a=compact(q);
        return {a,rank:[...t.rank.slice(0,3),Number(covered(a,start)),a.used,...t.rank.slice(3,5),...api.resilienceRank(e,q.groups),...t.rank.slice(5)]};
      }).sort(desc);
      return checked[0]?.a;
    }
    // One best history per reached subset. Bound the frontier for long routes.
    let frontier=[{mask:0,steps:[],rank:[0,0,0,Infinity,0,0]}];
    for(let depth=1;depth<=decisions.length;depth++){
      const next=new Map(),plans=new Map();
      for(const prev of frontier)for(const [i,bond] of decisions.entries()){
        const mask=prev.mask|(1<<i);
        if(mask===prev.mask)continue;
        if(!plans.has(mask))plans.set(mask,stage(mask));
        const a=plans.get(mask);
        if(!a)continue;
        const r=prev.rank,rank=[r[0]-a.unsafe,r[1]-a.split-a.isolated,
          r[2]-a.unassigned.filter(i=>!start.unassigned.includes(i)).length,Math.min(r[3],floor(a)),r[4]+floor(a),r[5]+a.strength];
        const state={mask,rank,steps:prev.steps.concat({bond,plan:a})};
        if(!next.has(mask)||desc(state,next.get(mask))<0)next.set(mask,state);
      }
      frontier=[...next.values()].sort(desc);
      if(decisions.length>4)frontier=frontier.slice(0,2);
    }
    return frontier[0]?.steps||[];
  }
  api.planRoute=route;

  // Compare a marriage replacing one oath, or completing an existing plan.
  // The joint team indexes count only active officers; accompanying aura
  // candidates remain in the separate single-bond recommendations.
  function mixed(engine,p,targets){
    const proposals=[],seen=new Set(),family=api.familyFront(engine,p.groups);
    const start=compact(p);
    const stock=[{rows:p.groups,bonds:[],base:start},...targets];
    for(const {rows,bonds,base} of stock){
      const variants=[bonds,...bonds.map((_,i)=>bonds.filter((b,j)=>i!==j))];
      for(const kept of variants){
        const e=kept.length?engine.withBonds(kept):engine;
        for(const g of rows)for(const a of g.ids)for(const b of g.ids){
          if(b<=a||e.units.get(a).gender===e.units.get(b).gender||e.relation(a,b).natural||
            e.bondIssue("marriage",[a,b]))continue;
          const decisions=kept.concat({kind:"marriage",ids:[a,b]});
          const key=rowsKey(rows)+"|"+decisions.map(d=>d.ids.join(".")).join("/");
          if(seen.has(key))continue;
          seen.add(key);
          const f=e.withBond("marriage",[a,b]);
          const groups=rows.map(r=>f.evaluate(r.ids,[]));
          const s=api.fieldSummary(groups,p.reference);
          if(s.unsafe||s.split||s.isolated||s.minAttack<start.minAttack||s.minDefense<start.minDefense||
             groups.some((h,k)=>h.exposed.length>p.groups[k].exposed.length))continue;
          if(family&&!groups.some(h=>family.ids.every(i=>h.ids.includes(i))&&h.attack>=family.attack&&h.defense>=family.defense))continue;
          const saves=kept.length<bonds.length;
          if(saves&&(100*s.minAttack<99*base.minAttack||100*s.minDefense<99*base.minDefense||
             s.strength<.995*base.strength||s.links<base.links))continue;
          const q=toPlan(f,p,rows),final=compact(q);
          if(!covered(final,start)||!covered(final,base))continue;
          const rank=[Number(saves),floor(s),s.minAttack+s.minDefense,-Math.max(s.attackGap,s.defenseGap),
            final.used,s.links,api.jointRating(f,groups,s.strength).value,...api.resilienceRank(f,q.groups)];
          proposals.push({rank,decisions,rows,base,final,saves});
        }
      }
    }
    // Show at most one distinct option per action count. These are alternatives,
    // not additional bonuses on top of a route with different oaths.
    const byCost=new Map();
    for(const t of proposals.sort(desc))if(!byCost.has(t.decisions.length))byCost.set(t.decisions.length,t);
    const ordered=[...byCost.values()].sort((a,b)=>a.decisions.length-b.decisions.length);
    const selected=[ordered.find(t=>t.saves),ordered.find(t=>t.decisions.length>1),...ordered].filter(Boolean);
    return [...new Set(selected)].slice(0,3).map(t=>({
      saves:t.saves,before:{minAttack:t.base.minAttack,minDefense:t.base.minDefense,
        strength:t.base.strength,links:t.base.links},after:t.final,
      steps:route(engine,p,t.rows,t.decisions,targets.map(u=>u.rows))
    })).filter(t=>t.steps.length);
  }
  api.journeys=(engine,p,joint,extension)=>{
    const rows=joint.options.filter(r=>r.rows.length===p.groups.length);
    const targets=rows.filter(r=>r.cost).map(r=>({rows:r.rows,bonds:bondsOf(r),base:r}));
    for(const r of rows)if(r.cost>=2)r.steps=route(engine,p,r.rows,bondsOf(r),rows.map(t=>t.rows));
    if(extension)extension.steps=route(engine,extension.reference,extension.after.rows,extension.bonds,[]);
    const haveMen=roster(p).some(i=>engine.units.get(i).gender==="남"&&!engine.married.has(i));
    if(haveMen&&p.groups.every(g=>g.ids.length===5)&&roster(p).some(i=>engine.units.get(i).gender==="여"&&!engine.married.has(i)))
      joint.mixed=mixed(engine,p,targets);
  };
})();
