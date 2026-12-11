"use strict";

const fs = require("fs");
const path = require("path");
const test = require("node:test");
const assert = require("node:assert/strict");
const schema = require("../data/deep-study/schema");
const geometry = require("../data/deep-study/geometry");
const queue = require("../data/deep-study/queue");
const { loadKjv } = require("../scripts/kjv");

const root = path.join(__dirname, "..");
const kjv = loadKjv(root);
const edgesFile = JSON.parse(fs.readFileSync(path.join(root, "data/deep-study/edges.json"), "utf8"));
const deviationsFile = JSON.parse(fs.readFileSync(path.join(root, "data/deep-study/deviations.json"), "utf8"));
const recordsFile = JSON.parse(fs.readFileSync(path.join(root, "data/deep-study/records.json"), "utf8"));
const studiesFile = JSON.parse(fs.readFileSync(path.join(root, "data/deep-study/studies.json"), "utf8"));
const catalogFile = JSON.parse(fs.readFileSync(path.join(root, "data/deep-study/catalog.json"), "utf8"));
const patternsFile = JSON.parse(fs.readFileSync(path.join(root, "data/deep-study/patterns.json"), "utf8"));
const goldFile = JSON.parse(fs.readFileSync(path.join(root, "data/deep-study/gold-standard.json"), "utf8"));
const schemaFile = JSON.parse(fs.readFileSync(path.join(root, "data/deep-study/schema.json"), "utf8"));
const catalog = new Set(catalogFile.entries.map(function (entry) { return entry.id; }));
const ctx = { verses: kjv.verses, catalog: catalog };

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

test("schema required fields match the JSON schema", function () {
  assert.deepEqual(schemaFile.$defs.edge.required, schema.EDGE_FIELDS);
  assert.deepEqual(schemaFile.$defs.deviation.required, schema.DEVIATION_FIELDS);
  assert.deepEqual(schemaFile.$defs.evidence_class.enum, schema.EVIDENCE);
  assert.deepEqual(schemaFile.$defs.review_status.enum, schema.REVIEW);
  assert.deepEqual(schemaFile.$defs.relationship.enum, schema.RELATIONSHIPS);
});

test("committed edges and deviations pass the validator", function () {
  const errors = schema.validateCollection(edgesFile.edges, deviationsFile.deviations, ctx);
  assert.deepEqual(errors, []);
});

test("every cited record verse exists in the KJV", function () {
  const ids = [];
  recordsFile.records.forEach(function (record) {
    record.parts.forEach(function (part) { ids.push.apply(ids, part.verse_ids || []); });
  });
  studiesFile.studies.forEach(function (study) {
    ids.push.apply(ids, study.verse_ids || []);
    (study.checklist || []).forEach(function (row) { ids.push.apply(ids, row.verse_ids || []); });
  });
  ids.forEach(function (id) {
    assert.equal(typeof kjv.verses.get(id), "string", id);
  });
});

test("a source passage that is not a real verse is rejected", function () {
  const bad = clone(edgesFile.edges[0]);
  bad.id = "edge-false-verse";
  bad.source_passages = ["Genesis 99:1"];
  bad.verbatim_support = [{ ref: "Genesis 99:1", token: "Lot" }];
  const errors = schema.validateEdge(bad, ctx, []);
  assert.ok(errors.some(function (error) { return error.includes("Genesis 99:1"); }));
});

test("missing source passages are rejected", function () {
  const bad = clone(edgesFile.edges[0]);
  bad.id = "edge-no-evidence";
  bad.source_passages = [];
  bad.verbatim_support = [];
  const errors = schema.validateEdge(bad, ctx, []);
  assert.ok(errors.some(function (error) { return /missing source passages/i.test(error); }));
});

test("duplicate relationships are rejected", function () {
  const copy = clone(goldFile.edges[0]);
  copy.id = "edge-lot-moab-copy";
  const errors = schema.validateEdge(copy, ctx, goldFile.edges);
  assert.ok(errors.some(function (error) { return error.includes("duplicates"); }));
});

test("TEXT cannot be claimed without verbatim support", function () {
  const bad = clone(goldFile.edges[1]);
  bad.id = "edge-upgraded";
  bad.evidence_class = "TEXT";
  bad.verbatim_support = bad.source_passages.map(function (ref) {
    return { ref: ref, token: "begat" };
  });
  const errors = schema.validateEdge(bad, ctx, []);
  assert.ok(errors.some(function (error) { return error.includes("not verbatim") && error.includes("begat"); }));
});

test("an unknown evidence class is a schema violation", function () {
  const bad = clone(goldFile.edges[0]);
  bad.id = "edge-bad-class";
  bad.evidence_class = "GUESS";
  const errors = schema.validateEdge(bad, ctx, []);
  assert.ok(errors.some(function (error) { return error.includes("GUESS"); }));
});

test("the Lot, Moab, Ruth chain is reproduced exactly", function () {
  const found = edgesFile.edges.filter(function (edge) { return edge.pattern_id === "lot_moab_ruth"; });
  assert.deepEqual(found, goldFile.edges);
  assert.equal(goldFile.status, "Proposed - awaiting Sara");
  assert.equal(found[0].from, "lot");
  assert.equal(found[0].to, "moab");
  assert.equal(found[1].from, "moab");
  assert.equal(found[1].to, "ruth");
  assert.equal(geometry.isLoop(found), false);
  assert.deepEqual(geometry.yIntersections(found), []);
});

