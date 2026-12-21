"use strict";
function matrix(t,who){
 const n=t.edges.filter(e=>e[2]).length;
 const old=t.edges.length-n;
 const label=t.kin?'혈족 5인 연결':t.edges.length+' / '+(t.ids.length*(t.ids.length-1)/2)+'쌍 연결';
 const heads=t.ids.map(i=>'<th scope="col">'+who(i)+'</th>').join('');
 const lines=t.ids.map((i,k)=>{
   const row=t.ids.map((j,l)=>{
     if(k===l)return '<td class="same" aria-label="본인">—</td>';
     const item=t.buffs[k].from.find(([src])=>src===j);
     if(!item)return '<td class="none" aria-label="효과 없음">·</td>';
     const [,type,rel]=item;
     return '<td class="rc'+type+'" aria-label="'+who(j)+'에게서 '+rel+' +10%">'+['기존','신규','보좌'][type]+'</td>';
   }).join('');
   return '<tr><th scope="row">'+who(i)+'</th>'+row+'</tr>';
 }).join('');
 return '<details class="relations"><summary><span class="coverage">'+label+'</span><span class="paircount">기존 '+old+'쌍'+(n?' <b>신규 '+n+'쌍</b>':'')+'</span><span class="open-text">관계표</span></summary>'+
   '<div class="tablebody"><p>행은 수신 · 열은 제공 · 칸당 +10%</p>'+
   '<table><caption>'+t.label+'집단 · 주력 관계표</caption><thead><tr><th scope="col">받는 쪽</th>'+heads+'</tr></thead><tbody>'+lines+'</tbody></table>'+
   '</div></details>';
}
function trunk(t){
 if(!t.kin)return '';
 return '<div class="kinrail" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>';
}
function namesRow(t,who){
 const seats=t.buffs.map((v,k)=>{
   const marks=v.from.slice().sort((a,b)=>a[1]-b[1]).map(([,a])=>'<i class="type'+a+'"></i>').join('');
   const rest=v.from.filter(x=>x[1]===1).length;
   const aria=who(v.id)+', 관계 효과 +'+v.r+'%, 신규 '+rest+'명'+(pins.has(v.id)?', '+pins.get(v.id)+'집단 고정':'')+', 상세 보기';
   return '<button type="button" class="seat'+pinClass(v.id,t.label)+'" draggable="true" data-person="'+v.id+'" data-slot="'+k+'" aria-pressed="false" aria-controls="inspect-'+t.label+'" aria-label="'+aria+'"><strong>'+who(v.id)+'</strong>'+pinMark(v.id,t.label)+
   '<span class="points">+'+v.r+'%</span><span class="markers" aria-hidden="true">'+marks+'</span></button>';
 }).join('');
 return '<div class="seats" role="group" aria-label="'+t.label+'집단 주력 선택">'+seats+'</div><div class="fan">'+trunk(t)+'</div>';
}
function spokes(t,k){
 const origin=50+100*k;
 const edges=t.edges.filter(([a,b])=>a===k||b===k);
 if(!edges.length)return '';
 const paths=edges.map(([a,b,n])=>{
   const target=50+100*(a===k?b:a),length=Math.abs(target-origin)/100,depth=14+length*15;
   const color=n?'#ac4325':'#366189';
   return '<path d="M'+origin+' 4 Q'+((origin+target)/2)+' '+depth+' '+target+' 4" fill="none" stroke="'+color+'" stroke-width="2" vector-effect="non-scaling-stroke" '+(n?'stroke-dasharray="5 4"':'')+'/>'+
    '<circle cx="'+target+'" cy="4" r="3.5" fill="'+color+'"/>';
 }).join('');
 return '<svg class="arcs" viewBox="0 0 500 46" preserveAspectRatio="none" aria-hidden="true">'+paths+'<circle cx="'+origin+'" cy="4" r="4" fill="#152e49"/></svg>';
}
function inspect(t,k,who){
 const v=t.buffs[k],person=who(v.id);
 const line=(tag,desc,digit,color='')=>'<div class="source '+color+'"><span>'+tag+'</span><div>'+desc+'</div><b>'+digit+'</b></div>';
 const incoming=v.from.slice().sort((a,b)=>a[1]-b[1]).map(([src,type,rel,added])=>{
   const origin=who(src)+(src===t.escort?' (동행)':'');
   return line(['기존','신규','보좌'][type],'<strong>'+origin+'</strong> · '+rel+(type===1&&!added?' · 기존 보좌와 중복':''),'+10%','ink'+type);
 }).join('');
 const effects=v.auras.map(([src,tag,a,d])=>line(src===v.id?'본인':src===t.escort?'동행':'주력',
   '<strong>'+who(src)+'</strong> · '+tag,a===d?'공방 +'+a+'%':a?'공격 +'+a+'%':'방어 +'+d+'%','ink2')).join('');
 const escort=v.guard.length?'<div class="tiny">호위 제공　'+v.guard.map(who).join(' · ')+'</div>':'';
 const capped=[2,3].some(i=>v.auras.reduce((sum,x)=>sum+x[i],0)>50);
 const give=new Map();
 for(const ally of t.buffs){
  if(ally.id===v.id)continue;
  const types=ally.auras.filter(x=>x[0]===v.id).map(x=>x[1]);
  if(ally.music.includes(v.id))types.push('악주');
  if(ally.guard.includes(v.id))types.push('호위');
  if(ally.from.some(([id,type])=>id===v.id&&type===2))types.push('보좌');
  for(const tag of types){if(!give.has(tag))give.set(tag,[]);give.get(tag).push(who(ally.id));}
 }
 const sent=[...give].map(([tag,list])=>'<div class="outgoing"><b>'+tag+' →</b>　'+list.join(' · ')+'</div>').join('');
 return '<div class="inspector"><div class="detailtop"><h4>'+person+' <span>추정 공격 '+v.A+' / 방어 '+v.D+'</span></h4><button type="button" class="close-detail" aria-label="'+person+' 상세 닫기">닫기</button></div>'+
  '<div class="sourcegrid"><section><h5>관계 <b>+'+v.r+'%</b></h5>'+(incoming||'<p>—</p>')+'</section>'+
  '<section><h5>개성 <b>공 +'+v.a+'% / 방 +'+v.d+'%</b></h5>'+(effects||'<p>—</p>')+escort+(v.music.length?'<div class="tiny">악주 제공　'+v.music.map(who).join(' · ')+'</div>':'')+(capped?'<p>공·방 각 50% 상한</p>':'')+'</section></div>'+sent+officerInfo(v.id,t.label)+'</div>';
}
function chooseMember(el,k){
 const t=displayed.teams.find(g=>g.label===Number(el.dataset.team));
 const list=el.querySelectorAll('.seat');
 const active=k>=0&&list[k].getAttribute('aria-pressed')!=='true';
 const person=t.buffs[k];
 el.classList.toggle('looking',active);
 list.forEach((node,i)=>{
   const direct=active&&person.from.find(x=>x[0]===t.ids[i]);
   node.setAttribute('aria-pressed',String(active&&i===k));
   node.classList.toggle('existing',!!direct&&direct[1]===0);
   node.classList.toggle('added',!!direct&&direct[1]===1);
   node.classList.toggle('aid',!!direct&&direct[1]===2);
 });
 el.querySelector('.fan').innerHTML=active?spokes(t,k):trunk(t);
 el.querySelector('.target').innerHTML=active?inspect(t,k,who):'';
}


work.addEventListener('click',event=>{
 const row=event.target.closest('[data-team]');if(!row)return;
 const member=event.target.closest('button[data-slot]');
 if(member)chooseMember(row,+member.dataset.slot);
 if(event.target.closest('.close-detail')){
  const btn=row.querySelector('[aria-pressed="true"]');chooseMember(row,-1);btn?.focus();
 }
});
work.addEventListener('keydown',event=>{
 const row=event.target.closest('[data-team]');if(!row)return;
 const btn=row.querySelector('[aria-pressed="true"]');
 if(event.key==='Escape'&&btn){chooseMember(row,-1);btn.focus();return;}
 if(!event.target.matches('button[data-slot]')||!['ArrowRight','ArrowLeft'].includes(event.key))return;
 const buttons=row.querySelectorAll('.seat'),next=(+event.target.dataset.slot+(event.key==='ArrowRight'?1:buttons.length-1))%buttons.length;
 event.preventDefault();buttons[next].focus();
 if(buttons[next]!==btn)chooseMember(row,next);
});


