"use strict";
const $=id=>document.getElementById(id),work=$("work");
const db=window.SAN14_DATA,officers=db.officers,has=(obj,key)=>Object.hasOwn(obj,key);
const esc=v=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=n=>n.toLocaleString("ko-KR"),signed=n=>(n>0?"+":"")+fmt(n);
const labels=Object.fromEntries(Object.keys(officers).map(k=>{
  const n=officers[k].name,ids=db.byName[n];
  return [k,n+(ids.length>1?"("+(ids.indexOf(+k)+1)+")":"")];
}));
const who=id=>labels[id]||"—",names=ids=>ids.map(who).join(" · ");
const tokens=text=>text.normalize("NFC").trim().split(/[\s,，、;；·]+/).filter(Boolean);
const scene=$("scene"),count=$("count"),mode=$("mode"),cap=$("cap"),roster=$("roster"),lookup=$("lookup");
for(let n=1;n<=10;n++)count.add(new Option(n+"집단",n));
const stats=id=>{
  const s=officers[id].stats;
  return "통 "+s.leadership+" · 무 "+s.war+" · 지 "+s.intelligence;
};
function readRoster(text=roster.value){
  const ids=new Set(),issues=[],list=tokens(text);let repeats=0;
  list.forEach((token,k)=>{
    let id;
    const raw=/^#?(\d+)$/.exec(token),num=/^(.+)[(（](\d+)[)）]$/.exec(token);
    if(raw)id=+raw[1];
    else if(num&&has(db.byName,num[1]))id=db.byName[num[1]][+num[2]-1];
    else if(has(db.byName,token)){
      const options=db.byName[token];
      if(options.length>1){issues.push({token,k,options});return;}
      id=options[0];
    }
    if(!Number.isInteger(id)||!has(officers,id))issues.push({token,k});
    else if(ids.has(id))repeats++;
    else ids.add(id);
  });
  return {ids:[...ids],issues,repeats,list};
}
function formState(){
  const r=readRoster();
  return {ids:r.ids.sort((a,b)=>a-b),scene:scene.value,count:+count.value,
    pins:[...pins].sort(([a],[b])=>a-b),unresolved:r.issues.length};
}
const signature=()=>JSON.stringify(formState());
function problem(q){
  if(q.unresolved)return "동명이인 또는 찾을 수 없는 이름을 확인하세요.";
  if(!q.ids.length)return "보유 장수를 한 명 이상 입력하세요.";
  const homes=new Map();
  for(const [id,k] of q.pins){
    if(!q.ids.includes(id))return who(id)+"의 소속 고정을 해제하거나 명단에 추가하세요.";
    if(k<1||k>10||q.count&&k>q.count)return k+"집단에 고정한 "+who(id)+"의 소속을 바꾸거나 집단 수를 늘려 주세요.";
    homes.set(k,(homes.get(k)||0)+1);
    if(homes.get(k)>10)return k+"집단의 소속 고정은 최대 10명입니다.";
  }
  return "";
}
let textMode=true,cleared=null,matchLimit=30;
const koSort=new Intl.Collator("ko",{numeric:true});
const rosterOrder=Object.keys(labels).map(Number).sort((a,b)=>
  officers[b].stats.leadership-officers[a].stats.leadership||koSort.compare(who(a),who(b)));
