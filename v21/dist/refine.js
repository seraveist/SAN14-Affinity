/* Candidate effects are counterfactuals. No candidate contributes to the baseline. */
(() => {
  "use strict";
  const api=globalThis.SAN14;
  const compare=(a,b)=>api.compareRank(a.rank,b.rank);
  function fieldReady(u){
    return !u.dedicated&&(u.lead>=60||u.war>=70||
      (u.intelligence>=80&&u.forms.some(f=>["정란","충차","투석","안행"].includes(f))));
  }
  api.fieldReady=fieldReady;
  function acceptable(g,h){
    return api.fieldRisk(h)<=api.fieldRisk(g)&&h.exposed.length<=g.exposed.length&&
      h.components.length<=g.components.length&&h.isolated.length<=g.isolated.length&&
      100*h.attack>=93*g.attack&&100*h.defense>=93*g.defense;
  }
  // A rotation is one simultaneous change. Its members never get an individual delta.
  function rotation(engine,g,free,local,slots,held){
    if(g.ids.length!==5||slots<1)return null;
    const {relation,units}=engine;
    const choices=[...local,...free].filter(i=>fieldReady(units.get(i)));
    const outgoing=g.ids.filter(i=>i!==g.center&&i!==g.guard);
    const adjacent=(i,j)=>i!==j&&relation(i,j).natural;
    const linked=choices.filter(i=>g.ids.some(j=>adjacent(i,j)));
    const seen=new Set();
    let best=null,checked=0;
    function offer(ids){
      if(++checked>1600)return;
      const key=ids.slice().sort((a,b)=>a-b).join(".");
      if(seen.has(key))return;
      seen.add(key);
      const added=ids.filter(i=>!local.has(i));
      if(!added.length||added.length>slots||added.filter(i=>!held.has(i)).length>10-g.ids.length-g.supports.length-g.pinnedOnly.length-g.candidates.length)return;
      function remove(skip,start){
        if(skip.length<ids.length){
          for(let k=start;k<outgoing.length;k++)remove([...skip,outgoing[k]],k+1);
          return;
        }
        const h=engine.evaluate(g.ids.filter(i=>!skip.includes(i)).concat(ids),g.supports);
        if(!acceptable(g,h)||h.conflicts||h.components.length!==1||
          h.links.length<g.links.length||100*h.attack<97*g.attack||100*h.defense<97*g.defense)return;
        const rank=[added.length,Math.min(h.attack/g.attack,h.defense/g.defense),h.links.length,h.attack+h.defense];
        if(!best||api.compareRank(rank,best.rank)>0)
          best={ids:ids.slice(),out:skip,added,rank,attack:h.attack-g.attack,defense:h.defense-g.defense,
            deltaLinks:h.links.length-g.links.length};
      }
      remove([],0);
    }
    for(const a of linked)for(const b of choices){
      if(!adjacent(a,b))continue;
      offer([a,b]);
      for(const c of choices)if(c!==a&&c!==b&&(adjacent(a,c)||adjacent(b,c)))offer([a,b,c]);
      if(checked>1600)return best;
    }
    return best;
  }
  function option(engine,g,id,joinOnly=false){
    if(!g.ids.length||g.ids.includes(id)||g.supports.includes(id)||g.supports.length>=5)return null;
    const unit=engine.units.get(id);
    const neighbors=g.ids.filter(x=>engine.relation(x,id).natural);
    const conflict=x=>engine.relation(x,id).hate;
    // A disconnected officer needs an aura or a head-count effect to assist.
    // No swap can add a natural edge if none of the original five knows them.
    if(!neighbors.length&&!["호위","보좌","간웅","응원","신장","효장","강장"].some(t=>unit.traits.has(t))
      &&g.ids.length+g.supports.length!==3)return null;
    const risk=api.fieldRisk(g);
    const next=engine.evaluate(g.ids,[...g.supports,id]);
    const gains=next.rows.filter((r,i)=>r.attack>g.rows[i].attack||r.defense>g.rows[i].defense);
    const attack=next.attack-g.attack,defense=next.defense-g.defense;
    const safety=risk-api.fieldRisk(next);
    const a=attack/g.attack,d=defense/g.defense;
    let best=null;
    if(!g.ids.some(conflict)&&(safety>0||(gains.length>=Math.min(2,g.ids.length)&&
      ((20*attack>=g.attack&&20*defense>=g.defense)||10*attack>=g.attack||10*defense>=g.defense)))){
      const reason=[];
      if(safety>0)reason.push("호위");
      if(gains.some(r=>engine.relation(r.id,id).assist&&!engine.relation(r.id,id).natural))reason.push("보좌");
      if(next.rows.some((r,i)=>r.attackPct>g.rows[i].attackPct||r.defensePct>g.rows[i].defensePct)){
        for(const trait of ["응원","신장","효장","강장","간웅"])if(unit.traits.has(trait))reason.push(trait);
      }
      if(neighbors.length)reason.push("직접 관계 "+neighbors.length+"명");
      best={id,type:"join",attack,defense,affected:gains.map(r=>r.id),safety,reason:reason.join(" · ")||"개성",
        rank:[safety,(a+d)/2,neighbors.length,gains.length,-Math.min(g.attack,g.defense)]};
    }
    if(!joinOnly&&neighbors.length&&fieldReady(unit))for(const out of g.ids){
      if(neighbors.length===1&&neighbors[0]===out)continue;
      if(out===g.center||out===g.guard)continue;
      const team=g.ids.map(i=>i===out?id:i);
      if(team.some(x=>x!==id&&conflict(x)))continue;
      const h=engine.evaluate(team,g.supports);
      const deltaLinks=h.links.length-g.links.length,deltaGrade=h.gradeSum-g.gradeSum;
      const connected=h.links.filter(r=>r.a===id||r.b===id).length;
      const safer=risk-api.fieldRisk(h),a=h.attack/g.attack-1,d=h.defense/g.defense-1;
      if(!connected||!acceptable(g,h))continue;
      // A dense family can lose a pair or two and still remain a coherent fighting unit.
      const specialized=unit.intelligence>=80&&unit.forms.some(f=>["정란","충차","투석"].includes(f));
      const alternative=connected>=2||team.some(i=>{
        if(i===id)return false;
        const r=engine.relation(i,id);
        return r.kin||r.spouse||r.oath||(r.ab&&r.ba);
      })||specialized;
      if(!alternative&&(deltaLinks<0||100*h.attack<98*g.attack||100*h.defense<98*g.defense))continue;
      const change={id,type:"swap",out,attack:h.attack-g.attack,defense:h.defense-g.defense,
        safety:safer,deltaLinks,deltaGrade,connected,rank:[safer,(a+d)/2,deltaLinks,deltaGrade,-Math.min(g.attack,g.defense)]};
      // A near tie favors keeping more relationships of the substitute.
      if(!best||(best.type==="swap"&&Math.abs(change.rank[1]-best.rank[1])<.01&&
          safer===best.safety&&deltaLinks===best.deltaLinks&&connected!==best.connected
          ? connected>best.connected : compare(change,best)>0))best=change;
    }
    return best;
  }
  api.candidateOption=option;

  api.assignCandidates=function(engine,groups,ids,pins,escorts=new Set()){
    const mains=new Set(groups.flatMap(api.deployed));
    const remaining=ids.filter(i=>!mains.has(i));
    const choices=[],placed=new Set();
    for(const g of groups){
      g.candidates=[];g.pinnedOnly=[];g.rotations=[];
      for(const id of remaining){
        if(pins.has(id)&&pins.get(id)!==g.label)continue;
        const row=option(engine,g,id,escorts.has(id));
        if(!row)continue;
        const ties=g.ids.filter(i=>engine.relation(i,id).natural);
        const home=ties.includes(g.center)?1:0;
        choices.push({g,row,ties:ties.length,home});
      }
    }
    const slots=g=>Math.min(5-g.supports.length-g.candidates.length,
      10-g.ids.length-g.supports.length-g.pinnedOnly.length-g.candidates.length);
    const seen=new Map(groups.map(g=>[g,new Set(g.supports.flatMap(i=>[...engine.units.get(i).traits]))]));
    function place({g,row}){
      if(placed.has(row.id)||slots(g)<=0)return;
      const {rank,...candidate}=row;
      g.candidates.push(candidate);placed.add(row.id);
      if(row.type==="join")for(const t of engine.units.get(row.id).traits)seen.get(g).add(t);
    }
    choices.sort((a,b)=>b.home-a.home||b.ties-a.ties||compare(b.row,a.row)||a.row.id-b.row.id||a.g.label-b.g.label);
    // Reserve every locked seat before assigning optional rotations.
    for(const c of choices)if(pins.has(c.row.id))place(c);
    for(const id of remaining)if(pins.has(id)&&!placed.has(id)){
      groups.find(g=>g.label===pins.get(id)).pinnedOnly.push(id);placed.add(id);
    }
    const duplicate=c=>c.row.type==="join"&&["응원","보좌","호위"].some(t=>
      engine.units.get(c.row.id).traits.has(t)&&seen.get(c.g).has(t));
    for(const c of choices)if(c.ties&&!duplicate(c))place(c);
    // Find a connected 2–3 person rotation before assigning a free aura to a distant group.
    for(const g of groups){
      const local=new Set(g.candidates.map(c=>c.id));
      const held=new Set(g.pinnedOnly);
      const free=remaining.filter(i=>!placed.has(i)).sort((a,b)=>engine.units.get(b).power-engine.units.get(a).power).slice(0,50);
      const pack=rotation(engine,g,[...held,...free],local,5-g.supports.length-g.candidates.length,held);
      if(!pack)continue;
      const {rank,added,...move}=pack;
      g.rotations.push(move);
      g.pinnedOnly=g.pinnedOnly.filter(i=>!added.includes(i));
      for(const id of added)if(held.has(id))placed.delete(id);
      for(const id of added){
        const solo=choices.find(c=>c.g===g&&c.row.id===id);
        place(solo||{g,row:{type:"team",id}});
      }
    }
    for(const c of choices)if(c.ties>=2)place(c);
    // Put a free attack or defense aura where the receiving axis is weakest first.
    const lift=c=>Math.min(c.g.attack+c.row.attack,c.g.defense+c.row.defense)-Math.min(c.g.attack,c.g.defense);
    choices.sort((a,b)=>b.home-a.home||b.ties-a.ties||b.row.safety-a.row.safety||
      Math.min(a.g.attack,a.g.defense)-Math.min(b.g.attack,b.g.defense)||lift(b)-lift(a)||compare(b.row,a.row));
    for(const c of choices)if(!duplicate(c))place(c);
    for(const c of choices)place(c);
    return remaining.filter(i=>!placed.has(i));
  };
  // A single absence is simulated independently. A reserve able to relieve
  // three people covers three contingencies, not three simultaneous slots.
  api.contingencies=function(engine,g){
    const covered=[],uncovered=[],cuts=[],alternatives=[],short=g.ids.length<2;
    let loss=0,better=null;
    for(const out of g.ids){
      const rest=g.ids.filter(i=>i!==out);
      if(!short&&api.relationComponents(rest,g.links.filter(l=>l.a!==out&&l.b!==out)).length>g.components.length)
        cuts.push(out);
      let best=null;
      for(const c of g.candidates){
        const id=c.id;
        if(c.type==="team"||!fieldReady(engine.units.get(id)))continue;
        const h=engine.evaluate([...rest,id],[]);
        if(h.components.length!==1||api.fieldRisk(h)||100*h.attack<95*g.attack||100*h.defense<95*g.defense)continue;
        const rank=[Math.min(h.attack/g.attack,h.defense/g.defense),h.links.length,h.gradeSum,engine.units.get(id).power];
        if(!best||api.compareRank(rank,best.rank)>0)best={out,id,attack:h.attack,defense:h.defense,rank};
        const gain=engine.units.get(id).power-engine.units.get(out).power;
        if(out!==g.center&&out!==g.guard&&gain>loss){
          loss=gain;better={id,out,gain:Math.round(gain*100)/100};
        }
      }
      if(best){covered.push(out);const {rank,...change}=best;alternatives.push(change);}
      else uncovered.push(out);
    }
    return {covered,uncovered,cuts,exposedCuts:cuts.filter(i=>!covered.includes(i)),
      alternatives,better,grade:g.gradeSum,hold:g.holdCount};
  };
  api.resilienceRank=(engine,groups)=>{
    let exposed=0,cuts=0,covered=0,grade=0,hold=0,opportunity=0;
    for(const g of groups){
      const r=api.contingencies(engine,g);
      exposed+=r.exposedCuts.length;cuts+=r.cuts.length;covered+=r.covered.length;
      grade+=r.grade;hold+=Math.min(2,r.hold);opportunity+=r.better?.gain||0;
    }
    return [-exposed,covered,-cuts,-opportunity,hold,grade];
  };
})();
