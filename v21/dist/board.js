"use strict";
const pair=m=>fmt(m.minAttack)+" / "+fmt(m.minDefense),gap=m=>fmt(m.attackGap)+" / "+fmt(m.defenseGap);
const kind=b=>b.kind==="oath"?"의형제":"결혼";
const bondNames=b=>names(b.kind==="marriage"?[...b.ids].sort((a,b)=>Number(officers[b].gender==="여")-Number(officers[a].gender==="여")):b.ids);
const opt=(action,title,current,cls="")=>'<button type="button" class="'+cls+'" '+action+' aria-pressed="'+current+'">'+title+'</button>';
const chips=(ids,k)=>ids.map(id=>'<button class="minor'+pinClass(id,k)+'" draggable="true" data-person="'+id+'" data-home="'+k+'">'+who(id)+pinMark(id,k)+'</button>').join(" ");
function positions(v){
  const map=new Map();
  for(const g of v.teams)for(const [role,list] of [["주력",g.ids],["동행",g.escort==null?[]:[g.escort]],["후보",g.candidates],["소속",g.pinnedOnly]])
    for(const id of list)map.set(id,g.label+"집단 "+role);
  return map;
}
function differences(a,b){
  const before=positions(a),after=positions(b);
  const ids=[...new Set([...before.keys(),...after.keys()])].filter(i=>before.get(i)!==after.get(i));
  if(!ids.length)return "";
  return '<details class="diff"><summary>소속·역할 변경 '+ids.length+'명</summary>'+ids.map(i=>'<p><strong>'+who(i)+'</strong> '+(before.get(i)||'미배정')+' → '+(after.get(i)||'미배정')+'</p>').join("")+'</details>';
}
function team(t){
  const repeated=t.kin&&t.buffs.every(v=>v.r===40);
  const risks=[];
  const pendingIds=[...pins].filter(([id,k])=>k===t.label&&![...t.ids,...t.candidates,...t.pinnedOnly,t.escort].includes(id)).map(([id])=>id);
  const future=pendingIds.length?'<p class="arrival">이동 예정　'+names(pendingIds)+'</p>':"";
  if(t.ids.length<5)risks.push("주력 "+t.ids.length+"/5명");
  if(t.parts.length>1)risks.push("관계망 "+t.parts.length+"개");
  if(t.conflicts)risks.push("혐오 "+t.conflicts+"쌍");
  if(t.exposed.length)risks.push("일기토 노출 · "+names(t.exposed));
  if(t.front<Math.min(2,t.ids.length))risks.push("전열 부족");
  if(t.ids.length&&!t.hold)risks.push("전열 유지 불가");
  return '<section class="team'+(repeated?' clan':'')+'" tabindex="-1" id="team'+t.label+'" data-team="'+t.label+'"><h3 class="banner"><b>'+t.label+'</b>집단</h3>'+
   '<div class="lineup">'+(t.ids.length?namesRow(t,who):'<p class="quiet">주력 없음</p>')+(repeated?'<p class="common">전원 +40%</p>':'')+'</div>'+
   '<div class="readout"><div class="target" id="inspect-'+t.label+'" aria-live="polite"></div>'+
   (t.ids.length?matrix(t,who):'')+
   '<div class="roster">'+(t.escort!=null?'<b>응원 '+chips([t.escort],t.label)+'</b>':'')+
   '<span><em>후보</em> '+(chips(t.candidates,t.label)||'없음')+'</span>'+
   (t.pinnedOnly.length?'<span><em>소속만 고정</em> '+chips(t.pinnedOnly,t.label)+'</span>':'')+'</div>'+
   future+(risks.length?'<p class="risk">'+risks.join(" · ")+'</p>':'')+'</div></section>';
}
function strengthDetails(v,r,wasOpen){
  const m=v.metrics,zero=report.plans[report.limits[mode.value][0]].final.metrics;
  const delta=viewKey==="final"?' · 0회 대비 최저 공 '+signed(m.minAttack-zero.minAttack)+' / 방 '+signed(m.minDefense-zero.minDefense):'';
  const val=(x,low)=>'<td>'+(x===low?'<strong class="low">'+fmt(x)+'</strong>':fmt(x))+'</td>';
  const rows=v.teams.map(t=>'<tr><th scope="row">'+t.label+'집단</th>'+val(t.attack,m.minAttack)+val(t.defense,m.minDefense)+
    '<td>'+(t.escort==null?'—':who(t.escort)+'　'+signed(t.attack-t.mainAttack)+' / '+signed(t.defense-t.mainDefense))+'</td></tr>').join("");
  const lowButton=(axis,x)=>'<button data-low="'+axis+'" aria-label="최저 '+(axis==="attack"?'공격':'방어')+' '+fmt(x)+' 집단 보기">'+fmt(x)+'</button>';
  const steps=r.steps.length?'<details class="stepPower"><summary>중개 단계별 최저 공 / 방</summary><ol>'+
    r.steps.map(s=>'<li><span>'+bondNames(s.bond)+'</span><b>'+pair(s.live)+'</b></li>').join("")+'</ol></details>':'';
  return '<details class="power" id="power"'+(wasOpen?' open':'')+'><summary>공방 비교</summary>'+
    '<div class="powerBody"><div class="powerTitle"><b>최저 공 / 방　'+lowButton("attack",m.minAttack)+' / '+lowButton("defense",m.minDefense)+'</b><span>격차　'+gap(m)+delta+'</span></div>'+
    '<div class="scroll"><table><caption class="sr-title">선택한 편성의 집단별 추정치</caption><thead><tr><th>집단</th><th>공격</th><th>방어</th><th>동행 효과 (공 / 방)</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    '<p>병력 3,000명 기준 추정치 · 동행 제외 최저 공 / 방　'+pair(v.main)+'</p>'+steps+'</div></details>';
}
function summary(v,r){
  const opened=!!$("power")?.open;
  const primary=v.teams.reduce((sum,t)=>sum+t.ids.length,0);
  const escort=v.teams.filter(t=>t.escort!=null).length;
  const oath=r.steps.filter(x=>x.bond.kind==="oath").length;
  const pendingCount=v.unassigned.length;
  const info=(name,value)=>'<span>'+name+' <b>'+value+'</b></span>';
  const target=viewKey==="final";
  $("headline").innerHTML='<div class="totals"><strong>'+v.teams.length+'집단</strong>'+
    info("활용",v.used+' / '+report.size+'명')+info("주력",primary+'명')+
    info("관계",v.metrics.links+'쌍')+info("응원",escort+'명')+
    (pendingCount?'<span class="notPlaced">미배정 <b>'+pendingCount+'명</b></span>':'')+
    (target&&r.steps.length?'<span class="mediated">의형제 <b>'+oath+'회</b> · 결혼 <b>'+(r.steps.length-oath)+'회</b></span>':'')+
    '</div>'+strengthDetails(v,r,opened);
}

