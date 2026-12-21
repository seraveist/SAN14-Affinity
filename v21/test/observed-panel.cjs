// Reproduce historic game-panel examples only. Planning uses formation-independent indices.
module.exports = function fieldValues(base, coeff, relationPct, attackTraits, defenseTraits) {
    const linked = base * (100 + relationPct) / 100;
    const attackPct = Math.min(50, Math.round(attackTraits * 100));
    const defensePct = Math.min(50, Math.round(defenseTraits * 100));
    return {
      relationPct, attackPct, defensePct,
      attack: Math.floor(linked * coeff[0] * (100 + attackPct) / 100 + 1e-9),
      defense: 1 + Math.floor(linked * coeff[1] * (100 + defensePct) / 100 + 1e-9)
    };
  };
