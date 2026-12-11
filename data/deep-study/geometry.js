"use strict";

// Shape checks for recorded edges. Rejected edges are ignored.
// The wording of each rule is the proposal in docs/PATTERNS.md.

function usable(edges) {
  return (edges || []).filter(function (edge) {
    return edge && edge.review_status !== "rejected";
  });
}

function isLoop(edges) {
  const path = [];
  usable(edges).forEach(function (edge) {
    if (!path.length || path[path.length - 1] === edge.from) {
      if (!path.length) path.push(edge.from);
      path.push(edge.to);
    }
  });
  const seen = new Map();
  for (let i = 0; i < path.length; i += 1) {
    if (seen.has(path[i])) {
      const earlier = seen.get(path[i]);
      const between = path.slice(earlier + 1, i);
      if (between.some(function (step) { return step !== path[i]; })) return true;
    } else {
      seen.set(path[i], i);
    }
  }
  return false;
}

function coneFrom(center, edges) {
  return usable(edges).filter(function (edge) {
    return edge.from === center;
  });
}

function yIntersections(edges) {
  const list = usable(edges);
  const found = [];
  function add(kind, point, ends) {
    if (ends.length < 2) return;
    found.push({ kind: kind, point: point, ends: ends.slice().sort() });
  }
  const arrivals = new Map();
  const departures = new Map();
  list.forEach(function (edge) {
    if (!arrivals.has(edge.to)) arrivals.set(edge.to, new Set());
    arrivals.get(edge.to).add(edge.from);
    if (!departures.has(edge.from)) departures.set(edge.from, new Set());
    departures.get(edge.from).add(edge.to);
  });
  arrivals.forEach(function (froms, point) {
    add("meeting", point, Array.from(froms));
  });
  departures.forEach(function (tos, point) {
    add("branch", point, Array.from(tos));
  });
  return found;
}

module.exports = {
  isLoop: isLoop,
  coneFrom: coneFrom,
  yIntersections: yIntersections
};
