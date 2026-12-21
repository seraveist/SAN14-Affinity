/* One decision across all fronts. Teams share a finite pool of escorts.
   Each row contains the exact local decisions, never a sum of previews. */
(()=>{
  "use strict";
  const api=globalThis.SAN14;
  const sorted=xs=>[...xs].sort((a,b)=>a-b);
  const owners=p=>new Map(p.groups.flatMap(g=>api.members(g).filter(i=>p.lockedIds.includes(i)).map(i=>[i,g.label])));
  const roster=p=>sorted(p.groups.flatMap(api.members).concat(p.unassigned));
  const usable=p=>p.groups.flatMap(g=>g.ids.concat(g.candidates.map(c=>c.id)));
  const desc=(a,b)=>api.compareRank(b.rank,a.rank);
  const floor=t=>Math.min(t.minAttack,t.minDefense);
  const gap=t=>Math.max(t.attackGap,t.defenseGap);
  const metrics=(groups,p)=>{
    const {rank,...m}=api.fieldSummary(groups,p.reference);
    return m;
  };
  const statRank=t=>[-t.unsafe,-t.split,-t.isolated,floor(t),t.minAttack+t.minDefense,
    -gap(t),-t.attackGap-t.defenseGap,t.strength,t.links];
  const rowKey=gs=>gs.map(g=>g.label+"="+sorted(g.ids).join(".")).join("/");
  const keyOf=t=>t.kind+sorted(t.ids).join(".");
  const asBond=(kind,ids)=>({kind,ids:sorted(ids)});
  const isCheer=(e,id)=>e.units.get(id).cheer;
  function nearby(e,g,id){
    if(id==null)return g;
    return e.evaluate(g.ids,[id]);
  }
  function prepare(e,p){
    const ids=roster(p),pins=owners(p);
    const active=new Set(usable(p)),cache=new Map();
    const cheer=ids.filter(i=>isCheer(e,i)).sort((a,b)=>Number(pins.has(b))-Number(pins.has(a))||
      Number(active.has(b))-Number(active.has(a))||a-b);
    return {e,p,ids,pins,active,cache,cheer};
  }

  // Reserve an escort as one candidate slot. Never leak these temporary
  // reservations into the player's pins. Recheck all displaced candidates.
  function rebuild(ctx,rows,bonds){
    const {e,p,pins,ids,active}=ctx,assigned=new Map(pins),occupied=new Set(),escorts=new Set();
    const f=bonds.length?e.withBonds(bonds):e;
    const groups=rows.map((r,k)=>{
      const {label,center,guard}=p.groups[k];
      if(r.escort!=null){
        assigned.set(r.escort,label);escorts.add(r.escort);
      }
      return {...f.evaluate(r.ids,[]),label,center,guard,escort:r.escort};
    });
    const unassigned=api.assignCandidates(f,groups,ids,assigned,escorts);
    for(const [k,g] of groups.entries()){
      if(g.ids.length>5||g.candidates.length>5||api.members(g).length>10||
        (g.escort!=null&&!g.candidates.some(c=>c.id===g.escort&&c.type==="join"))||
        [g.center,g.guard].some(i=>i!=null&&!g.ids.includes(i))||
        api.fieldRisk(g)>api.fieldRisk(p.groups[k])||g.exposed.length>p.groups[k].exposed.length)return;
      for(const id of api.members(g)){
        if(occupied.has(id)||assigned.has(id)&&assigned.get(id)!==g.label)return;
        occupied.add(id);
      }
    }
    const plan={...p,groups,unassigned},have=new Set(usable(plan));
    if([...active].some(i=>!have.has(i))||ids.length!==occupied.size+unassigned.length)return;
    return {plan,engine:f,have};
  }

  // A marriage can change one or both directed buffs, including the assist
  // exception. Enumerate disjoint couples inside a team, then combine them
  // with a same-sex trio. A spouse may also be in a separate sworn trio.
  function localOptions(ctx,ids,escort,mode){
    const {e,cache}=ctx,all=escort==null?ids:ids.concat(escort);
    const key=ids.join(".")+"|"+escort+"|"+mode;
    if(cache.has(key))return cache.get(key);
    const base=e.evaluate(ids,[]),deployed=nearby(e,base,escort);
    if(escort!=null&&(ids.some(i=>e.relation(i,escort).hate)||
      !ids.some(i=>e.units.get(i).gender==="남")||
      !api.candidateOption(e,base,escort,true)))return [];
    const trios=[[]],couples=[[]];
    if(mode==="all")for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++)
      for(let k=j+1;k<ids.length;k++){
        const t=[ids[i],ids[j],ids[k]];
        if(!e.bondIssue("oath",t)&&t.some(a=>t.some(b=>a!==b&&!e.relation(a,b).natural)))
          trios.push([asBond("oath",t)]);
      }
    const list=[];
    if(mode!=="base")for(let i=0;i<all.length;i++)for(const b of all.slice(i+1)){
      const a=all[i],pair=[a,b];
      if(e.units.get(a).gender===e.units.get(b).gender||e.relation(a,b).natural||e.bondIssue("marriage",pair))continue;
      if((!ids.includes(a)||e.relation(a,b).buff)&&(!ids.includes(b)||e.relation(b,a).buff))continue;
      list.push(asBond("marriage",pair));
    }
    function match(start,selected,busy){
      for(let i=start;i<list.length;i++){
        const bond=list[i];if(bond.ids.some(x=>busy.has(x)))continue;
        const next=selected.concat(bond);couples.push(next);
        match(i+1,next,new Set([...busy,...bond.ids]));
      }
    }
    match(0,[],new Set());
    const out=[];
    for(const oath of trios)for(const marriage of couples){
      const bonds=oath.concat(marriage),f=bonds.length?e.withBonds(bonds):e;
      const primary=bonds.length?f.evaluate(ids,[]):base;
      const g=bonds.length?nearby(f,primary,escort):deployed;
      if(bonds.length&&g.attack+g.defense===deployed.attack+deployed.defense&&g.links.length===deployed.links.length)continue;
      const row={ids,escort,bonds,primary,g,cost:bonds.length,marriages:marriage.length,
        aided:Number(escort!=null||ids.some(i=>isCheer(e,i))),
        rank:[-api.fieldRisk(primary),-primary.components.length,-primary.isolated.length,
          Math.min(g.attack,g.defense),g.attack+g.defense,g.links.length,primary.gradeSum]};
      out.push(row);
    }
    cache.set(key,out);
    return out;
  }

  // One escort at most per front. Count existing cheer primaries once.
  // Keep different officer masks apart so the scarce visitor remains available
  // on later fronts. The presets have at most five cheer officers.
  function search(ctx,layout,mode,visit,fixed=false){
    const {e,p,pins}=ctx,mains=new Set(layout.flatMap(r=>r.ids));
    // The CE data has sixteen cheer officers. Keep every eligible one.
    const pool=ctx.cheer.filter(i=>!mains.has(i));
    const family=ctx.family??=api.familyFront(e,p.groups)||false;
    const menus=layout.map((r,k)=>{
      const group=p.groups[k],ids=r.ids;
      if(ids.some(i=>pins.has(i)&&pins.get(i)!==group.label)||
        [group.center,group.guard].some(i=>i!=null&&!ids.includes(i)))return [];
      const held=[...pins].filter(([i,h])=>h===group.label&&!ids.includes(i)).length;
      const options=[null];
      if(ids.length&&!ids.some(i=>isCheer(e,i)))for(const id of pool){
        if(pins.has(id)?pins.get(id)!==group.label:held>=5)continue;
        options.push(id);
      }
      const menu=[];
      for(const id of options){
        const bit=id==null?0:1<<pool.indexOf(id),kept=new Map();
        for(const row of localOptions(ctx,ids,id,mode).slice().sort(desc)){
          if(fixed&&(row.marriages||row.cost!==Number(!!r.oath)||
             (r.oath&&keyOf(row.bonds[0])!==keyOf(asBond("oath",r.oath)))))continue;
          const g=row.primary;
          if(api.fieldRisk(g)>api.fieldRisk(group)||g.exposed.length>group.exposed.length)continue;
          if(family&&group.label===family.label&&(!family.ids.every(i=>ids.includes(i))||
            g.attack<family.attack||g.defense<family.defense))continue;
          const code=row.cost*10+row.marriages,t=kept.get(code)||0;
          if(t>=2)continue;
          menu.push({row,bit});kept.set(code,t+1);
        }
      }
      return menu;
    });
    if(menus.some(m=>!m.length))return;
    let states=[{rows:[],mask:0,cost:0,marriages:0,aid:0,a:Infinity,d:Infinity,A:0,D:0,
      strength:0,links:0,risk:0,split:0,iso:0}];
    const width=pool.length>6||layout.length>6?300:500;
    for(const [k,menu] of menus.entries()){
      const buckets=new Map();
      for(const st of states)for(const {row,bit} of menu){
        if(bit&st.mask)continue;
        const mask=bit|st.mask,cost=st.cost+row.cost,marriages=st.marriages+row.marriages;
        const g=row.g,primary=row.primary;
        const a=Math.min(st.a,g.attack),d=Math.min(st.d,g.defense),A=Math.max(st.A,g.attack),D=Math.max(st.D,g.defense);
        const strength=st.strength+Math.sqrt(g.attack*g.defense),links=st.links+g.links.length;
        const aid=st.aid+row.aided,risk=st.risk+api.fieldRisk(primary);
        const split=st.split+Number(primary.components.length>1),iso=st.iso+primary.isolated.length;
        const rank=[-risk,-split,-iso,aid,Math.min(a,d),a+d,-Math.max(A-a,D-d),a+d-A-D,strength,links];
        const code=(mask*64+cost)*3+(!marriages?0:marriages===cost?1:2);
        const group=buckets.get(code)||[];
        const size=mode==="base"?8:3;
        if(group.length===size&&api.compareRank(rank,group.at(-1).rank)<=0)continue;
        group.push({rows:st.rows.concat(row),rank,mask,cost,marriages,aid,risk,split,iso,a,d,A,D,strength,links});
        group.sort(desc);if(group.length>size)group.pop();
        buckets.set(code,group);
      }
      states=[...buckets.values()].flat();
      if(states.length>width){
        states.sort(desc);
        const heads=new Map();
        for(const st of states){
          const key=st.cost*3+(!st.marriages?0:st.marriages===st.cost?1:2);
          if(!heads.has(key))heads.set(key,st);
        }
        const keep=new Set(heads.values());
        for(const st of states){if(keep.size>=width)break;keep.add(st);}
        states=[...keep];
      }
    }
    for(const state of states)visit(state);
  }

  // The unmediated plan is the reference for every comparison, including
  // the option to stop without spending a single decision.
  api.organizeCheers=function(e,p){
    const ctx=prepare(e,p),states=[];
    if(!ctx.cheer.length)return p;
    search(ctx,p.groups,"base",t=>states.push(t));
    for(const t of states.sort(desc).slice(0,100)){
      const checked=rebuild(ctx,t.rows,[]);
      if(!checked)continue;
      const q=checked.plan;
      for(const g of q.groups)for(const c of g.candidates)if(c.id===g.escort)c.recommended=true;
      return q;
    }
    return p;
  };


  function deployments(e,rows){
    return rows.map(g=>e.evaluate(g.ids,g.escort==null?[]:[g.escort]));
  }
  function describe(e,p,rows){
    return metrics(deployments(e,rows),p);
  }
  function score(ctx,state){
    const {p,e,active}=ctx,primary=state.rows.map(r=>r.primary),m=metrics(primary,p),s=p.metrics;
    // An escort must not mask a weak main line.
    if(m.split>s.split||m.isolated>s.isolated||m.unsafe>s.unsafe||
      m.minAttack<s.minAttack||m.minDefense<s.minDefense||m.links<s.links)return;
    const b=ctx.before;
    if(state.a<b.minAttack||state.d<b.minDefense||state.a===0||state.d===0)return;
    const gain=primary.flatMap(g=>g.ids).filter(i=>!active.has(i)).length;
    const merit=api.jointRating(e,primary,m.strength).merit;
    const rank=[...state.rank.slice(0,3),state.aid,Math.min(state.a,state.d),state.a+state.d,
      -Math.max(state.A-state.a,state.D-state.d),-((state.A-state.a)+(state.D-state.d)),
      gain,merit,state.strength,state.links];
    return {rank,state,merit,gain};
  }

  function check(ctx,t){
    const {p}=ctx,{rows}=t.state;
    const bonds=rows.flatMap(g=>g.bonds.map(b=>({...b})));
    const checked=rebuild(ctx,rows,bonds);
    if(!checked)return;
    const {engine:f,plan:q,have}=checked;
    const main=metrics(q.groups,q),after=describe(f,q,q.groups);
    if(after.minAttack!==t.state.a||after.minDefense!==t.state.d||after.links!==t.state.links)
      throw Error("중개 후 공방과 관계를 재현하지 못했습니다.");
    const result=q.groups.map((g,k)=>({
      label:g.label,ids:g.ids,escort:g.escort,candidates:g.candidates.map(c=>c.id).filter(i=>i!==g.escort),
      pinnedOnly:g.pinnedOnly,attack:rows[k].g.attack,defense:rows[k].g.defense,
      mainAttack:g.attack,mainDefense:g.defense,links:g.links.length
    }));
    return {bonds,rows:result,after,main,used:have.size,unassigned:q.unassigned,merit:t.merit,
      extra:[...have].filter(i=>!ctx.active.has(i)),promoted:result.flatMap(g=>g.ids).filter(i=>!ctx.active.has(i)),
      aided:t.state.aid,rank:t.rank};
  }

  // First compare the actual weaker axis, then compare very close finalists
  // to ONE frozen leader. No successive erosion of the floor is allowed.
  function choose(candidates){
    const ordered=candidates.slice().sort((a,b)=>api.compareRank(statRank(b.after),statRank(a.after)));
    const top=ordered[0].after;
    const safe=ordered.filter(x=>x.after.unsafe===top.unsafe&&x.after.split===top.split&&x.after.isolated===top.isolated);
    const coverage=Math.max(...safe.map(x=>x.aided));
    const screened=safe.filter(x=>x.aided===coverage);
    const anchor=screened[0].after;
    // Keep officers who can be brought back without sacrificing more than 5%
    // on either floor or adding a spread larger than 5% of the floor.
    const comparable=screened.filter(({after:s})=>
      100*s.minAttack>=95*anchor.minAttack&&100*s.minDefense>=95*anchor.minDefense&&
      20*(s.attackGap-anchor.attackGap)<=anchor.minAttack&&20*(s.defenseGap-anchor.defenseGap)<=anchor.minDefense);
    const used=Math.max(...comparable.map(x=>x.used));
    const list=comparable.filter(x=>x.used===used);
    const leader=list[0].after;
    const near=list.filter(({after:s})=>s.split===leader.split&&s.unsafe===leader.unsafe&&
      s.isolated===leader.isolated&&200*s.minAttack>=199*leader.minAttack&&
      200*s.minDefense>=199*leader.minDefense&&
      100*(s.attackGap-leader.attackGap)<=leader.minAttack&&
      100*(s.defenseGap-leader.defenseGap)<=leader.minDefense);
    const prefer=x=>[x.used,-x.bonds.length,x.promoted.length,
      floor(x.after),x.after.minAttack+x.after.minDefense,-gap(x.after),
      -x.after.attackGap-x.after.defenseGap,x.merit,x.after.strength,x.after.links];
    return near.sort((a,b)=>api.compareRank(prefer(b),prefer(a)))[0];
  }

  // A route is a single final deployment with irrevocable decisions. Calculate
  // the effect of the escort and of each decision on that exact deployment.
  function trace(ctx,option){
    const {p,e}=ctx;
    const {rows,bonds}=option;
    let remaining=bonds.slice(),current=e;
    const plain=metrics(rows.map(g=>e.evaluate(g.ids,[])),p);
    const initial=describe(e,p,rows),steps=[];
    let before=initial;
    while(remaining.length){
      let best;
      for(const bond of remaining){
        const f=current.withBond(bond.kind,bond.ids),after=describe(f,p,rows);
        const label=rows.find(g=>bond.ids.every(i=>g.ids.includes(i)||i===g.escort)).label;
        const rest=rows.find(g=>g.label===label);
        const [old,now]=[current,f].map(engine=>engine.evaluate(rest.ids,rest.escort==null?[]:[rest.escort]));
        const attack=now.attack-old.attack,defense=now.defense-old.defense;
        const rank=[...statRank(after),attack+defense];
        if(!best||api.compareRank(rank,best.rank)>0)best={f,bond,label,after,attack,defense,rank};
      }
      const {f,bond,label,after,attack,defense}=best;
      const risk=after.minAttack<ctx.before.minAttack||after.minDefense<ctx.before.minDefense;
      steps.push({bond,label,after,attack,defense,risk,
        minAttack:after.minAttack-before.minAttack,minDefense:after.minDefense-before.minDefense});
      remaining=remaining.filter(d=>d!==bond);current=f;before=after;
    }
    // Keep the old formation while the target would fragment or would
    // lower either axis. Recalculate the real old deployment with every
    // completed bond. Once switched, the target is permanent.
    const currentRows=p.groups;
    const stable=m=>m.split===0&&!m.isolated&&m.unsafe<=ctx.before.unsafe&&
      m.minAttack>=ctx.before.minAttack&&m.minDefense>=ctx.before.minDefense;
    let switchAt=stable(initial)?0:steps.length;
    if(switchAt){
      const first=steps.findIndex(t=>stable(t.after));
      if(first!==-1)switchAt=first+1;
    }
    let prefix=e;
    for(const [i,t] of steps.entries()){
      if(i+1<switchAt){
        prefix=prefix.withBond(t.bond.kind,t.bond.ids);
        t.live=describe(prefix,p,currentRows);
      }else t.live=t.after;
    }
    const {rank,...publicInfo}=option;
    return {...publicInfo,plain,initial,steps,switchAt};
  }

  // Count a distinct primary layout once, even if many budgets or oath sets
  // produced it. These are observations about this search, never play rates.
  function stabilitySample(options){
    const layouts=new Set(),counts=new Map();
    for(const {rows} of options){
      const key=rowKey(rows);
      if(layouts.has(key))continue;
      layouts.add(key);
      for(const g of rows)for(const id of g.ids){
        const stat=counts.get(id)||{main:0,homes:new Map()};
        stat.main++;
        stat.homes.set(g.label,(stat.homes.get(g.label)||0)+1);
        counts.set(id,stat);
      }
    }
    return {counts,size:layouts.size};
  }
  function comparableSpouse(a,b){
    return a.unsafe<=b.unsafe&&a.split<=b.split&&a.isolated<=b.isolated&&a.links>=b.links&&
      200*a.minAttack>=199*b.minAttack&&200*a.minDefense>=199*b.minDefense&&
      100*(a.attackGap-b.attackGap)<=b.minAttack&&100*(a.defenseGap-b.defenseGap)<=b.minDefense;
  }
  // A fixed deployment makes the marginal marriage gain identifiable.
  // Recheck eligibility, candidate seats, pins and the full, cumulative result.
  function rePair(ctx,opt,index,bond){
    const bonds=opt.bonds.slice();
    bonds[index]=bond;
    const rebuilt=rebuild(ctx,opt.rows,bonds);
    if(!rebuilt)return;
    const {engine:f,plan:q}=rebuilt;
    const rows=[];
    for(const [k,g] of q.groups.entries()){
      const r=opt.rows[k],bench=g.candidates.map(c=>c.id).filter(i=>i!==g.escort);
      if(r.candidates.length!==bench.length||bench.some(i=>!r.candidates.includes(i)))return;
      const h=nearby(f,g,r.escort),family=ctx.family;
      if(family&&family.label===g.label&&(g.attack<family.attack||g.defense<family.defense))return;
      rows.push({...r,attack:h.attack,defense:h.defense,mainAttack:g.attack,mainDefense:g.defense,links:g.links.length});
    }
    const main=metrics(q.groups,q),after=describe(f,q,rows);
    for(const key of ["minAttack","minDefense"]){
      if(main[key]<ctx.p.metrics[key]||after[key]<ctx.before[key])return;
    }
    return {...opt,rows,bonds,main,after};
  }

  // Keep the selected sequence and switch point valid for one substitute.
  function sameRoute(ctx,route,opt){
    let f=ctx.e;
    for(const [k,s] of route.steps.entries()){
      const b=opt.bonds[route.bonds.indexOf(s.bond)];
      f=f.withBond(b.kind,b.ids);
      const m=describe(f,ctx.p,k+1<route.switchAt?ctx.p.groups:opt.rows);
      if(m.minAttack<ctx.before.minAttack||m.minDefense<ctx.before.minDefense||
        m.split>s.live.split||m.unsafe>s.live.unsafe||m.isolated>s.live.isolated)return false;
    }
    return true;
  }
  function partners(ctx,opt,index,anchor,route){
    const {e,p,sample}=ctx,bond=opt.bonds[index];
    const woman=bond.ids.find(i=>e.units.get(i).gender==="여");
    const current=bond.ids.find(i=>i!==woman);
    const k=opt.rows.findIndex(g=>g.ids.includes(woman)||g.escort===woman);
    const row=opt.rows[k],team=row.label;
    const rest=e.withBonds(opt.bonds.filter((_,j)=>j!==index));
    const prior=rest.evaluate(row.ids,row.escort);
    const group={...rest.evaluate(row.ids,[]),candidates:row.candidates.map(id=>({id}))};
    const relief=api.contingencies(rest,group);
    const excluded=[],options=[];
    for(const id of row.ids){
      const pair=[woman,id];
      if(e.units.get(id).gender!=="남"||rest.bondIssue("marriage",pair))continue;
      if(rest.relation(id,woman).natural){
        excluded.push(id);continue;
      }
      const chosen=id===current;
      const next=chosen?opt:rePair(ctx,opt,index,asBond("marriage",pair));
      if(!next)continue;
      const changed=next.rows[k],attack=changed.attack-prior.attack,defense=changed.defense-prior.defense;
      if(attack+defense<=0)continue;
      if(!chosen){
        if(!comparableSpouse(next.after,anchor.after)||!comparableSpouse(next.main,anchor.main))continue;
        if(200*changed.attack<199*anchor.rows[k].attack||200*changed.defense<199*anchor.rows[k].defense)continue;
        if(route&&!sameRoute(ctx,route,next))continue;
      }
      const stat=sample.counts.get(id);
      const main=stat.main,home=stat.homes.get(team),pinned=ctx.pins.get(id)===team;
      const core=[p.groups[k].center,p.groups[k].guard].includes(id);
      const noRelief=relief.uncovered.includes(id);
      const rank=[main,Number(noRelief||core),Number(pinned),home,...statRank(next.after),attack+defense,Number(chosen),-id];
      options.push({next,rank,info:{id,main,home,pinned,core,noRelief,attack,defense,
        minAttack:next.after.minAttack,minDefense:next.after.minDefense,
        attackGap:next.after.attackGap,defenseGap:next.after.defenseGap}});
    }
    options.sort(desc);
    return {woman,current,options,excluded};
  }

  function marriageReview(ctx,initial){
    if(!initial.bonds.some(b=>b.kind==="marriage"))return trace(ctx,initial);
    let opt=initial;
    // Freeze the reference for the entire batch. Never lower either global
    // floor. The established 1% spread band allows a steadier partner to win.
    for(const [k,b] of initial.bonds.entries()){
      if(b.kind!=="marriage")continue;
      const {options}=partners(ctx,opt,k,initial);
      const best=options.find(({next})=>[["main",next.main],["after",next.after]].every(([key,a])=>{
        const ref=opt[key];
        return a.minAttack>=ref.minAttack&&a.minDefense>=ref.minDefense;
      }));
      if(best)opt=best.next;
    }
    const route=trace(ctx,opt);
    let prefix=ctx.e;
    for(const step of route.steps){
      const prior=prefix;
      prefix=prefix.withBond(step.bond.kind,step.bond.ids);
      if(step.bond.kind!=="marriage")continue;
      const k=opt.bonds.indexOf(step.bond);
      const {woman,current,options,excluded}=partners(ctx,opt,k,opt,route);
      // Round the local change at this actual step, before later oaths.
      // The floor and spread columns still describe the completed plan.
      const g=opt.rows.find(r=>r.label===step.label);
      const before=prior.evaluate(g.ids,g.escort);
      for(const {info} of options){
        const h=prior.withBond("marriage",[woman,info.id]).evaluate(g.ids,g.escort);
        info.attack=h.attack-before.attack;
        info.defense=h.defense-before.defense;
      }
      const selected=options.find(o=>o.info.id===current);
      if(!selected)throw Error("선택한 혼인 상대의 효과를 확인할 수 없습니다.");
      step.marriage={woman,samples:ctx.sample.size,primary:selected.info,excluded,
        alternatives:options.filter(o=>o!==selected).map(o=>o.info)};
    }
    return route;
  }

  function layouts(ctx,joint,rec){
    const {p}=ctx,seen=new Set(),plans=[];
    function offer(rows){
      if(rows.length!==p.groups.length||rows.some((r,k)=>r.label!==p.groups[k].label||
          r.ids.length!==p.groups[k].ids.length))return;
      const key=rowKey(rows);
      if(!seen.has(key)){plans.push(rows);seen.add(key);}
    }
    offer(p.groups);
    for(const t of joint.options)offer(t.rows);
    for(const t of rec.rescuePlans.concat(rec.networkPlans)){
      const rows=p.groups.map(g=>({label:g.label,ids:t.choices.find(c=>c.label===g.label)?.main||g.ids}));
      offer(rows);
    }
    // Keep valid candidate swaps from the individual comparisons, including
    // marriages which free a different officer for an oath.
    for(const t of [...rec.marriageRotation,...rec.rotation])if(t.move?.type==="swap"){
      const {to,out,id}=t.move;
      offer(p.groups.map((g,k)=>({label:g.label,ids:k===to?g.ids.map(i=>i===out?id:i):g.ids})));
    }
    return plans;
  }

  // UI-only replay. The optimizer still owns the original ranking. Recheck
  // all requested substitutions together against the selected plan, not
  // just the independent alternatives stored by marriageReview.
  api.replayPartners=function(e,p,route,choices){
    const ctx=prepare(e,p);
    ctx.before=describe(e,p,p.groups);
    ctx.family=api.familyFront(e,p.groups)||false;
    let opt=route;
    for (const [key,id] of Object.entries(choices)){
      const step=route.steps[key],m=step?.marriage;
      if(!m||!m.alternatives.some(x=>x.id===id))throw Error("추천 목록에서 대체 상대를 선택하세요.");
      const k=route.bonds.indexOf(step.bond);
      opt=rePair(ctx,opt,k,asBond("marriage",[m.woman,id]));
      if(!opt)throw Error("이 조합은 소속이나 공방 조건을 유지할 수 없습니다.");
    }
    if(!sameRoute(ctx,route,opt))throw Error("다른 중개와 함께 적용하면 전환 조건이 달라집니다. 이전 선택을 유지합니다.");
    return route.steps.map(s=>opt.bonds[route.bonds.indexOf(s.bond)]);
  };

  // Compare all action budgets. Never add the merits of two mutually exclusive
  // recommendations. Each retained finalist is replayed with real seats.
  api.campaign=function(e,p,joint,rec){
    const ctx=prepare(e,p),before=ctx.before=describe(e,p,p.groups);
    const sets=layouts(ctx,joint,rec),pools=new Map();
    for(const layout of sets){
      const original=rowKey(layout)===rowKey(p.groups);
      const local=new Map();
      search(ctx,layout,"all",state=>{
        const t=score(ctx,state);if(!t)return;
        const kinds=["total"];
        if(state.marriages===state.cost&&original)kinds.push("marriage");
        if(!state.marriages)kinds.push("oath");
        for(const kind of kinds){
          const key=kind+state.cost,bag=local.get(key)||[];
          bag.push(t);bag.sort(desc);if(bag.length>4)bag.pop();local.set(key,bag);
        }
      });
      for(const [key,bag] of local){
        const pool=pools.get(key)||[];
        for(const [i,item] of bag.entries())pool.push({item,i,rank:item.rank});
        pools.set(key,pool);
      }
    }
    const start={rows:p.groups.map(g=>{
      const h=nearby(e,g,g.escort);
      return {label:g.label,ids:g.ids,escort:g.escort??null,attack:h.attack,defense:h.defense,
        mainAttack:g.attack,mainDefense:g.defense,links:g.links.length,
        candidates:g.candidates.filter(c=>c.id!==g.escort).map(c=>c.id),pinnedOnly:g.pinnedOnly};
    }),after:before,main:metrics(p.groups,p),bonds:[],used:ctx.active.size,
      unassigned:p.unassigned,merit:api.jointRating(e,p.groups,p.metrics.strength).merit,
      aided:p.groups.filter(g=>g.escort!=null||g.ids.some(i=>isCheer(e,i))).length,extra:[],promoted:[]};
    const verified=new Map(),families={total:[start],marriage:[start],oath:[start]};
    // Rescue plans sometimes depend on the exact identity of the third
    // brother. Preserve those layouts before pruning similar local variants.
    const seeds=joint.options.map(o=>o.rows).concat([...rec.rescuePlans,...rec.networkPlans].map(t=>
      p.groups.map(g=>{
        const change=t.choices.find(c=>c.label===g.label);
        return {label:g.label,ids:change?.main||g.ids,oath:change?.ids};
      })));
    const tried=new Set();
    for(const rows of seeds){
      if(rows.length!==p.groups.length)continue;
      const signature=rowKey(rows)+rows.map(g=>(g.oath||[]).join(".")).join("/");
      if(tried.has(signature))continue;
      tried.add(signature);
      const finalists=[];
      search(ctx,rows,"all",st=>{const t=score(ctx,st);if(t)finalists.push(t);},true);
      for(const t of finalists.sort(desc).slice(0,6)){
        const result=check(ctx,t);
        if(!result)continue;
        families.total.push(result);families.oath.push(result);break;
      }
    }
    for(const [key,pool] of pools){
      const kind=key.replace(/[0-9]+$/,""),qualified=[];
      // Reserve a check for a different layout rather than letting four
      // near-identical marriages in one team consume all the checks.
      const order=pool.sort((a,b)=>Number(a.i>0)-Number(b.i>0)||desc(a,b));
      const rescue=order.slice().sort((a,b)=>b.item.gain-a.item.gain||desc(a,b))[0];
      if(rescue.item.gain>order[0].item.gain)order.unshift(order.splice(order.indexOf(rescue),1)[0]);
      let checks=0;
      for(const {item:t} of order){
        if(qualified.length>=4||checks++>=12)break;
        const rows=t.state.rows;
        const key=rows.map(r=>r.ids.join(".")+"@"+r.escort+r.bonds.map(keyOf).join("/")).join("|");
        if(!verified.has(key))verified.set(key,check(ctx,t));
        const opt=verified.get(key);
        if(opt)qualified.push(opt);
      }
      if(qualified.length)families[kind].push(...qualified);
    }
    // The combined mode must have access to everything found by the two
    // specialised searches at the same expense.
    families.total=[...new Set([...families.total,...families.oath,...families.marriage])];
    ctx.sample=stabilitySample(families.total);
    const plans=[],limits={},lookup=new Map();
    for(const [kind,list] of Object.entries(families)){
      const cap=Math.max(...list.map(x=>x.bonds.length));
      limits[kind]=[];
      for(let cost=0;cost<=cap;cost++){
        const prior=plans[limits[kind].at(-1)];
        // Increasing the cap must not reduce the number of usable officers.
        const winner=choose(list.filter(t=>t.bonds.length<=cost&&(!prior||t.used>=prior.used)));
        if(!lookup.has(winner)){lookup.set(winner,plans.length);plans.push(marriageReview(ctx,winner));}
        limits[kind].push(lookup.get(winner));
      }
    }
    // An automatic recommendation can save actions when the strongest
    // budget barely lifts the floors but worsens both spreads more than
    // the lift. Manual caps still expose the high-floor alternative.
    const automatic={};
    for(const [kind,indices] of Object.entries(limits)){
      const best=plans[indices.at(-1)],a=best.after;
      automatic[kind]=indices.find(i=>{
        const t=plans[i],b=t.after;
        if(t===best)return true;
        if(t.used<best.used||t.aided<best.aided||t.bonds.length>=best.bonds.length||
          b.unsafe>a.unsafe||b.split>a.split||b.isolated>a.isolated)return false;
        return 40*b.minAttack>=39*a.minAttack&&40*b.minDefense>=39*a.minDefense&&
          a.attackGap-b.attackGap>=Math.max(0,a.minAttack-b.minAttack)&&
          a.defenseGap-b.defenseGap>=Math.max(0,a.minDefense-b.minDefense);
      });
    }
    return {before,used:ctx.active.size,base:metrics(p.groups,p),plans,limits,automatic,selected:automatic.total};
  };
})();
