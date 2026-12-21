"use strict";
let pins=new Map(),done=[],report=null,displayed=null,engine=null,pending=null,seq=0,searchKey="";
let viewKey="final",executing=false,progress=0,override=null,drag=null,activeScene="01";
let storageOK=true;
const storageName=s=>"san14:dispatch:v21.1:"+s;
const goodBond=b=>b&&["oath","marriage"].includes(b.kind)&&Array.isArray(b.ids)&&b.ids.length===(b.kind==="oath"?3:2)&&b.ids.every(i=>Number.isInteger(i)&&has(officers,i));
function save(){
  const chosen=report&&routeNow();
  const resume=chosen&&(executing||override)&&signature()===searchKey?{index:chosen.index,choices:chosen.choices,progress,executing,
    issued:chosen.steps.map(s=>s.bond),view:viewKey}:null;
  const draft={text:roster.value,count:count.value,pins:[...pins],mode:mode.value,cap:cap.value,done,resume};
  try{
    localStorage.setItem(storageName(activeScene),JSON.stringify(draft));
    localStorage.setItem(storageName("scene"),activeScene);
  }catch{storageOK=false;}
  $("storage").textContent=storageOK?"자동 저장":"탭에서만 저장";
  memory.set(activeScene,draft);
}
const memory=new Map();
function read(s){
  if(memory.has(s))return memory.get(s);
  try{return JSON.parse(localStorage.getItem(storageName(s)));}catch{return null;}
}
function optionIndex(){
  const list=report.limits[mode.value];
  return cap.value==="auto"?report.auto[mode.value]:list[+cap.value];
}
function routeNow(){const index=optionIndex();return override?.index===index?override:report.plans[index];}
function setCap(value){
  const list=report?.limits[mode.value]||[0];
  cap.replaceChildren(new Option("자동","auto"),...list.map((_,i)=>new Option(i+"회",String(i))));
  cap.value=value==="auto"||!/^\d+$/.test(value)?"auto":String(Math.min(+value,list.length-1));
}
function warn(text){
  $("warning").textContent=text;$("warning").hidden=!text;
  if(text&&$("warning").getBoundingClientRect().bottom<0)$("warning").scrollIntoView({block:"center"});
}
function activity(text=""){
  $("progress").hidden=!text;$("status").textContent=text;
  $("run").textContent=report?"재검색":"자동 편성";
  mode.disabled=!!text||executing;
  cap.disabled=mode.disabled||!report;
  $("work").setAttribute("aria-busy",String(!!text));
}
function controls(){
  window.dispatchEvent(new Event("formationchange"));
  const dirty=report&&searchKey!==signature(),root=$("changes");
  const items=[...pins].map(([id,k])=>'<button class="tag" data-unpin="'+id+'" aria-label="'+who(id)+' 고정 해제">'+who(id)+' · '+k+'집단 ×</button>');
  root.hidden=!dirty&&!items.length;
  root.innerHTML=(dirty?'<b>변경 전 결과</b> ':'')+(items.length?'소속 고정　'+items.join(" ")+' <button class="textbtn" data-act="unpinAll">전체 해제</button>':'')+
    (dirty?'<button class="primary" data-act="rerun">재검색</button>':'');
  $("results").classList.toggle("stale",!!dirty);
  const current=readRoster();
  $("run").disabled=!!pending||!current.ids.length||!!current.issues.length;
  $("edit").disabled=!current.ids.length&&!report&&!$("editor").hidden;
  $("limitLabel").hidden=!report;
  $("setup").classList.toggle("hasPlan",!!report);
  const rec=$("records");rec.hidden=!done.length;
  rec.innerHTML=done.length?'<details><summary>완료 기록 '+done.length+'건 · 재검색에 반영</summary>'+done.map((b,i)=>'<p>'+kind(b)+'　'+bondNames(b)+
    (!executing?'<button class="textbtn" data-forget="'+i+'">기록 취소</button>':'')+'</p>').join("")+'</details>':"";
}
function conditionsChanged(){
  cancel();warn("");controls();save();
}
function render(){
  if(!report){$("results").hidden=true;controls();return;}
  $("results").hidden=false;
  const r=routeNow();
  displayed=({first:report.first,zero:report.plans[report.limits[mode.value][0]].final,now:r.stages[progress],final:r.final})[viewKey];
  const views=executing?[["now","현재 출진"],["final","최종 목표"]]:
    [["first","최초 편성"],["zero","0회안"],["now","현재 출진"],["final",r.steps.length?"최종 목표":"선택안"]];
  summary(displayed,r);comparisons(r);
  const picker='<div class="views" role="group" aria-label="편성 비교">'+views.map(([k,t])=>opt('data-view="'+k+'"',t,k===viewKey)).join("")+'</div>';
  $("compare").insertAdjacentHTML("afterbegin",picker);
  work.innerHTML=board(displayed,r)+orders(r);
  controls();
}
function stopPending(){
  if(!pending)return;
  if(pending.task==="search")pending.w.terminate();
  else pending.w.removeEventListener("message",pending.handler);
  pending=null;seq++;
}
function cancel(){
  if(!pending)return;
  stopPending();activity();render();
}
function error(msg){
  stopPending();activity();render();if(!report)showEditor(true,false);warn(msg+" 입력을 확인하고 다시 검색하세요.");
}
function request(payload,handler,worker){
  const serial=++seq;
  const w=worker||new Worker("worker.js");
  const receive=({data})=>{
    if(data.serial!==serial||seq!==serial||!pending)return;
    if(data.task==="error"){error(data.message);return;}
    try{handler(data,w);}catch(err){error(err.message);}
  };
  pending={task:payload.task,handler:receive,w};$("run").disabled=true;
  w.addEventListener("message",receive);
  w.onerror=event=>{if(seq===serial&&pending)error(event.message||"계산 파일을 불러오지 못했습니다.");};
  w.postMessage({...payload,serial});
}
function finish(){
  pending.w.removeEventListener("message",pending.handler);pending=null;
  activity();render();save();
}
function solve(resume=null,budget=cap.value){
  cancel();warn("");
  const q=formState(),issue=problem(q);
  if(issue){
    if(q.unresolved||!q.ids.length)showEditor(true);
    warn(issue);controls();return;
  }
  clearUndo();
  const key=signature();
  const n=resume?.progress||0;
  if(resume&&(!Array.isArray(resume.issued)||n>done.length||n<0||n>resume.issued.length||
    JSON.stringify(done.slice(done.length-n))!==JSON.stringify(resume.issued.slice(0,n))))resume=null;
  const prior=resume&&n?done.slice(0,-n):done.slice();
  showEditor(false);activity("주력·후보 편성 중");
  try{
    request({task:"search",...q,done:prior,resume},(data,w)=>{
      if(key!==signature()){cancel();return;}
      if(data.task==="initial"){
        activity("중개 탐색 중");
        if(!report){
          displayed=data.first;
          $("results").hidden=false;$("headline").innerHTML='<div class="figtitle">최초 편성 · '+displayed.teams.length+'집단 · '+displayed.used+'명 활용</div>';
          $("compare").innerHTML="";
          const prev=viewKey;viewKey="first";work.innerHTML=board(displayed,{});viewKey=prev;
        }
        return;
      }
      if(data.task==="progress"){activity("중개 순서·결혼 대안 비교 중");return;}
      if(data.task!=="result")return;
      const value=data.result;
      if(resume){
        const plan=value.changed||value.plans[resume.index];
        if(value.invalidResume||!plan||JSON.stringify(plan.steps.map(s=>s.bond))!==JSON.stringify(resume.issued)){
          cancel();solve(null,budget);return;
        }
      }
      engine?.terminate();engine=w;report=value;report.size=q.ids.length;searchKey=key;
      setCap(budget);override=value.changed||null;
      executing=!!resume?.executing;progress=executing?n:0;
      viewKey=executing&&resume.view!=="final"?"now":"final";
      finish();
    });
  }catch(err){error(err.message);}
}
function changePartner(i,id){
  if(!report||pending||!clean()||i<progress)return;
  const r=routeNow(),choices={...r.choices};
  if(r.steps[i].marriage.primary.id===id)delete choices[i];else choices[i]=id;
  activity("상대 변경·중개 순서 검증 중");
  request({task:"partner",index:r.index,choices},data=>{
    override=data.route;viewKey="final";finish();
    const panel=work.querySelector('details[data-step="'+i+'"]');
    if(panel){panel.open=true;work.querySelector(".orders").classList.add("expanded");
      const expand=work.querySelector(".allsteps");if(expand){expand.textContent="다음 중개만 보기";expand.setAttribute("aria-expanded","true");}
      panel.querySelector("summary").focus();}
  },engine);
}
function clean(){
  if(pending)return false;
  if(signature()!==searchKey){warn("조건이 바뀌었습니다. 재검색하면 새 명부에서 진행할 수 있습니다.");$("changes").scrollIntoView({block:"center"});return false;}
  warn("");return true;
}
function resetReport(){
  cancel();engine?.terminate();engine=null;report=displayed=override=null;
  showEditor(false);searchKey="";viewKey="final";executing=false;progress=0;warn("");setCap("auto");activity();
  work.innerHTML="";$("results").hidden=true;
}
function loadScene(s,reset=false,inherit=false){
  const carry=inherit?{text:roster.value,count:count.value,mode:mode.value,pins:[...pins]}:null;
  resetReport();activeScene=s;scene.value=s;
  const draft=reset?null:(read(s)||carry);
  const text=draft?.text;
  roster.value=typeof text==="string"?text:"";
  count.value=/^(10|[0-9])$/.test(draft?.count)?draft.count:"0";
  mode.value=["total","marriage","oath"].includes(draft?.mode)?draft.mode:"total";
  lookup.value="";clearUndo();matchLimit=30;$("listMessage").textContent="";
  done=Array.isArray(draft?.done)?draft.done.filter(goodBond):[];
  const q=readRoster();
  pins=new Map((Array.isArray(draft?.pins)?draft.pins:[]).filter(a=>Array.isArray(a)&&q.ids.includes(a[0])&&Number.isInteger(a[1])&&a[1]>=1&&a[1]<=10));
  refreshRoster();controls();
  if(q.ids.length&&!q.issues.length){showEditor(false);solve(draft?.resume||null,draft?.cap||"auto");}
  else {showEditor(true,false);save();}
}
function updatePin(id,k){
  if(!readRoster().ids.includes(id)){warn("현재 명단에 없는 장수입니다.");return;}
  if(k&&pins.get(id)!==k&&[...pins.values()].filter(n=>n===k).length>=10){warn(k+"집단은 이미 10명이 고정되어 있습니다.");return;}
  if(k&&+count.value&&k>+count.value){warn("집단 수를 늘리거나 현재 집단 중에서 선택하세요.");return;}
  if(k)pins.set(id,k);else pins.delete(id);
  if($("info").open)$("info").close();
  clearUndo();refreshRoster();conditionsChanged();render();
  const btn=work.querySelector('[data-person="'+id+'"]');
  if(!$("planner").hidden)btn?.focus({preventScroll:true});
  if(!$("planner").hidden&&k&&btn?.classList.contains("seat"))chooseMember(btn.closest("[data-team]"),+btn.dataset.slot);
}
function modeChanged(reset){
  if(reset)setCap("auto");
  viewKey="final";override=null;progress=0;render();save();warn("");
}
function changeStage(action){
  if(!report||!clean())return;
  const r=routeNow();
  if(action==="select"){executing=true;viewKey="now";}
  if(action==="complete"&&executing&&progress<r.steps.length){
    done.push(r.steps[progress++].bond);viewKey="now";
  }
  if(action==="undo"&&progress){progress--;done.pop();viewKey="now";}
  if(action==="leave"){
    if(progress){solve(null,"auto");return;}
    executing=false;viewKey="final";
  }
  activity();render();save();
  (work.querySelector('[data-act="complete"]')||work.querySelector('[data-act="select"]')||$("headline")).focus({preventScroll:true});
}
$("setup").onsubmit=e=>{e.preventDefault();solve();};