function scenarioTraits(i){
  const o=officers[i];
  return scene.value==="01"&&o.preEventTraits?o.preEventTraits:o.traits;
}
function searchOfficers(raw){
  const words=raw.normalize("NFC").trim().replace(/（/g,"(").replace(/）/g,")").split(/\s+/).filter(Boolean);
  if(!words.length)return rosterOrder;
  const matches=rosterOrder.filter(i=>{
    const officer=officers[i];
    return words.every(q=>/^#?\d+$/.test(q)?Number(q.replace(/^#/,""))===i:
      who(i).includes(q)||officer.jpName?.includes(q)||scenarioTraits(i).some(t=>t.name.includes(q))||officer.formations.some(f=>f.ko?.includes(q)));
  });
  const rank=i=>who(i)===words[0]?0:who(i).startsWith(words[0])?1:2;
  return matches.sort((a,b)=>rank(a)-rank(b));
}
function showEditor(open,focus=true){
  $("editor").hidden=!open;$("edit").setAttribute("aria-expanded",String(open));
  if(open){
    const r=readRoster();
    textMode=!r.ids.length||!!r.issues.length;
    refreshRoster();
    if(focus)(textMode?roster:lookup).focus({preventScroll:true});
  }
}
function resultButton(i,k,owned){
  const op=k>=0?"선택":owned?"보유":"추가";
  return '<button type="button" class="resultBtn" data-choice="'+i+'" data-pos="'+k+'" aria-label="'+who(i)+' '+op+'" '+(owned&&k<0?'disabled':'')+'><strong>'+who(i)+'</strong><span>#'+i+'</span><span>'+stats(i)+'</span><b>'+op+'</b></button>';
}
function findMatches(){
  const ids=new Set(readRoster().ids),choices=searchOfficers(lookup.value);
  $("matchCount").textContent=fmt(choices.length)+"명";
  $("matches").innerHTML=(choices.slice(0,matchLimit).map(i=>resultButton(i,-1,ids.has(i))).join("")||'<p class="noMatches">검색 결과 없음</p>')+
    (choices.length>matchLimit?'<button class="moreOfficers" id="moreOfficers" type="button">더 보기</button>':"");
}
function clearUndo(){cleared=null;$("undoClear").hidden=true;}
function refreshRoster(){
  const {ids,issues,repeats}=readRoster();
  if(!ids.length)textMode=true;
  $("owned").textContent=ids.length+"명";
  $("edit").disabled=!ids.length&&!report&&!$("editor").hidden;
  $("asText").hidden=!ids.length;
  $("asText").textContent=textMode?"목록 보기":"텍스트 편집";
  $("textList").hidden=!textMode;
  $("nameGrid").hidden=textMode;
  $("copyList").disabled=!ids.length||!!issues.length;
  $("clearList").disabled=!roster.value.trim();
  $("run").disabled=!ids.length||!!issues.length||!!pending;
  $("rosterNote").textContent=ids.length+"명 등록"+(repeats?" · 중복 "+repeats+"건 제외":"")+(issues.length?" · 확인 "+issues.length+"건":"");
  $("rosterNote").classList.toggle("checkNames",!!issues.length);
  $("nameGrid").innerHTML=textMode?"":ids.map(i=>'<button type="button" data-remove="'+i+'" aria-label="'+who(i)+' 명단에서 제외">'+who(i)+(pins.has(i)?'<small>'+pins.get(i)+'집단</small>':'')+'<span aria-hidden="true">×</span></button>').join("");
  $("issues").innerHTML=issues.map(x=>'<div class="fixName"><div><b>'+esc(x.token)+'</b>　'+(x.options?"동명이인":"이름 확인")+
    ' <button type="button" class="textbtn" data-skip="'+x.k+'">제외</button></div>'+(x.options||[]).map(i=>resultButton(i,x.k,ids.includes(i))).join("")+'</div>').join("");
  findMatches();
}
function editRoster(){
  clearUndo();$("listMessage").textContent="";
  const remain=new Set(readRoster().ids);
  for(const id of pins.keys())if(!remain.has(id))pins.delete(id);
  refreshRoster();conditionsChanged();
}
function canonicalNames(){return readRoster().ids.map(who).join(" ");}
function showNames(asText){
  textMode=asText;
  if(!asText&&!readRoster().issues.length){
    const r=readRoster();
    roster.value=canonicalNames();
    save();
    if(r.repeats)$("listMessage").textContent="중복 "+r.repeats+"건 제외";
  }
  refreshRoster();
}
function addSelection(i,k){
  const list=tokens(roster.value);
  if(k<0){if(readRoster().ids.includes(i))return;list.push(who(i));}
  else list[k]=who(i);
  roster.value=list.join(" ");textMode=false;editRoster();
}
$("editor").addEventListener("click",async e=>{
  const btn=e.target.closest("button");if(!btn)return;
  const d=btn.dataset;
  if(btn.id==="asText"){
    showNames(!textMode);
    if(textMode)roster.focus();return;
  }
  if(btn.id==="moreOfficers"){
    const first=matchLimit;matchLimit+=30;findMatches();
    $("matches").querySelectorAll("button")[first]?.focus({preventScroll:true});return;
  }
  if(btn.id==="copyList"){
    const value=canonicalNames();
    try{await navigator.clipboard.writeText(value);$("listMessage").textContent="명단 복사 완료";}
    catch{showNames(true);roster.select();$("listMessage").textContent="선택한 명단을 복사하세요.";}
    return;
  }
  if(btn.id==="undoClear"){
    if(!cleared||cleared.scene!==activeScene)return;
    roster.value=cleared.text;pins=new Map(cleared.pins);textMode=cleared.textMode;
    editRoster();return;
  }
  if(btn.id==="clearList"){
    const prev={text:roster.value,pins:[...pins],scene:activeScene,textMode};
    roster.value="";textMode=true;editRoster();cleared=prev;$("undoClear").hidden=false;
    roster.focus();return;
  }
  if(d.choice){
    const fromSearch=Number(d.pos)<0;
    const exact=who(+d.choice)===lookup.value.trim()||/^#?\d+$/.test(lookup.value.trim());
    if(fromSearch&&exact){lookup.value="";matchLimit=30;}
    addSelection(+d.choice,+d.pos);
    if(fromSearch){lookup.focus({preventScroll:true});lookup.select();}
    return;
  }
  let list=tokens(roster.value);
  if(d.skip!=null)list.splice(+d.skip,1);
  else if(d.remove)list=list.filter(x=>!readRoster(x).ids.includes(+d.remove));
  else return;
  roster.value=list.join(" ");editRoster();
});
function updateInput(e){
  if(e.isComposing)return;
  if(e.target===lookup){matchLimit=30;$("matches").scrollTop=0;findMatches();}
  else editRoster();
}
for(const field of [lookup,roster]){
  field.addEventListener("input",updateInput);
  field.addEventListener("compositionend",updateInput);
}
function addMany(e){
  const raw=e.clipboardData?.getData("text/plain")||"";
  if(tokens(raw).length<2)return;
  if(e.target===lookup){
    const parsed=readRoster(raw);
    if(!parsed.ids.length&&!parsed.issues.some(x=>x.options))return;
  }
  e.preventDefault();
  if(e.target===roster){
    const a=roster.selectionStart,b=roster.selectionEnd;
    roster.value=[roster.value.slice(0,a),raw,roster.value.slice(b)].map(s=>s.trim()).filter(Boolean).join(" ");
  }else{
    roster.value=[roster.value,raw].join(" ");lookup.value="";
  }
  const parsed=readRoster();
  textMode=!!parsed.issues.length;editRoster();
  if(!textMode)showNames(false);
}
roster.addEventListener("paste",addMany);
lookup.addEventListener("paste",addMany);
roster.addEventListener("keydown",e=>{
  if(!e.isComposing&&(e.ctrlKey||e.metaKey)&&e.key==="Enter"){
    e.preventDefault();if(!$("run").disabled)solve();
  }
});
lookup.addEventListener("keydown",e=>{
  if(e.key!=="Enter"||e.isComposing||e.keyCode===229)return;
  e.preventDefault();
  const q=lookup.value.trim();if(!q)return;
  const all=searchOfficers(q);
  const choice=all.find(i=>who(i)===q)??(all.length===1?all[0]:null);
  if(choice==null){$("listMessage").textContent="목록에서 장수를 선택하세요.";return;}
  if(readRoster().ids.includes(choice)){$("listMessage").textContent=who(choice)+" · 이미 등록";return;}
  lookup.value="";matchLimit=30;addSelection(choice,-1);lookup.focus();
});
$("edit").onclick=()=>showEditor($("editor").hidden);

