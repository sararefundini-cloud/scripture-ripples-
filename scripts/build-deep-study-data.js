"use strict";

// Reads the project's existing notes and writes the Deep Study data files.
// It does not write new interpretations. Verse text stays in data/kjv.js.

const fs = require("fs");
const path = require("path");
const schema = require("../data/deep-study/schema");
const queue = require("../data/deep-study/queue");
const { loadKjv } = require("./kjv");

const root = path.join(__dirname, "..");
const outDir = path.join(root, "data/deep-study");
const DATE = "2026-12-11";
const STATUS = "Proposed - awaiting Sara";

const STOP = new Set("that with they them this have were from unto shall their which there said thee thou your when also into upon been will then were them".split(" "));

const ECHO_TOPICS = {
  bread_of_life: ["bread", "manna"],
  light_of_the_world: ["light"],
  the_door: ["door", "sheep"],
  the_good_shepherd: ["sheep", "shepherd"],
  resurrection_and_life: ["resurrection", "death"],
  way_truth_life: ["way", "path"],
  the_true_vine: ["vine", "wine"],
  before_abraham: ["abraham"]
};

function readConst(name) {
  const marker = "const " + name + " = ";
  const line = fs.readFileSync(path.join(root, "app.html"), "utf8").split("\n").find(function (row) {
    return row.startsWith(marker);
  });
  if (!line) throw new Error("Missing " + name);
  let source = line.slice(marker.length).replace(/;\s*$/, "");
  if (name === "GRAPH") source = source.replace(/STONE_IMG_\d+/g, "null");
  return JSON.parse(source);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === "\"") {
        if (text[i + 1] === "\"") { field += "\""; i += 1; }
        else quoted = false;
      } else field += char;
    } else if (char === "\"") quoted = true;
    else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (char !== "\r") field += char;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  const headers = rows.shift();
  return rows.filter(function (cells) { return cells.length === headers.length; }).map(function (cells) {
    const record = {};
    headers.forEach(function (header, index) { record[header] = cells[index]; });
    return record;
  });
}

function idToRef(id) {
  const parts = id.split(".");
  const verse = parts.pop();
  const chapter = parts.pop();
  return parts.join(".") + " " + chapter + ":" + verse;
}

function pickToken(text, hint) {
  const words = text.match(/[A-Za-z][A-Za-z]{3,}/g) || [];
  const hintText = (hint || "").toLowerCase();
  const shared = words.find(function (word) {
    return hintText.includes(word.toLowerCase()) && !STOP.has(word.toLowerCase());
  });
  return shared || words.find(function (word) { return !STOP.has(word.toLowerCase()); }) || words[0] || null;
}

function supportFor(refs, kjv, hint) {
  return refs.map(function (ref) {
    const text = kjv.verses.get(ref);
    if (typeof text !== "string") throw new Error("Missing KJV verse " + ref);
    const token = pickToken(text, hint);
    if (!token || !text.includes(token)) throw new Error("No verbatim token in " + ref);
    return { ref: ref, token: token };
  });
}

function edge(fields, note) {
  return {
    id: fields.id,
    record_type: "edge",
    from: fields.from,
    to: fields.to,
    relationship: fields.relationship,
    pattern_id: fields.pattern_id,
    evidence_class: fields.evidence_class,
    source_passages: fields.source_passages,
    verbatim_support: fields.verbatim_support,
    review_status: "unreviewed",
    topics: fields.topics,
    changelog: [{ version: 1, op: "propose_edge", date: DATE, note: note }],
    version: 1
  };
}

