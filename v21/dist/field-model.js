/* Land battle estimates shared by draft generation and mediation comparisons. */
(() => {
  "use strict";
  const api = globalThis.SAN14 ??= {};
  // Formations are available choices, never simultaneous stat multipliers.
  const land = new Set(["어린","봉시","안행","방원","학익","장사","추행","정란","충차","투석"]);
  const melee = new Set(["어린", "봉시", "학익", "장사", "추행"]);
  const front = new Set(["어린", "봉시", "방원", "학익", "장사"]);
  const pair = (a, b) => a < b ? a * 65536 + b : b * 65536 + a;
  const scenarios = {
    "01": { name: "황건의 난", preGrowth: true, married: [
        [521, 816]
      ], sworn: [
        [952, 147, 656]
      ] },
    "06": { name: "한중쟁탈전", married: [
        [521, 816],
        [526, 459],
        [656, 120],
        [557, 584],
        [379, 411],
        [902, 558],
        [576, 444],
        [440, 249]
      ], sworn: [
        [952, 147, 656],
        [557, 379]
      ] },
  };
  api.fieldScenarios = scenarios;
  const linkPct = 10;
  // Neutral terrain, policy and morale by default. Keep fractional base values until the final panel.
  // Fit to the published troop table. These breakpoints are estimates, not CE engine constants.
  api.troopCap = lead => Math.floor(4 * lead / 3) ** 2;
  api.troopBonus = (lead,troops) => Math.floor(Math.sqrt(Math.min(troops,api.troopCap(lead))*25)/2)/50;
  // One comparison baseline for all plans, rotations and mediation replays.
  // The pure helper still accepts other troop counts for published-table checks.
  const troops = 3000;
  api.fieldBase = (lead, count = troops) => 10 + lead / 10 + api.troopBonus(lead,count);
  api.deployed = group => [...group.ids,...group.supports];
  api.members = group => [...api.deployed(group),...group.candidates.map(c=>c.id),...group.pinnedOnly];
  // One common index for comparisons. The scale only moves the decimal point.
  api.indexBase = base => base * 10;
  function indexValues(base, relationPct, attackTraits, defenseTraits) {
    const linked = api.indexBase(base) * (100 + relationPct) / 100;
    const attackPct = Math.min(50, Math.round(attackTraits * 100));
    const defensePct = Math.min(50, Math.round(defenseTraits * 100));
    const value = pct => Math.round(linked * (100 + pct) / 100 + 1e-9);
    return {relationPct, attackPct, defensePct, attack:value(attackPct), defense:value(defensePct)};
  }
  // Count connected components using only the recorded personal relationships.
  api.relationComponents=function(ids,links){
    const parts=ids.map(i=>[i]);
    for(const {a,b} of links){
      const left=parts.find(p=>p.includes(a)),right=parts.find(p=>p.includes(b));
      if(left!==right){left.push(...right);parts.splice(parts.indexOf(right),1);}
    }
    return parts;
  };
  api.createFieldModel = function(data, model, scene = "01", decisions = []) {
    const initial = scenarios[scene];
    if (!initial) throw new Error("지원하지 않는 시나리오입니다.");
    const blocked = new Set(data.relationshipEvidence.dislikes.filter(r => !r.needsReview).map(r => pair(r
      .source, r.target)));
    const units = new Map();
    for (const o of model.officers.values()) {
      const current = initial.preGrowth && o.preEventTraits ? o.preEventTraits : o.traits;
      const traits = new Set(current.map(t => t.name));
      const forms = [...new Set(o.formations.map(f => f.ko).filter(f => land.has(f)))];
      const { leadership: lead, war } = o.stats;
      const cheer = traits.has("응원");
      units.set(o.id, {
        id: o.id,
        name: model.displayName(o.id),
        gender: o.gender,
        lead,
        war,
        intelligence:o.stats.intelligence,
        traits,
        cheer,
        // Only low-combat cheer officers are excluded from the main line. Guard is never a demotion.
        dedicated: cheer && lead < 60 && war < 70,
        forms,
        base: api.fieldBase(lead),
        power: model.fieldPower(o.id),
        compatibility: o.compatibility
      });
    }
    const likes = new Map(Object.entries(data.ceAffinity.outgoing).map(([a, bs]) => [+a, new Set(bs)]));
    if (scene === "06")
      for (const [a, bs] of Object.entries(data.ceAffinity.variantAdded)) {
        if (!likes.has(+a)) likes.set(+a, new Set());
        for (const b of bs) likes.get(+a).add(b);
      }
    // All branches in this scenario read the same officer and affinity data.
    // Each hypothesis owns its relationship state and its directed pair cache.
    return derive(decisions);
    function derive(decisions) {
      const married = new Map(initial.married.flatMap(([a, b]) => [
        [a, b],
        [b, a]
      ]));
      const sworn = new Set(initial.sworn.flat());
      const oathPairs = new Set(initial.sworn.flatMap(group =>
        group.flatMap((a, i) => group.slice(i + 1).map(b => pair(a, b)))));
      const cache = new Map();
      function bondIssue(kind, ids) {
        const oath = kind === "oath";
        if (!oath && kind !== "marriage") return "알 수 없는 중개 종류입니다.";
        if (ids.length !== (oath ? 3 : 2) || new Set(ids).size !== ids.length || ids.some(id => !units.has(id)))
          return oath ? "의형제는 서로 다른 장수 3명을 선택하세요." : "결혼은 서로 다른 장수 2명을 선택하세요.";
        const genders = new Set(ids.map(id => units.get(id).gender));
        if (genders.size !== (oath ? 1 : 2)) return oath ? "의형제는 동성 3명끼리 맺습니다." : "결혼은 이성 2명이 대상입니다.";
        for (const id of ids) {
          if (oath && sworn.has(id)) return units.get(id).name + "에게 이미 의형제가 있습니다.";
          if (!oath && married.has(id)) return units.get(id).name + "의 배우자는 " + units.get(married.get(id)).name + "입니다.";
        }
        for (const [i,a] of ids.entries()) for (const b of ids.slice(i+1)) {
          const r = relation(a,b);
          if (r.family || r.hate) return units.get(a).name + "·" + units.get(b).name + " 사이에 " +
            (r.family || "혐오") + " 관계가 있습니다.";
        }
        return "";
      }

      // a is the recipient. An assistant in b affects a only. Symbols estimate tactic links.
      function linkGrade(r) {
        if (r.hate) return 0;
        if (r.oath) return 3;
        let grade = Number(r.ab) + Number(r.ba) + Number(r.kin);
        if (r.spouse) grade = r.ab !== r.ba || r.distance > 26 ? 2 : 3;
        if (!r.assist) return grade;
        return grade === 0 ? (r.distance <= 41 ? 2 : 1) : grade === 1 ? (r.distance <= 26 ? 3 : 2) : 3;
      }
      function projectRelation(r, kind) {
        const next = {...r, natural:!r.hate, buff:!r.hate, oath:kind === "oath" || r.oath,
          spouse:kind === "marriage" || r.spouse};
        next.grade = linkGrade(next);
        return next;
      }

      // Cheap negative filter for complete-roster scans. Only relation() decides
      // whether a possible edge qualifies, including the kinship and hate rules.
      function mayLink(a,b) {
        return likes.get(a)?.has(b)||likes.get(b)?.has(a)||married.get(a)===b||
          oathPairs.has(pair(a,b))||!!model.familyBetween(a,b);
      }

      function relation(a, b) {
        const key = a * 65536 + b;
        if (cache.has(key)) return cache.get(key);
        const ab = likes.get(a)?.has(b) || false,
          ba = likes.get(b)?.has(a) || false;
        const k = pair(a, b),
          hate = blocked.has(k),
          family = model.familyBetween(a, b);
        const recorded = model.relationBetween(a, b)?.gradeValue || 0;
        const kin = !!family && (family !== "같은 혈족" || recorded > 0);
        const spouse = married.get(a) === b,
          oath = oathPairs.has(k);
        const natural = !hate && (ab || ba || kin || spouse || oath);
        const assist = !hate && units.get(b).traits.has("보좌");
        const delta = Math.abs(units.get(a).compatibility - units.get(b).compatibility);
        const r = {
          ab,
          ba,
          kin,
          family,
          spouse,
          oath,
          hate,
          natural,
          assist,
          buff: natural || assist,
          distance: Math.min(delta, 150 - delta)
        };
        r.grade = linkGrade(r);
        cache.set(key, r);
        return r;
      }

      function auras(nearby) {
        const totals = new Map();
        for (const other of nearby) for (const t of units.get(other).traits)
          totals.set(t, (totals.get(t) || 0) + 1);
        return totals;
      }
      function profile(id, nearby, totals = auras(nearby)) {
        const u = units.get(id);
        let friends = 0, self = 0;
        for (const other of nearby) {
          if (id === other) { self++; continue; }
          if (relation(id, other).buff) friends++;
        }
        // Range traits do not affect their owner. Count all sources once per team.
        const count = t => (totals.get(t) || 0) - (u.traits.has(t) ? self : 0);
        const common = .2 * count("간웅") + .2 * Number(u.traits.has("임재") && nearby.length - self >= 3);
        const cheer = u.gender === "남" ? .1 * count("응원") : 0;
        return {
          id,
          base: u.base,
          friends,
          guard: count("호위") > 0,
          music: count("악주") > 0,
          cheer,
          attackAura: common + .3 * count("신장") + .15 * count("효장") + .3 * Number(u.traits.has("소탕")),
          defenseAura: common + .3 * count("신장") + .15 * count("강장") + .3 * Number(u.traits.has("견수"))
        };
      }

      function score(p, extraFriends = 0) {
        const u = units.get(p.id);
        const row = indexValues(p.base, linkPct * (p.friends + extraFriends),
          p.cheer + p.attackAura, p.cheer + p.defenseAura);
        row.id = p.id;
        // Count each primary once, even if they have several ways to fill the same role.
        const protectedUnit = u.war >= 70 || p.guard;
        row.frontline = !u.dedicated && protectedUnit && u.forms.some(f => front.has(f));
        row.hold = row.frontline && (u.forms.includes("어린") || u.forms.includes("방원"));
        row.exposed = !protectedUnit && u.forms.length > 0 && u.forms.every(f => melee.has(f));
        return row;
      }

      function evaluate(ids, support) {
        const supports = Array.isArray(support) ? [...support] : support == null ? [] : [support];
        const active = [...ids,...supports];
        if (new Set(active).size !== active.length || supports.length>5 || supports.some(id=>!units.has(id)) ||
          ids.length > 5 || ids.some(id => !units.has(id))) throw new Error("출진 명단을 확인하세요.");
        const totals = auras(active);
        const rows = ids.map(id => score(profile(id, active, totals)));
        const links = [];
        let gradeSum = 0, conflicts = 0;
        for (let i = 0; i < ids.length; i++)
          for (const b of ids.slice(i + 1)) {
            const a = ids[i],
              r = relation(a, b);
            if(r.hate)conflicts++;
            gradeSum += r.grade + relation(b, a).grade;
            if (r.natural) links.push({ a, b, grade: r.grade, reverseGrade: relation(b, a).grade });
          }
        const joined = new Set(links.flatMap(r => [r.a, r.b]));
        const components=api.relationComponents(ids,links);
        return {
          ids: [...ids],
          supports,
          rows,
          links,
          gradeSum, conflicts, components,
          isolated: ids.filter(id => !joined.has(id)),
          ...sumPanels(rows),
          supportLinks: ids.filter(id => supports.some(b=>relation(id,b).natural))
        };
      }

      // Keep the primary roster fixed and remove only this source. These deltas are not additive.
      function supportEffects(group) {
        return group.supports.map(id=>{
          const other=group.supports.filter(i=>i!==id);
          const without=evaluate(group.ids,other);
          const assist=[],cheer=[],benefit=[],protectedIds=[];
          for(const [i,row] of group.rows.entries()){
            const prev=without.rows[i],r=relation(row.id,id);
            if(r.assist && !r.natural)assist.push(row.id);
            if(units.get(id).cheer && (row.attackPct>prev.attackPct || row.defensePct>prev.defensePct))
              cheer.push(row.id);
            if(row.attack>prev.attack || row.defense>prev.defense)benefit.push(row.id);
            if((prev.exposed&&!row.exposed)||(!prev.frontline&&row.frontline))protectedIds.push(row.id);
          }
          return {id,attack:group.attack-without.attack,defense:group.defense-without.defense,
            assist,cheer,benefit,protectedIds};
        });
      }

      function sumPanels(rows) {
        return {
          attack: rows.reduce((v, r) => v + r.attack, 0),
          defense: rows.reduce((v, r) => v + r.defense, 0),
          frontCount: rows.filter(r => r.frontline).length,
          holdCount: rows.filter(r => r.hold).length,
          exposed: rows.filter(r => r.exposed).map(r => r.id)
        };
      }
      for (const {kind,ids} of decisions) {
        const issue = bondIssue(kind,ids);
        if (issue) throw new Error(issue);
        if (kind === "oath") {
          ids.forEach(id => sworn.add(id));
          for (const [i,a] of ids.entries()) for (const b of ids.slice(i+1)) oathPairs.add(pair(a,b));
        } else {
          married.set(ids[0],ids[1]);
          married.set(ids[1],ids[0]);
        }
        cache.clear();
      }
      function withBonds(items) {
        const added=items.map(({kind,ids})=>({kind,ids:[...ids]}));
        return derive(decisions.concat(added));
      }
      function withBond(kind, ids) {
        return withBonds([{kind,ids}]);
      }
      return { scene, initial, linkPct, troops, units, relation, mayLink, profile, score, evaluate, sumPanels, supportEffects, married, sworn,
        pair, bondIssue, projectRelation, withBond, withBonds };
    }
  };
})();
