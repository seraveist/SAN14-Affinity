// The catalog reads the planner's draft, never a second copy of its roster.
(()=>{
  "use strict";
  const root=$("dex"),list=$("dxList"),detail=$("dxDetail"),net=$("dxNet"),input=$("dxQ"),own=$("dxOwned");
  const {stats:statNames,rules,formation}=SAN14.catalogRules,statKeys=Object.keys(statNames);
  const size=25,kindNames={officers:"장수 도감",traits:"개성",formations:"진형",network:"관계 탐색"};
  const typeNames={any:"직접 관계",mutual:"쌍방 친애",from:"기준 장수가 친애",to:"기준 장수를 친애",kin:"혈족",spouse:"배우자",oath:"의형제",assist:"보좌 제공",hate:"혐오"};
  const blank=()=>({min:{},forms:[],traits:[],type:"any",sort:"leadership",centerText:"",role:"",home:"",marriage:"",gender:""});
  let index,version,held,homes,targetHomes,activePlan,dirty;
  let tab="officers",f=blank(),page=1,selected=147,item="응원",form="어린",category="",compare=[],scope="all",relType="any";
  let network={start:"관우",end:"강유",depth:4,owned:true},showMobile=false,lastList=[],anchor=0;
  const narrow=()=>window.matchMedia("(max-width: 920px)").matches;
  const options=(obj,value)=>Object.entries(obj).map(([k,v])=>'<option value="'+esc(k)+'"'+(String(value)===k?' selected':'')+'>'+esc(v)+'</option>').join("");
  const select=(id,label,choices,value,attr="")=>'<label>'+label+'<select id="'+id+'" '+attr+'>'+options(choices,value)+'</select></label>';
  const pick=(attrs,txt,cls="dxchip",extra="")=>'<button type="button" class="'+cls+'" '+attrs+' '+extra+'>'+txt+'</button>';
  const visit=i=>pick('data-visit="'+i+'"',who(i),"dxname");
  const holderLabel=i=>held.has(i)?'보유':'';
  const locationOf=o=>o?(o.group?o.group+"집단 ":"")+o.role:"";
  const homeLabel=i=>locationOf(homes.get(i))||holderLabel(i);
  const tag=(t,cls="")=>'<span class="dxtag '+cls+'">'+t+'</span>';
  const countOf=(ids,only)=>only?ids.filter(i=>held.has(i)).length:ids.length;
  const definition=t=>db.ceTraits.traits[t]?.description||db.traitDescriptions[t]||"기록된 설명이 없습니다.";
  const catalogNames=Object.keys(db.ceTraits.traits).sort((a,b)=>a.localeCompare(b,"ko"));
  const knownForms=Object.keys(formation);
  const shortForm=(formName)=>formation[formName]?.[0]||"기타";
  const traitKind=t=>rules[t]?.[0]||(db.ceTraits.traits[t]?.color==="red"?"부정":"기타");
  const labelMap=a=>Object.fromEntries(a.map(k=>[k,k]));
  function hydrate(){
    const key=JSON.stringify([activeScene,done]);
    if(key!==version){
      index=SAN14.makeCatalog(db,activeScene,done);version=key;
      $("dxOptions").innerHTML=index.ids.slice().sort(index.named).map(i=>'<option value="'+who(i)+'">#'+i+' · '+stats(i)+'</option>').join("");
    }
    held=new Set(readRoster().ids);
    dirty=!!report&&signature()!==searchKey;
    activePlan=report&&!dirty?routeNow():null;
    homes=index.placements(activePlan?.stages[progress]);
    targetHomes=index.placements(activePlan?.final);
    $("dxScene").value=activeScene;
    $("dxReturn").textContent="편성 · "+held.size+"명";
    $("dxRoster").innerHTML=dirty||(!activePlan&&!pending&&held.size)?'<span>변경한 명단</span>'+pick('data-do="solve"','재검색','primary'):
      pending?'<span>편성 계산 중</span>':activePlan?'<span>출진 · '+activePlan.stages[progress].teams.length+'집단</span>':'<span>빈 명단</span>';
  }
  function announce(msg){
    const el=$("dxMessage");el.hidden=!msg;el.textContent=msg;
  }
  function remember(push=false){
    if(root.hidden)return;
    const p=new URLSearchParams();
    if(tab!=="officers")p.set("kind",tab);
    if(tab==="network"){
      p.set("a",network.start);p.set("b",network.end);p.set("depth",network.depth);
      if(!network.owned)p.set("all",1);
    }else{
      if(input.value.trim())p.set("q",input.value.trim());
      if(own.checked)p.set("owned",1);
      if(page>1)p.set("page",page);
      if(tab==="officers"){
        if(selected)p.set("id",selected);
        for(const k of ["sort","type","centerText","role","home","marriage","gender"])if(f[k]&&f[k]!==blank()[k])p.set(k,f[k]);
        for(const k of ["traits","forms"])if(f[k].length)p.set(k,f[k].join(","));
        for(const k of statKeys)if(f.min[k])p.set(k,f.min[k]);
      }else{
        p.set("item",tab==="traits"?item:form);
        if(category)p.set("category",category);
      }
    }
    const url="#dex"+(p.size?"?"+p:"");
    if(location.hash!==url)try{history[push?"pushState":"replaceState"](null,"",url);}catch{}
  }
  function restore(){
    const p=new URLSearchParams(location.hash.split("?")[1]||"");
    tab=has(kindNames,p.get("kind"))?p.get("kind"):"officers";page=Math.max(1,parseInt(p.get("page"))||1);
    f=blank();
    if([...statKeys,"name","id"].includes(p.get("sort")))f.sort=p.get("sort");
    if(has(typeNames,p.get("type")))f.type=p.get("type");
    for(const k of ["centerText","role","home","gender","marriage"])f[k]=p.get(k)||"";
    for(const k of statKeys)f.min[k]=Math.max(0,Math.min(100,parseInt(p.get(k))||0));
    f.traits=catalogNames.filter(t=>p.get("traits")?.split(",").includes(t));
    f.forms=knownForms.filter(t=>p.get("forms")?.split(",").includes(t));
    selected=index.people.has(+p.get("id"))?+p.get("id"):147;
    if(tab==="traits"&&catalogNames.includes(p.get("item")))item=p.get("item");
    if(tab==="formations"&&knownForms.includes(p.get("item")))form=p.get("item");
    if(tab==="network")network={start:p.get("a")||who(selected),end:p.get("b")||"",depth:[1,2,3,4].includes(+p.get("depth"))?+p.get("depth"):4,owned:p.get("all")!=="1"};
    category=p.get("category")||"";input.value=p.get("q")||"";own.checked=p.get("owned")==="1";
    // A direct link may contain just an ID or a trait, with no page number.
    if(!p.has("page")&&tab==="officers"&&p.has("id")){
      const ids=index.filter({...f,center:index.resolve(f.centerText),query:input.value,owned:own.checked},held,homes);
      page=Math.max(1,Math.floor(ids.indexOf(selected)/size)+1);
    }
    if(!p.has("page")&&p.has("item")&&["traits","formations"].includes(tab)){
      page=Math.max(1,Math.floor(catalogRows().indexOf(tab==="traits"?item:form)/size)+1);
    }
  }
  function filters(){
    const all=tab==="officers";
    $("dxFilterToggle").hidden=!all;
    $("dxCategory").hidden=all;
    input.placeholder=all?"이름 · 번호 · 개성 · 진형":tab==="traits"?"개성 · 효과 · 장수":"진형 · 장수";
    if(!all){
      const types=tab==="traits"?["범위 공방","개인 공방","지원","보호","부정","기타","기본 구성 외"]:["전열","원거리","기동","병기"];
      if(!types.includes(category))category="";
      $("dxCategory").innerHTML=options({"":"전체 분류",...labelMap(types)},category);
    }
    const add=(key,label,items)=>select("dx-"+key,label,{"":"조건 추가",...labelMap(items)},null,'data-add="'+key+'"');
    const fld=(key,label,items)=>select("dx-"+key,label,{"":"전체",...items},f[key],'data-filter="'+key+'"');
    $("dxFilters").innerHTML='<div class="dxgrid">'+
      add("traits","개성",catalogNames.filter(t=>index.traits.has(t)))+add("forms","진형",knownForms)+
      fld("gender","성별",{"남":"남성","여":"여성"})+fld("marriage","혼인",{"single":"미혼","married":"기혼"})+
      fld("role","현재 역할",labelMap(["주력","동행","후보","미배정","소속 고정"]))+
      fld("home","현재 집단",Object.fromEntries(Array.from({length:10},(_,j)=>[j+1,j+1+"집단"])))+
      '<label>관계 기준 장수<input id="dxCenter" list="dxOptions" placeholder="이름 또는 #번호" value="'+esc(f.centerText)+'" autocomplete="off"></label>'+
      select("dxType","관계 유형",typeNames,f.type,'data-filter="type"')+'</div>'+
      '<div class="dxmin"><b>최소 능력치</b>'+statKeys.map(k=>'<label>'+statNames[k]+'<input type="number" min="0" max="100" step="1" placeholder="0" inputmode="numeric" data-min="'+k+'" value="'+(f.min[k]||"")+'"></label>').join("")+'</div>'+
      '<p class="dxnote">개성·진형 복수 선택 시 모두 충족</p>';
  }
  function tags(){
    const lines=[];
    const add=(k,v,t)=>lines.push(pick('data-clear="'+k+'" data-keyval="'+esc(v)+'"',esc(t)+' <span aria-hidden="true">×</span>',"dxtoken",'aria-label="'+esc(t)+' 조건 해제"'));
    if(tab==="officers"){
      if(!f.centerText&&f.type!=="any")lines.push('<span class="dxnote">관계 기준 장수 필요</span>');
      for(const k of ["traits","forms"])for(const x of f[k])add(k,x,x);
      for(const k of statKeys)if(f.min[k])add("min",k,statNames[k]+" "+f.min[k]+" 이상");
      for(const k of ["role","home","gender","marriage"])if(f[k])add(k,"",$("dx-"+k).selectedOptions[0]?.text||f[k]);
      if(f.centerText)add("centerText","",f.centerText+" · "+typeNames[f.type]);
    }
    $("dxTags").innerHTML=lines.join("");$("dxTags").hidden=!lines.length;
  }
  function officerTable(rows){
    return '<table class="dxtable"><thead><tr><th scope="col">장수</th>'+statKeys.map(k=>'<th scope="col"'+(f.sort===k?' aria-sort="descending"':'')+'>'+pick('data-sort="'+k+'"',statNames[k],"dxsort"+(f.sort===k?" current":""))+'</th>').join("")+
    '<th scope="col">개성</th><th scope="col">비교</th></tr></thead><tbody>'+
    rows.map(i=>{
      const u=index.people.get(i),active=selected===i,location=homeLabel(i);
      return '<tr data-row="'+i+'" class="'+(active?"dxactive":"")+'"><th scope="row">'+
        pick('data-person-dx="'+i+'"',who(i)+(location?'<small>'+location+'</small>':""),"dxwho",'aria-pressed="'+active+'"')+'</th>'+
        statKeys.map(k=>'<td class="'+(u.stats[k]>=90?'high':'')+'">'+u.stats[k]+'</td>').join("")+
        '<td><div class="rowtraits">'+u.traits.map(t=>'<span class="t-'+db.ceTraits.traits[t]?.color+'">'+t+'</span>').join("")+'</div></td>'+
        '<td><label class="check"><input type="checkbox" data-compare="'+i+'" aria-label="'+who(i)+' 비교" '+(compare.includes(i)?"checked":"")+'></label></td></tr>';
    }).join("")+'</tbody></table>';
  }
  function paintComparison(){
    const el=$("dxCompare");el.hidden=tab!=="officers"||!compare.length;
    if(el.hidden)return;
    const line=(label,values,best=false)=>'<tr><th scope="row">'+label+'</th>'+values.map(x=>'<td class="'+(best&&new Set(values).size>1&&Math.max(...values)===x?'best':'')+'">'+x+'</td>').join("")+'</tr>';
    el.innerHTML='<div class="between"><b>장수 비교 · '+compare.length+' / 3명</b>'+pick('data-do="clearCompare"',"비교 비우기","textbtn")+'</div>'+

     '<table><thead>'+line("항목",compare.map(i=>pick('data-compare="'+i+'"',who(i)+' ×',"dxname",'aria-label="'+who(i)+' 비교 제외"')))+'</thead><tbody>'+
     statKeys.map(k=>line(statNames[k],compare.map(i=>officers[i].stats[k]),true)).join("")+
     line("개성",compare.map(i=>index.people.get(i).traits.join(" · ")))+
     line("진형",compare.map(i=>index.people.get(i).forms.join(" · ")))+
     line("보유 관계",compare.map(i=>countOf(index.links(i),true)),true)+'</tbody></table>';
  }
  function catalogRows(){
    const isTrait=tab==="traits",map=isTrait?index.traits:index.forms;
    const words=input.value.normalize("NFC").trim().split(/[\s,·]+/).filter(Boolean);
    return (isTrait?catalogNames:knownForms).filter(x=>{
      const owners=(map.get(x)||[]).filter(i=>!own.checked||held.has(i));
      if(own.checked&&!owners.length)return false;
      if(category&&!(category==="기본 구성 외"?!db.ceTraits.traits[x]?.bundled:(isTrait?traitKind(x):shortForm(x))===category))return false;
      const content=x+" "+(isTrait?definition(x):formation[x][1]);
      return words.every(w=>content.includes(w)||owners.some(i=>who(i).includes(w)));
    }).sort((a,b)=>Number(!map.has(a))-Number(!map.has(b))||a.localeCompare(b,"ko"));
  }
  function paintList(reset=false){
    const isPeople=tab==="officers";
    const center=f.centerText?index.resolve(f.centerText):null;
    const invalid=isPeople&&f.centerText&&center==null;
    const rows=invalid?[]:isPeople?index.filter({...f,center,query:input.value,owned:own.checked},held,homes):catalogRows();
    const pages=Math.max(1,Math.ceil(rows.length/size));
    if(reset)page=1;
    page=Math.min(pages,Math.max(page,1));
    const offset=(page-1)*size,visible=rows.slice(offset,offset+size);
    const current=isPeople?selected:tab==="traits"?item:form;
    const choice=visible.includes(current)?current:visible[0];
    if(choice!=null){
      if(isPeople)selected=choice;
      else if(tab==="traits")item=choice;
      else form=choice;
    }
    lastList=rows;
    const count=fmt(rows.length)+(isPeople?"명":"종");
    const sort=isPeople?'<select id="dxSort" aria-label="장수 정렬">'+options({...Object.fromEntries(statKeys.map(k=>[k,statNames[k]+" 높은 순"])),name:"이름순",id:"번호순"},f.sort)+'</select>':"";
    const header='<div class="dxlisthead"><h2 id="dxResultsTitle" tabindex="-1">검색 결과 <span>'+count+'</span></h2>'+sort+'</div>';
    const paging=pages>1?'<div class="dxpager">'+pick('data-page="'+(page-1)+'"',"이전","plain",page===1?"disabled":"")+'<span>'+page+' / '+pages+'</span>'+pick('data-page="'+(page+1)+'"',"다음","plain",page===pages?"disabled":"")+'</div>':"";
    const empty=invalid?"기준 장수 확인 · 동명이인은 장포(2) 형식":(f.role||f.home)&&!activePlan&&isPeople?"편성 후 조회 가능":"검색 결과 없음";
    const holderRows=()=>visible.map(x=>{
      const isTrait=tab==="traits",map=isTrait?index.traits:index.forms,n=countOf(map.get(x)||[],own.checked);
      return pick('data-item="'+esc(x)+'"','<span><strong>'+x+'</strong>'+tag(isTrait?traitKind(x):shortForm(x))+'</span><span>'+n+'명</span>',"dxitem"+(x===choice?" dxactive":""),'aria-pressed="'+(x===choice)+'"');
    }).join("");
    list.innerHTML=header+(!rows.length?'<div class="dxempty">'+empty+'</div>':isPeople?officerTable(visible):holderRows())+paging;
    if(!rows.length)showMobile=false;
    paintDetail();tags();paintComparison();
  }
  function traitButton(t){
    return pick('data-trait="'+esc(t)+'"',t,'dxchip t-'+db.ceTraits.traits[t]?.color);
  }
  const formButton=t=>pick('data-form="'+esc(t)+'"',t,"dxchip formchip");
  const meter=(s,bars=true)=>'<div class="dxmeters">'+statKeys.map(k=>'<div><span>'+statNames[k]+'</span><b>'+s[k]+'</b>'+(bars?'<i style="--value:'+Math.min(100,s[k])+'%"></i>':'')+'</div>').join("")+'</div>';
  function targetNotes(id){
    if(!activePlan)return "";
    const bonds=activePlan.steps.slice(progress).filter(s=>s.bond.ids.includes(id));
    const dest=locationOf(targetHomes.get(id)),src=locationOf(homes.get(id));
    const text=bonds.map(s=>'예정 '+kind(s.bond)+' · '+names(s.bond.ids.filter(i=>i!==id))).join(" / ");
    return ((dest&&src!==dest)||text)?'<div class="dxforecast">'+(dest&&src!==dest?'목표 소속　'+dest+'　':'')+text+'</div>':"";
  }
  function presentEffects(id){
    const spot=homes.get(id),b=spot?.buff;
    if(!spot?.team||!["동행","주력"].includes(spot.role))return "";
    const sent=new Map();
    const put=(x,name)=>{if(!sent.has(x))sent.set(x,[]);sent.get(x).push(name);};
    for(const o of spot.team.buffs){
      if(o.id===id)continue;
      for(const [src,t] of o.auras)if(src===id)put(t,who(o.id));
      if(o.from.some(([i,k])=>i===id&&k===2))put("보좌",who(o.id));
      if(o.guard.includes(id))put("호위",who(o.id));
      if(o.music.includes(id))put("악주",who(o.id));
    }
    const rows=[...sent].map(([t,l])=>'<p><b>'+t+' 제공</b>　'+l.join(" · ")+'</p>').join("");
    const given=b?.auras.map(([i,t])=>(i===id?'본인':who(i))+' '+t)||[];
    return '<div class="dxdeploy"><div class="between"><strong>현재 출진</strong>'+(b?'<strong>추정 공 '+fmt(b.A)+' / 방 '+fmt(b.D)+'</strong>':'')+'</div>'+
    (b?'<p>관계 +'+b.r+'%　개성 공 +'+b.a+'% / 방 +'+b.d+'%</p>':'')+rows+
    (b?'<details><summary>적용 근거</summary><p>관계　'+(b.from.map(([j,,t])=>who(j)+'('+t+')').join(" · ")||'없음')+'</p><p>개성　'+(given.join(" · ")||'없음')+'</p>'+(b.guard.length?'<p>호위　'+names(b.guard)+'</p>':'')+
       '</details>':'')+'</div>';
  }
  function placement(id){
    if(!held.has(id))return pick('data-roster-add="'+id+'"',"명단에 추가","primary");
    const k=pins.get(id),max=+count.value||10;
    const values=Object.fromEntries(Array.from({length:max},(_,j)=>[j+1,j+1+"집단"]));
    return '<div class="dxplacement"><select id="dxHome" aria-label="'+who(id)+' 고정할 집단">'+options({"":"소속 선택",...values},k||homes.get(id)?.group||"")+'</select>'+
      pick('data-do="pin"',k?"고정 변경":"소속 고정","plain")+(k?pick('data-do="free"',"고정 해제","textbtn"):"")+
      pick('data-roster-out="'+id+'"',"명단 제외","textbtn")+'</div>';
  }
  function commonRelations(id){
    const {engine}=index,all=index.links(id),h=homes.get(id),related=all.filter(i=>held.has(i));
    const members=h?.team?[...h.team.ids,...h.team.candidates,...h.team.pinnedOnly,h.team.escort].filter(i=>i!=null):[];
    const inTeam=all.filter(i=>members.includes(i));
    if(scope==="team"&&!h?.team)scope="held";
    const data=scope==="all"?index.ids:scope==="held"?[...held]:members;
    const rows=relType==="any"?all.filter(i=>data.includes(i)):data.filter(i=>index.match(i,id,relType)).sort(index.named);
    const tabs=[["all","전체",all.length],["held","보유",related.length],["team","같은 집단",inTeam.length]];
    const origin=(j)=>{
      const r=engine.relation(id,j);
      const direction=r.ab&&r.ba?"쌍방 친애":r.ab?who(id)+" → "+who(j):r.ba?who(j)+" → "+who(id):"";
      const labels=[r.kin?r.family:"",r.spouse?"배우자":"",r.oath?"의형제":"",direction,r.hate?"혐오":"",r.assist?(r.natural?"보좌 중복":"보좌 제공"):""].filter(Boolean);
      const symbol=["—","○","◎","☆"][r.grade]||"—";
      return '<div class="dxrel">'+visit(j)+'<span>'+labels.join(" · ")+'</span><b><em aria-label="추정 연계 등급 '+symbol+'">'+symbol+'</em>'+(r.buff?"+10%":"—")+'</b></div>';
    };
    const legacy=index.legacy(id);
    const archival=[...legacy.recorded.map(x=>who(x.id)+" "+x.relation.grades.join("/")),...legacy.missing.map(x=>x.targetName+" · 대상 미확인"),...legacy.ambiguous.map(x=>x.targetName+" · 동명이인"),...legacy.conflicts.map(x=>who(x.target)+" · 등급 상충")];
    const definitions={...typeNames,from:"내가 친애",to:"나를 친애",assist:"보좌로만 연결"};
    return '<div class="dxsection"><div class="between"><h3>관계 <span class="dxnum">'+rows.length+'명</span></h3>'+'<div class="dxrelfilter"><select aria-label="관계 구분" id="dxRelType">'+options(definitions,relType)+'</select>'+pick('data-network="'+id+'"',"경로 찾기","textbtn")+'</div></div>'+
      '<div class="dxscope">'+tabs.map(([k,l,n])=>pick('data-scope="'+k+'"',l+' '+n,"",'aria-pressed="'+(scope===k)+'" '+(k==="team"&&!h?.team?'disabled':''))).join("")+'</div>'+
      ''+
      '<div class="dxrels">'+(rows.map(origin).join("")||'<p class="dxnote">해당 없음</p>')+'</div>'+
      '<p class="dxnote">→ 친애 방향 · ○◎☆ 연계 추정 · '+who(id)+' 기준 수신 효과</p>'+
      (archival.length?'<details><summary>기존 자료 · '+archival.length+'건</summary><p class="dxnote">'+archival.join(" / ")+'</p><p class="dxnote">직접 관계는 21판 기준</p></details>':'')+'</div>';
  }
  function officerDetail(id){
    const p=index.people.get(id),o=officers[id],spouse=index.engine.married.get(id),sworn=index.oaths.get(id)||[];
    const life=o.life,policy=o.policy,seal=esc(Array.from(o.jpName||p.name)[0]);
    return '<div class="dxidentity"><div class="dxseal" aria-hidden="true">'+seal+'</div><div class="dxnameblock">'+
      '<h2>'+p.name+' <span>'+esc(o.jpName||"")+'</span></h2><div class="dxnote">#'+id+' · '+o.gender+' · '+esc(o.principle?.ko||"—")+' · 상성 '+o.compatibility+'</div></div>'+
      (held.has(id)?tag(homeLabel(id)||"보유","dxheld"):placement(id))+'</div>'+
      '<div class="dxsection">'+meter(o.stats)+
      '<div class="dxline"><b>개성</b><div>'+(p.traits.map(traitButton).join("")||"없음")+'</div></div>'+
      '<div class="dxline"><b>진형</b><div>'+p.forms.map(formButton).join("")+'</div></div>'+
      '<div class="dxfamily"><span>배우자　'+(spouse!=null?visit(spouse):'미혼')+'</span><span>의형제　'+(sworn.length?sworn.map(visit).join(" · "):'없음')+'</span></div>'+
      '<details class="dxbio"><summary>생애·정책'+(o.eventStats?" · 이벤트 후 능력치":"")+'</summary>'+
      '<p>생몰　'+(life?.birthYear||"—")+'년 ~ '+(life?.deathYear||"—")+'년　등장 '+(life?.appearanceYear||"—")+'년</p>'+
      '<p>정책 원문　'+esc(policy?.name||"—")+' Lv.'+(policy?.level??"—")+'</p>'+
      (o.eventStats?'<p>이벤트 후 참고 능력치</p>'+meter(o.eventStats,false)+'<p>편성은 기본 능력치·시나리오별 개성 적용</p>':'')+'</details>'+
      (held.has(id)?placement(id):"")+(pins.has(id)?'<p class="dxnote">소속 고정 · '+pins.get(id)+'집단</p>':'')+presentEffects(id)+targetNotes(id)+'</div>'+commonRelations(id);
  }
  function catalogDetail(){
    const isTrait=tab==="traits",key=isTrait?item:form;
    const rule=isTrait?rules[key]:formation[key],all=(isTrait?index.traits:index.forms).get(key)||[];
    const ids=all.filter(i=>!own.checked||held.has(i)).sort((a,b)=>officers[b].stats.leadership-officers[a].stats.leadership||index.named(a,b));
    const original=db.ceTraits.traits[key];
    return '<div class="dxidentity"><div class="dxnameblock"><h2>'+key+'</h2><span class="dxnote">'+(isTrait?traitKind(key):shortForm(key))+' · '+(isTrait?'개성':'진형')+'</span></div>'+
    pick('data-lookup="'+esc(key)+'"', "도감에서 필터","plain")+'</div><div class="dxsection">'+
    (isTrait?'<h3>CE 효과</h3><p>'+esc(definition(key)).replaceAll('，',', ')+'</p>'+(original?.bundled===false?'<p class="risk">CE 기본 구성 외</p>':''):'')+
    '<div class="dxdeploy"><b>21판</b>　'+(rule?.[1]||'공방 가산 없음')+

    '</div></div>'+
    '<div class="dxsection"><h3>전체 '+all.length+'명 · 보유 '+countOf(all,true)+'명</h3>'+
    '<p class="dxnote">통솔순</p><div class="dxholders">'+
    (ids.map(i=>pick('data-visit="'+i+'"',who(i)+' <small>'+officers[i].stats.leadership+'</small>',held.has(i)?"dxchip dxheld":"dxchip")).join("")||"해당 없음")+'</div></div>';
  }
  function paintDetail(){
    $("dxBody").classList.toggle("reading",showMobile&&narrow());
    detail.innerHTML=lastList.length?pick('data-do="back"',"목록으로","dxback textbtn")+
      (tab==="officers"?officerDetail(selected):catalogDetail()):'<p class="dxempty">선택 항목 없음</p>';
  }
  function paintNetwork(){
    net.innerHTML='<div class="dxnetform"><label>출발 장수<input id="dxStart" list="dxOptions" autocomplete="off" value="'+esc(network.start)+'"></label>'+
    pick('data-do="swap"',"맞바꾸기","plain")+
    '<label>도착 장수<input id="dxEnd" list="dxOptions" placeholder="이름 또는 #번호" autocomplete="off" value="'+esc(network.end)+'"></label>'+
    select("dxDepth","최대 거리",{1:"1단계",2:"2단계",3:"3단계",4:"4단계"},network.depth)+
    '<label class="dxowned"><input type="checkbox" id="dxRelay" '+(network.owned?'checked':'')+'>보유 장수로만 연결</label>'+
    pick('data-do="path"',"경로 찾기","primary")+'</div><div id="dxPath" aria-live="polite"></div>';
    paths();
  }
  function paths(){
    const el=$("dxPath"),{start,end,depth,owned}=network;
    const a=index.resolve(start),b=index.resolve(end);
    if(!a||!b||a===b){
      el.innerHTML='<p class="dxempty">'+(a&&a===b?"동일 장수 선택":"두 장수 선택 · 동명이인은 장포(2) 형식")+'</p>';return;
    }
    const rows=index.shortest(a,b,owned?held:null,depth,13),r=index.engine.relation(a,b);
    const mid=index.links(a).filter(i=>i!==b&&(!owned||held.has(i))&&index.engine.relation(b,i).natural);
    const direct=r.natural?index.tags(r).join(" · "):r.hate?"혐오 관계":"직접 관계 없음";
    const person=(id)=>pick('data-visit="'+id+'"','<strong>'+who(id)+'</strong><small>'+(homeLabel(id)||'미보유')+'</small>',"dxnode");
    const step=(i,j)=>{
      const rel=index.engine.relation(i,j);
      const label=[rel.kin?rel.family:"",rel.oath?"의형제":"",rel.spouse?"배우자":"",rel.ab&&rel.ba?"쌍방 친애":rel.ab?"친애 →":rel.ba?"← 친애":""].filter(Boolean);
      return '<span class="dxedge">'+label.join(' · ')+'</span>';
    };
    const renderPath=path=>'<div class="dxchain">'+path.map((i,k)=>(k?step(path[k-1],i):'')+person(i)).join("")+'</div>';
    el.innerHTML='<div class="dxpathhead"><h2>'+who(a)+' · '+who(b)+'</h2>'+tag(direct)+
     '<p class="dxnote">간접 연결은 버프 미적용</p></div>'+
     '<div class="dxsection"><h3>최단 경로'+(rows.length?' · '+(rows[0].length-1)+'단계':'')+'</h3>'+
     (rows.length?rows.slice(0,12).map(renderPath).join(""):'<p>범위 내 경로 없음</p>')+
     (rows.length>12?'<p class="dxnote">최단 경로 12개만 표시</p>':'')+'</div>'+
     '<div class="dxsection"><h3>공통 장수 '+mid.length+'명</h3><div class="dxholders">'+
     (mid.map(visit).join("")||"해당 없음")+'</div></div>';
  }
  function draw(reset=false,push=false){
    if(root.hidden)return;
    hydrate();
    document.title=kindNames[tab]+" · 삼국지14 CE";
    for(const b of root.querySelectorAll("[data-kind]"))b.setAttribute("aria-pressed",String(tab===b.dataset.kind));
    net.hidden=tab!=="network";
    for(const k of ["dxSearch","dxBody"])$(k).hidden=tab==="network";
    if(tab!=="officers")$("dxCompare").hidden=true;
    if(tab==="network")paintNetwork();
    else {filters();paintList(reset);}
    remember(push);
  }
  function expand(open){
    $("dxFilterToggle").setAttribute("aria-expanded",String(open));$("dxFilters").hidden=!open;
  }
  function goTab(next,opts={}){
    tab=next;category="";input.value="";f=blank();own.checked=opts.owned??false;page=1;
    relType="any";scope="all";showMobile=false;expand(false);announce("");
    hydrate();
    if(next==="officers"&&opts.id){
      selected=opts.id;
      page=Math.floor(index.filter(f).indexOf(selected)/size)+1;
    }
    if(opts.filter)f[opts.filter].push(opts.value);
    if(next==="traits"&&opts.value)item=opts.value;
    if(next==="formations"&&opts.value)form=opts.value;
    if(["traits","formations"].includes(next)&&opts.value)page=Math.floor(catalogRows().indexOf(opts.value)/size)+1;
    if(opts.view){showMobile=true;anchor=0;}
    draw(false,true);
    if(opts.view)focusDetail();else $("dxTitle").scrollIntoView({block:"start"});
  }
  function focusDetail(){
    if(!lastList.length)return;
    if(narrow()){showMobile=true;$("dxBody").classList.add("reading");}
    detail.focus({preventScroll:true});
    detail.scrollTop=0;
    const {top}=detail.getBoundingClientRect();
    if(narrow()||top<0||top>window.innerHeight-120)detail.scrollIntoView({block:"start"});
  }
  function toggle(active){
    $("planner").hidden=active;root.hidden=!active;
    $("planLink").setAttribute("aria-current",active?"false":"page");
    $("dexLink").setAttribute("aria-current",active?"page":"false");
    $("reset").hidden=active;
    if(!active)document.title="출진 명부 · 삼국지14 CE 편성실";
  }
  function navigate(){
    if(location.hash.split("?")[0]==="#dex"){
      const requested=new URLSearchParams(location.hash.split("?")[1]).get("id");
      toggle(true);hydrate();restore();showMobile=false;scope="all";relType="any";expand(false);draw();announce("");
      if(narrow()&&tab==="officers"&&requested===String(selected))focusDetail();
    }else toggle(false);
  }
  function openFromPlanner(id){
    if($("info").open)$("info").close();
    toggle(true);goTab("officers",{id,view:true});
  }
  function backToPlan(run=false){
    if(!root.hidden){
      try{history.pushState(null,"","#planner");}catch{}
      toggle(false);window.scrollTo(0,0);
    }
    if(run)solve();
    else if(!report&&!pending)showEditor(true,false);
    else $("run").focus({preventScroll:true});
  }
  function refreshList(){
    showMobile=false;relType="any";scope="all";announce("");paintList(true);remember();
  }
  function editMember(id,add){
    if(add===held.has(id))return;
    if(add)roster.value=[roster.value.trim(),who(id)].filter(Boolean).join(" ");
    else roster.value=tokens(roster.value).filter(t=>!readRoster(t).ids.includes(id)).join(" ");
    textMode=false;editRoster();render();hydrate();paintList();remember();
    announce(who(id)+(add?" 추가":" 제외")+" · 재검색 필요");
  }
  function refreshNetwork(){
    network={start:$("dxStart").value,end:$("dxEnd").value,depth:+$("dxDepth").value,owned:$("dxRelay").checked};
    paths();remember();
  }
  function textEvent(e){
    if(e.isComposing)return;
    const node=e.target,d=node.dataset;
    if(node===input)refreshList();
    else if(node.id==="dxCenter"){f.centerText=node.value.trim();refreshList();}
    else if(d.min){
      const n=Math.max(0,Math.min(100,Math.floor(+node.value)||0));
      f.min[d.min]=n;if(node.value&&String(n)!==node.value)node.value=n;
      refreshList();
    }else if(["dxStart","dxEnd"].includes(node.id)){
      if(index.resolve(node.value))refreshNetwork();
      else $("dxPath").innerHTML='<p class="dxempty">이름 또는 번호 입력</p>';
    }
  }
  root.addEventListener("input",textEvent);
  root.addEventListener("compositionend",textEvent);
  root.addEventListener("keydown",e=>{
    if(e.isComposing)return;
    if(e.key==="Enter"&&["dxStart","dxEnd"].includes(e.target.id)){e.preventDefault();refreshNetwork();}
    if(e.key==="Escape"&&showMobile){showMobile=false;paintDetail();list.focus({preventScroll:true});}
  });
  root.addEventListener("change",e=>{
    const node=e.target,d=node.dataset;
    if(d.filter){f[d.filter]=node.value;refreshList();}
    else if(d.add&&node.value){
      if(!f[d.add].includes(node.value))f[d.add].push(node.value);
      node.value="";refreshList();
    }
    else if(d.compare)toggleCompare(+d.compare);
    else if(node===own)refreshList();
    else if(node.id==="dxSort"){f.sort=node.value;refreshList();$("dxSort").focus({preventScroll:true});}
    else if(node.id==="dxCategory"){category=node.value;refreshList();}
    else if(node.id==="dxRelType"){relType=node.value;paintDetail();$("dxRelType").focus({preventScroll:true});}
    else if(node.id==="dxScene"){
      const next=node.value;loadScene(next,false,true);draw();announce("명단·관계 갱신");
    }else if(["dxDepth","dxRelay","dxStart","dxEnd"].includes(node.id))refreshNetwork();
  });
  function toggleCompare(id){
    announce("");
    if(compare.includes(id))compare=compare.filter(x=>x!==id);
    else if(compare.length<3)compare.push(id);
    else announce("비교는 최대 3명");
    for(const b of list.querySelectorAll("input[data-compare]"))b.checked=compare.includes(+b.dataset.compare);
    paintComparison();
  }
  function selectRow(id){
    const reset=id!==selected;selected=id;
    if(reset){scope="all";relType="any";}
    for(const row of list.querySelectorAll("[data-row]")){
      const active=+row.dataset.row===id;
      row.classList.toggle("dxactive",active);row.querySelector(".dxwho").setAttribute("aria-pressed",String(active));
    }
    paintDetail();remember();focusDetail();
  }
  root.addEventListener("click",e=>{
    const b=e.target.closest("button"),row=e.target.closest("tr[data-row]");
    if(row&&!e.target.closest("label,input")){anchor=window.scrollY;selectRow(+row.dataset.row);return;}
    if(!b)return;
    const d=b.dataset;
    if(b.id==="dxReturn"){backToPlan();return;}
    if(b.id==="dxReset"){goTab(tab);return;}
    if(b.id==="dxFilterToggle"){expand($("dxFilters").hidden);return;}
    if(d.kind){if(tab!==d.kind)goTab(d.kind);return;}
    if(d.clear){
      const k=d.clear;
      if(k==="min")delete f.min[d.keyval];
      else if(Array.isArray(f[k]))f[k]=f[k].filter(x=>x!==d.keyval);
      else f[k]="";
      filters();refreshList();return;
    }
    if(d.page){page=+d.page;paintList();remember();$("dxResultsTitle").focus();return;}
    if(d.sort){f.sort=d.sort;refreshList();list.querySelector('[data-sort="'+d.sort+'"]').focus({preventScroll:true});return;}
    if(d.compare){toggleCompare(+d.compare);return;}
    if(d.item){
      anchor=window.scrollY;
      if(tab==="traits")item=d.item;else form=d.item;
      paintList();remember();focusDetail();return;
    }
    if(d.scope){scope=d.scope;paintDetail();detail.querySelector('[data-scope="'+scope+'"]').focus({preventScroll:true});return;}
    if(d.trait||d.form){goTab(d.trait?"traits":"formations",{value:d.trait||d.form,view:true});return;}
    if(d.lookup){goTab("officers",{filter:tab==="traits"?"traits":"forms",value:d.lookup,owned:own.checked});return;}
    if(d.visit){goTab("officers",{id:+d.visit,view:true});return;}
    if(d.network){network.start=who(+d.network);if(network.end===network.start)network.end="";goTab("network");return;}
    if(d.rosterAdd||d.rosterOut){editMember(+(d.rosterAdd||d.rosterOut),!!d.rosterAdd);return;}
    switch(d.do){
      case "back":showMobile=false;paintDetail();window.scrollTo(0,anchor);list.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});break;
      case "solve":backToPlan(true);break;
      case "clearCompare":compare=[];announce("");paintList();break;
      case "pin":
      case "free":{
        const k=d.do==="pin"?+$("dxHome").value:0;
        if(!k&&d.do==="pin"){announce("고정할 집단을 선택하세요.");break;}
        updatePin(selected,k);
        announce($("warning").hidden?(k?who(selected)+" · "+k+"집단 고정":"고정 해제"):$("warning").textContent);
        draw();break;
      }
      case "path":refreshNetwork();break;
      case "swap":{
        const a=$("dxStart"),b=$("dxEnd");[a.value,b.value]=[b.value,a.value];refreshNetwork();break;
      }
    }
  });
  document.addEventListener("click",e=>{
    const btn=e.target.closest("[data-catalog-open]");
    if(btn){e.preventDefault();openFromPlanner(+btn.dataset.catalogOpen);}
  });
  $("dxScene").innerHTML=scene.innerHTML;
  document.querySelector('footer a[href="#top"]').addEventListener("click",e=>{
    e.preventDefault();window.scrollTo(0,0);
    $(root.hidden?"planLink":"dexLink").focus({preventScroll:true});
  });
  $("planLink").onclick=e=>{e.preventDefault();backToPlan();};
  $("dexLink").onclick=e=>{
    e.preventDefault();
    if(!root.hidden)return;
    toggle(true);draw(false,true);window.scrollTo(0,0);
  };
  window.addEventListener("hashchange",navigate);
  let frame=0;
  window.addEventListener("formationchange",()=>{
    if(root.hidden)return;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{
      if(root.hidden)return;hydrate();
      if(tab==="network"){refreshNetwork();return;}
      paintList();remember();
    });
  });
  navigate();
})();