function goldEdges() {
  return [
    edge({
      id: "edge-lot-moab",
      from: "lot",
      to: "moab",
      relationship: "genealogical",
      pattern_id: "lot_moab_ruth",
      evidence_class: "TEXT",
      source_passages: ["Genesis 19:36", "Genesis 19:37"],
      verbatim_support: [
        { ref: "Genesis 19:36", token: "Lot" },
        { ref: "Genesis 19:37", token: "Moab" }
      ],
      topics: ["lot", "moab", "ruth"]
    }, "Proposed chain. Genesis 19:36 says the daughters of Lot were with child by their father. Genesis 19:37 names the son Moab. Awaiting Sara."),
    edge({
      id: "edge-moab-ruth",
      from: "moab",
      to: "ruth",
      relationship: "genealogical",
      pattern_id: "lot_moab_ruth",
      evidence_class: "TEXT",
      source_passages: ["Genesis 19:37", "Ruth 1:4", "Ruth 1:22"],
      verbatim_support: [
        { ref: "Genesis 19:37", token: "Moabites" },
        { ref: "Ruth 1:4", token: "Ruth" },
        { ref: "Ruth 1:4", token: "Moab" },
        { ref: "Ruth 1:22", token: "Moabitess" }
      ],
      topics: ["lot", "moab", "ruth"]
    }, "Proposed chain. Genesis 19:37 calls Moab the father of the Moabites. Ruth 1:4 says Ruth was of the women of Moab. Ruth 1:22 calls her the Moabitess. The verses do not say Moab begat Ruth. Awaiting Sara.")
  ];
}

function loadCases() {
  const html = fs.readFileSync(path.join(root, "app.html"), "utf8");
  const start = html.indexOf("const cases=");
  const end = html.indexOf("const stableIds=");
  if (start < 0 || end < start) return null;
  return new Function(html.slice(start, end) + "\nreturn cases;")();
}

function expandRef(ref, kjv) {
  const match = /^(.+) (\d+):(\d+)(?:[–-](\d+))?$/.exec(ref);
  if (!match) return [];
  const book = match[1];
  const chapter = Number(match[2]);
  const first = Number(match[3]);
  const last = match[4] ? Number(match[4]) : first;
  const refs = [];
  for (let verse = first; verse <= last && verse < first + 8; verse += 1) {
    const full = book + " " + chapter + ":" + verse;
    if (kjv.verses.has(full)) refs.push(full);
  }
  return refs;
}

function refToId(ref) {
  const match = /^(.+) (\d+):(\d+)$/.exec(ref);
  if (!match) return null;
  return match[1] + "." + match[2] + "." + match[3];
}

