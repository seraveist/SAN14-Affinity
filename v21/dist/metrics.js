(() => {
  "use strict";
  const api = globalThis.SAN14;
  const sum = values => values.reduce((a, b) => a + b, 0);
  const cmp = (a, b) => { for (let i = 0; i < a.length; i++)
      if (a[i] !== b[i]) return a[i] - b[i]; return 0; };

  // Keep both axes continuous until after ranking. In particular, 130.1%
  // and 130.9% must not tie and let personal merit override the weaker front.
  api.floorRank = (attack, defense, ref) => {
    const a = attack / ref.attack, d = defense / ref.defense;
    return [Math.min(a,d), Math.max(a,d)];
  };
  api.gapRank = (m, ref) => {
    const a = m.attackGap / ref.attack, d = m.defenseGap / ref.defense;
    return [-Math.max(a,d), -(a+d)];
  };

  function jointRating(engine,rows,strength){
    let merit=0,credit=0;
    for(const g of rows){
      for(const i of g.ids)merit+=Math.round(100*engine.units.get(i).power);
      // Four links can connect five officers. Further links add redundancy.
      const links=Array.isArray(g.links)?g.links.length:g.links;
      for(let i=1;i<=links;i++)credit+=5/Math.max(1,i-3);
    }
    return {merit:merit/100,credit,value:strength+merit/1000+credit};
  }
  api.jointRating=jointRating;

  // Compare to ONE frozen plan. Pairwise fuzzy sorting can drift and is not transitive.
  // No trade between attack and defense, or between a floor and the aggregate.
  api.mainBand=(s,b)=>{
    if(!(200*s.strength>=199*b.strength&&
         200*(s.totalA??s.totalAttack)>=199*(b.totalA??b.totalAttack)&&
         200*(s.totalD??s.totalDefense)>=199*(b.totalD??b.totalDefense)))return false;
    if(200*s.minAttack>=199*b.minAttack&&200*s.minDefense>=199*b.minDefense&&
       100*(s.attackGap-b.attackGap)<=b.minAttack&&100*(s.defenseGap-b.defenseGap)<=b.minDefense)return true;
    // A larger gain may use a 1% window only on already well-balanced fronts.
    return 200*s.strength>=201*b.strength&&s.links>=b.links&&
      100*s.minAttack>=99*b.minAttack&&100*s.minDefense>=99*b.minDefense&&
      [b,s].every(t=>100*t.attackGap<=12*t.minAttack&&100*t.defenseGap<=12*t.minDefense);
  };

  function summary(groups, ref) {
    const attacks = groups.map(g => g.attack),
      defenses = groups.map(g => g.defense);
    const minAttack = Math.min(...attacks),
      minDefense = Math.min(...defenses);
    const attackGap = Math.max(...attacks) - minAttack,
      defenseGap = Math.max(...defenses) - minDefense;
    const unsafe = sum(groups.map(api.fieldRisk));
    const isolated = sum(groups.map(g => g.isolated.length)),
      links = sum(groups.map(g => g.links.length));
    const grade = sum(groups.map(g => g.gradeSum));
    const strength = sum(groups.map(g => Math.sqrt(g.attack * g.defense)));
    // Compare capability floors to fixed reference values. A high-scoring new front cannot raise the denominator.
    return {
      minAttack,
      minDefense,
      attackGap,
      defenseGap,
      split:groups.filter(g=>g.components?.length>1).length,
      unsafe,
      isolated,
      links,
      strength,
      rank: [-unsafe, ...api.floorRank(minAttack,minDefense,ref),
        ...api.gapRank({attackGap,defenseGap},ref), -isolated, grade, links, strength
      ]
    };
  }
  // Refuse artificial compression when all sorted attack/defense panels stay equal or deteriorate.
  function better(left, right, ref) {
    const l = summary(left, ref),
      r = summary(right, ref);
    if (l.unsafe !== r.unsafe) return l.unsafe < r.unsafe;
    const values = groups => ["attack", "defense"].flatMap(k => groups.map(g => g[k]).sort((a, b) => a - b));
    const a = values(left),
      b = values(right);
    if (a.some((v, i) => v !== b[i])) {
      if (a.every((v, i) => v >= b[i])) return true;
      if (a.every((v, i) => v <= b[i])) return false;
    }
    return cmp(l.rank, r.rank) > 0;
  }
  api.fieldSummary = summary;
  api.fieldRisk = g => {
    // One officer who can hold the line also counts towards the two front-capable primaries.
    const missing = Math.min(2,g.ids.length) - g.frontCount;
    const noHold = Number(g.ids.length > 0 && !g.holdCount);
    return Math.max(missing,noHold) + g.exposed.length + (g.conflicts||0);
  };
  api.preferFieldPlan = better;

})();
