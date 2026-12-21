/* Joint search. Each five has a natural version and may acquire one oath.
   No hypothetical relationship is written to the input or the field model. */
(()=>{
  "use strict";
  const api=globalThis.SAN14;
  const sorted=xs=>[...xs].sort((a,b)=>a-b);
  const usable=gs=>gs.flatMap(g=>g.ids.concat(g.candidates.map(c=>c.id)));
  const roster=p=>sorted(p.groups.flatMap(api.members).concat(p.unassigned));
  function locks(p){
    const fixed=new Set(p.lockedIds);
    return new Map(p.groups.flatMap(g=>api.members(g).filter(i=>fixed.has(i)).map(i=>[i,g.label])));
  }
  const desc=(a,b)=>api.compareRank(b.rank,a.rank);
  const compact=g=>({label:g.label,ids:g.ids.slice(),attack:g.attack,defense:g.defense,
    links:g.links.length,split:g.components.length>1,isolated:g.isolated.length,
    risk:api.fieldRisk(g),exposed:g.exposed.length,oath:null});
  function measure(rows){
    let strength=0;
    let minAttack=Infinity,minDefense=Infinity,maxA=0,maxD=0,totalA=0,totalD=0,split=0,isolated=0,links=0,unsafe=0;
    for(const g of rows){
      minAttack=Math.min(minAttack,g.attack);minDefense=Math.min(minDefense,g.defense);
      maxA=Math.max(maxA,g.attack);maxD=Math.max(maxD,g.defense);
      strength+=Math.sqrt(g.attack*g.defense);
      totalA+=g.attack;totalD+=g.defense;
      split+=Number(g.split);isolated+=g.isolated;links+=g.links;unsafe+=g.risk;
    }
    return {minAttack,minDefense,attackGap:maxA-minAttack,defenseGap:maxD-minDefense,
      totalA,totalD,split,isolated,links,unsafe,strength};
  }
  const stability=m=>[Math.min(m.minAttack,m.minDefense),m.minAttack+m.minDefense,
    -Math.max(m.attackGap,m.defenseGap),-m.attackGap-m.defenseGap];
  function protects(m,b){
    return m.unsafe<=b.unsafe&&m.split<=b.split&&m.isolated<=b.isolated&&
      m.minAttack>=b.minAttack&&m.minDefense>=b.minDefense&&m.attackGap<=b.attackGap&&
      m.defenseGap<=b.defenseGap&&m.links>=b.links&&
      200*m.totalA>=199*b.totalA&&200*m.totalD>=199*b.totalD&&
      (m.minAttack===b.minAttack&&m.minDefense===b.minDefense?m.strength>=b.strength:200*m.strength>=199*b.strength);
  }
  // Compare every finalist against the same verified plan for this oath count.
  // Each gap can grow by up to 1% of its own floor. Never compound this allowance.
  function withinJointSpread(s,anchor){
    return s.minAttack>=anchor.minAttack&&s.minDefense>=anchor.minDefense&&
      100*(s.attackGap-anchor.attackGap)<=anchor.minAttack&&
      100*(s.defenseGap-anchor.defenseGap)<=anchor.minDefense;
  }
  api.withinJointSpread=withinJointSpread;

  const {jointRating}=api;

  function triples(ids,visit){
    for(let a=0;a<ids.length;a++)for(let b=a+1;b<ids.length;b++)
      for(let c=b+1;c<ids.length;c++)visit([ids[a],ids[b],ids[c]]);
  }

  // Score just the new directed buffs, including the one-sided assist rule.
  // Use the actual field model again for every row that reaches the user.
  function makeVariants(engine,keepAll){
    const cache=new Map(),allowed=new Map();
    return function variants(members){
      const ids=sorted(members),key=ids.join(".");
      if(cache.has(key))return cache.get(key);
      const g=engine.evaluate(ids,[]),raw=compact(g),both=[raw];
      if(keepAll)both.other=[];
      const profiles=new Map(),values=new Map();
      function gain(i,k){
        if(!k)return [0,0];
        const index=3*i+k;
        if(!values.has(index)){
          if(!profiles.has(i))profiles.set(i,engine.profile(i,ids));
          const base=g.rows[ids.indexOf(i)],next=engine.score(profiles.get(i),k);
          values.set(index,[next.attack-base.attack,next.defense-base.defense]);
        }
        return values.get(index);
      }
      let best=null;
      if(!g.conflicts&&g.components.length<=3)triples(ids,oath=>{
        if(g.components.some(p=>!p.some(i=>oath.includes(i))))return;
        const code=oath.join(".");
        if(!allowed.has(code))allowed.set(code,!engine.bondIssue("oath",oath));
        if(!allowed.get(code))return;
        let attack=g.attack,defense=g.defense,edges=0;
        for(const i of oath){
          let k=0;
          for(const j of oath)if(i!==j){
            const r=engine.relation(i,j);
            if(!r.buff)k++;
            if(i<j&&!r.natural)edges++;
          }
          const [a,d]=gain(i,k);attack+=a;defense+=d;
        }
        if(!edges||attack+defense===g.attack+g.defense)return;
        const rank=[Math.min(attack,defense),attack+defense,edges];
        const alt={...raw,attack,defense,links:raw.links+edges,split:false,isolated:0,oath,rank};
        if(keepAll)both.other.push(alt);
        if(!best||api.compareRank(rank,best.rank)>0)best=alt;
      });
      if(best)both.push(best);
      cache.set(key,both);
      return both;
    };
  }

  function replay(engine,p,rows){
    const owned=roster(p),pins=locks(p),active=new Set(),used=new Set(),bonds=[];
    if(rows.length!==p.groups.length)throw Error("집단 수가 바뀌었습니다.");
    for(const [k,row] of rows.entries()){
      const g=p.groups[k];
      if(row.label!==g.label||row.ids.length!==5||[g.center,g.guard].some(i=>i!=null&&!row.ids.includes(i)))
        throw Error("주력과 호위의 소속을 확인하세요.");
      for(const i of row.ids){
        if(active.has(i)||!owned.includes(i)||engine.units.get(i).dedicated||
            (pins.has(i)&&pins.get(i)!==row.label))throw Error("중복 장수 또는 소속 고정 오류입니다.");
        active.add(i);
      }
      if(row.oath){
        if(row.oath.some(i=>used.has(i)||!row.ids.includes(i)))throw Error("의형제의 동시 출진을 확인하세요.");
        row.oath.forEach(i=>used.add(i));
        bonds.push({kind:"oath",ids:row.oath});
      }
    }
    if(bonds.length)engine=engine.withBonds(bonds);
    const groups=rows.map((row,k)=>{
      const g=p.groups[k],h=engine.evaluate(row.ids,[]);
      if([...pins].filter(([i,home])=>home===g.label&&!h.ids.includes(i)).length>5)
        throw Error("집단 정원을 초과합니다.");
      return {...h,label:g.label,center:g.center,guard:g.guard};
    });
    const unassigned=api.assignCandidates(engine,groups,owned,pins);
    const metrics=api.fieldSummary(groups,p.reference);
    return {engine,plan:{...p,groups,unassigned,metrics,seed:null,comparison:null,automatic:null}};
  }
  api.previewJoint=replay;

  // Enumerate connected five-person teams from the active pool on small,
  // fragmented fronts. Every feasible oath is considered, not just the
  // locally strongest one. Keep the original group labels and mandatory homes.
  function connectedDraft(groups,variants,legal,protectedIds,start,insert){
    const pool=groups.flatMap(g=>g.ids),lists=groups.map(()=>[]);
    if(pool.length>15||groups.length<2)return;
    const n=groups.length;
    function grow(ids,bits,offset){
      if(ids.length===5){
        const homes=[];
        for(const [k,g] of groups.entries()){
          if(ids.every(i=>legal(i,k)&&(!protectedIds.has(i)||g.ids.includes(i))))homes.push(k);
        }
        if(!homes.length)return;
        const v=variants(ids),seen=new Set();
        for(const h of [v[0],...v.other]){
          if(h.risk||h.split||h.attack<start.minAttack||h.defense<start.minDefense)continue;
          const key=[!!h.oath,h.attack,h.defense,h.links].join("/");
          if(seen.has(key))continue;
          seen.add(key);
          for(const k of homes)lists[k].push({bits,g:{...h,label:groups[k].label}});
        }
        return;
      }
      for(let i=offset;i<=pool.length-5+ids.length;i++)grow(ids.concat(pool[i]),bits|1<<i,i+1);
    }
    grow([],0,0);
    const order=lists.map((x,k)=>k).sort((a,b)=>lists[a].length-lists[b].length);
    const last=new Map(),rows=[];
    for(const item of lists[order[n-1]]){
      const bucket=last.get(item.bits)||[];bucket.push(item);last.set(item.bits,bucket);
    }
    let visits=0;
    function join(step,remaining){
      const k=order[step],end=step===n-1;
      for(const {bits,g} of end?last.get(remaining)||[]:lists[k]){
        if(++visits>500000)return;
        if((bits&remaining)!==bits)continue;
        if(step){
          const other=rows[order[0]];
          if(Math.abs(g.attack-other.attack)>start.attackGap+.05*start.minAttack||
             Math.abs(g.defense-other.defense)>start.defenseGap+.05*start.minDefense)continue;
        }
        rows[k]=g;
        if(end)insert(rows.slice(),1);
        else join(step+1,remaining^bits);
      }
    }
    join(0,(1<<pool.length)-1);
  }

  // When the same front leads on both axes, keep a four- or five-member
  // kinship clique together. The other fronts must supply the improvement.
  function familyFront(engine,groups){
    const highA=Math.max(...groups.map(g=>g.attack)),highD=Math.max(...groups.map(g=>g.defense));
    if(groups.length<2)return null;
    for(const g of groups){
      if(g.attack!==highA||g.defense!==highD)continue;
      const options=[g.ids,...g.ids.map(i=>g.ids.filter(j=>j!==i))];
      for(const ids of options)if(ids.length>=4&&ids.every(i=>ids.every(j=>j===i||engine.relation(i,j).kin)))
        return {label:g.label,ids,attack:g.attack,defense:g.defense};
    }
    return null;
  }
  // A second search is optional evidence. Only replace a published, connected
  // result with a verified improvement across the protected dimensions.
  function dominates(engine,a,b){
    if(!a.pass||a.used<b.used||a.unassigned.some(i=>!b.unassigned.includes(i))||
       a.split>b.split||a.isolated>b.isolated||a.unsafe>b.unsafe||a.links<b.links||
       a.minAttack<b.minAttack||a.minDefense<b.minDefense||a.attackGap>b.attackGap||
       a.defenseGap>b.defenseGap||a.strength+1e-7<b.strength||
       200*a.totalA<199*b.totalA||200*a.totalD<199*b.totalD||
       a.rows.some((g,k)=>g.risk>b.rows[k].risk||g.exposed>b.rows[k].exposed))return false;
    const retained=new Set(a.rows.flatMap(g=>g.ids.concat(g.candidates)));
    if(b.rows.some(g=>g.ids.concat(g.candidates).some(i=>!retained.has(i))))return false;
    const ra=jointRating(engine,a.rows,a.strength),rb=jointRating(engine,b.rows,b.strength);
    return ra.merit>=rb.merit&&ra.value>=rb.value-1e-7&&
      (ra.value>rb.value+1e-7||a.used>b.used||api.compareRank(stability(a),stability(b))>0);
  }
  function search(engine,p,rec,options={}){
    const groups=p.groups,N=groups.length;
    if(!N||groups.some(g=>g.ids.length!==5||g.supports.length))return [];
    const owned=roster(p),pins=locks(p),active=new Set(groups.flatMap(g=>g.ids));
    const ready=new Set(usable(groups)),base=groups.map(compact),start=measure(base);
    const count=Math.min(N,options.budget??N);
    const sparse=start.split>0&&N<=3,variant=makeVariants(engine,sparse);
    // Only label a tradeoff, never replace the unmediated recommendation.
    // This uses the count selector’s existing five percent spread allowance.
    const extraGap=s=>Math.max(0,s.attackGap-start.attackGap)+Math.max(0,s.defenseGap-start.defenseGap);
    const admitted=s=>protects(s,start)||(start.split>0&&!s.split&&!s.unsafe&&!s.isolated&&
      s.minAttack>start.minAttack&&s.minDefense>start.minDefense&&
      protects(s,{...start,attackGap:start.attackGap+.05*start.minAttack,
        defenseGap:start.defenseGap+.05*start.minDefense}));
    const family=familyFront(engine,groups),allVariants=sparse?variant:makeVariants(engine,true);
    const protectedIds=new Set(groups.flatMap(g=>[g.center,g.guard]).filter(i=>i!=null));
    if(family)for(const i of family.ids)protectedIds.add(i);
    const held=groups.map(g=>api.members(g).filter(i=>pins.has(i)));
    const legal=(i,k)=>!pins.has(i)||pins.get(i)===groups[k].label;
    const moveable=i=>!protectedIds.has(i);
    const pool=owned.filter(i=>!active.has(i)&&api.fieldReady(engine.units.get(i)))
      .sort((a,b)=>engine.units.get(b).power-engine.units.get(a).power||a-b).slice(0,N>6?12:24);
    const prior=Array.from({length:count+1},()=>[]),seeds=[base];
    // Every legacy plan is a candidate, including a zero-move local oath.
    const intact=rows=>!family||rows.some(g=>g.label===family.label&&g.attack>=family.attack&&
      g.defense>=family.defense&&family.ids.every(i=>g.ids.includes(i)));
    function legacy(rows){
      if(!intact(rows))return;
      const k=rows.filter(g=>g.oath).length;
      if(!k||k>count)return;
      prior[k].push(rows);
    }
    const published=new Map();
    for(const option of [...rec.rescuePlans,...rec.networkPlans]){
      const layout=groups.map((g,k)=>{
        const c=option.choices.find(x=>x.label===g.label);
        if(!c)return base[k];
        const h=compact(engine.evaluate(c.main,[]));
        return {...h,label:g.label,oath:c.ids,attack:c.attack,defense:c.defense,links:c.links,split:false,isolated:0};
      });
      legacy(layout);
      const k=option.choices.length;
      if(intact(layout)&&(!published.has(k)||option.used>published.get(k).used))
        published.set(k,{layout,used:option.used});
    }
    // All subsets on the original five-person formations are inexpensive (at most 2^10).
    const fixed=groups.map((g,k)=>variant(g.ids).map(v=>({...v,label:g.label})));
    function subsets(k,rows,cost){
      if(k===N){legacy(rows);return;}
      for(const x of fixed[k])if(cost+Number(!!x.oath)<=count)
        subsets(k+1,rows.concat(x),cost+Number(!!x.oath));
    }
    subsets(0,[],0);

    const buckets=Array.from({length:count+1},()=>new Map());
    function insert(rows,pass){
      if(!intact(rows))return;
      const cost=rows.reduce((s,r)=>s+Number(!!r.oath),0);
      if(cost>count)return;
      const key=rows.map(g=>g.ids.join(".")+"-"+(g.oath||[]).join(".")).join("/");
      const b=buckets[cost];
      if(b.has(key))return;
      const s=measure(rows);
      let moved=0,fresh=0;
      for(let k=0;k<N;k++)for(const i of rows[k].ids){
        if(!groups[k].ids.includes(i))moved++;
        if(!ready.has(i))fresh++;
      }
      const excess=extraGap(s);
      const debt=Math.max(0,start.minAttack-s.minAttack)+Math.max(0,start.minDefense-s.minDefense);
      const rank=[-s.unsafe,-s.split,-s.isolated,Number(protects(s,start)),
        -debt,-excess,...stability(s),fresh,s.links,s.totalA+s.totalD,-moved];
      b.set(key,{rows,rank,s,fresh,pass,key,moved});
      if(N>6&&pass&&b.size>5000)buckets[cost]=trim(b,96);
    }
    for(const r of seeds)insert(r,0);
    if(sparse)connectedDraft(groups,variant,legal,protectedIds,start,insert);
    for(const list of prior)for(const row of list)insert(row,0);
    const width=N<=5?5:2,passes=options.passes??(N<=5?5:N<=6?3:2);
    // Keep each round's finalists. A high provisional score can fail when
    // real candidate slots are assigned, so the last beam is not sufficient.
    const rounds=[];
    const snapshot=()=>buckets.map(b=>[...b.values()].filter(st=>st.pass&&admitted(st.s)));
    const visited=new Set();
    const trim=(bucket,cap)=>{
      const all=[...bucket.values()].sort(desc);
      const extra=all.filter(x=>x.fresh>0&&protects(x.s,start)).sort((a,b)=>b.fresh-a.fresh||desc(a,b));
      const keep=sparse?all.filter(x=>x.fresh===0):[];
      const retained=new Map();
      for(const x of [...all.slice(0,cap),...extra.slice(0,Math.ceil(cap/2)),...keep.slice(0,Math.ceil(cap/2))])retained.set(x.key,x);
      return retained;
    };
    function expand(state,pass){
      const rows=state.rows,used=new Set(rows.flatMap(g=>g.ids));
      const free=pool.concat([...active].filter(i=>!used.has(i))).filter(i=>!used.has(i));
      function modes(k,ids){
        if(held[k].length>5&&held[k].filter(i=>!ids.includes(i)).length>5)return [];
        return variant(ids).filter(x=>x.risk<=base[k].risk&&x.exposed<=base[k].exposed)
          .map(x=>({...x,label:groups[k].label}));
      }
      for(const [k,g] of rows.entries()){
        const next=rows.slice();
        for(const alt of modes(k,g.ids)){next[k]=alt;insert(next.slice(),pass);}
        for(const i of g.ids){
          if(!moveable(i))continue;
          const rest=g.ids.filter(t=>t!==i);
          for(const j of free)if(legal(j,k)){
            for(const h of modes(k,rest.concat(j))){next[k]=h;insert(next.slice(),pass);}
          }
          for(let l=0;l<k;l++)if(legal(i,l)){
            const other=rows[l];
            for(const j of other.ids){
              if(!moveable(j)||!legal(j,k))continue;
              const left=modes(k,rest.concat(j));
              if(!left.length)continue;
              const right=modes(l,other.ids.map(t=>t===j?i:t));
              for(const a of left)for(const b of right){
                next[k]=a;next[l]=b;insert(next.slice(),pass);
              }
            }
            next[l]=other;
          }
        }
      }
    }
    for(let step=1;step<=passes;step++){
      let progress=false;
      const todo=buckets.flatMap(b=>[...trim(b,width).values()]);
      for(const st of todo){
        if(visited.has(st.key))continue;
        visited.add(st.key);progress=true;
        expand(st,step);
      }
      if(!progress)break;
      // Retain eligible proposals before pruning the beam for further moves.
      rounds.push(snapshot());
      for(const [k,b] of buckets.entries())buckets[k]=trim(b,36);
    }
    if(!rounds.length)rounds.push(snapshot());
    const tested=new Map();
    const finalRank=(s,size)=>[-s.unsafe,-s.split,-s.isolated,-extraGap(s),...stability(s),size,s.links,s.totalA+s.totalD];
    function evaluate(rows,pass){
      const key=rows.map(g=>g.ids.join(".")+"-"+(g.oath||[]).join(".")).join("/");
      if(tested.has(key))return tested.get(key);
      tested.set(key,null);
      const s=measure(rows);
      if(!admitted(s))return null;
      if(rows.some((r,k)=>r.risk>base[k].risk||r.exposed>base[k].exposed))return null;
      const {engine:linked,plan:q}=replay(engine,p,rows);
      const next=new Set(usable(q.groups));
      if([...ready].some(i=>!next.has(i)))return null;
      for(const [k,g] of q.groups.entries()){
        const h=rows[k];
        if(g.attack!==h.attack||g.defense!==h.defense||g.links.length!==h.links||
           api.fieldRisk(g)!==h.risk||g.isolated.length!==h.isolated||(g.components.length>1)!==h.split)
          throw Error("중개안의 공방이나 관계를 재현하지 못했습니다.");
      }
      const result={rows:rows.map((g,k)=>({...compact(q.groups[k]),oath:g.oath,
        pinnedOnly:q.groups[k].pinnedOnly,candidates:q.groups[k].candidates.map(c=>c.id)})),pass,...s,used:next.size,unassigned:q.unassigned,
        tradeoff:extraGap(s)>0,rank:[...finalRank(s,next.size),...api.resilienceRank(linked,q.groups)]};
      tested.set(key,result);
      return result;
    }
    const result=[];
    let coverage=ready.size;
    const officerIds=r=>r.rows.flatMap(g=>g.ids.concat(g.candidates));
    // Revisit eligible layouts from all rounds, including those pruned by
    // the strict spread ranking. Keep that winner as a guaranteed fallback.
    function reconsider(anchor,k,old){
      if(N<2||anchor.tradeoff)return anchor;
      const current=jointRating(engine,anchor.rows,anchor.strength);
      const required=officerIds(anchor),seen=new Set(),shortlist=[];
      for(const round of rounds)for(const st of round[k]){
        if(seen.has(st.key))continue;
        seen.add(st.key);
        const {s,rows}=st;
        if(!withinJointSpread(s,anchor)||extraGap(s)>0||old&&!protects(s,old))continue;
        if(s.unsafe>anchor.unsafe||s.split>anchor.split||s.isolated>anchor.isolated||
           s.links<anchor.links-1||s.strength<anchor.strength||
           200*s.totalA<199*anchor.totalA||200*s.totalD<199*anchor.totalD)continue;
        if(rows.some((g,j)=>g.risk>anchor.rows[j].risk||g.exposed>anchor.rows[j].exposed||
          g.split&&!anchor.rows[j].split))continue;
        const rating=jointRating(engine,rows,s.strength);
        if(rating.value<=current.value+1e-7)continue;
        shortlist.push({st,rating,deficit:Math.max(0,required.length-ready.size-st.fresh-1)});
      }
      const byQuality=(a,b)=>b.rating.value-a.rating.value||desc(a.st,b.st);
      // Reserve checks for proposals promoting previously unassigned officers.
      // Cached evaluations never consume the additional replay budget.
      const limit=N>6?5:12;
      const coveragePicks=new Set(shortlist.slice().sort((a,b)=>a.deficit-b.deficit||byQuality(a,b)).slice(0,limit));
      let others=Math.ceil(limit/2);
      for(const entry of shortlist.sort(byQuality)){
        const {st,rating}=entry;
        if(!tested.has(st.key)&&!coveragePicks.has(entry)&&others--<=0)continue;
        const candidate=evaluate(st.rows,st.pass);
        if(!candidate||candidate.used<anchor.used)continue;
        const usableIds=new Set(officerIds(candidate));
        if(!required.every(i=>usableIds.has(i)))continue;
        return {...candidate,selection:{
          merit:rating.merit,previousMerit:current.merit,previousStrength:anchor.strength,
          attackGap:anchor.attackGap,defenseGap:anchor.defenseGap,links:anchor.links,
          minAttack:anchor.minAttack,minDefense:anchor.minDefense
        }};
      }
      return anchor;
    }
    // Recombine teams directly for the two-oath budget. This crosses states where a single swap alone disconnects a team.
    function pairSearch(anchor){
      const teams=anchor.rows,missing=new Set(anchor.unassigned);
      const eligible=owned.filter(i=>active.has(i)||api.fieldReady(engine.units.get(i)));
      const required=new Set([...active,...teams.flatMap(g=>g.ids)].filter(i=>
        !owned.some(j=>i!==j&&engine.relation(i,j).natural)));
      if(required.size>4)return [];
      const bits=new Map(owned.map((i,k)=>[i,k<32?[1<<k,0]:[0,1<<(k-32)]]));
      const lists=groups.map((g,k)=>{
        const choices=[[],[]],seen=new Set();
        const fixed=g.ids.filter(i=>!moveable(i));
        const free=eligible.filter(i=>moveable(i)&&legal(i,k));
        function offer(ids){
          ids=sorted(ids);
          const key=ids.join(".");
          if(seen.has(key)||held[k].filter(i=>!ids.includes(i)).length>5)return;
          seen.add(key);
          const variants=allVariants(ids),raw=variants[0];
          if(raw.risk||raw.exposed)return;
          const solo=ids.filter(i=>required.has(i)).length;
          const shared=ids.filter(i=>teams[k].ids.includes(i)).length;
          const stay=ids.filter(i=>g.ids.includes(i)).length;
          const fresh=ids.filter(i=>missing.has(i)).length;
          let lo=0,hi=0;
          for(const i of ids){const mask=bits.get(i);lo|=mask[0];hi|=mask[1];}
          const scores=new Set();
          for(const t of [raw,...variants.other]){
            if(t.split||t.isolated||t.attack<Math.max(anchor.minAttack,start.minAttack)||
               t.defense<Math.max(anchor.minDefense,start.minDefense))continue;
            if(family?.label===g.label&&(t.attack<family.attack||t.defense<family.defense))continue;
            if(t.oath&&solo+2<required.size)continue;
            const signature=[t.attack,t.defense,t.links].join(".");
            if(scores.has(signature))continue;
            scores.add(signature);
            const rank=[solo,shared,stay,Math.min(t.attack,t.defense),fresh,t.links,t.attack+t.defense];
            choices[Number(!!t.oath)].push({row:{...t,label:g.label},rank,lo,hi,solo,fresh,whole:stay===5&&!base[k].split});
          }
        }
        // Keep at least three of five from either reference and all fixed leaders.
        for(const seed of [g.ids,teams[k].ids]){
          offer(seed);
          const add=free.filter(i=>!seed.includes(i));
          for(let a=0;a<5;a++)if(!fixed.includes(seed[a])){
            const four=seed.filter(i=>i!==seed[a]);
            for(const i of add)offer([...four,i]);
            for(let b=a+1;b<5;b++)if(!fixed.includes(seed[b])){
              const three=four.filter(i=>i!==seed[b]);
              for(let i=0;i<add.length;i++)for(let j=0;j<i;j++)offer([...three,add[i],add[j]]);
            }
          }
        }
        return choices.map(list=>list.sort(desc));
      });
      const batches=[[],[],[],[],[]],rows=Array(N);
      const minScore=jointRating(engine,teams,anchor.strength).value;
      function collect(whole,fresh){
        const s=measure(rows);
        if(!admitted(s)||s.strength<anchor.strength||s.links<anchor.links||s.strength<start.strength)return;
        const strict=protects(s,anchor);
        if(!strict&&!(anchor.split&&s.minAttack>=anchor.minAttack&&s.minDefense>=anchor.minDefense&&
           (s.minAttack>anchor.minAttack||s.minDefense>anchor.minDefense)&&
           20*(s.attackGap-anchor.attackGap)<=anchor.minAttack&&
           20*(s.defenseGap-anchor.defenseGap)<=anchor.minDefense&&
           200*s.totalA>=199*anchor.totalA&&200*s.totalD>=199*anchor.totalD))return;
        const rating=jointRating(engine,rows,s.strength);
        if(rating.value<minScore-1e-7)return;
        const common=[Number(strict),...stability(s),whole,s.links,rating.value];
        const ranks=[common,[fresh,...common],[whole,...common],[rating.value,...common],[s.links,rating.merit,...common]];
        for(const [i,rank] of ranks.entries()){
          const batch=batches[i];
          if(batch.length>=32&&api.compareRank(rank,batch[31].rank)<=0)continue;
          batch.push({rows:rows.slice(),s,rank,common,strict});
          batch.sort(desc);
          if(batch.length>32)batch.pop();
        }
      }
      for(let a=0;a<N;a++)for(let b=0;b<a;b++){
        const order=lists.map((m,k)=>({k,list:m[Number(k===a||k===b)]})).sort((x,y)=>x.list.length-y.list.length);
        if(!order[0].list.length)continue;
        let budget=3000000;
        function join(ix,lo,hi,need,whole,fresh){
          if(ix===N){if(!need)collect(whole,fresh);return;}
          const {k,list}=order[ix];
          for(const t of list){
            if(--budget<0)return;
            if((t.lo&lo)||(t.hi&hi)||need-t.solo>2*(N-ix-1))continue;
            rows[k]=t.row;
            join(ix+1,lo|t.lo,hi|t.hi,need-t.solo,whole+Number(t.whole),fresh+t.fresh);
          }
        }
        join(0,0,0,required.size,0,0);
      }
      const verified=[],seen=new Set(),retained=officerIds(anchor);
      for(const st of batches.flat()){
        const key=st.rows.map(g=>g.ids.join(".")+"-"+(g.oath||[]).join(".")).join("/");
        if(seen.has(key))continue;
        seen.add(key);
        const r=evaluate(st.rows,1);
        if(!r||r.used<coverage||r.used<anchor.used)continue;
        const have=new Set(officerIds(r));
        if(!retained.every(i=>have.has(i)))continue;
        verified.push({...st,result:r,rank:[...st.common.slice(0,5),r.used,...st.common.slice(5)]});
      }
      return verified.sort(desc);
    }

    function protectsBridge(s,old){
      return old.split&&!s.split&&s.links>=old.links&&s.strength>=old.strength&&
        200*s.minAttack>=199*old.minAttack&&200*s.minDefense>=199*old.minDefense&&
        200*s.totalA>=199*old.totalA&&200*s.totalD>=199*old.totalD&&
        20*(s.attackGap-old.attackGap)<=old.minAttack&&20*(s.defenseGap-old.defenseGap)<=old.minDefense;
    }
    // Recover promising mains before relying on the very small strict replay list.
    // Keep all accepted rounds, the original oath plan and direct substitutions.
    // The latter may never have survived a beam or a local oath tie.
    function improveMains(anchor,winner,k,old,extra=[],bridge=false){
      if(N<2||anchor.tradeoff)return winner;
      const score=jointRating(engine,winner.rows,winner.strength);
      const keep=new Set(officerIds(winner)),seen=new Set(),candidates=[];
      function offer(rows,s,pass,local=false){
        if(!api.mainBand(s,anchor)||!api.mainBand(s,winner)||!admitted(s)||extraGap(s)>0||
           s.unsafe>winner.unsafe||s.split>winner.split||s.isolated>winner.isolated||
           s.links<anchor.links-1||s.links<winner.links-1||
           (old&&!protects(s,old)&&!(bridge&&protectsBridge(s,old))))return;
        if(rows.some((g,j)=>g.risk>winner.rows[j].risk||g.exposed>winner.rows[j].exposed||
          g.split&&!winner.rows[j].split))return;
        const rating=jointRating(engine,rows,s.strength);
        if(rating.merit<=score.merit||rating.value<=score.value+1e-7)return;
        const key=rows.map(g=>g.ids.join(".")+"-"+(g.oath||[]).join(".")).join("/");
        if(seen.has(key))return;
        seen.add(key);
        candidates.push({rows,pass,rating,key,local,rank:[rating.value,rating.merit,...stability(s)]});
      }
      if(old)offer(old.rows,old,old.pass,true);
      const swaps=[];
      for(const [j,g] of winner.rows.entries()){
        for(const id of g.candidates){
          if(!api.fieldReady(engine.units.get(id))||!legal(id,j))continue;
          for(const out of g.ids){
            if(!moveable(out)||g.oath?.includes(out)||engine.units.get(id).power<=engine.units.get(out).power)continue;
            const ids=g.ids.map(i=>i===out?id:i);
            if(held[j].filter(i=>!ids.includes(i)).length>5)continue;
            const options=allVariants(ids);
            const next=g.oath?options.other.find(t=>t.oath.every(i=>g.oath.includes(i))):options[0];
            if(!next)continue;
            const rows=winner.rows.slice();
            rows[j]={...next,label:g.label};
            if(!intact(rows))continue;
            offer(rows,measure(rows),1,true);
            // A simultaneous change on two fronts is judged against the same
            // anchor, never against a relaxed intermediate result.
            for(const prev of swaps)if(prev.j!==j){
              const both=rows.slice();
              both[prev.j]=prev.row;
              offer(both,measure(both),1,true);
            }
            swaps.push({j,row:rows[j]});
          }
        }
      }
      for(const round of rounds)for(const st of round[k])offer(st.rows,st.s,st.pass);
      for(const st of extra)offer(st.rows,st.s,1);
      // Recheck known reversals separately. An invalid high-scoring combination
      // cannot use up the budget for an already deployable one-person swap.
      candidates.sort(desc);
      const limit=N<=6?32:10;
      const reserved=new Set(candidates.filter(c=>c.local).slice(0,limit));
      const lanes=[candidates,candidates.slice().sort((a,b)=>b.rating.merit-a.rating.merit||desc(a,b)),
        candidates.slice().sort((a,b)=>b.rows.reduce((z,g)=>z+Math.min(5,g.links),0)-
          a.rows.reduce((z,g)=>z+Math.min(5,g.links),0)||desc(a,b))];
      for(const lane of lanes)for(const st of lane.slice(0,limit))reserved.add(st);
      for(const st of candidates){
        if(!tested.has(st.key)&&!reserved.has(st))continue;
        const candidate=evaluate(st.rows,st.pass);
        if(!candidate||candidate.used<winner.used)continue;
        const have=new Set(officerIds(candidate));
        if([...keep].some(i=>!have.has(i)))continue;
        const main=new Set(winner.rows.flatMap(g=>g.ids)),after=new Set(candidate.rows.flatMap(g=>g.ids));
        return {...candidate,pass:candidate.pass||winner.pass,selection:{
          previousValue:score.value,value:st.rating.value,previousUsed:winner.used,
          merit:st.rating.merit,previousMerit:score.merit,previousStrength:winner.strength,totalA:winner.totalA,totalD:winner.totalD,
          attackGap:winner.attackGap,defenseGap:winner.defenseGap,links:winner.links,
          minAttack:winner.minAttack,minDefense:winner.minDefense,
          promoted:[...after].filter(i=>!main.has(i)),demoted:[...main].filter(i=>!after.has(i))
        }};
      }
      return winner;
    }

    // Retrieve proposals from all rounds, not just the surviving beam. Check a
    // bounded list on multiple orderings without displacing an incumbent on ties.
    function recover(winner,k,old){
      const seen=new Set(),pool=[];
      const rating=jointRating(engine,winner.rows,winner.strength);
      for(const round of rounds)for(const st of round[k]){
        const s=st.s;
        if(seen.has(st.key)||!protects(s,winner)||s.strength<winner.strength||old&&!protects(s,old))continue;
        seen.add(st.key);
        const q=jointRating(engine,st.rows,s.strength);
        if(q.merit<rating.merit||q.value<rating.value)continue;
        pool.push({...st,merit:q.merit,rank:[q.value,q.merit,...stability(s)]});
      }
      const picks=new Set();
      for(const order of [desc,(a,b)=>b.merit-a.merit||desc(a,b),(a,b)=>b.s.links-a.s.links||desc(a,b)])
        for(const t of pool.sort(order).slice(0,8))picks.add(t);
      for(const t of [...picks].sort(desc)){
        const candidate=evaluate(t.rows,t.pass);
        if(candidate&&dominates(engine,candidate,winner))return {...candidate,refined:true};
      }
      return winner;
    }
    for(let k=family?0:1;k<=count;k++){
      const known=prior[k].map(r=>({r,s:measure(r)})).filter(t=>protects(t.s,start))
        .sort((a,b)=>api.compareRank([-b.s.split,-b.s.isolated,...stability(b.s)],[-a.s.split,-a.s.isolated,...stability(a.s)]));
      let old=k===0?evaluate(base,0):published.has(k)?evaluate(published.get(k).layout,0):null;
      if(!old)for(const {r} of known.slice(0,6))if((old=evaluate(r,0)))break;
      let best=old;
      const retain=old?officerIds(old):[];
      const needed=retain.length-ready.size;
      const deficit=st=>Math.max(0,needed-st.fresh-1);
      const meets=r=>r.used>=coverage;
      for(const round of rounds){
        let attempts=0;
        for(const st of round[k].sort((a,b)=>deficit(a)-deficit(b)||desc(a,b))){
          if(old&&!protects(st.s,old))continue;
          if(sparse&&st.fresh>0&&attempts>=6)continue;
          if(++attempts>(N>6?5:12))break;
          // Even with every available slot filled this cannot beat the verified result.
          if(best&&meets(best)&&api.compareRank(finalRank(st.s,Math.min(owned.length,10*N)),best.rank)<0)continue;
          const next=evaluate(st.rows,st.pass);
          if(!next||next.used<retain.length)continue;
          const stillReady=new Set(officerIds(next));
          if(retain.some(i=>!stillReady.has(i)))continue;
          if(!best||(meets(next)!==meets(best)?meets(next):desc(next,best)<0))best=next;
        }
      }
      if(best&&meets(best)){
        const strict=best;
        best=reconsider(strict,k,old);
        best=improveMains(strict,best,k,old);
      }
      if(k===2&&N>=4&&N<=6&&owned.length<=40&&options.passes==null&&options.deep!==false){
        const origin=best||evaluate(base,0);
        const protectedPlan=best?.pass&&!best.split&&meets(best);
        const choices=pairSearch(origin);
        if(protectedPlan){
          const next=choices.find(t=>dominates(engine,t.result,origin));
          if(next)best={...next.result,refined:true};
        }else{
          const pick=choices[0];
          if(pick&&(!best||!meets(best)||pick.result.used>best.used||pick.result.split<best.split||
               api.compareRank(stability(pick.s),stability(best))>0)){
            const strict=pick.result;
            best=improveMains(strict,strict,k,origin,choices,!pick.strict);
            if(!pick.strict)best={...best,spreadAlternative:{attackGap:origin.attackGap,defenseGap:origin.defenseGap,
              minAttack:origin.minAttack,minDefense:origin.minDefense}};
          }
        }
      }
      if(best?.pass&&!best.tradeoff&&!best.spreadAlternative&&options.deep!==false&&options.passes==null&&N>1)
        best=recover(best,k,old);
      if(best)coverage=Math.max(coverage,best.used);
      if(best&&(k>0||best.pass))result.push({...best,cost:k,prior:old&&{...old,rows:undefined}});
    }
    return result;
  }
  // A change of group count is a separate alternative. It never changes the
  // primary plan, and is unavailable for a manual count or conflicting pins.
  api.jointReport=function(engine,p,rec){
    const family=familyFront(engine,p.groups),count=p.groups.length;
    const reference=q=>({...measure(q.groups.map(compact)),used:usable(q.groups).length});
    const base=reference(p),options=[];
    let most=base.used;
    for(const r of search(engine,p,rec)){
      most=Math.max(most,r.used,r.prior?.used||0);
      if(!r.pass||r.used<most)continue;
      options.push({...r,base});
    }
    if(p.automatic&&base.split&&count>=3){
      const pins=[...locks(p)],candidate=count-1;
      const smaller=p.automatic.options.find(x=>x.count===candidate);
      if(smaller&&!smaller.unsafe&&smaller.main===5*candidate&&pins.every(([,label])=>label<=candidate)){
        const alt=api.arrange(engine,{ids:roster(p),count:candidate,pins});
        const altBase=reference(alt);
        const limit=options.find(x=>!x.split&&!x.isolated&&!x.unsafe)?.cost??count;
        if(altBase.split&&limit>1){
          const proposals=search(engine,alt,api.fieldMediation(engine,alt),{budget:limit-1});
          const connected=proposals.find(x=>!x.split&&!x.isolated&&!x.unsafe&&!x.tradeoff);
          if(connected)options.unshift({...connected,base:altBase});
        }
      }
    }
    return {count,family,used:base.used,options};
  };
  api.familyFront=familyFront;
  api.jointPlans=search;
})();
