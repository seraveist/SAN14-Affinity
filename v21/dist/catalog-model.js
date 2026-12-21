// Read-only index over the same CE scenario model used by the planner.
(()=>{
  "use strict";
  const api=globalThis.SAN14;
  const stats={leadership:"통솔",war:"무력",intelligence:"지력",politics:"정치",charm:"매력"};
  const rules={
    신장:["범위 공방","다른 주력 공방 +30%"],
    간웅:["범위 공방","다른 주력 공방 +20%"],
    효장:["범위 공방","다른 주력 공격 +15%"],
    강장:["범위 공방","다른 주력 방어 +15%"],
    응원:["지원","남성 주력 공방 +10% · 본인 제외"],
    보좌:["지원","상대에게 관계 +10% · 혐오 제외 · 기존 관계와 중복 불가"],
    악주:["지원","사기 효과만 표시 · 공방 가산 없음"],
    호위:["보호","다른 주력의 전열·일기토 판정 보완"],
    임재:["개인 공방","주변 아군 3명 이상 시 본인 공방 +20%"],
    소탕:["개인 공방","본인 공격 +30%"],
    견수:["개인 공방","본인 방어 +30%"]
  };
  const formation={
    어린:["전열","전열 유지 가능"],
    방원:["전열","전열 유지 가능"],
    봉시:["전열","전열 가능 · 단독 유지 불가"],
    학익:["전열","전열 가능 · 단독 유지 불가"],
    장사:["전열","전열 가능 · 단독 유지 불가"],
    안행:["원거리","근접 전용 일기토 노출 판정 제외"],
    추행:["기동","근접 · 전열 인원 산정 제외"],
    정란:["병기","지력 80 이상 시 병기 교대 후보"],
    충차:["병기","지력 80 이상 시 병기 교대 후보"],
    투석:["병기","지력 80 이상 시 병기 교대 후보"]
  };
  const collator=new Intl.Collator("ko",{numeric:true}),norm=s=>String(s??"").normalize("NFC").trim().toLowerCase();
  api.catalogRules={stats,rules,formation};
  api.makeCatalog=function(data,scene,done=[]){
    const model=api.createModel(data),engine=api.createFieldModel(data,model,scene,done);
    const {units,relation}=engine,ids=[...units.keys()],people=new Map(),traits=new Map(),forms=new Map();
    const add=(dict,key,id)=>{if(!dict.has(key))dict.set(key,[]);dict.get(key).push(id);};
    const keyOf=id=>model.displayName(id);
    const keys=new Map(),oaths=new Map(),graph=new Map();
    for(const b of [...engine.initial.sworn,...done.filter(d=>d.kind==="oath").map(d=>d.ids)]){
      for(const id of b)oaths.set(id,b.filter(i=>i!==id));
    }
    for(const id of ids){
      const o=data.officers[id],u=units.get(id),name=keyOf(id);
      keys.set(name,id);keys.set("#"+id,id);keys.set(String(id),id);
      for(const x of u.traits)add(traits,x,id);
      for(const x of u.forms)add(forms,x,id);
      people.set(id,{id,name,stats:o.stats,gender:o.gender,traits:[...u.traits],forms:u.forms,
        search:norm([name,o.jpName,...u.traits,...u.forms].join(" "))});
    }
    const resolve=s=>keys.get(norm(s).replace(/（/g,"(").replace(/）/g,")"));
    const named=(a,b)=>collator.compare(keyOf(a),keyOf(b))||a-b;
    const likeType=r=>r.ab&&r.ba?"mutual":r.ab?"from":r.ba?"to":"";
    function tags(r){
      return [r.kin?r.family:"",r.spouse?"배우자":"",r.oath?"의형제":"",
        ({mutual:"쌍방 친애",from:"주는 친애",to:"받는 친애"})[likeType(r)],r.hate?"혐오":""].filter(Boolean);
    }
    const match=(id,j,type)=>{
      if(!units.has(j)||id===j)return false;
      const r=relation(j,id);
      if(type==="hate")return r.hate;
      if(type==="assist")return r.assist&&!r.natural;
      if(!r.natural)return false;
      return type==="kin"?r.kin:type==="spouse"?r.spouse:type==="oath"?r.oath:
        ["mutual","from","to"].includes(type)?likeType(r)===type:true;
    };
    function links(id){
      if(!graph.has(id)){
        const rows=ids.filter(j=>j!==id&&engine.mayLink(id,j)&&relation(id,j).natural);
        graph.set(id,rows.sort(named));
      }
      return graph.get(id);
    }
    function filter(f={},owned=new Set(),homes=new Map()){
      const words=norm(f.query).split(/[\s,，、·]+/).filter(Boolean);
      const order=f.sort||"leadership";
      const rows=ids.filter(i=>{
        const p=people.get(i),pos=homes.get(i);
        if(f.owned&&!owned.has(i)||f.gender&&f.gender!==p.gender)return false;
        if(f.marriage&&engine.married.has(i)!==(f.marriage==="married"))return false;
        if(f.role&&pos?.role!==f.role||f.home&&pos?.group!==+f.home)return false;
        if(f.center!=null&&!match(i,f.center,f.type))return false;
        for(const k of Object.keys(stats))if(f.min?.[k]>p.stats[k])return false;
        if(f.traits?.some(t=>!p.traits.includes(t))||f.forms?.some(t=>!p.forms.includes(t)))return false;
        return words.every(w=>/^#?\d+$/.test(w)?resolve(w)===i:p.search.includes(w));
      });
      return rows.sort((a,b)=>order==="name"?named(a,b):order==="id"?a-b:
        (people.get(b).stats[order]-people.get(a).stats[order]||named(a,b)));
    }
    // Enumerate shortest natural paths using a BFS parent graph. A scope
    // constrains the intermediate vertices only. Do not use aura/assist links.
    function shortest(start,end,allowed,max=4,limit=12){
      if(!people.has(start)||!people.has(end)||start===end)return [];
      const dist=new Map([[start,0]]),parents=new Map(),queue=[start];
      for(let at=0;at<queue.length;at++){
        const i=queue[at],depth=dist.get(i)+1;
        if(depth>max||depth>(dist.get(end)??Infinity))break;
        for(const j of links(i)){
          if(j!==end&&allowed&&!allowed.has(j))continue;
          if(!dist.has(j)){dist.set(j,depth);parents.set(j,[]);queue.push(j);}
          if(dist.get(j)===depth)parents.get(j).push(i);
        }
      }
      const paths=[];
      function collect(id,tail){
        if(paths.length>=limit)return;
        if(id===start){paths.push([start,...tail]);return;}
        for(const p of parents.get(id)||[])collect(p,[id,...tail]);
      }
      collect(end,[]);return paths;
    }
    function placements(view){
      const out=new Map();
      for(const t of view?.teams||[]){
        for(const [role,members] of [["주력",t.ids],["동행",t.escort==null?[]:[t.escort]],["후보",t.candidates],["소속 고정",t.pinnedOnly]]){
          for(const i of members)out.set(i,{role,group:t.label,team:t,buff:t.buffs.find(b=>b.id===i)});
        }
      }
      for(const id of view?.unassigned||[])out.set(id,{role:"미배정",group:0});
      return out;
    }
    function legacy(id){
      const recorded=model.directRelations(id).filter(r=>!relation(id,r.id).natural);
      const missing=data.relationshipEvidence.missing.filter(r=>r.source===id&&r.relation!=="X");
      const ambiguous=data.relationshipEvidence.ambiguous.filter(r=>r.source===id&&r.relation!=="X");
      const conflicts=data.relationshipEvidence.conflicts.filter(r=>r.source===id);
      return {recorded,missing,ambiguous,conflicts};
    }
    return {engine,model,ids,people,traits,forms,resolve,links,match,filter,named,tags,likeType,shortest,placements,legacy,oaths};
  };
})();
