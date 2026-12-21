"use strict";
// Reapply verified CE assignments after an upstream export. No external dependencies.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const source = require("../data/ce-officer-traits.json");
const defaultBundle = path.join(__dirname, "../dist/data.js");
const colorPoints = { gold: 5, blue: 2, red: 0 };

function parseBundle(text) {
  const match = /^\s*window\.SAN14_DATA\s*=\s*([\s\S]+?)\s*;\s*$/.exec(text);
  assert(match, "Expected a window.SAN14_DATA JSON assignment");
  return JSON.parse(match[1]);
}

function applyTraits(bundle, input = source) {
  assert.equal(input.edition, "CE");
  assert.equal(bundle.ceTraits.metadata.edition, input.edition);
  const catalog = Object.entries(bundle.ceTraits.traits).filter(([, def]) => def.bundled);
  assert.equal(catalog.length, 167);
  const byId = new Map();
  const descriptions = {};
  for (const [name, def] of catalog) {
    const local = input.traits[name];
    assert(local && local.id === def.id && local.color === def.color, "CE definition mismatch: " + name);
    assert(Number.isInteger(def.id) && !byId.has(def.id) && local.jp && def.description, name);
    assert(Object.hasOwn(colorPoints, def.color), name);
    const score = colorPoints[def.color] + Number(name === "응원" || name === "악주");
    byId.set(def.id, {name, jp: local.jp, color: def.color, score});
    descriptions[name] = def.description;
  }
  assert.equal(Object.keys(input.traits).length, byId.size);
  assert.equal(new Set([...byId.values()].map(t => t.jp)).size, byId.size);
  const next = {...bundle, officers: {}, traitDescriptions: descriptions};
  assert.equal(input.officers.length, 1000);
  assert.equal(Object.keys(bundle.officers).length, input.officers.length);
  let assignments = 0;
  for (const row of input.officers) {
    const {id, name, jpName, birthYear} = row;
    const tag = "#" + id + " " + name;
    assert(Number.isInteger(id) && id >= 1 && id <= 1000 && !next.officers[id], "Invalid or repeated ID " + tag);
    const old = bundle.officers[id];
    assert(old && old.id === id && old.name === name && old.jpName === jpName &&
      old.life.birthYear === birthYear, "Officer identity mismatch " + tag);
    const resolve = ids => {
      assert(Array.isArray(ids) && ids.length >= 1 && ids.length <= 5 &&
        new Set(ids).size === ids.length, "Trait count or duplicate " + tag);
      return ids.map(k => {
        assert(byId.has(k), "Unknown CE trait " + k + " for " + tag);
        return byId.get(k);
      });
    };
    const resolved = resolve(row.traits);
    const ko = ({name, color, score}) => ({name, color, score});
    const traits = resolved.map(ko);
    const jpTraits = resolved.map(({jp, color, score}) => ({name: jp, color, score}));
    const traitScore = traits.reduce((s,t) => s + t.score, 0);
    const {leadership, war, intelligence, politics} = old.stats;
    const officer = {...old, traits, jpTraits, traitScore, support: traits.some(t => t.name === "보좌"),
      primaryScore: leadership + Math.max(war, intelligence) + traitScore,
      secondaryScore: leadership + politics + traitScore,
      thirdScore: intelligence + politics + traitScore,
      fourthScore: leadership + traitScore};
    delete officer.preEventTraits;
    if (row.preEvent) {
      officer.preEventTraits = resolve(row.preEvent).map(ko);
      // Both known growth swaps are blue for blue. Don't silently use an outdated power score.
      assert.equal(officer.preEventTraits.reduce((s,t) => s + t.score, 0), traitScore, tag);
    }
    next.officers[id] = officer;
    assignments += traits.length;
  }
  next.metadata = {...bundle.metadata, officerTraits: {
    edition: input.edition, checkedOn: input.checkedOn, source: "public_crosscheck",
    officers: input.officers.length, assignedTraits: assignments, types: byId.size
  }};
  return next;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const files = args.filter(x => x !== "--check");
  assert(files.length <= 1 && !files[0]?.startsWith("-"), "Usage: node scripts/apply-ce-traits.cjs [--check] [data.js]");
  const file = files.length ? path.resolve(files[0]) : defaultBundle;
  const original = parseBundle(fs.readFileSync(file, "utf8"));
  const updated = applyTraits(original);
  const body = JSON.stringify(updated);
  const drift = JSON.stringify(original) !== body;
  if (args.includes("--check") && drift) {
    throw Error("Outdated CE data in " + file + ". Rebuild with node scripts/apply-ce-traits.cjs");
  }
  if (drift) {
    const temporary = file + ".tmp-" + process.pid;
    fs.writeFileSync(temporary, "window.SAN14_DATA = " + body + ";\n", {flag:"wx"});
    fs.renameSync(temporary, file);
  }
  console.log(drift ? "Updated" : "Verified", file, updated.metadata.officerTraits);
}
module.exports = {parseBundle, applyTraits};

