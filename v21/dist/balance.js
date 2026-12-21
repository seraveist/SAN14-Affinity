/* A final, bounded search around the initial deployment. No officer, faction or scenario overrides. */
(() => {
  "use strict";
  const api=globalThis.SAN14;
  const sum=(xs,f)=>xs.reduce((n,x)=>n+f(x),0);
  const sorted=xs=>[...xs].sort((a,b)=>a-b);
  const compare=(a,b)=>{
    for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]-b[i];
    return 0;
  };

  // Keep the two axes separate. The reference does not change when a candidate is tried.
  function stats(groups,ref){
    const m=api.fieldSummary(groups,ref);
    const totalAttack=sum(groups,g=>g.attack),totalDefense=sum(groups,g=>g.defense);
    const a=m.attackGap/ref.attack,d=m.defenseGap/ref.defense;
    const variance=sum(groups,g=>((g.attack-totalAttack/groups.length)/ref.attack)**2+
      ((g.defense-totalDefense/groups.length)/ref.defense)**2)/groups.length;
    const grade=sum(groups,g=>g.gradeSum);
    return {...m,totalAttack,totalDefense,grade,variance,exposedCount:sum(groups,g=>g.exposed.length),
      supportCount:sum(groups,g=>g.supports.length),maxGap:Math.max(a,d),sumGap:a+d};
  }
  function admissible(p,b){
    if(p.split>b.split||p.unsafe>b.unsafe||p.exposedCount>b.exposedCount||p.isolated>b.isolated||p.links<b.links||
       p.supportCount>b.supportCount||p.minAttack<b.minAttack||p.minDefense<b.minDefense||
       p.attackGap>b.attackGap||p.defenseGap>b.defenseGap||
       200*p.totalAttack<199*b.totalAttack||200*p.totalDefense<199*b.totalDefense||
       p.strength<b.strength*.995)return false;
    // A loss in overall power must lift at least one floor. Never shrink a spread by weakening alone.
    return p.minAttack>b.minAttack||p.minDefense>b.minDefense||p.strength>=b.strength;
  }
  api.balanceStats=stats;
  api.balanceAdmissible=admissible;
  api.compareRank=compare;

  function eachSubset(arr,n,visit,picked=[],start=0){
    if(picked.length===n){visit(picked);return;}
    for(let i=start;i<=arr.length-(n-picked.length);i++){
      picked.push(arr[i]);eachSubset(arr,n,visit,picked,i+1);picked.pop();
    }
  }

  api.findLines=function(engine,pool,count,pins){
    const {units,relation}=engine;
    const graph=new Map(),guarded=new Map();
    const mutual=(i,j)=>{const r=relation(i,j);return r.ab&&r.ba;};
    const compatible=(i,j)=>!pins.has(i)||!pins.has(j)||pins.get(i)===pins.get(j);
    for(const i of pool){
      const friends=pool.filter(j=>i!==j&&compatible(i,j)&&relation(i,j).natural);
      graph.set(i,friends);
      if(units.get(i).traits.has("호위")){
        const partner=friends.filter(j=>mutual(i,j)&&units.get(j).war<70&&units.get(j).lead>=70)
          .sort((a,b)=>units.get(b).power-units.get(a).power)[0];
        if(partner!=null&&!guarded.has(partner))guarded.set(partner,i);
      }
    }
    const leaders=[],used=new Set(),reserved=new Set(guarded.values());
    const covered=new Set(),fixed=new Set();
    for(let k=0;k<count;k++){
      let best,top=-1;
      for(const i of pool){
        if(used.has(i)||reserved.has(i)||fixed.has(pins.get(i)??pins.get(guarded.get(i))))continue;
        const friends=graph.get(i).filter(j=>!used.has(j));
        if(friends.length<2)continue;
        const reach=friends.reduce((s,j)=>s+(covered.has(j)?.40:1)*(mutual(i,j)?1.25:1),0);
        const score=reach*(units.get(i).power/270)**1.5;
        if(score>top){best=i;top=score;}
      }
      if(best==null)break;
      leaders.push(best);used.add(best);
      const home=pins.get(best)??pins.get(guarded.get(best));
      if(home!=null)fixed.add(home);
      for(const j of graph.get(best))covered.add(j);
    }
    return {leaders,guarded,graph,mutual};
  };

  // Construct complete natural networks around independent relationship centers.
  // The data determine the centers. A user pin always refers to a home, not a role.
  function coordinated(start,ctx){
    const {engine,pool,count,valid,rate,pins,ref}=ctx;
    if(count<2||start.some(g=>g.ids.length!==5))return null;
    const {units,relation}=engine;
    const {leaders,guarded,graph,mutual}=ctx.network;
    if(leaders.length<count)return null;
    const protectedIds=new Set(leaders.flatMap(i=>guarded.has(i)?[guarded.get(i)]:[]));
    const strong=(a,b)=>{
      const r=relation(a,b);
      return r.kin||r.oath||r.spouse||mutual(a,b);
    };
    const alternative=new Set(pool.filter(i=>graph.get(i).some(j=>strong(i,j))));
    const linkedLeader=new Set(pool.filter(i=>leaders.some(j=>i!==j&&mutual(i,j))));
    function quality(g,center){
      let score=0;
      for(const i of g.ids){
        const u=units.get(i);
        score+=u.lead+Math.max(u.war,u.intelligence);
        // Preserve scarce one-way routes. A mutual alternative is relevant only when it exists.
        if(alternative.has(i)&&!g.ids.some(j=>j!==i&&relation(i,j).natural&&strong(i,j)))score-=10;
        if(i!==center&&!relation(i,center).natural&&linkedLeader.has(i))score-=15;
      }
      for(const {a,b} of g.links){
        const r=relation(a,b);
        score+=5*(1+Number(r.ab&&r.ba)+Number(r.kin||r.oath||r.spouse));
      }
      return score;
    }
    const homeMask=(ids)=>{
      let bits=0;
      for(let i=0;i<count;i++)if(valid(ids,i))bits|=1<<i;
      return bits;
    };
    const lists=[];
    const baseFloor=Math.min(...start.flatMap(g=>[g.attack,g.defense]));
    // Keep a usable floor even when affinity is unusually dense or the preliminary score is extreme.
    const threshold=Math.min(ref.attack,baseFloor);
    for(const center of leaders){
      const first=[center];
      if(guarded.has(center))first.push(guarded.get(center));
      const options=[],visited=new Set();
      function grow(ids){
        const key=ids.join(".");
        if(visited.has(key)||visited.size>=18000)return;
        visited.add(key);
        if(ids.length===5){
          const homes=homeMask(ids);
          if(!homes)return;
          const g=rate(ids);
          if(api.fieldRisk(g))return;
          const floor=Math.min(g.attack,g.defense);
          if(floor<threshold)return;
          options.push({center,g,homes,floor,value:quality(g,center)});
          return;
        }
        const next=new Set();
        for(const i of ids)for(const j of graph.get(i)){
          if(ids.includes(j)||leaders.includes(j)||protectedIds.has(j))continue;
          if(ids.some(t=>relation(t,j).hate))continue;
          next.add(j);
        }
        for(const j of next){
          if(visited.size>=18000)break;
          grow(sorted([...ids,j]));
        }
      }
      grow(sorted(first));
      if(!options.length)return null;
      options.sort((a,b)=>b.value-a.value||b.floor-a.floor);
      lists.push(options.slice(0,1600));
    }
    lists.sort((a,b)=>a.length-b.length);
    const ceiling=lists.map((_,k)=>sum(lists.slice(k+1),r=>r[0].value));
    // Show the broadest following first. Keep a protected strategist with their guard.
    const orderWeight=i=>sum([...ctx.owned],j=>Number(j!==i&&relation(i,j).natural));
    const breadth=new Map(leaders.map(i=>[i,orderWeight(i)]));
    const byReach=(i,j)=>breadth.get(j)-breadth.get(i)||units.get(j).power-units.get(i).power;
    const sequence=leaders.slice().sort(byReach);
    const head=sequence.shift();
    sequence.sort((a,b)=>Number(guarded.has(b))-Number(guarded.has(a))||byReach(a,b));
    sequence.unshift(head);
    const used=new Set(),stack=[];
    let best=null,top=-Infinity,checks=0;
    function fit(){
      const placed=[];
      const order=stack.slice().sort((a,b)=>sequence.indexOf(a.center)-sequence.indexOf(b.center));
      function visit(i,taken){
        if(i===count)return true;
        for(let k=0;k<count;k++){
          const bit=1<<k;
          if(!(taken&bit)&&(order[i].homes&bit)){
            placed[k]=order[i];
            if(visit(i+1,taken|bit))return true;
          }
        }
        return false;
      }
      return visit(0,0)?placed:null;
    }
    function join(k,floor,value){
      if(k===count){
        const s=value+floor/2;
        if(s<=top)return;
        const placed=fit();
        if(placed){best=placed;top=s;}
        return;
      }
      for(const r of lists[k]){
        if(++checks>3500000)break;
        const bound=value+r.value+ceiling[k];
        if(bound+floor/2<=top)break;
        const next=Math.min(floor,r.floor);
        if(bound+next/2<=top||r.g.ids.some(i=>used.has(i)))continue;
        for(const i of r.g.ids)used.add(i);
        stack.push(r);join(k+1,next,value+r.value);stack.pop();
        for(const i of r.g.ids)used.delete(i);
      }
    }
    join(0,Infinity,0);
    if(!best)return null;
    ctx.lines=best.map(r=>({center:r.center,guard:guarded.get(r.center)}));
    ctx.lineSafe=(g,k)=>{
      const {center,guard}=ctx.lines[k];
      return g.ids.includes(center)&&(guard==null||g.ids.includes(guard))&&g.components.length===1&&
        quality(g,center)>=best[k].value;
    };
    return best.map(r=>r.g);
  }

  // Related pairs and trios are single moves even for 40+ officers.
  // Include every single swap, and cross-group exchanges that free a whole bundle.
  function neighbors(groups,ctx,visit){
    const {engine,pool,valid,rate,count}=ctx;
    const used=new Set(groups.flatMap(g=>g.ids));
    const free=pool.filter(x=>!used.has(x));
    const linked=(a,b)=>engine.relation(a,b).natural;
    const blocks=[];
    for(const id of free)blocks.push([id]);
    const pairs=[];
    eachSubset(free,2,ab=>{if(linked(...ab))pairs.push(ab.slice());});
    blocks.push(...pairs);
    const seen=new Set();
    for(const [a,b] of pairs)for(const c of free){
      if(c===a||c===b||(!linked(c,a)&&!linked(c,b)))continue;
      const key=sorted([a,b,c]).join(".");
      if(!seen.has(key)){seen.add(key);blocks.push([a,b,c]);}
    }
    const budget=Math.max(100,Math.floor(20000/count));
    for(const [k,g] of groups.entries()){
      let checks=0;
      for(const block of blocks){
        if(block.length>g.ids.length||checks>budget)break;
        eachSubset(g.ids,block.length,out=>{
          const main=g.ids.filter(x=>!out.includes(x)).concat(block);
          if(!valid(main,k))return;
          checks++;
          const trial=groups.slice();trial[k]=rate(main);visit(trial);
        });
      }
      for(let j=0;j<k;j++){
        const other=groups[j];
        for(let n=1;n<=Math.min(3,g.ids.length,other.ids.length);n++){
          eachSubset(g.ids,n,a=>eachSubset(other.ids,n,b=>{
            if(n>1&&!a.some((x,i)=>a.slice(i+1).some(y=>linked(x,y)))&&
               !b.some((x,i)=>b.slice(i+1).some(y=>linked(x,y))))return;
            const left=g.ids.filter(x=>!a.includes(x)).concat(b);
            const right=other.ids.filter(x=>!b.includes(x)).concat(a);
            if(!valid(left,k)||!valid(right,j))return;
            const trial=groups.slice();trial[k]=rate(left);trial[j]=rate(right);visit(trial);
          }));
        }
      }
    }
  }
  api.searchBlocks=(start,ctx)=>{
    const complete=coordinated(start,ctx);
    if(complete)return complete;
    let best=start;
    for(let pass=0;pass<3;pass++){
      const current=best;
      neighbors(current,ctx,t=>{if(ctx.prefer(t,best))best=t;});
      if(best===current)break;
    }
    if(!ctx.pins.size)best=best.slice().sort((a,b)=>{
      const lead=g=>Math.max(...g.ids.map(id=>ctx.engine.units.get(id).power));
      return lead(b)-lead(a);
    });
    // Sparse rosters can keep their established centers without requiring five connected officers.
    ctx.lines=best.map(g=>({center:g.hub,guard:g.partner}));
    ctx.lineSafe=(g,k)=>{
      const {center,guard}=ctx.lines[k];
      return (center==null||g.ids.includes(center))&&(guard==null||g.ids.includes(guard));
    };
    return best;
  };
  api.balanceField=(start,ctx)=>{
    const before=stats(start,ctx.ref);
    let best=start,after=before;
    const key=m=>[-m.unsafe,-m.maxGap,-m.sumGap,-m.isolated,m.links,m.grade,-m.variance,m.strength];
    if(start.length>1&&start.every(g=>g.ids.length)){
      for(let pass=0;pass<3;pass++){
        const current=best;
        neighbors(current,ctx,t=>{
          if(t.some((g,k)=>g!==start[k]&&((ctx.lineSafe&&!ctx.lineSafe(g,k))||g.components.length>start[k].components.length||g.attack<before.minAttack||g.defense<before.minDefense||
            api.fieldRisk(g)>api.fieldRisk(start[k])||g.links.length<Math.min(start[k].links.length,g.ids.length-1))))return;
          const s=stats(t,ctx.ref);
          if(admissible(s,before)&&compare(key(s),key(after))>0){best=t;after=s;}
        });
        if(best===current)break;
      }
    }
    return {groups:best,comparison:{before,after,changed:best!==start}};
  };
})();