function comparisons(r){
  const indices=report.limits[mode.value],byId=new Map();
  indices.forEach((idx,k)=>{if(!byId.has(idx))byId.set(idx,[]);byId.get(idx).push(k);});
  const row=(name,s,key,active=false)=>'<tr class="'+(active?'picked':'')+'"><th>'+name+'</th><td>'+s.used+'명</td><td>'+pair(s.metrics)+'</td><td>'+gap(s.metrics)+'</td><td>'+key+'</td></tr>';
  const table=rows=>'<div class="scroll"><table><thead><tr><th>조건</th><th>활용</th><th>최저 공 / 방</th><th>공 / 방 격차</th><th>판정</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
  const auto=report.automatic;
  $("compare").innerHTML='<details class="compare"><summary>중개 비교'+(auto?' · 자동 분할 근거':'')+'</summary>'+
    table(row("최초",report.first,"재배치 전")+[...byId].map(([i,ks])=>{
      const plan=report.plans[i],label=(ks.length===1?ks[0]:ks[0]+"~"+ks.at(-1))+"회";
      return row('<button class="textbtn" data-budget="'+ks[0]+'" '+(executing?'disabled':'')+'>'+label+'</button>',plan.final,(report.auto[mode.value]===i?'권장 · ':'')+plan.steps.length+'회 사용',i===r.index);
    }).join(""))+
    '<p>기본 상대 기준 · 동일 결과 통합</p>'+
    (auto?'<h3>자동 분할 · '+auto.count+'집단</h3>'+table(auto.options.map(o=>row(o.count+"집단",{metrics:o,used:o.used},o.reason||"기준 충족",auto.count===o.count)).join(""))+
    '<p>중개·동행 전 주력 기준 · 최저 공·방 각 95% 이상 유지, 격차·활용 인원 고려</p>':'')+'</details>';
}
function marriage(step,i,r){
  const m=step.marriage;if(!m)return "";
  const actual=step.bond.ids.find(id=>id!==m.woman);
  return '<details class="partners" data-step="'+i+'"><summary>결혼 대안 '+m.alternatives.length+'명</summary><p>주력 '+m.samples+'개 편성 · 해당 결혼만 변경</p>'+
    [m.primary,...m.alternatives].map((o,j)=>'<div class="match"><div><strong>'+(j?'대체 ':'우선 ')+who(o.id)+'</strong><span>공 '+signed(o.attack)+' / 방 '+signed(o.defense)+'</span></div>'+
    '<p>주력 '+o.main+'회 · 같은 집단 주력 '+o.home+'회'+(o.core?' · 중심 장수':'')+(o.noRelief?' · 교대 곤란':'')+(o.pinned?' · 고정':'')+'</p>'+
    '<p>최종 최저 '+pair(o)+' · 격차 '+gap(o)+'</p>'+
    (o.id===actual?'<b class="chosen">선택 중</b>':i>=progress?'<button class="plain" data-partner="'+o.id+'" data-step="'+i+'">상대 변경</button>':'')+'</div>').join("")+
    (m.excluded.length?'<p>기존 관계로 제외　'+names(m.excluded)+'</p>':'')+
    '</details>';
}
function orders(r){
  const n=r.steps.length,remaining=n-progress,waiting=r.switchAt-progress;
  const hint=!n?mode.value==="marriage"&&!report.viable?"결혼 가능 조합 없음":cap.value==="0"?"재배치만 적용":"추가 중개 불필요":
    remaining<=0?"중개 완료":waiting>0?r.switchAt+"회 완료 후 최종 편성으로 전환":progress===0?"최종 편성으로 전환 후 중개":"현재 편성 유지";
  let action="";
  if(n&&!executing)action='<button class="primary wide" data-act="select">이 편성 선택</button>';
  if(executing)action='<div class="actions">'+(progress?'<button class="textbtn" data-act="undo">직전 완료 취소</button>':'')+
    '<button class="textbtn" data-act="leave">'+(progress?'기록 유지 후 재검색':'선택 취소')+'</button></div>';
  const steps=r.steps.map((s,i)=>{
    const done=i<progress,now=i===progress;
    return '<li class="'+(done?'checked':now?'next':'')+'"><span class="mark">'+(done?'✓':i+1)+'</span><div class="who"><div class="label">'+s.label+'집단 · '+kind(s.bond)+(r.switchAt===i+1?' · 완료 후 전환':'')+(done?' · 완료':now?' · 다음':'')+'</div>'+
      '<b>'+bondNames(s.bond)+'</b>'+marriage(s,i,r)+
      (executing&&now?'<button class="primary wide" data-act="complete">완료 기록</button>':'')+'</div></li>';
  }).join("");
  return '<aside class="orders"><div class="subhead"><h2>'+(viewKey==="zero"||viewKey==="first"?"목표안 중개 순서":"중개 순서")+'</h2><b>'+(executing?progress+' / ':'')+n+'회</b></div>'+
    '<div class="instruction">'+hint+action+'</div>'+
    (executing&&progress===r.switchAt&&progress>0?'<div class="transition"><b>최종 편성으로 전환</b>'+differences(report.first,r.final)+'</div>':'')+
    '<ol class="steps">'+steps+'</ol>'+(n>1?'<button class="textbtn allsteps" data-act="expand" aria-expanded="false">중개 '+n+'건 모두 보기</button>':'')+
    '</aside>';
}
function board(v,r){
  const un=v.unassigned;
  const title={first:"최초 편성",zero:"중개 0회안",now:"현재 출진",final:"최종 편성"}[viewKey];
  const other=viewKey==="first"?null:viewKey==="zero"?report.first:r.stages[progress];
  const missing=un.length?'<details class="unassigned" open><summary>미배정 '+un.length+'명</summary>'+un.map((id,i)=>'<div>'+chips([id],0)+'<span>'+v.missing[i]+'</span></div>').join("")+'</details>':"";
  return '<div class="board"><div class="subhead"><h2>'+title+'</h2>'+(other&&viewKey!=="now"?differences(other,v):'')+'<div class="key"><span>기존</span>'+(viewKey==="final"?'<span class="new">중개</span>':'')+'<span class="help">보좌</span></div></div>'+
   v.teams.map(t=>team(t)).join("")+missing+
   '</div>';

}
