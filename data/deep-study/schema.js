"use strict";

// Checks Deep Study edges and deviations. No verse text is stored here.
// A caller passes a map of KJV refs and a set of known catalog ids.

const EVIDENCE = ["TEXT", "INFERENCE", "TYPOLOGY"];
const REVIEW = ["unreviewed", "reviewed", "rejected"];
const RELATIONSHIPS = ["genealogical", "typological_echo", "rock_connection", "literary_return"];
const OPS = [
  "propose_edge", "change_edge", "reject_edge", "delete_edge",
  "propose_deviation", "change_deviation", "reject_deviation", "delete_deviation"
];
const RECORD_TYPES = ["edge", "deviation"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const VERSE_REF = /^(.+) (\d+):(\d+)$/;

const EDGE_FIELDS = [
  "id", "record_type", "from", "to", "relationship", "pattern_id",
  "evidence_class", "source_passages", "verbatim_support", "review_status",
  "topics", "changelog", "version"
];

const DEVIATION_FIELDS = [
  "id", "record_type", "title", "category", "deviates_from", "reason",
  "observation", "evidence_class", "source_passages", "verbatim_support",
  "review_status", "topics", "changelog", "version"
];

function isVerseRef(value) {
  return typeof value === "string" && VERSE_REF.test(value);
}

function duplicateKey(edge) {
  return [edge.from, edge.to, edge.relationship, edge.pattern_id].join("\u0000");
}

function checkChangelog(record, errors, where) {
  if (!Array.isArray(record.changelog) || record.changelog.length === 0) {
    errors.push(where + " needs a changelog with at least the proposal");
    return;
  }
  record.changelog.forEach(function (entry, index) {
    const place = where + " changelog " + (index + 1);
    if (!entry || typeof entry !== "object") {
      errors.push(place + " is not an object");
      return;
    }
    if (entry.version !== index + 1) errors.push(place + " version must be " + (index + 1));
    if (!OPS.includes(entry.op)) errors.push(place + " has an unknown op");
    if (typeof entry.date !== "string" || !DATE.test(entry.date)) errors.push(place + " needs a YYYY-MM-DD date");
    if (typeof entry.note !== "string" || !entry.note.trim()) errors.push(place + " needs a note");
  });
  if (record.version !== record.changelog.length) {
    errors.push(where + " version must match the changelog length");
  }
}

function checkPassages(record, ctx, errors, where) {
  if (!Array.isArray(record.source_passages) || record.source_passages.length === 0) {
    errors.push(where + " is missing source passages");
    return;
  }
  const seen = new Set();
  record.source_passages.forEach(function (ref) {
    if (!isVerseRef(ref)) {
      errors.push(where + " source passage is not a verse ref: " + ref);
      return;
    }
    if (!ctx.verses || !ctx.verses.has(ref)) {
      errors.push(where + " source passage is not in the KJV: " + ref);
      return;
    }
    seen.add(ref);
  });
  if (!Array.isArray(record.verbatim_support)) {
    errors.push(where + " is missing verbatim support");
    return;
  }
  const covered = new Set();
  record.verbatim_support.forEach(function (item) {
    if (!item || typeof item.ref !== "string" || typeof item.token !== "string" || !item.token) {
      errors.push(where + " has a verbatim support item without a ref and token");
      return;
    }
    if (!seen.has(item.ref)) {
      errors.push(where + " verbatim ref is not one of its source passages: " + item.ref);
      return;
    }
    const text = ctx.verses.get(item.ref);
    if (typeof text !== "string" || !text.includes(item.token)) {
      errors.push(where + " marks evidence " + record.evidence_class + " but \"" + item.token + "\" is not verbatim in " + item.ref);
    } else {
      covered.add(item.ref);
    }
  });
  record.source_passages.forEach(function (ref) {
    if (seen.has(ref) && !covered.has(ref)) {
      errors.push(where + " cites " + ref + " without a verbatim token from that verse");
    }
  });
}

function checkEndpoint(value, ctx, errors, where) {
  if (typeof value !== "string" || !value.trim()) {
    errors.push(where + " is empty");
    return;
  }
  if (isVerseRef(value)) {
    if (!ctx.verses || !ctx.verses.has(value)) errors.push(where + " is not a real KJV verse: " + value);
    return;
  }
  if (!ctx.catalog || !ctx.catalog.has(value)) errors.push(where + " is not a known passage or catalog id: " + value);
}

function validateEdge(edge, ctx, siblings) {
  const errors = [];
  const where = "Edge " + (edge && edge.id ? edge.id : "(no id)");
  if (!edge || typeof edge !== "object") return [where + " is not an object"];
  Object.keys(edge).forEach(function (field) {
    if (!EDGE_FIELDS.includes(field)) errors.push(where + " has unknown field " + field);
  });
  EDGE_FIELDS.forEach(function (field) {
    if (edge[field] === undefined) errors.push(where + " is missing " + field);
  });
  if (edge.record_type !== "edge") errors.push(where + " record_type must be edge");
  if (!RELATIONSHIPS.includes(edge.relationship)) errors.push(where + " relationship is not allowed: " + edge.relationship);
  if (typeof edge.pattern_id !== "string" || !edge.pattern_id.trim()) errors.push(where + " needs a pattern id");
  if (!EVIDENCE.includes(edge.evidence_class)) errors.push(where + " evidence class is not allowed: " + edge.evidence_class);
  if (!REVIEW.includes(edge.review_status)) errors.push(where + " review status is not allowed: " + edge.review_status);
  if (!Array.isArray(edge.topics) || edge.topics.some(function (topic) { return typeof topic !== "string" || !topic.trim(); })) {
    errors.push(where + " topics must be a list of words");
  }
  checkEndpoint(edge.from, ctx, errors, where + " from");
  checkEndpoint(edge.to, ctx, errors, where + " to");
  if (edge.from === edge.to) errors.push(where + " from and to are the same");
  checkPassages(edge, ctx, errors, where);
  checkChangelog(edge, errors, where);
  if (siblings) {
    const key = duplicateKey(edge);
    siblings.forEach(function (other) {
      if (other !== edge && other.id !== edge.id && duplicateKey(other) === key) {
        errors.push(where + " duplicates " + other.id);
      }
    });
  }
  return errors;
}

function validateDeviation(record, ctx) {
  const errors = [];
  const where = "Deviation " + (record && record.id ? record.id : "(no id)");
  if (!record || typeof record !== "object") return [where + " is not an object"];
  Object.keys(record).forEach(function (field) {
    if (!DEVIATION_FIELDS.includes(field)) errors.push(where + " has unknown field " + field);
  });
  DEVIATION_FIELDS.forEach(function (field) {
    if (record[field] === undefined) errors.push(where + " is missing " + field);
  });
  if (record.record_type !== "deviation") errors.push(where + " record_type must be deviation");
  if (typeof record.title !== "string" || !record.title.trim()) errors.push(where + " needs a title");
  if (typeof record.deviates_from !== "string" || !record.deviates_from.trim()) {
    errors.push(where + " must name the pattern it departs from");
  }
  if (typeof record.reason !== "string" || !record.reason.trim()) errors.push(where + " needs a short reason");
  if (typeof record.observation !== "string") errors.push(where + " observation must be a string");
  if (typeof record.category !== "string") errors.push(where + " category must be a string");
  if (!EVIDENCE.includes(record.evidence_class)) errors.push(where + " evidence class is not allowed");
  if (!REVIEW.includes(record.review_status)) errors.push(where + " review status is not allowed");
  if (!Array.isArray(record.topics) || !record.topics.length) errors.push(where + " needs topics");
  checkPassages(record, ctx, errors, where);
  checkChangelog(record, errors, where);
  return errors;
}

function validateCollection(edges, deviations, ctx) {
  const errors = [];
  const ids = new Set();
  (edges || []).forEach(function (edge) {
    if (edge && ids.has(edge.id)) errors.push("Duplicate id " + edge.id);
    if (edge && edge.id) ids.add(edge.id);
    validateEdge(edge, ctx, edges).forEach(function (error) { errors.push(error); });
  });
  (deviations || []).forEach(function (record) {
    if (record && ids.has(record.id)) errors.push("Duplicate id " + record.id);
    if (record && record.id) ids.add(record.id);
    validateDeviation(record, ctx).forEach(function (error) { errors.push(error); });
  });
  return errors;
}

function baseChangelog(op, date, note) {
  return [{ version: 1, op: op, date: date, note: note }];
}

function proposeEdge(input, ctx, edges) {
  const edge = {
    id: input.id,
    record_type: "edge",
    from: input.from,
    to: input.to,
    relationship: input.relationship,
    pattern_id: input.pattern_id,
    evidence_class: input.evidence_class,
    source_passages: input.source_passages,
    verbatim_support: input.verbatim_support,
    review_status: input.review_status || "unreviewed",
    topics: input.topics || [],
    changelog: input.changelog || baseChangelog("propose_edge", input.date, input.note || "Proposed."),
    version: input.version || 1
  };
  if (!input.changelog) edge.version = 1;
  const errors = validateEdge(edge, ctx, edges);
  return { edge: errors.length ? null : edge, errors: errors };
}

function applyOps(ops, ctx) {
  const edges = [];
  const deviations = [];
  const deleted = [];
  const errors = [];
  (ops || []).forEach(function (op) {
    if (!op || !OPS.includes(op.op)) {
      errors.push("Unknown op");
      return;
    }
    if (op.op === "propose_edge") {
      const result = proposeEdge(op, ctx, edges);
      result.errors.forEach(function (error) { errors.push(error); });
      if (result.edge) {
        if (edges.some(function (edge) { return edge.id === result.edge.id; })) errors.push("Duplicate id " + result.edge.id);
        else edges.push(result.edge);
      }
      return;
    }
    if (op.op === "propose_deviation") {
      const record = Object.assign({}, op, {
        record_type: "deviation",
        review_status: op.review_status || "unreviewed",
        changelog: op.changelog || baseChangelog("propose_deviation", op.date, op.note || "Proposed."),
        version: op.version || 1
      });
      delete record.op;
      delete record.date;
      delete record.note;
      const found = validateDeviation(record, ctx);
      found.forEach(function (error) { errors.push(error); });
      if (!found.length) deviations.push(record);
      return;
    }
    const list = edges.some(function (edge) { return edge.id === op.id; }) ? edges : deviations;
    const current = list.find(function (record) { return record.id === op.id; });
    if (!current) {
      errors.push("No record " + op.id + " for " + op.op);
      return;
    }
    if (typeof op.reason !== "string" || !op.reason.trim()) {
      errors.push(op.op + " " + op.id + " needs a reason");
      return;
    }
    if (typeof op.date !== "string" || !DATE.test(op.date)) {
      errors.push(op.op + " " + op.id + " needs a date");
      return;
    }
    if (op.op === "delete_edge" || op.op === "delete_deviation") {
      const next = Object.assign({}, current);
      next.changelog = current.changelog.concat([{
        version: current.changelog.length + 1,
        op: op.op,
        date: op.date,
        note: op.reason
      }]);
      next.version = next.changelog.length;
      deleted.push(next);
      const index = list.indexOf(current);
      list.splice(index, 1);
      return;
    }
    if (op.op === "reject_edge" || op.op === "reject_deviation") {
      current.review_status = "rejected";
      current.changelog = current.changelog.concat([{
        version: current.changelog.length + 1,
        op: op.op,
        date: op.date,
        note: op.reason
      }]);
      current.version = current.changelog.length;
      return;
    }
    if (op.op === "change_edge" || op.op === "change_deviation") {
      const patch = op.patch || {};
      const forbidden = ["id", "record_type", "from", "to", "changelog", "version"];
      if (forbidden.some(function (key) { return Object.prototype.hasOwnProperty.call(patch, key); })) {
        errors.push(op.op + " " + op.id + " cannot change identity fields");
        return;
      }
      const next = Object.assign({}, current, patch);
      next.changelog = current.changelog.concat([{
        version: current.changelog.length + 1,
        op: op.op,
        date: op.date,
        note: op.reason
      }]);
      next.version = next.changelog.length;
      const found = next.record_type === "deviation" ? validateDeviation(next, ctx) : validateEdge(next, ctx, edges.filter(function (edge) { return edge !== current; }));
      if (found.length) {
        found.forEach(function (error) { errors.push(error); });
        return;
      }
      Object.keys(current).forEach(function (key) { delete current[key]; });
      Object.assign(current, next);
    }
  });
  return { edges: edges, deviations: deviations, deleted: deleted, errors: errors };
}

function activeEdges(edges) {
  return (edges || []).filter(function (edge) {
    return edge.review_status !== "rejected";
  });
}

module.exports = {
  EVIDENCE: EVIDENCE,
  REVIEW: REVIEW,
  RELATIONSHIPS: RELATIONSHIPS,
  OPS: OPS,
  RECORD_TYPES: RECORD_TYPES,
  EDGE_FIELDS: EDGE_FIELDS,
  DEVIATION_FIELDS: DEVIATION_FIELDS,
  isVerseRef: isVerseRef,
  duplicateKey: duplicateKey,
  validateEdge: validateEdge,
  validateDeviation: validateDeviation,
  validateCollection: validateCollection,
  applyOps: applyOps,
  activeEdges: activeEdges
};