function main() {
  const kjv = loadKjv(root);
  const graph = readConst("GRAPH");
  const stoning = readConst("STONING");
  const helix = readConst("HELIX");
  const mentions = parseCsv(fs.readFileSync(path.join(root, "neo4j/mentions.csv"), "utf8"));
  const byRole = {};
  mentions.forEach(function (row) {
    const key = row.saying_id + "\u0000" + row.role;
    if (!byRole[key]) byRole[key] = [];
    byRole[key].push(row);
  });

  const edges = goldEdges();

  ["2 Samuel 23:39", "2 Samuel 11:14"].forEach(function (ref) {
    if (!kjv.verses.has(ref)) throw new Error("Missing loop verse " + ref);
  });
  const loopSupport = supportFor(["2 Samuel 23:39", "2 Samuel 11:14"], kjv, "Uriah David");
  const loopNote = "Copied from the Bible in a Year note titled A Dante Sandwich, which already calls this return a literary loop. The class is Inference because that note is labeled a literary interpretation. Awaiting Sara.";
  edges.push(edge({
    id: "edge-uriah-roster-to-letter",
    from: "2 Samuel 23:39",
    to: "2 Samuel 11:14",
    relationship: "literary_return",
    pattern_id: "uriah_literary_loop",
    evidence_class: "INFERENCE",
    source_passages: ["2 Samuel 23:39", "2 Samuel 11:14"],
    verbatim_support: loopSupport,
    topics: ["uriah", "david"]
  }, loopNote));
  edges.push(edge({
    id: "edge-uriah-letter-to-roster",
    from: "2 Samuel 11:14",
    to: "2 Samuel 23:39",
    relationship: "literary_return",
    pattern_id: "uriah_literary_loop",
    evidence_class: "INFERENCE",
    source_passages: ["2 Samuel 11:14", "2 Samuel 23:39"],
    verbatim_support: loopSupport.slice().reverse(),
    topics: ["uriah", "david"]
  }, loopNote));

  const sayingIds = Object.keys(ECHO_TOPICS);
  sayingIds.forEach(function (sayingId) {
    const echoes = byRole[sayingId + "\u0000ot_echo"] || [];
    const sayings = byRole[sayingId + "\u0000john_saying"] || [];
    const ntRefs = sayings.map(function (row) { return row.ref; });
    echoes.forEach(function (row) {
      const passages = [row.ref].concat(ntRefs);
      edges.push(edge({
        id: "edge-echo-" + sayingId + "-" + row.ref.replace(/[\s:]/g, "-"),
        from: row.ref,
        to: ntRefs[0],
        relationship: "typological_echo",
        pattern_id: sayingId,
        evidence_class: "TYPOLOGY",
        source_passages: passages,
        verbatim_support: supportFor(passages, kjv, ECHO_TOPICS[sayingId].join(" ")),
        topics: ECHO_TOPICS[sayingId].slice()
      }, "Migrated from the project’s existing echo list for " + row.saying + ". The evidence class Typology is the label already on that list. Awaiting Sara."));
    });
  });

  (byRole["before_abraham\u0000rock_connection"] || []).forEach(function (row) {
    edges.push(edge({
      id: "edge-rock-" + row.ref.replace(/[\s:]/g, "-"),
      from: row.ref,
      to: "Rock / Stones",
      relationship: "rock_connection",
      pattern_id: "rock",
      evidence_class: "TYPOLOGY",
      source_passages: [row.ref],
      verbatim_support: supportFor([row.ref], kjv, "rock stone"),
      topics: ["rock", "stone", "stones"]
    }, "Migrated from the project’s existing rock connection list (" + row.subgroup + "). Awaiting Sara."));
  });

  const deviations = [];
  stoning.cards.forEach(function (card) {
    const counter = card.group === "Other uses and counter-cases";
    const misuse = card.practice_verdict === "the Law was misused";
    if (!counter && !misuse) return;
    const ids = (card.practice_ids && card.practice_ids.length ? card.practice_ids : card.passage_ids) || [];
    const refs = ids.map(idToRef).filter(function (ref) { return kjv.verses.has(ref); });
    if (!refs.length || !card.practice_verdict) return;
    const hint = (card.practice_observation || "") + " " + card.practice_verdict;
    deviations.push({
      id: "deviation-" + card.id,
      record_type: "deviation",
      title: card.title,
      category: card.group,
      deviates_from: "stoning_judicial_sentence",
      reason: card.practice_verdict,
      observation: card.practice_observation || "",
      evidence_class: misuse ? "INFERENCE" : "TEXT",
      source_passages: refs,
      verbatim_support: supportFor(refs, kjv, hint),
      review_status: "unreviewed",
      topics: ["stoning"],
      changelog: [{
        version: 1,
        op: "propose_deviation",
        date: DATE,
        note: "Taken from the Stonings companion card \"" + card.title + "\". The companion already gives the verdict \"" + card.practice_verdict + "\". No new reason was written. Awaiting Sara."
      }],
      version: 1
    });
  });

  const catalog = graph.nodes.map(function (node) {
    return { id: node.id, label: String(node.label || node.id).split("\n")[0], kind: node.kind || "" };
  });
  [["lot", "Lot"], ["moab", "Moab"], ["ruth", "Ruth"]].forEach(function (pair) {
    catalog.push({ id: pair[0], label: pair[1], kind: "person" });
  });
  const catalogIds = new Set(catalog.map(function (item) { return item.id; }));
  const errors = schema.validateCollection(edges, deviations, { verses: kjv.verses, catalog: catalogIds });
  if (errors.length) {
    console.error(errors.slice(0, 40).join("\n"));
    throw new Error(errors.length + " validation errors");
  }

  const records = [];
  stoning.cards.forEach(function (card) {
    const parts = [
      ["What the Law said", card.law_ids, card.law_observation, ""],
      ["How it was carried out, or whether the Law was misused", card.practice_ids, card.practice_observation, card.practice_interpretation],
      ["God as Rock, or a refuge", card.rock_ids, card.rock_observation, card.rock_interpretation],
      ["Where it points to Jesus", card.jesus_ids, card.jesus_observation, card.jesus_interpretation]
    ].map(function (part) {
      return { heading: part[0], verse_ids: part[1] || [], observation: part[2] || "", inference: part[3] || "" };
    }).filter(function (part) {
      return part.verse_ids.length || part.observation || part.inference;
    });
    const labels = [];
    if (parts.some(function (part) { return part.verse_ids.length; })) labels.push("TEXT");
    if (parts.some(function (part) { return part.inference; })) labels.push("INFERENCE");
    records.push({
      id: "record-" + card.id,
      topics: ["stoning"],
      category: card.group,
      title: card.title,
      outcome: card.outcome || "",
      verdict: card.practice_verdict || "",
      labels: labels,
      parts: parts
    });
  });

  function addSlices(nodeId, topics) {
    const block = graph.explained_by[nodeId];
    block.slices.forEach(function (slice) {
      const sliceTopics = topics.slice();
      if (slice.id === "blood" || /^Blood\b/.test(slice.title)) sliceTopics.push("blood");
      if (slice.id === "passover" || /Bread/.test(slice.title)) sliceTopics.push("bread", "manna");
      if (slice.id === "sheep" || /Sheep/.test(slice.title)) sliceTopics.push("sheep");
      if (slice.id === "rock" || /Rock|ston/i.test(slice.title)) sliceTopics.push("rock", "stoning");
      if (slice.id === "resurrection" || /Resurrection/.test(slice.title)) sliceTopics.push("resurrection");
      if (slice.id === "wine" || /Wine/.test(slice.title)) sliceTopics.push("wine");
      if (slice.id === "tree" || /Tree/.test(slice.title)) sliceTopics.push("tree");
      records.push({
        id: "slice-" + nodeId.replace(/[^A-Za-z0-9]+/g, "-") + "-" + slice.id,
        topics: Array.from(new Set(sliceTopics)),
        category: block.title,
        title: slice.title,
        outcome: "",
        verdict: "",
        labels: ["TEXT", "INFERENCE"],
        parts: [{
          heading: "Examples",
          verse_ids: (slice.examples || []).map(function (example) { return example.verse_id; }),
          observation: slice.observation || "",
          inference: slice.interpretation || ""
        }]
      });
    });
  }
  addSlices("Death in General", ["death"]);
  addSlices("Infant Death", ["infant", "infant death"]);
  addSlices("Rock / Stones::stoning", ["stoning"]);

  helix.genes.forEach(function (gene) {
    const labels = ["TEXT"];
    if (gene.inference) labels.push("INFERENCE");
    (gene.matrix || []).forEach(function (row) {
      if (row.claim === "INFERENCE") labels.push("INFERENCE");
    });
    records.push({
      id: "helix-" + gene.id,
      topics: ["samson", "david", gene.id],
      category: helix.title,
      title: gene.name + " · " + gene.range_label,
      outcome: gene.blast_label || "",
      verdict: "",
      labels: Array.from(new Set(labels)),
      parts: [{
        heading: "Quoted verses",
        verse_ids: (gene.quotes || []).map(function (quote) { return quote.verse_id; }),
        observation: "",
        inference: gene.inference || ""
      }].concat((gene.matrix || []).map(function (row) {
        return {
          heading: row.axis + " · " + row.score,
          verse_ids: [],
          observation: row.claim === "TEXT" ? row.reason : "",
          inference: row.claim === "INFERENCE" ? row.reason : "",
          claim: row.claim
        };
      }))
    });
  });

  const cases = loadCases();
  if (cases) {
    const caseTopics = {
      fig: ["fig", "tree"],
      david: ["david", "samson"],
      bread: ["bread", "manna"],
      mark: ["fig", "mark"]
    };
    Object.keys(cases).forEach(function (key) {
      const item = cases[key];
      item.links.forEach(function (link, index) {
        const left = item.leftEvents[link.a];
        const right = item.rightEvents[link.b];
        const refs = expandRef(left[2], kjv).concat(expandRef(right[2], kjv));
        const interpretive = /interpret|propos/i.test(link.level);
        records.push({
          id: "align-" + key + "-" + index,
          topics: caseTopics[key] || [key],
          category: item.name,
          title: left[0] + " and " + right[0],
          outcome: link.level,
          verdict: "",
          labels: interpretive ? ["TEXT", "INFERENCE"] : ["TEXT"],
          parts: [{
            heading: link.type,
            verse_ids: refs.map(refToId).filter(Boolean),
            observation: interpretive ? "" : link.reason,
            inference: interpretive ? link.reason : ""
          }]
        });
      });
    });
  }

  const studies = [
    {
      id: "stoning",
      title: stoning.title,
      preset: "Stoning",
      query: "stoning",
      keywords: ["stoning", "stoned", "stones"],
      intro: stoning.intro,
      inference: "",
      plain_note: "",
      verse_ids: stoning.stoning_ids,
      checklist: stoning.ledger.rows.map(function (row) {
        return {
          id: row.id,
          label: row.label,
          claim: row.claim,
          summary: row.summary,
          sara_label: row.sara_label || "",
          sara_reading: row.sara_reading || "",
          verse_ids: row.verse_ids || []
        };
      })
    },
    {
      id: "blood",
      title: "Blood",
      preset: "Blood",
      query: "blood",
      keywords: ["blood"],
      intro: "",
      inference: "",
      plain_note: "",
      verse_ids: [],
      checklist: []
    },
    {
      id: "bread",
      title: "Bread",
      preset: "Bread",
      query: "bread",
      keywords: ["bread", "manna"],
      intro: "",
      inference: "",
      plain_note: "",
      verse_ids: [],
      checklist: []
    },
    {
      id: "ruth",
      title: "Lot, Moab, and Ruth",
      preset: "Ruth",
      query: "ruth",
      keywords: ["ruth", "lot", "moab"],
      intro: "",
      inference: "",
      plain_note: "No curated study write-up is stored for Ruth. The connections below are the proposed Lot, Moab, Ruth chain. They quote the KJV verses they cite. Sara has not approved the classification. The verses do not say that Moab begat Ruth.",
      verse_ids: ["Genesis.19.36", "Genesis.19.37", "Ruth.1.4", "Ruth.1.22"],
      checklist: []
    },
    {
      id: "rock",
      title: graph.explained_by["Rock / Stones"].title,
      preset: "Rock",
      query: "rock",
      keywords: ["rock", "stone", "stones"],
      intro: graph.explained_by["Rock / Stones"].lead_observation,
      inference: graph.explained_by["Rock / Stones"].interpretation,
      plain_note: "",
      verse_ids: [],
      checklist: []
    },
    {
      id: "death",
      title: graph.explained_by["Death in General"].title,
      preset: "Death",
      query: "death",
      keywords: ["death"],
      intro: graph.explained_by["Death in General"].observation,
      inference: graph.explained_by["Death in General"].interpretation,
      plain_note: "",
      verse_ids: [],
      checklist: []
    },
    {
      id: "infant-death",
      title: graph.explained_by["Infant Death"].title,
      preset: "Infant death",
      query: "infant death",
      keywords: ["infant death", "infant"],
      intro: graph.explained_by["Infant Death"].observation,
      inference: graph.explained_by["Infant Death"].interpretation,
      plain_note: "",
      verse_ids: [],
      checklist: []
    },
    {
      id: "samson-david",
      title: helix.title,
      preset: "Samson + David",
      query: "samson + david",
      keywords: ["samson", "david"],
      intro: helix.blurb,
      inference: "",
      plain_note: helix.pair_note,
      verse_ids: [],
      checklist: []
    }
  ];

  const patterns = [
    { id: "lot_moab_ruth", title: "Lot, Moab, Ruth", status: STATUS, summary: "Two connections: Lot to Moab, then Moab to Ruth. The verses name Moab as the son of Lot’s daughter and the father of the Moabites, and they call Ruth a woman of Moab. They do not say Moab begat Ruth." },
    { id: "uriah_literary_loop", title: "Uriah literary loop", status: STATUS, summary: "The Bible in a Year page already calls the return from Uriah’s name on the roster to the letter in 2 Samuel 11 a literary loop. These two connections copy that path." },
    { id: "stoning_judicial_sentence", title: "Judicial stoning", status: STATUS, summary: "The Stonings companion’s picture of a stoning carried out as a sentence under the Law. A deviation is a passage that companion already calls a counter-case or a misuse." },
    { id: "rock", title: "Rock connections", status: STATUS, summary: "Verses the project already files as rock connections. The class Typology is the project’s existing label." }
  ];
  sayingIds.forEach(function (sayingId) {
    const sample = (byRole[sayingId + "\u0000john_saying"] || [])[0];
    patterns.push({
      id: sayingId,
      title: sample ? sample.saying : sayingId,
      status: STATUS,
      summary: "Old Testament verses this project already lists as echoes of this saying, each joined to the saying’s own verses. The class Typology is the project’s existing label."
    });
  });

  const schemaJson = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "scripture-ripples-deep-study.schema.json",
    title: "Deep Study edges and deviations",
    $defs: {
      evidence_class: { enum: schema.EVIDENCE },
      review_status: { enum: schema.REVIEW },
      relationship: { enum: schema.RELATIONSHIPS },
      op: { enum: schema.OPS },
      changelog_entry: {
        type: "object",
        additionalProperties: false,
        required: ["version", "op", "date", "note"],
        properties: {
          version: { type: "integer", minimum: 1 },
          op: { $ref: "#/$defs/op" },
          date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
          note: { type: "string", minLength: 1 }
        }
      },
      verbatim: {
        type: "object",
        additionalProperties: false,
        required: ["ref", "token"],
        properties: { ref: { type: "string" }, token: { type: "string", minLength: 1 } }
      },
      edge: {
        type: "object",
        additionalProperties: false,
        required: schema.EDGE_FIELDS,
        properties: {
          id: { type: "string" },
          record_type: { const: "edge" },
          from: { type: "string" },
          to: { type: "string" },
          relationship: { $ref: "#/$defs/relationship" },
          pattern_id: { type: "string" },
          evidence_class: { $ref: "#/$defs/evidence_class" },
          source_passages: { type: "array", minItems: 1, items: { type: "string" } },
          verbatim_support: { type: "array", minItems: 1, items: { $ref: "#/$defs/verbatim" } },
          review_status: { $ref: "#/$defs/review_status" },
          topics: { type: "array", items: { type: "string" } },
          changelog: { type: "array", minItems: 1, items: { $ref: "#/$defs/changelog_entry" } },
          version: { type: "integer", minimum: 1 }
        }
      },
      deviation: {
        type: "object",
        additionalProperties: false,
        required: schema.DEVIATION_FIELDS,
        properties: {
          id: { type: "string" },
          record_type: { const: "deviation" },
          title: { type: "string" },
          category: { type: "string" },
          deviates_from: { type: "string", minLength: 1 },
          reason: { type: "string", minLength: 1 },
          observation: { type: "string" },
          evidence_class: { $ref: "#/$defs/evidence_class" },
          source_passages: { type: "array", minItems: 1, items: { type: "string" } },
          verbatim_support: { type: "array", minItems: 1, items: { $ref: "#/$defs/verbatim" } },
          review_status: { $ref: "#/$defs/review_status" },
          topics: { type: "array", minItems: 1, items: { type: "string" } },
          changelog: { type: "array", minItems: 1, items: { $ref: "#/$defs/changelog_entry" } },
          version: { type: "integer", minimum: 1 }
        }
      }
    }
  };

  fs.writeFileSync(path.join(outDir, "edges.json"), JSON.stringify({ schema_version: 1, edges: edges }, null, 2) + "\n");
  fs.writeFileSync(path.join(outDir, "deviations.json"), JSON.stringify({ schema_version: 1, deviations: deviations }, null, 2) + "\n");
  fs.writeFileSync(path.join(outDir, "records.json"), JSON.stringify({ schema_version: 1, records: records }, null, 2) + "\n");
  fs.writeFileSync(path.join(outDir, "studies.json"), JSON.stringify({ schema_version: 1, studies: studies }, null, 2) + "\n");
  fs.writeFileSync(path.join(outDir, "catalog.json"), JSON.stringify({ schema_version: 1, status: STATUS, entries: catalog }, null, 2) + "\n");
  fs.writeFileSync(path.join(outDir, "patterns.json"), JSON.stringify({ schema_version: 1, patterns: patterns }, null, 2) + "\n");
  fs.writeFileSync(path.join(outDir, "gold-standard.json"), JSON.stringify({
    pattern_id: "lot_moab_ruth",
    status: STATUS,
    edges: edges.filter(function (item) { return item.pattern_id === "lot_moab_ruth"; })
  }, null, 2) + "\n");
  fs.writeFileSync(path.join(outDir, "schema.json"), JSON.stringify(schemaJson, null, 2) + "\n");
  fs.writeFileSync(path.join(root, "docs/REVIEW-QUEUE.md"), queue.renderQueue(edges, deviations, patterns));
  console.log("edges", edges.length, "deviations", deviations.length, "records", records.length);
}

main();
