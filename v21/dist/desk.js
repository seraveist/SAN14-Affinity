// Adapter for a single browser worker. Rankings and actual combat figures come
// from the 21st revision. The UI never adds independent mediation estimates.
(()=>{
  "use strict";
  const api=globalThis.SAN14;
  const area=[["신장",30,30],["간웅",20,20],["효장",15,0],["강장",0,15],["응원",10,10]];
  function describeRow(e,f,all,row){
    const id=row.id,u=f.units.get(id),near=all.filter(a=>a!==id);
    const from=[],auras=[],guard=[],music=[];
    for(const other of near){
      const r=f.relation(id,other),orig=e.relation(id,other);
      if(r.buff){
        const source=r.natural?Number(!orig.natural):2;
        const labels=[];
        if(r.kin)labels.push(r.family);
        if(r.ab||r.ba)labels.push(r.ab&&r.ba?"쌍방 친애":"친애");
        if(r.oath)labels.push("의형제");
        if(r.spouse)labels.push("부부");
        if(source===2)labels.push("보좌");
        from.push([other,source,labels.join(" · "),Number(!orig.buff)]);
      }
      const o=f.units.get(other);
      for(const [tag,a,b] of area)if(o.traits.has(tag)&&(tag!=="응원"||u.gender==="남"))auras.push([other,tag,a,b]);
      if(o.traits.has("호위"))guard.push(other);
      if(o.traits.has("악주"))music.push(other);
    }
    if(u.traits.has("임재")&&near.length>=3)auras.push([id,"임재",20,20]);
    if(u.traits.has("소탕"))auras.push([id,"소탕",30,0]);
    if(u.traits.has("견수"))auras.push([id,"견수",0,30]);
    return {id,from,auras,guard,music,r:row.relationPct,a:row.attackPct,d:row.defensePct,A:row.attack,D:row.defense};
  }
  function initialRows(p){
    return p.groups.map(g=>({label:g.label,ids:g.ids,escort:g.escort??null,
      candidates:g.candidates.map(c=>c.id).filter(i=>i!==g.escort),pinnedOnly:g.pinnedOnly}));
  }
  // Keep the original and target layouts separate until the engine's switch.
  function view(ctx,f,rows,unassigned,existing=false){
    const {p,e}=ctx;
    const rated=[],plain=[],homes=new Map();
    const teams=rows.map(t=>{
      const g=f.evaluate(t.ids,t.escort),base=t.escort==null?g:f.evaluate(t.ids,[]);
      rated.push(g);plain.push(base);
      const all=api.deployed(g);
      for(const id of all.concat(t.candidates,t.pinnedOnly)){
        if(homes.has(id))throw Error("중복 소속을 확인했습니다.");
        homes.set(id,t.label);
      }
      const edges=g.links.map(({a,b})=>[t.ids.indexOf(a),t.ids.indexOf(b),Number(!existing&&!e.relation(a,b).natural)]);
      const kin=t.ids.length===5&&edges.length===10&&g.links.every(({a,b})=>f.relation(a,b).kin);
      const buffs=g.rows.map(r=>describeRow(existing?f:e,f,all,r));
      return {label:t.label,ids:t.ids,candidates:t.candidates,escort:t.escort,pinnedOnly:t.pinnedOnly,kin,edges,buffs,
        attack:g.attack,defense:g.defense,mainAttack:base.attack,mainDefense:base.defense,
        parts:g.components,exposed:g.exposed,front:g.frontCount,hold:g.holdCount,conflicts:g.conflicts,risk:api.fieldRisk(g)};
    });
    if(ctx.pins.some(([id,k])=>homes.get(id)!==k))throw Error("고정된 소속과 일치하지 않습니다.");
    const missing=unassigned.map(id=>{
      if(!plain.some(g=>g.ids.length))return "함께 출진할 주력이 없습니다.";
      if(rows.every(t=>t.ids.length+t.candidates.length+t.pinnedOnly.length+Number(t.escort!=null)>=10))return "모든 집단의 정원이 찼습니다.";
      if(!plain.some(g=>api.candidateOption(f,g,id)))return "현재 주력과 단독 동행·교대 기준을 충족하지 못했습니다.";
      return "후보 정원이나 다른 후보와의 역할 중복으로 배정되지 않았습니다.";
    });
    return {teams,unassigned,missing,used:teams.reduce((n,t)=>n+t.ids.length+t.candidates.length+Number(t.escort!=null),0),
      metrics:api.fieldSummary(rated,p.reference),main:api.fieldSummary(plain,p.reference)};
  }
  function route(ctx,index,choices={}){
    const r=ctx.report.plans[index],custom=Object.keys(choices).length>0;
    const bonds=custom?api.replayPartners(ctx.e,ctx.p,r,choices):r.steps.map(s=>s.bond);
    let f=ctx.e;
    const stage=k=>k<r.switchAt?view(ctx,f,ctx.rows,ctx.p.unassigned,true):view(ctx,f,r.rows,r.unassigned,true);
    const stages=[stage(0)];
    const steps=r.steps.map((s,i)=>{
      const bond=bonds[i],g=r.rows.find(t=>t.label===s.label);
      const prev=f.evaluate(g.ids,g.escort);
      f=f.withBond(bond.kind,bond.ids);
      const next=f.evaluate(g.ids,g.escort);
      stages.push(stage(i+1));
      return {bond,label:s.label,marriage:s.marriage,attack:next.attack-prev.attack,defense:next.defense-prev.defense,
        live:stages[i+1].metrics};
    });
    const final=view(ctx,f,r.rows,r.unassigned);
    return {index,final,steps,stages,switchAt:r.switchAt,choices};
  }
  let current;
  api.desk=(data,model,send)=>{
    try{
      if(data.task==="partner"){
        if(!current?.report)throw Error("편성을 먼저 계산하세요.");
        send({task:"changed",route:route(current,data.index,data.choices)});
        return;
      }
      current=null;
      const e=api.createFieldModel(SAN14_DATA,model,data.scene,data.done||[]);
      const p=api.organizeCheers(e,api.arrange(e,{ids:data.ids,count:data.count,pins:data.pins}));
      const ctx={e,p,rows:initialRows(p),pins:data.pins||[]};
      const first=view(ctx,e,ctx.rows,p.unassigned);
      send({task:"initial",first,automatic:p.automatic});
      const rec=api.fieldMediation(e,p);
      send({task:"progress"});
      const joint=api.jointReport(e,p,rec);
      const report=ctx.report=api.campaign(e,p,joint,rec);
      current=ctx;
      const plans=report.plans.map((r,i)=>route(ctx,i));
      const pool=data.ids.map(id=>e.units.get(id)),available=pool.filter(u=>!e.married.has(u.id));
      const viable=available.filter(u=>u.gender==="여").some(w=>available.some(m=>m.gender==="남"&&!e.bondIssue("marriage",[w.id,m.id])));
      const result={first,automatic:p.automatic,plans,limits:report.limits,auto:report.automatic,viable};
      if(data.resume&&Object.keys(data.resume.choices||{}).length){
        try {result.changed=route(ctx,data.resume.index,data.resume.choices);} catch {result.invalidResume=true;}
      }
      send({task:"result",result});
    }catch(e){send({task:"error",message:e.message});}
  };
})();
