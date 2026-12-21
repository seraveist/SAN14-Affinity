/* A mediation decision has three comparable states: current deployment, movement alone, then the bond. */
(() => {
  "use strict";
  const api = globalThis.SAN14;
  const active = g => api.deployed(g);
  const compare = (a, b) => {
    for (let i = 0; i < a.length; i++)
      if (a[i] !== b[i]) return b[i] - a[i];
    return 0;
  };

  function rerate(engine, group, changes = {}) {
    const g = { ...group, ...changes };
    return { ...g, ...engine.evaluate(g.ids, g.supports) };
  }

  // Return a new layout. Applying a recommendation repeats exactly the movement shown in its preview.
  function moveGroups(engine, original, move) {
    if (!move) return original;
    const groups = [...original];
    const to=original[move.to],from=original[move.from],id=move.id;
    if(!from||!to||!from.candidates.some(c=>c.id===id)||!["join","swap"].includes(move.type))
      throw Error("후보 명단이 달라졌습니다.");
    const rest=from.candidates.filter(c=>c.id!==id);
    if(move.type==="swap"){
      if(from!==to||!to.ids.includes(move.out)||move.out===to.center||move.out===to.guard)throw Error("교대 대상을 확인하세요.");
      groups[move.to]=rerate(engine,to,{
        ids:to.ids.map(i=>i===move.out?id:i),candidates:rest
      });
    }else{
      if(to.supports.length>=5)return null;
      if(from!==to){
        if(api.members(to).length>=10)return null;
        groups[move.from]={...from,candidates:rest};
      }
      groups[move.to]=rerate(engine,to,{
        supports:[...to.supports,id],candidates:from===to?rest:to.candidates
      });
    }
    return groups;
  }

  function deployment(engine, groups) {
    const positions = new Map();
    const totals = groups.map(g => ({ attack: g.attack, defense: g.defense }));
    for (const [index, g] of groups.entries()) {
      const near = active(g);
      for (const id of near) {
        const row = g.rows.find(r => r.id === id);
        const degree = row ? g.links.filter(link => link.a === id || link.b === id).length : 0;
        positions.set(id, { index, near, row, degree, isolated: g.isolated.includes(id), profile: engine.profile(id, near) });
      }
    }
    return {
      positions,
      totals,
      unsafe: groups.reduce((sum, g) => sum + api.fieldRisk(g),0)
    };
  }

  function panels(totals) {
    const attacks = totals.map(g => g.attack),
      defenses = totals.map(g => g.defense);
    const minAttack = Math.min(...attacks),
      minDefense = Math.min(...defenses);
    return {
      minAttack,
      minDefense,
      attackGap: Math.max(...attacks) - minAttack,
      defenseGap: Math.max(...defenses) - minDefense,
      attack: attacks.reduce((a, b) => a + b, 0),
      defense: defenses.reduce((a, b) => a + b, 0)
    };
  }

  function measure(engine, context, home, ids, kind, meeting) {
    const totals = context.totals.map(g => ({ ...g }));
    const beforeTotals = context.totals.map(g => ({ ...g }));
    const improved = new Set(),
      rescued = [],
      reinforced = [],
      anchors = new Set(), newPairs=new Set(), newReceivers=new Set();
    let attack = 0,
      defense = 0,
      gradeGain = 0,
      supportGradeGain = 0;
    for (const a of ids) {
      const pos = context.positions.get(a);
      if (!pos.row) continue;
      const contacts = ids.filter(b => b !== a && (meeting || context.positions.get(b).index === pos.index));
      const visitors = contacts.filter(b => !pos.near.includes(b));
      const profile = visitors.length ? engine.profile(a, [...pos.near, ...visitors]) : pos.profile;
      const before = visitors.length ? engine.score(profile) : pos.row;
      const hasVisitingFriend = visitors.some(b => context.positions.get(b).row && engine.relation(a, b).natural);
      if (!pos.isolated || hasVisitingFriend) anchors.add(a);
      let extra = 0,
        connected = false;
      for (const b of contacts) {
        const r = engine.relation(a, b),
          after = engine.projectRelation(r, kind);
        const mainPair = !!context.positions.get(b).row;
        const grade = after.grade - r.grade;
        if (!r.buff) {
          extra++;
          newPairs.add(engine.pair(a,b));
          newReceivers.add(a);
        }
        if (mainPair) gradeGain += grade;
        else supportGradeGain += grade;
        if (mainPair && !r.natural) connected = true;
        if (!r.buff || grade) {
          improved.add(a);
          improved.add(b);
        }
      }
      if (connected && pos.isolated && !hasVisitingFriend && (!home.positions.get(a)?.row || home.positions.get(a).isolated))
        rescued.push(a);
      else if (connected && pos.degree === 1 && (home.positions.get(a)?.degree ?? 0) <= 1) reinforced.push(a);
      const after = extra ? engine.score(profile, extra) : before;
      attack += after.attack - before.attack;
      defense += after.defense - before.defense;
      for (const stat of ["attack", "defense"]) {
        beforeTotals[pos.index][stat] += before[stat] - pos.row[stat];
        totals[pos.index][stat] += after[stat] - pos.row[stat];
      }
    }
    const anchored = rescued.filter(a => [...anchors].some(b => meeting || context.positions.get(a).index === context.positions.get(b).index));
    const independent = rescued.filter(a => !anchored.includes(a));
    return { attack, defense, gradeGain, supportGradeGain, rescued, anchored, independent, reinforced,
      newPairs:newPairs.size, newReceivers:[...newReceivers], participants: improved.size, before: panels(beforeTotals), after: panels(totals) };
  }

  const sections = {
    local: "집단 내 3인 의형제",
    bridge: "집단 간 3인 의형제",
    rotation: "후보 투입 후 3인 의형제",
    marriage: "현재 배치에서 결혼",
    marriageBridge: "집단 간 결혼",
    marriageMove: "후보 동행 후 결혼",
    marriageRotation: "후보 교대 후 결혼"
  };
  api.fieldBondSections = sections;

  // At most ten officers per group. Different trios cannot share anyone, so their panel deltas add.
  function localOathSet(rows, home, ref) {
    const totals = home.totals.map(g => ({ ...g })),
      chosen = [];
    for (const [index, front] of home.totals.entries()) {
      const options = rows.filter(r => home.positions.get(r.ids[0]).index === index);
      let best = [],
        bestRank = null;

      function score(selection) {
        const a = front.attack + selection.reduce((sum, r) => sum + r.local.attack, 0);
        const d = front.defense + selection.reduce((sum, r) => sum + r.local.defense, 0);
        const rank = [...api.floorRank(a,d,ref),
          selection.reduce((sum, r) => sum + r.local.rescued.length, 0),
          selection.reduce((sum,r)=>sum+r.local.newPairs,0),
          selection.reduce((sum, r) => sum + r.local.gradeGain, 0), -selection.length
        ];
        if (!bestRank || compare(rank, bestRank) < 0) { bestRank = rank;
          best = selection; }
      }
      function visit(start,chosen,used) {
        for(let i=start;i<options.length;i++){
          const row=options[i];
          if(row.ids.some(id=>used.has(id)))continue;
          const next=[...chosen,row];
          score(next);
          if(next.length<3)visit(i+1,next,new Set([...used,...row.ids]));
        }
      }
      visit(0,[],new Set());
      for (const r of best) {
        chosen.push(r);
        totals[index].attack += r.local.attack;
        totals[index].defense += r.local.defense;
      }
    }
    return { choices: chosen, after: panels(totals), rescued: chosen.flatMap(r => r.local.rescued) };
  }

  const pairs=xs=>xs.flatMap((x,i)=>xs.slice(i+1).map(y=>[x,y]));
  const subsets=(xs,n)=>n===0?[[]]:n>xs.length?[]:
    xs.flatMap((x,i)=>subsets(xs.slice(i+1),n-1).map(t=>[x,...t]));
  const usable=groups=>groups.flatMap(g=>[...g.ids,...g.candidates.map(c=>c.id)]);
  function homesOf(plan){
    const locked=new Set(plan.lockedIds);
    return new Map(plan.groups.flatMap(g=>api.members(g).filter(i=>locked.has(i)).map(i=>[i,g.label])));
  }
  // Pins bind the home, including any primary who rotates out of the five.
  function fitsHome(owners,label,main){
    let seats=main.length;
    for(const [id,home] of owners)if(home===label&&!main.includes(id))seats++;
    return seats<=10;
  }
  const rosterOf=plan=>[...plan.groups.flatMap(api.members),...plan.unassigned].sort((a,b)=>a-b);

  // Build one undirected graph from all owned officers, including inactive contacts.
  // Only a natural relationship can connect units; assist alone is directional.
  function rosterGraph(engine,plan){
    const ids=rosterOf(plan),adj=new Map(ids.map(i=>[i,[]]));
    for(const [n,i] of ids.entries())for(let k=n+1;k<ids.length;k++){
      const j=ids[k];
      if(engine.mayLink&&!engine.mayLink(i,j))continue;
      if(engine.relation(i,j).natural){adj.get(i).push(j);adj.get(j).push(i);}
    }
    const seen=new Set(),parts=[],arms=[];
    for(const root of ids){
      if(seen.has(root))continue;
      const order=[],discovery=new Map(),bridges=[];
      function walk(i,parent){
        const start=order.length;
        let low=start;
        discovery.set(i,start);order.push(i);seen.add(i);
        for(const j of adj.get(i)){
          if(j===parent)continue;
          if(discovery.has(j)){low=Math.min(low,discovery.get(j));continue;}
          const back=walk(j,i);
          if(back>start)bridges.push([i,j,discovery.get(j),order.length]);
          low=Math.min(low,back);
        }
        return low;
      }
      walk(root,null);parts.push(order);
      for(const [i,j,a,b] of bridges){
        const size=b-a,rest=order.length-size;
        // A small branch can be deployed intact while its existing contact stays.
        if(size>=3&&size<=4&&rest>=3)arms.push({members:order.slice(a,b),bridge:[j,i]});
        if(rest>=3&&rest<=4&&size>=3)arms.push({members:[...order.slice(0,a),...order.slice(b)],bridge:[i,j]});
      }
    }
    return {adj,parts,arms};
  }

  function rescueBlocks(engine,plan,graph){
    const available=new Set([...plan.unassigned,...plan.groups.flatMap(g=>g.pinnedOnly)]
      .filter(i=>api.fieldReady(engine.units.get(i))));
    return graph.parts.filter(b=>b.length<=2&&b.every(i=>available.has(i))&&b.some(i=>!engine.sworn.has(i)));
  }
  function rescueMoves(blocks){
    const singles=blocks.filter(b=>b.length===1).flat();
    const moves=[...singles.map(i=>[i]),...pairs(singles)].map(incoming=>({incoming,entries:[incoming]}));
    for(const pair of blocks.filter(b=>b.length===2)){
      moves.push({incoming:pair,entries:[pair,...pair.map(i=>[i])],pair});
      for(const i of singles)moves.push({incoming:[...pair,i],entries:pair.map(j=>[j,i]),pair});
    }
    return moves;
  }
  function improvesBalance(a,b){
    const gains=[a.minAttack-b.minAttack,a.minDefense-b.minDefense,b.attackGap-a.attackGap,b.defenseGap-a.defenseGap];
    return gains.every(v=>v>=0)&&gains.some(v=>v>0);
  }

  function replay(engine,plan,choices,graph){
    const owners=homesOf(plan),used=new Set(),changed=new Set();
    const owned=rosterOf(plan),blocks=rescueBlocks(engine,plan,graph);
    const groups=plan.groups.map(g=>({...g}));
    if(groups.some(g=>g.supports.length))throw Error("동행 전의 기본 편성에서 다시 계산하세요.");
    for(const c of choices){
      const {label,ids,incoming,out}=c,g=groups.find(g=>g.label===label);
      if(!g||changed.has(label)||ids.some(i=>used.has(i))||incoming.length!==out.length||
        new Set(out).size!==out.length||new Set(incoming).size!==incoming.length||
        out.some(i=>!g.ids.includes(i)||i===g.center||i===g.guard)||
        incoming.some(i=>used.has(i)||(owners.has(i)&&owners.get(i)!==label)))
        throw Error("의형제 추천의 소속과 교대 대상을 확인하세요.");
      const main=g.ids.filter(i=>!out.includes(i)).concat(incoming);
      if(!fitsHome(owners,label,main))throw Error("고정 장수를 포함하면 집단 정원 10명을 초과합니다.");
      if(!ids.every(i=>main.includes(i))||!ids.some(i=>g.ids.includes(i)))
        throw Error("기존 주력을 포함해 의형제 세 명이 함께 출진해야 합니다.");
      if(c.network){
        if(!validNetworkMove(engine,plan,graph,g,main,c))throw Error("연결된 장수와 고정 소속을 다시 확인하세요.");
      }else if(![1,2,3].includes(incoming.length)||incoming.some(i=>
        !blocks.some(b=>b.includes(i)&&b.every(j=>incoming.includes(j))&&b.some(j=>ids.includes(j)))))
        throw Error("의형제 추천의 소속과 교대 대상을 확인하세요.");
      changed.add(label);[...ids,...incoming].forEach(i=>used.add(i));
      engine=engine.withBond("oath",ids);
      Object.assign(g,engine.evaluate(main,[]));
      if(g.components.length!==1)throw Error("의형제 중개 후 주력 관계망이 나뉩니다.");
    }
    const unassigned=api.assignCandidates(engine,groups,owned,owners);
    const metrics=api.fieldSummary(groups,plan.reference);
    return {engine,plan:{...plan,groups,unassigned,metrics,automatic:null,comparison:null,seed:null}};
  }
  api.previewRescue=(e,p,choices)=>replay(e,p,choices,rosterGraph(e,p));

  // Preview all changes together and reject any nominal rescue that loses a
  // previously usable officer. Never treat a pinned-only assignment as usable.
  function verifyChoice(engine,plan,graph,choices,totals){
    const before=usable(plan.groups),starts=panels(plan.groups),stats=panels(totals);
    const next=replay(engine,plan,choices,graph).plan,ready=new Set(usable(next.groups));
    if(before.some(i=>!ready.has(i)))return null;
    if(next.groups.some((g,k)=>g.attack!==totals[k].attack||g.defense!==totals[k].defense))
      throw Error("의형제 중개 전후 공방 지수를 확인하세요.");
    const detail=choices.map(c=>{
      const main=next.groups.find(g=>g.label===c.label).ids;
      const bench=c.out.map(id=>{
        const home=next.groups.find(g=>g.candidates.some(x=>x.id===id));
        const {type,out}=home.candidates.find(x=>x.id===id);
        return {id,label:home.label,type,out};
      });
      const r=c.pair&&engine.relation(...c.pair);
      const pairType=r&&(r.oath?"의형제":r.spouse?"배우자":r.kin?"혈연":r.ab&&r.ba?"쌍방 친애":"일방 친애");
      return {...c,main,bench,pairType};
    });
    const newCandidates=next.groups.flatMap(g=>g.candidates.filter(c=>!before.includes(c.id))
      .map(({id,type,out})=>({id,label:g.label,type,out})));
    return {choices:detail,incoming:choices.flatMap(c=>c.incoming),after:stats,unassigned:next.unassigned,newCandidates,
      used:ready.size,net:{minAttack:stats.minAttack-starts.minAttack,minDefense:stats.minDefense-starts.minDefense,
        attack:stats.attack-starts.attack,defense:stats.defense-starts.defense}};
  }
  function projectChoice(engine,g,moved,context,ids,incoming,out,merit,details){
    if(engine.bondIssue("oath",ids))return null;
    const extra=pairs(ids).filter(([a,b])=>!engine.relation(a,b).natural).map(([a,b])=>({a,b}));
    const links=moved.links.concat(extra);
    if(links.length<g.links.length||api.relationComponents(moved.ids,links).length!==1)return null;
    const bond=measure(engine,context,context,ids,"oath",false);
    const attack=moved.attack+bond.attack,defense=moved.defense+bond.defense;
    if(attack<g.attack||defense<g.defense)return null;
    return {label:g.label,ids,incoming,out,attack,defense,meritDelta:merit/100,...details,
      newLinks:extra.length,rotation:{attack:moved.attack-g.attack,defense:moved.defense-g.defense},
      bond:{attack:bond.attack,defense:bond.defense},links:links.length};
  }
  const safeMove=(g,h)=>!h.conflicts&&api.fieldRisk(h)<=api.fieldRisk(g)&&h.exposed.length<=g.exposed.length;
  function rescuePlans(engine,plan,focus,graph){
    const {groups}=plan,homes=homesOf(plan),power=i=>engine.units.get(i).power;
    const candidates=rescueBlocks(engine,plan,graph).filter(b=>new Set(b.filter(i=>homes.has(i)).map(i=>homes.get(i))).size<=1);
    const priority=b=>Number(b.some(i=>focus.includes(i))),strongest=b=>Math.max(...b.map(power));
    candidates.sort((a,b)=>priority(b)-priority(a)||strongest(b)-strongest(a)||a[0]-b[0]);
    const free=[],blocks=[];
    for(const b of candidates)if(free.length+b.length<=10){blocks.push(b);free.push(...b);}
    if(!free.length)return [];
    const moves=rescueMoves(blocks);
    const starts=panels(groups),sumPower=ids=>ids.reduce((v,i)=>v+Math.round(100*power(i)),0);
    const withinGaps=m=>m.attackGap<=starts.attackGap&&m.defenseGap<=starts.defenseGap;
    const mask=ids=>ids.reduce((bits,i)=>bits|(1<<free.indexOf(i)),0);
    const stability=m=>[...api.floorRank(m.minAttack,m.minDefense,plan.reference),...api.gapRank(m,plan.reference)];
    const options=groups.map((g,k)=>{
      const offers=new Map();
      if(g.ids.length!==5)return [];
      const movable=g.ids.filter(i=>i!==g.center&&i!==g.guard);
      for(const {incoming,entries,pair} of moves){
        if(incoming.some(i=>homes.has(i)&&homes.get(i)!==g.label))continue;
        for(const out of subsets(movable,incoming.length)){
          const merit=sumPower(incoming)-sumPower(out);
          if(merit<0)continue;
          const kept=g.ids.filter(i=>!out.includes(i)),team=kept.concat(incoming);
          if(!fitsHome(homes,g.label,team))continue;
          const moved=engine.evaluate(team,[]);
          if(!safeMove(g,moved))continue;
          const context=deployment(engine,[moved]);
          for(const entrants of entries)for(const anchors of subsets(kept,3-entrants.length)){
            const ids=[...anchors,...entrants];
            if(!focus.every(i=>ids.includes(i)))continue;
            const choice=projectChoice(engine,g,moved,context,ids,incoming,out,merit,{pair});
            if(!choice)continue;
            const anchorDegree=moved.links.filter(l=>anchors.includes(l.a)||anchors.includes(l.b)).length;
            const solo=panels(groups.map((x,j)=>j===k?choice:x));
            const rank=[Number(withinGaps(solo)),...api.floorRank(choice.attack,choice.defense,plan.reference),
              ...stability(solo),merit,choice.links,anchorDegree,
              Number(anchors.includes(g.center)),choice.attack+choice.defense];
            const bits=mask(incoming),list=offers.get(bits)||[];
            list.push({k,bits,rank,merit,choice});offers.set(bits,list);
          }
        }
      }
      // A different outgoing roster can be the only one that still has a usable
      // bench after another group changes. Keep its best option before repeats.
      return [...offers.values()].flatMap(rows=>{
        const seen=new Set(),first=[],rest=[];
        for(const row of rows.sort((a,b)=>compare(a.rank,b.rank))){
          const key=row.choice.out.join(",");
          (seen.has(key)?rest:first).push(row);
          seen.add(key);
        }
        return [...first,...rest].slice(0,10);
      });
    });
    const tiers=[[{bits:0,choices:[],totals:groups,merit:0,rank:[]}]];
    for(const offers of options){
      if(!offers.length)continue;
      for(let n=tiers.length;n>0;n--){
        const pool=tiers[n]||[];
        for(const state of tiers[n-1])for(const opt of offers){
          if(opt.bits&state.bits)continue;
          const totals=state.totals.slice();totals[opt.k]=opt.choice;
          const choices=[...state.choices,opt.choice],merit=state.merit+opt.merit;
          const m=panels(totals),rescued=choices.flatMap(c=>c.incoming);
          const rank=[Number(withinGaps(m)),rescued.length,...stability(m),
            sumPower(rescued),merit,
            m.attack+m.defense];
          pool.push({bits:state.bits|opt.bits,choices,totals,merit,rank});
        }
        if(pool.length){
          // Preserve more than one destination for the same incoming officers.
          // A plan strong on attack alone can crowd out every defensive option.
          const routes=new Map(),layouts=new Map(),counts=new Map(),leaders=new Map();
          const best=[],diverse=[],reserve=[];
          for(const row of pool.sort((a,b)=>compare(a.rank,b.rank))){
            const route=row.choices.map(c=>c.label+"/"+mask(c.incoming)).join("|");
            const layout=route+":"+row.choices.map(c=>c.out.join(",")).join("|");
            // Different oaths for the same five can change replacement eligibility.
            const variants=layouts.get(layout)||0;
            if(variants>=3)continue;
            layouts.set(layout,variants+1);
            const copies=routes.get(route)||0;
            routes.set(route,copies+1);
            const top=leaders.get(row.bits)||0;
            if(top<6){best.push(row);leaders.set(row.bits,top+1);}
            else (copies<3?diverse:reserve).push(row);
          }
          tiers[n]=[];
          for(const row of best.concat(diverse,reserve)){
            const seen=counts.get(row.bits)||0;
            if(seen>=16)continue;
            counts.set(row.bits,seen+1);tiers[n].push(row);
            if(tiers[n].length===64)break;
          }
          tiers[n].sort((a,b)=>compare(a.rank,b.rank));
        }
      }
    }
    const results=[];
    for(const tier of tiers.slice(1)){
      let attempts=0;
      for(const {choices,totals} of tier){
        const stats=panels(totals);
        if(!withinGaps(stats))continue;
        const incoming=choices.flatMap(c=>c.incoming);
        if(results.some(r=>r.incoming.length>incoming.length||
          (r.incoming.length===incoming.length&&!improvesBalance(stats,r.after))))continue;
        if(++attempts>16)break;
        const r=verifyChoice(engine,plan,graph,choices,totals);
        if(r){results.push(r);break;}
      }
    }
    return results;
  }
  // Large components get their own comparison. A single external relationship
  // is reported explicitly; it is not evidence of total isolation.
  const sameSet=(a,b)=>a.length===b.length&&a.every(i=>b.includes(i))&&new Set(a).size===a.length;
  function connected(graph,ids){
    if(!ids.length)return false;
    const seen=new Set([ids[0]]);
    for(const i of seen)for(const j of graph.adj.get(i)||[])if(ids.includes(j))seen.add(j);
    return seen.size===ids.length;
  }
  function validNetworkMove(engine,plan,graph,g,main,c){
    const {members,unit,bridge}=c.network;
    if(!Array.isArray(members)||!Array.isArray(unit)||unit.length<3||unit.length>4||
      new Set(unit).size!==unit.length||!unit.every(i=>members.includes(i)&&main.includes(i))||
      !connected(graph,unit)||!c.incoming.every(i=>unit.includes(i)&&api.fieldReady(engine.units.get(i)))||
      !c.ids.some(i=>unit.includes(i))||!c.ids.some(i=>!members.includes(i)))return false;
    if(plan.groups.some(h=>h.label!==g.label&&h.ids.some(i=>members.includes(i)))||
      g.ids.some(i=>members.includes(i)&&!unit.includes(i)))return false;
    if(bridge)return graph.arms.some(a=>sameSet(a.members,members)&&
      a.bridge[0]===bridge[0]&&a.bridge[1]===bridge[1]&&main.includes(bridge[1])&&sameSet(unit,members));
    return graph.parts.some(part=>sameSet(part,members));
  }

  // One of five seats must remain available for a host. For a larger network,
  // grow only connected 3/4-person units, without severing any active member.
  function unitsFor(graph,block,g,eligible){
    const {members,bridge}=block;
    if(bridge||members.length===3)return members.every(eligible)?[members]:[];
    const allowed=new Set(members.filter(eligible)),visited=new Set(),units=[];
    const fixed=g.ids.filter(i=>members.includes(i));
    function grow(ids){
      const key=ids.join(",");
      if(visited.has(key)||visited.size>=1200)return;
      visited.add(key);
      if(ids.length>=3&&fixed.every(i=>ids.includes(i)))units.push(ids);
      if(ids.length===4)return;
      for(const i of ids)for(const j of graph.adj.get(i)){
        if(allowed.has(j)&&!ids.includes(j))grow([...ids,j].sort((a,b)=>a-b));
      }
    }
    for(const i of fixed.length?[fixed[0]]:allowed)if(allowed.has(i))grow([i]);
    return units.sort((a,b)=>b.length-a.length);
  }

  function networkPlans(engine,plan,focus,graph){
    const {groups}=plan,owners=homesOf(plan),start=panels(groups);
    const ready=new Set(usable(groups)),power=ids=>ids.reduce((v,i)=>v+Math.round(100*engine.units.get(i).power),0);
    const blocks=graph.parts.filter(b=>b.length>=3&&b.length<graph.adj.size).map(members=>({members})).concat(graph.arms);
    const results=[];
    for(const block of blocks){
      const {members,bridge}=block;
      const activeIn=groups.filter(g=>g.ids.some(i=>members.includes(i)));
      if(activeIn.length>1)continue;
      const offers=[];
      for(const [k,g] of groups.entries()){
        if(g.ids.length!==5||activeIn.length&&activeIn[0]!==g||bridge&&!g.ids.includes(bridge[1]))continue;
        const eligible=i=>(!owners.has(i)||owners.get(i)===g.label)&&
          (g.ids.includes(i)||api.fieldReady(engine.units.get(i)));
        for(const unit of unitsFor(graph,block,g,eligible)){
          const incoming=unit.filter(i=>!g.ids.includes(i));
          if(!incoming.length&&g.components.length===1)continue;
          const movable=g.ids.filter(i=>!members.includes(i)&&i!==g.center&&i!==g.guard&&i!==bridge?.[1]);
          for(const out of subsets(movable,incoming.length)){
            const team=g.ids.filter(i=>!out.includes(i)).concat(incoming);
            if(!fitsHome(owners,g.label,team))continue;
            const moved=engine.evaluate(team,[]);
            if(!safeMove(g,moved))continue;
            const context=deployment(engine,[moved]),merit=power(incoming)-power(out);
            for(const ids of subsets(team,3)){
              if(!focus.every(i=>ids.includes(i))||!ids.some(i=>unit.includes(i))||
                 !ids.some(i=>!members.includes(i)))continue;
              const cross=ids.some(i=>unit.includes(i)&&ids.some(j=>!members.includes(j)&&
                !engine.relation(i,j).natural));
              if(!cross)continue;
              const network={members,unit,bridge:bridge||null,
                alreadyActive:unit.filter(i=>g.ids.includes(i)),alreadyUsable:unit.filter(i=>ready.has(i))};
              const c=projectChoice(engine,g,moved,context,ids,incoming,out,merit,{network});
              if(!c)continue;
              // Individual power is a drafting heuristic. Only a strict improvement
              // on BOTH panels and links can override it for a connected deployment.
              if(merit<0&&(c.attack<=g.attack||c.defense<=g.defense||c.links<=g.links.length))continue;
              const totals=groups.slice();totals[k]=c;
              const m=panels(totals);
              if(m.attackGap>start.attackGap||m.defenseGap>start.defenseGap)continue;
              const rank=[unit.length,incoming.filter(i=>!ready.has(i)).length,
                Math.min(m.minAttack,m.minDefense),m.minAttack+m.minDefense,
                -Math.max(m.attackGap,m.defenseGap),-m.attackGap-m.defenseGap,c.links,
                Math.min(c.attack,c.defense),c.attack+c.defense,merit];
              offers.push({c,totals,rank,g});
            }
          }
        }
      }
      const ordered=offers.sort((a,b)=>compare(a.rank,b.rank));
      for(const {c,totals,g} of ordered.slice(0,32)){
        const result=verifyChoice(engine,plan,graph,[c],totals);
        if(!result)continue;
        if(c.incoming.length&&c.ids.every(i=>g.ids.includes(i))){
          const same=engine.withBond("oath",c.ids).evaluate(g.ids,[]);
          result.keep={attack:same.attack,defense:same.defense,links:same.links.length};
        }
        results.push(result);
        break;
      }
    }
    return results;
  }

  function reinforcements(engine,plan,focus){
    if(!plan.unassigned||plan.groups.some(g=>g.supports.length))return {rescuePlans:[],networkPlans:[]};
    const graph=rosterGraph(engine,plan);
    return {rescuePlans:rescuePlans(engine,plan,focus,graph),networkPlans:networkPlans(engine,plan,focus,graph)};
  }

  api.fieldMediation = function(engine, plan, focus = []) {
    const groups = plan.groups,
      home = deployment(engine, groups),
      start = panels(home.totals);
    const result = Object.fromEntries(Object.keys(sections).map(key => [key, new Map()]));
    const canInclude = ids => focus.every(id => ids.includes(id));
    const floorRank = p => api.floorRank(p.minAttack,p.minDefense,plan.reference);

    function consider(kind, members, ctx = home, move = null) {
      if (!canInclude(members) || engine.bondIssue(kind, members)) return;
      const ids = [...members].sort((a, b) => a - b);
      const bridge = ids.some(id => ctx.positions.get(id).index !== ctx.positions.get(ids[0]).index);
      const local = measure(engine, ctx, home, ids, kind, false);
      const potential = bridge ? measure(engine, ctx, home, ids, kind, true) : local;
      if (potential.participants !== ids.length) return;
      // Allow a spouse's link grade to improve without spending a primary slot or adding a second buff.
      const supportOnly = !potential.attack && !potential.defense && !potential.gradeGain && potential.supportGradeGain > 0;
      if (supportOnly && kind !== "marriage") return;
      const layout = local.before;
      const preservesFloors = local.after.minAttack >= start.minAttack && local.after.minDefense >= start.minDefense;
      const net = {
        attack: local.after.attack - start.attack, defense: local.after.defense - start.defense,
        minAttack: local.after.minAttack - start.minAttack, minDefense: local.after.minDefense - start.minDefense
      };
      // Compare against the original deployment, including losses on the departing front.
      if (move && (!preservesFloors || (net.minAttack === 0 && net.minDefense === 0 &&
          net.attack <= 0 && net.defense <= 0 && net.attack + net.defense < 0))) return;
      const rank = [-ctx.unsafe, Number(preservesFloors), ...floorRank(local.after),
        Number(!supportOnly), local.rescued.length, local.anchored.length,
        ...(bridge ? [potential.rescued.length, potential.anchored.length] : []),
        potential.newPairs, potential.newReceivers.length,
        Math.min(net.attack/plan.reference.attack,net.defense/plan.reference.defense),
        ...(bridge ? floorRank(potential.after) : []),
        -Math.max(local.after.attackGap / plan.reference.attack, local.after.defenseGap / plan.reference.defense),
        Math.min(potential.attack / plan.reference.attack, potential.defense / plan.reference.defense),
        potential.reinforced.length, local.gradeGain, potential.gradeGain, potential.supportGradeGain, potential.attack + potential.defense
      ];
      const key = kind === "oath" ? (move ? "rotation" : bridge ? "bridge" : "local") :
        (move ? (move.type === "join" ? "marriageMove" : "marriageRotation") : bridge ? "marriageBridge" : "marriage");
      const idKey = ids.join(",");
      const prior = result[key].get(idKey);
      if (prior && compare(rank, prior.rank) >= 0) return;
      const rotation = move ? { ...move, attack: layout.attack - start.attack, defense: layout.defense - start.defense } : null;
      result[key].set(idKey, {
        kind,
        ids,
        bridge,
        move,
        rotation,
        net,
        local,
        potential,
        rank,
        start
      });
    }
    const officers = [...home.positions.keys()].sort((a, b) => a - b);
    for (const [i, a] of officers.entries())
      for (let j = i + 1; j < officers.length; j++) {
        const b = officers[j];
        if (engine.units.get(a).gender !== engine.units.get(b).gender) consider("marriage", [a, b]);
        else if (!engine.sworn.has(a) && !engine.sworn.has(b)) {
          for (let k = j + 1; k < officers.length; k++) consider("oath", [a, b, officers[k]]);
        }
      }
    // Each alternative starts from the main roster. Include only a verified candidate move.
    for(const [from,g] of groups.entries())for(const candidate of g.candidates){
      // A joint change is evaluated in full on its group card, never as a solo move.
      if(candidate.type==="team")continue;
      const id=candidate.id,unit=engine.units.get(id);
      if(focus.some(i=>i!==id&&!groups.some(h=>active(h).includes(i))))continue;
      for(const [to,target] of groups.entries()){
        if(from!==to&&(plan.lockedIds?.includes(id)||api.members(target).length>=10))continue;
        const option=from===to?candidate:api.candidateOption(engine,target,id);
        if(!option||(from!==to&&option.type!=="join"))continue;
        const move={type:option.type,from,to,id,out:option.out};
        const layout=moveGroups(engine,groups,move);
        if(!layout||api.fieldRisk(layout[to])>api.fieldRisk(target))continue;
        const ctx=deployment(engine,layout);
        const others=active(layout[to]).filter(i=>i!==id);
        for(const [j,a] of others.entries()){
          if(engine.units.get(a).gender!==unit.gender)consider("marriage",[id,a],ctx,move);
          else for(const b of others.slice(j+1))consider("oath",[id,a,b],ctx,move);
        }
      }
    }
    const oathSet = focus.length ? null : localOathSet([...result.local.values()], home, plan.reference);
    for (const key of Object.keys(result)) result[key] = [...result[key].values()].sort((a, b) =>
      compare(a.rank, b.rank) || a.ids.join(",").localeCompare(b.ids.join(","))).slice(0, 3);
    return { ...result, oathSet, ...reinforcements(engine,plan,focus) };
  };

  api.previewFieldBond = function(engine, plan, candidate) {
    const { kind, ids, move } = candidate;
    if(move && move.from!==move.to && plan.lockedIds?.includes(move.id))
      throw Error("고정한 장수는 다른 집단으로 옮길 수 없습니다.");
    const nextEngine = engine.withBond(kind, ids);
    const layout = moveGroups(engine, plan.groups, move);
    if (!layout || layout.some(g=>api.members(g).length>10)) throw Error("집단 정원을 확인하세요.");
    const deployed=new Set(layout.flatMap(active));
    if (!ids.every(id => deployed.has(id))) throw Error("중개 대상의 출진 명단을 확인하세요.");
    const groups = layout.map(g => rerate(nextEngine, g));
    // Rebuild the bench from the new active roster. A prior swap may target
    // someone who just left, and even a bond without a move changes deltas.
    const unassigned=api.assignCandidates(nextEngine,groups,rosterOf(plan),homesOf(plan));
    const nextPlan = { ...plan, groups, unassigned, metrics:api.fieldSummary(groups,plan.reference),
      comparison:null,automatic:null,seed:null };
    return { engine: nextEngine, plan: nextPlan };
  };
})();