test("the Uriah return is a loop and the bread echoes meet", function () {
  const loop = edgesFile.edges.filter(function (edge) { return edge.pattern_id === "uriah_literary_loop"; });
  assert.equal(loop.length, 2);
  assert.equal(geometry.isLoop(loop), true);
  const bread = edgesFile.edges.filter(function (edge) { return edge.pattern_id === "bread_of_life"; });
  const meetings = geometry.yIntersections(bread).filter(function (item) {
    return item.kind === "meeting" && item.point === "John 6:35";
  });
  assert.equal(meetings.length, 1);
  assert.ok(meetings[0].ends.length >= 2);
  const cone = geometry.coneFrom("Exodus 16:4", bread);
  assert.ok(cone.some(function (edge) { return edge.to === "John 6:35"; }));
});

test("deviations cite the KJV and name a pattern, and Ruth has none", function () {
  assert.ok(deviationsFile.deviations.length > 0);
  deviationsFile.deviations.forEach(function (record) {
    assert.ok(record.deviates_from.trim());
    assert.equal(record.record_type, "deviation");
    record.verbatim_support.forEach(function (item) {
      const text = kjv.verses.get(item.ref);
      assert.equal(typeof text, "string");
      assert.ok(text.includes(item.token), item.ref + " " + item.token);
    });
  });
  const ruth = deviationsFile.deviations.filter(function (record) { return record.topics.includes("ruth"); });
  assert.deepEqual(ruth, []);
  const ids = deviationsFile.deviations.map(function (record) { return record.id; });
  assert.ok(ids.includes("deviation-ox_ex21"));
  assert.ok(ids.includes("deviation-naboth_1kgs21"));
  assert.ok(!ids.includes("deviation-jesus_john8_59"));
  assert.ok(!ids.includes("deviation-moses_ex17"));
});

test("a deviation without a pattern or a verbatim token is rejected", function () {
  const bad = clone(deviationsFile.deviations[0]);
  bad.id = "deviation-no-pattern";
  bad.deviates_from = "";
  let errors = schema.validateDeviation(bad, ctx);
  assert.ok(errors.some(function (error) { return /pattern/i.test(error); }));
  bad.deviates_from = "stoning_judicial_sentence";
  bad.verbatim_support = bad.source_passages.map(function (ref) { return { ref: ref, token: "not-in-the-verse" }; });
  errors = schema.validateDeviation(bad, ctx);
  assert.ok(errors.some(function (error) { return error.includes("not verbatim"); }));
});

test("ops can reject, change, and delete without dropping history", function () {
  const sample = clone(goldFile.edges[0]);
  const proposed = schema.applyOps([Object.assign({ op: "propose_edge", date: "2026-12-11", note: "Proposed." }, sample)], ctx);
  assert.deepEqual(proposed.errors, []);
  assert.equal(proposed.edges.length, 1);

  const rejected = schema.applyOps([
    Object.assign({ op: "propose_edge", date: "2026-12-11", note: "Proposed." }, sample),
    { op: "reject_edge", id: sample.id, date: "2026-12-11", reason: "Sara set this aside." }
  ], ctx);
  assert.equal(rejected.errors.length, 0);
  assert.equal(rejected.edges[0].review_status, "rejected");
  assert.equal(rejected.edges[0].changelog.length, 2);
  assert.equal(schema.activeEdges(rejected.edges).length, 0);

  const removed = schema.applyOps([
    Object.assign({ op: "propose_edge", date: "2026-12-11", note: "Proposed." }, sample),
    { op: "delete_edge", id: sample.id, date: "2026-12-11", reason: "Duplicate of another record." }
  ], ctx);
  assert.equal(removed.edges.length, 0);
  assert.equal(removed.deleted.length, 1);
  assert.equal(removed.deleted[0].changelog.length, 2);

  const blocked = schema.applyOps([
    Object.assign({ op: "propose_edge", date: "2026-12-11", note: "Proposed." }, sample),
    { op: "change_edge", id: sample.id, date: "2026-12-11", reason: "Rename the start.", patch: { from: "ruth" } }
  ], ctx);
  assert.ok(blocked.errors.some(function (error) { return /identity/.test(error); }));
  assert.equal(blocked.edges[0].from, "lot");
});

test("the review queue report matches the data and has a deviations section", function () {
  const report = queue.renderQueue(edgesFile.edges, deviationsFile.deviations, patternsFile.patterns);
  const stored = fs.readFileSync(path.join(root, "docs/REVIEW-QUEUE.md"), "utf8");
  assert.equal(stored, report);
  assert.match(report, /^# Review queue/m);
  assert.match(report, /## Deviations/);
  assert.match(report, /## Unreviewed connections/);
  edgesFile.edges.forEach(function (edge) {
    if (edge.review_status === "unreviewed") assert.ok(report.includes(edge.id), edge.id);
  });
  deviationsFile.deviations.forEach(function (record) {
    assert.ok(report.includes(record.id));
    assert.ok(report.includes(record.deviates_from));
  });
});
