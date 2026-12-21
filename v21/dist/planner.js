/* Only primary officers participate in the search. A pin still sets a home, never a role. */
(() => {
  "use strict";
  const api=globalThis.SAN14;
  const sorted=ids=>[...ids].sort((a,b)=>a-b);
  const sum=(xs,f)=>xs.reduce((n,x)=>n+f(x),0);
  // A connected five must fit inside one natural component. This is only
  // an upper bound, even when enough officers have the right relationship.
  function connectedLimit(engine,pool){
    const remaining=new Set(pool);
    let limit=0;
    while(remaining.size){
      const queue=[remaining.values().next().value];
      remaining.delete(queue[0]);
      for(const i of queue)for(const j of remaining){
        if(engine.mayLink(i,j)&&engine.relation(i,j).natural){
          remaining.delete(j);
          queue.push(j);
        }
      }
      limit+=Math.floor(queue.length/5);
    }
    return limit;
  }
  // Compare absolute panels against a fixed baseline across group counts.
  function recommend(solve,engine,ids,homes){
    const pool=ids.filter(i=>!engine.units.get(i).dedicated);
    const minimum=Math.max(1,homes.size);
    const limit=Math.min(10,Math.max(minimum,Math.floor(pool.length/5)));
    const usual=Math.min(limit,Math.max(minimum,Math.ceil(ids.length/10)));
    const trials=[];
    function trial(count){
      const plan=solve(count),m=plan.metrics;
      const main=sum(plan.groups,g=>g.ids.length);
      const row={count,main,used:main+sum(plan.groups,g=>g.candidates.length),
        minAttack:m.minAttack,minDefense:m.minDefense,attackGap:m.attackGap,defenseGap:m.defenseGap,
        links:m.links,split:m.split,isolated:m.isolated,unsafe:m.unsafe};
      row.reason=main<5*count?"주력 부족":m.unsafe?"전열·노출·혐오 위험":
        m.split||m.isolated?"관계망 분리 또는 고립":"";
      trials.push(row);
      return {plan,row};
    }
    let standard=trial(usual);
    if(standard.row.reason&&usual>minimum&&ids.length<=100){
      const smaller=trial(usual-1);
      if(!smaller.row.reason)standard=smaller;
    }
    let pick=standard;
    const b=standard.row;
    if(usual<limit){
      const linked=pool.filter(i=>pool.some(j=>j!==i&&engine.relation(i,j).natural)).length;
      const end=Math.min(limit,Math.max(usual+1,Math.floor(linked/5)));
      for(let n=usual+1;n<=end;n++){
        const next=trial(n),r=next.row;
        if(r.reason)continue;
        if(100*r.minAttack<95*b.minAttack||100*r.minDefense<95*b.minDefense)
          r.reason="최저 공방 유지율 95% 미만";
        else if(20*(r.attackGap-b.attackGap)>b.minAttack||20*(r.defenseGap-b.defenseGap)>b.minDefense)
          r.reason="공격 또는 방어 격차 확대";
        else if(r.used<b.used)r.reason="실전 인원 감소";
        else pick=next;
      }
    }
    const fragmented=pick.row.split>0||pick.row.isolated>0;
    const naturalLimit=fragmented?connectedLimit(engine,pool):null;
    // For small fragmented rosters also show the cost of concentrating on one front.
    if(fragmented&&usual===3&&minimum===1&&naturalLimit===1){
      const single=trial(1).row;
      if(!single.reason&&single.used<pick.row.used)single.reason="실전 인원 감소";
    }
    pick.plan.automatic={standard:b.count,count:pick.row.count,naturalLimit,options:trials.sort((x,y)=>x.count-y.count)};
    return pick.plan;
  }
  api.arrange=function(engine,input){
    const {units,relation}=engine;
    const ids=sorted(new Set(input.ids)), owned=new Set(ids);
    if(!ids.length||ids.some(i=>!units.has(i)))throw Error("보유 장수 명단을 확인하세요.");
    const number=input.count,pins=new Map(input.pins||[]),homes=new Set(pins.values());
    if(!Number.isInteger(number)||number<0||number>10)throw Error("집단 수는 0~10 사이의 정수로 입력하세요.");
    for(const [id,k] of pins){
      if(!owned.has(id)||!Number.isInteger(k)||k<1||k>10)throw Error("고정 장수의 소속을 확인하세요.");
      if(number&&k>number)throw Error(k+"집단의 고정을 해제하거나 집단 수를 늘려 주세요.");
    }
    const solve=count=>solveCount(engine,input,ids,owned,pins,homes,count);
    return number?solve(number):recommend(solve,engine,ids,homes);
  };
  // Final local check after real candidate assignments. Test the reverse swap as well:
  // promoting a stronger bench officer must not strand the outgoing member.
  function promote(ctx,groups,comparison){
    const {engine,owned,pins,ref,rate,valid}=ctx;
    const fixed=comparison.after;
    if(groups.length<2||groups.some(g=>g.ids.length!==5)||fixed.split||fixed.unsafe)return;
    const initial=api.jointRating(engine,groups,fixed.strength),moves=[];
    for(const [k,g] of groups.entries())for(const c of g.candidates){
      if(!api.fieldReady(engine.units.get(c.id)))continue;
      for(const out of g.ids){
        if(out===g.center||out===g.guard||engine.units.get(c.id).power<=engine.units.get(out).power)continue;
        const ids=g.ids.map(i=>i===out?c.id:i);
        if(!valid(ids,k))continue;
        const next=rate(ids);
        if(next.components.length>1||api.fieldRisk(next)||next.exposed.length>g.exposed.length||
           next.links.length<g.links.length||next.gradeSum<g.gradeSum)continue;
        const teams=groups.slice();
        teams[k]={...next,center:g.center,guard:g.guard,label:g.label};
        const stats=api.balanceStats(teams,ref);
        if(!api.mainBand(stats,fixed)||!api.mainBand(stats,comparison.before))continue;
        const score=api.jointRating(engine,teams,stats.strength);
        if(score.value>initial.value+1e-7)moves.push({teams,stats,score,out,id:c.id});
      }
    }
    for(const m of moves.sort((a,b)=>b.score.value-a.score.value)){
      const next=m.teams.map(g=>({...g}));
      const left=api.assignCandidates(engine,next,[...owned],pins);
      const used=new Set(next.flatMap(g=>g.ids.concat(g.candidates.map(c=>c.id))));
      if(groups.some(g=>g.ids.concat(g.candidates.map(c=>c.id)).some(i=>!used.has(i))))continue;
      comparison.promotion={out:m.out,id:m.id,previous:fixed};
      comparison.changed=true;
      comparison.after=m.stats;
      return {groups:next,unassigned:left};
    }
  }
  function solveCount(engine,input,ids,owned,pins,homes,count){
    const {units,relation}=engine,number=input.count;
    const labels=number?[]:[...homes];
    for(let n=1;labels.length<count;n++)if(!labels.includes(n))labels.push(n);
    labels.sort((a,b)=>a-b);
    const fixed=labels.map(k=>ids.filter(i=>pins.get(i)===k));
    if(fixed.some(t=>t.length>10))throw Error("한 집단에 고정할 수 있는 장수는 최대 10명입니다.");
    const legal=(id,k)=>!pins.has(id)||pins.get(id)===labels[k];
    const valid=(main,k)=>main.every(id=>legal(id,k)) &&
      main.length+fixed[k].filter(id=>!main.includes(id)).length<=10;
    const power=i=>units.get(i).power;
    const byPower=(a,b)=>power(b)-power(a)||a-b;
    const all=ids.filter(i=>!units.get(i).dedicated).sort(byPower);
    const top=all.slice(0,5*count);
    const baseline=Math.max(1,sum(top,i=>api.indexBase(units.get(i).base))/count);
    const ref={attack:baseline,defense:baseline};
    const pool=all.length<=100?all:[...new Set([...all.slice(0,Math.max(72,8*count)),...all.filter(i=>pins.has(i))])];
    const network=count>=2&&pool.length>=count*3?api.findLines(engine,pool,count,pins):{leaders:[],guarded:new Map()};
    const cache=new Map();
    function rate(team){
      const main=sorted(team),key=main.join(".");
      let g=cache.get(key);
      if(!g){
        g=engine.evaluate(main,[]);
        g.merit=sum(main,power);
        g.hub=network.leaders.find(i=>main.includes(i));
        const guard=network.guarded.get(g.hub);
        if(guard!=null&&main.includes(guard))g.partner=guard;
        if(cache.size>28000)cache.clear();
        cache.set(key,g);
      }
      return g;
    }
    function rank(gs){
      let coverage=0,protection=0,fragments=0,risk=0,floor=Infinity,weak=Infinity,deficit=0,orphans=0,edges=0,grades=0,total=0,merit=0;
      for(const g of gs){
        risk+=api.fieldRisk(g);
        if(!g.ids.length)continue;
        floor=Math.min(floor,g.attack,g.defense);
        weak=Math.min(weak,g.merit);
        fragments+=g.components.length-1;
        if(g.hub!=null)coverage++;
        if(g.partner!=null)protection++;
        deficit+=Math.max(0,g.ids.length-1-g.links.length);
        orphans+=g.isolated.length;
        edges+=g.links.length;
        grades+=g.gradeSum;
        total+=Math.sqrt(g.attack*g.defense);
        merit+=g.merit;
      }
      // The entire coherence adjustment is bounded by 3% of the common reference.
      const cost=Math.min(6,3*fragments+2*deficit);
      return [-risk,coverage,protection,200*(floor===Infinity?0:floor)/baseline-cost,-fragments,-orphans,-deficit,
        Math.floor(weak/10),Math.floor(merit/10),edges,grades,total];
    }
    const prefer=(l,r)=>api.compareRank(rank(l),rank(r))>0;
    const ctx={engine,pool,count,valid,rate,prefer,ref,pins,labels,network,owned};
    function draft(seed){
      let state=seed;
      const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
      const teams=fixed.map(t=>t.filter(id=>!units.get(id).dedicated).sort(byPower).slice(0,5));
      const free=pool.filter(id=>!pins.has(id));
      for(let depth=0;depth<5&&free.length;depth++)for(let j=0;j<count&&free.length;j++){
        const k=(j+seed+depth)%count, line=teams[k];
        if(line.length>depth||line.length+fixed[k].filter(i=>!line.includes(i)).length>=10)continue;
        let at=0,best=-Infinity;
        for(const [ix,id] of free.entries()){
          const score=power(id)+sum(line,b=>{
            const r=relation(id,b);
            return r.hate?-130:r.natural?42+8*r.grade:0;
          })+rand()*65;
          if(score>best){at=ix;best=score;}
        }
        line.push(...free.splice(at,1));
      }
      return teams.map(rate);
    }
    function improve(start){
      let gs=start;
      for(let pass=0;pass<8;pass++){
        const taken=new Set(gs.flatMap(g=>g.ids));
        const bench=pool.filter(i=>!taken.has(i));
        let best=gs;
        function offer(k,a,l,b){
          if(!valid(a,k)||(b&&!valid(b,l)))return;
          const next=gs.slice();next[k]=rate(a);if(b)next[l]=rate(b);
          if(prefer(next,best))best=next;
        }
        for(const [k,g] of gs.entries())for(const i of g.ids){
          const keep=g.ids.filter(v=>v!==i);
          for(const j of bench)if(legal(j,k))offer(k,[...keep,j]);
          for(let l=0;l<k;l++)if(legal(i,l)){
            for(const j of gs[l].ids)if(legal(j,k))offer(k,[...keep,j],l,gs[l].ids.map(v=>v===j?i:v));
          }
        }
        if(best===gs)break;
        gs=best;
      }
      return gs;
    }
    let base=null;
    for(const seed of count>6?[3,29]:[3,18,29,47,60,86]){
      const gs=improve(draft(seed));
      if(!base||prefer(gs,base))base=gs;
    }
    // Repeating a query must not turn a bounded search into another round of swaps.
    // Keep the original starting point for a replay. Changed pins may still use the last result.
    const query=JSON.stringify([engine.scene,engine.troops,ids,labels,[...pins].sort(([a],[b])=>a-b)]);
    const prior=input.previous;
    if(prior?.scoreModel==="main" && prior.groups.length===count){
      const old=prior.seed?.query===query ? prior.seed.teams :
        labels.map(label=>prior.groups.find(o=>o.label===label)?.ids);
      if(old.every((a,k)=>a&&a.length===base[k].ids.length&&a.every(i=>owned.has(i)&&!units.get(i).dedicated)&&valid(a,k))
        &&new Set(old.flat()).size===old.flat().length){
        const oldGroups=old.map(rate);
        if(prefer(oldGroups,base))base=oldGroups;
      }
    }
    const seed={query,teams:base.map(g=>g.ids.slice())};
    const selected=api.searchBlocks(base,ctx);
    const balanced=api.balanceField(selected,ctx);
    balanced.comparison.single=api.balanceStats(base,ref);
    const groups=balanced.groups.map((g,k)=>({...g,label:labels[k],...ctx.lines?.[k]}));
    balanced.comparison.lines=groups.every(g=>g.center!=null&&g.components.length===1&&g.ids.length===5);
    const unassigned=api.assignCandidates(engine,groups,ids,pins);
    const final=promote(ctx,groups,balanced.comparison)||{groups,unassigned};
    return {...final,metrics:api.fieldSummary(final.groups,ref),reference:ref,lockedIds:[...pins.keys()],
      comparison:balanced.comparison,scene:engine.scene,scoreModel:"main",troops:engine.troops,seed};
  };
})();