function dialog(title,content){
  $("dialogTitle").textContent=title;$("dialogContent").innerHTML=content;
  $("info").showModal();
}
$("helpBtn").onclick=()=>dialog("편성 기준",$("help").innerHTML);
function pinClass(id,k){return pins.has(id)?(pins.get(id)===k?" pinned":" moving"):"";}
function pinMark(id,k){
  if(!pins.has(id))return "";
  const to=pins.get(id);
  return '<small class="holdmark">'+(to===k?'고정':to+'집단 예정')+'</small>';
}
function officerInfo(id,k){
  const o=officers[id],traits=scene.value==="01"&&o.preEventTraits?o.preEventTraits:o.traits;
  const forms=o.formations.map(x=>x.ko).filter(Boolean);
  const home=pins.get(id)??k;
  const options=Array.from({length:10},(_,j)=>'<option value="'+(j+1)+'" '+(j+1===home?'selected':'')+'>'+(j+1)+'집단</option>').join("");
  return '<div class="bio"><p>'+stats(id)+'　'+traits.map(t=>t.name).join(' · ')+'</p><p>진형　'+(forms.join(' · ')||'없음')+'</p></div>'+
   '<div class="actions"><label>소속 <select aria-label="'+who(id)+' 소속 집단" data-selecthome="'+id+'">'+options+'</select></label>'+
   '<button class="plain" data-fix="'+id+'">소속 고정</button><button class="textbtn" data-catalog-open="'+id+'">장수 정보</button>'+
   (pins.has(id)?'<button class="textbtn" data-unpin="'+id+'">고정 해제</button>':'')+(k&&displayed?.teams.some(t=>t.ids.includes(id))&&report&&signature()!==searchKey?'<button class="primary" data-act="rerun">재검색</button>':'')+'</div>';
}