count.onchange=conditionsChanged;
scene.onchange=()=>loadScene(scene.value,false,true);
mode.onchange=()=>modeChanged(true);cap.onchange=()=>modeChanged(false);
$("stop").onclick=()=>{cancel();if(!report)showEditor(true,false);controls();warn("계산을 취소했습니다. 명단은 유지됩니다.");};
$("reset").onclick=()=>{
  if(confirm("현재 시나리오의 명단, 소속 고정과 완료 기록을 지우고 새로 시작할까요?"))loadScene(activeScene,true);
};
document.addEventListener("click",e=>{
  const button=e.target.closest("button");if(!button)return;
  const d=button.dataset;
  if(d.act==="unpinAll"){pins.clear();clearUndo();refreshRoster();conditionsChanged();render();return;}
  if(d.act==="rerun"){if($("info").open)$("info").close();solve();if(pending)$("progress").scrollIntoView({block:"center"});return;}
  if(d.unpin!=null){updatePin(+d.unpin,0);return;}
  if(d.fix!=null){updatePin(+d.fix,+button.closest(".actions").querySelector("select").value);return;}
  if(d.forget!=null){done.splice(+d.forget,1);resetReport();save();controls();solve();return;}
  if(d.person!=null&&d.home!=null){dialog(who(+d.person),officerInfo(+d.person,+d.home));return;}
  if(!report||pending)return;
  if(d.view){
    viewKey=d.view;render();save();
    $("compare").querySelector('[data-view="'+viewKey+'"]').focus({preventScroll:true});return;
  }
  if(d.low){
    const axis=d.low,min=displayed.metrics[axis==="attack"?"minAttack":"minDefense"];
    const list=displayed.teams.filter(t=>t[axis]===min);
    for(const el of work.querySelectorAll(".team"))el.classList.toggle("highlight",list.some(t=>t.label===+el.dataset.team));
    const el=$("team"+list[0].label);el.focus({preventScroll:true});el.scrollIntoView({block:"center"});return;
  }
  if(d.budget!=null&&!executing){cap.value=d.budget;modeChanged(false);$("headline").focus();return;}
  if(d.act==="expand"){const open=button.closest("aside").classList.toggle("expanded");button.setAttribute("aria-expanded",String(open));button.textContent=open?"다음 중개만 보기":"중개 "+routeNow().steps.length+"건 모두 보기";return;}
  if(d.partner){changePartner(+d.step,+d.partner);return;}
  if(d.act)changeStage(d.act);
});
work.addEventListener("dragstart",e=>{
  const b=e.target.closest("[data-person]");if(!b)return;
  drag=+b.dataset.person;e.dataTransfer.setData("text/plain",who(drag));e.dataTransfer.effectAllowed="move";
});
function clearDrop(){for(const row of work.querySelectorAll(".drop"))row.classList.remove("drop");}
work.addEventListener("dragover",e=>{
  const row=e.target.closest("[data-team]");if(!row||drag==null)return;
  e.preventDefault();clearDrop();row.classList.add("drop");e.dataTransfer.dropEffect="move";
});
work.addEventListener("dragleave",e=>{if(!work.contains(e.relatedTarget))clearDrop();});
work.addEventListener("dragend",()=>{drag=null;clearDrop();});
work.addEventListener("drop",e=>{
  const row=e.target.closest("[data-team]");if(!row||drag==null)return;
  e.preventDefault();clearDrop();const id=drag;drag=null;updatePin(id,+row.dataset.team);
});
try{if(localStorage.getItem(storageName("scene"))==="06")activeScene="06";}catch{storageOK=false;}
loadScene(activeScene);
