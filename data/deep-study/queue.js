"use strict";

const RELATION_PLAIN = {
  genealogical: "a family or people connection",
  typological_echo: "a connection this project already marked as a traditional echo",
  rock_connection: "a verse this project already filed under Rock",
  literary_return: "a return to a passage already read, as the project describes a literary loop"
};

const EVIDENCE_PLAIN = {
  TEXT: "Text. The cited words are in the KJV verses.",
  INFERENCE: "Inference. A reading, not the verse itself.",
  TYPOLOGY: "Typology. A traditional connection this project already recorded."
};

function byPattern(edges) {
  const groups = new Map();
  edges.forEach(function (edge) {
    if (!groups.has(edge.pattern_id)) groups.set(edge.pattern_id, []);
    groups.get(edge.pattern_id).push(edge);
  });
  return groups;
}

function patternTitle(patterns, id) {
  const found = (patterns || []).find(function (pattern) { return pattern.id === id; });
  if (!found) return id;
  return found.title + " (" + id + ")";
}

function renderQueue(edges, deviations, patterns) {
  const lines = [];
  const pending = (edges || []).filter(function (edge) { return edge.review_status === "unreviewed"; });
  const deviationsPending = deviations || [];
  lines.push("# Review queue");
  lines.push("");
  lines.push("This list is for Sara. Every item is Proposed. Nothing here is approved.");
  lines.push("");
  lines.push("To approve or reject an item, its review status in the data file has to change to reviewed or rejected, with a new changelog line saying why. This page does not save that decision by itself.");
  lines.push("");
  lines.push("Allowed review values: unreviewed, reviewed, rejected.");
  lines.push("");
  lines.push("## Unreviewed connections");
  lines.push("");
  lines.push("Count: " + pending.length);
  lines.push("");
  if (!pending.length) {
    lines.push("No unreviewed connection is waiting.");
    lines.push("");
  } else {
    byPattern(pending).forEach(function (group, id) {
      lines.push("### " + patternTitle(patterns, id));
      lines.push("");
      const pattern = (patterns || []).find(function (item) { return item.id === id; });
      lines.push("Decision status: " + (pattern && pattern.status ? pattern.status : "Proposed - awaiting Sara"));
      if (pattern && pattern.summary) lines.push(pattern.summary);
      lines.push("");
      group.forEach(function (edge) {
        lines.push("- " + edge.from + " → " + edge.to + " (`" + edge.id + "`)");
        lines.push("  - Relationship: " + edge.relationship + " (" + (RELATION_PLAIN[edge.relationship] || edge.relationship) + ")");
        lines.push("  - Evidence: " + edge.evidence_class + ". " + (EVIDENCE_PLAIN[edge.evidence_class] || ""));
        lines.push("  - Passages: " + edge.source_passages.join("; "));
        lines.push("  - Review: " + edge.review_status);
      });
      lines.push("");
    });
  }
  lines.push("## Deviations");
  lines.push("");
  lines.push("Count: " + deviationsPending.length);
  lines.push("");
  lines.push("A deviation is a passage the existing notes already set aside from a pattern. This list does not add new ones. A topic with none shows a plain note in Deep Study instead of a made-up example.");
  lines.push("");
  if (!deviationsPending.length) {
    lines.push("No deviation is recorded.");
    lines.push("");
  } else {
    deviationsPending.forEach(function (record) {
      lines.push("### " + record.title);
      lines.push("");
      lines.push("- Id: `" + record.id + "`");
      lines.push("- Departs from: " + record.deviates_from);
      lines.push("- Reason already in the notes: " + record.reason);
      lines.push("- Evidence: " + record.evidence_class + ". " + (EVIDENCE_PLAIN[record.evidence_class] || ""));
      lines.push("- Passages: " + record.source_passages.join("; "));
      lines.push("- Group in the companion: " + record.category);
      lines.push("- Review: " + record.review_status);
      lines.push("");
    });
  }
  lines.push("## Topics with no deviation");
  lines.push("");
  lines.push("Any topic that is not named above has no recorded deviation. Deep Study says that on the topic itself. The empty list is intentional.");
  lines.push("");
  return lines.join("\n");
}

module.exports = { renderQueue: renderQueue };
