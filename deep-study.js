(function () {
  "use strict";

  const RECENT_KEY = "scripture-ripples.deep-study.recent";
  const PAGE_SIZE = 8;
  const data = {};
  let rows = null;
  let kjvPromise = null;
  let byId = null;
  let searchToken = 0;

  const RELATION = {
    genealogical: "Family or people",
    typological_echo: "Typological echo",
    rock_connection: "Rock connection",
    literary_return: "Literary return"
  };
  const REVIEW = {
    unreviewed: "Not yet reviewed",
    reviewed: "Reviewed",
    rejected: "Rejected"
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function chip(className, text) {
    const names = { TEXT: "tag tag-text", INFERENCE: "tag tag-inf", TYPOLOGY: "tag tag-typo", DEVIATION: "tag tag-dev" };
    return el("span", names[className] || "tag", text);
  }

  async function loadJson(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(url);
    return response.json();
  }

  function loadKjv() {
    if (rows) return Promise.resolve(rows);
    if (kjvPromise) return kjvPromise;
    kjvPromise = decodeKjv().catch(function (error) {
      kjvPromise = null;
      throw error;
    });
    return kjvPromise;
  }

  function decodeKjv() {
    return new Promise(function (resolve, reject) {
      const script = document.createElement("script");
      script.src = "data/kjv.js";
      script.onload = function () {
        try {
        const encoded = script.scriptureRipplesPacked;
        script.remove();
        if (typeof encoded !== "string") {
          reject(new Error("KJV"));
          return;
        }
        const binary = atob(encoded);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
        new Response(stream).text().then(function (text) {
          const books = JSON.parse(text);
          rows = [];
          byId = new Map();
          books.forEach(function (chapters, bookIndex) {
            const book = data.canon[bookIndex];
            chapters.forEach(function (chapter, chapterIndex) {
              chapter.forEach(function (verseText, verseIndex) {
                const ref = book + " " + (chapterIndex + 1) + ":" + (verseIndex + 1);
                const id = book + "." + (chapterIndex + 1) + "." + (verseIndex + 1);
                const row = {
                  id: id,
                  ref: ref,
                  text: verseText,
                  book: book,
                  ot: bookIndex < 39,
                  words: " " + verseText.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " "
                };
                rows.push(row);
                byId.set(id, row);
                byId.set(ref, row);
              });
            });
          });
          resolve(rows);
        }).catch(reject);
        } catch (error) {
          reject(error);
        }
      };
      script.onerror = function () {
        script.remove();
        reject(new Error("KJV"));
      };
      document.head.append(script);
    });
  }

  function termsOf(query) {
    const seen = new Set();
    return query.toLowerCase().split("+").map(function (part) {
      return part.replace(/[^\p{L}\p{N}\s]+/gu, " ").replace(/\s+/g, " ").trim();
    }).filter(function (term) {
      if (!term || seen.has(term)) return false;
      seen.add(term);
      return true;
    });
  }

  function isPlusQuery(query) {
    return query.indexOf("+") !== -1 && termsOf(query).length >= 2;
  }

  /* Verses that contain every term, counted once by reference. */
  function sharedVerses(hits) {
    if (!hits.length) return [];
    return hits[0].filter(function (row) {
      return hits.every(function (list) {
        return list.some(function (other) { return other.ref === row.ref; });
      });
    }).filter(function (row, index, list) {
      return list.findIndex(function (other) { return other.ref === row.ref; }) === index;
    });
  }

  /* Every verse shown for the query, counted once by reference. */
  function uniqueVerseCount(gathered, groups) {
    const refs = new Set();
    gathered.forEach(function (id) {
      const row = byId.get(id);
      refs.add(row ? row.ref : id);
    });
    groups.forEach(function (group) {
      group.rows.forEach(function (row) { refs.add(row.ref); });
    });
    return refs.size;
  }

  function recordVerses(term) {
    const refs = new Set();
    data.records.records.forEach(function (record) {
      if (!(record.topics || []).includes(term)) return;
      (record.parts || []).forEach(function (part) {
        (part.verse_ids || []).forEach(function (id) {
          const row = byId.get(id);
          refs.add(row ? row.ref : id);
        });
      });
    });
    return refs;
  }

  /* Recorded connections that join records tagged with every term:
     an edge whose topics name every term, or an edge that touches a
     verse of a record tagged with each term. */
  function connectionsBetween(terms) {
    const sets = terms.map(recordVerses);
    return data.edges.edges.filter(function (edge) {
      if (edge.review_status === "rejected") return false;
      const topics = edge.topics || [];
      if (terms.every(function (term) { return topics.includes(term); })) return true;
      const ends = new Set([edge.from, edge.to].concat(edge.source_passages || []));
      return sets.every(function (refs) {
        return Array.from(refs).some(function (ref) { return ends.has(ref); });
      });
    });
  }

  function reviewMark(status) {
    const marks = {
      reviewed: ["✓", "Reviewed", "status-reviewed"],
      rejected: ["×", "Rejected", "status-rejected"]
    };
    const mark = marks[status] || ["◌", "Proposed", "status-proposed"];
    const node = el("span", "status " + mark[2]);
    node.append(el("span", "status-symbol", mark[0] + " "), document.createTextNode(mark[1]));
    return node;
  }

  function verseNode(row) {
    const block = el("div", "verse");
    const ref = el("div", "ref");
    ref.append(chip("TEXT", "Text"), document.createTextNode(row.ref));
    block.append(ref, el("div", "", row.text));
    return block;
  }

  function missingVerse(id) {
    return el("p", "empty", "The bundled King James text has no verse for " + id + ".");
  }

  function versesFor(ids) {
    const wrap = document.createDocumentFragment();
    (ids || []).forEach(function (id) {
      const row = byId && byId.get(id);
      wrap.append(row ? verseNode(row) : missingVerse(id));
    });
    return wrap;
  }

  function paged(parent, items, render, label) {
    const shown = { n: Math.min(PAGE_SIZE, items.length) };
    function draw() {
      const list = el("div");
      items.slice(0, shown.n).forEach(function (item) { list.append(render(item)); });
      parent.replaceChildren(list);
      if (shown.n < items.length) {
        const more = el("button", "more", "Show " + (items.length - shown.n) + " more " + label);
        more.type = "button";
        more.addEventListener("click", function () {
          shown.n = Math.min(items.length, shown.n + 20);
          draw();
        });
        parent.append(more);
      }
    }
    draw();
  }

  function readRecent() {
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
      return Array.isArray(saved) ? saved.filter(function (item) { return typeof item === "string"; }).slice(0, 8) : [];
    } catch (error) {
      return [];
    }
  }

  function saveRecent(query) {
    try {
      const next = [query].concat(readRecent().filter(function (item) { return item.toLowerCase() !== query.toLowerCase(); })).slice(0, 8);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch (error) {
      /* The search still works when storage is blocked. */
    }
  }

  function renderChips(host, items, onPick) {
    host.replaceChildren();
    items.forEach(function (item) {
      const button = el("button", "chip", item.label);
      button.type = "button";
      button.addEventListener("click", function () { onPick(item.value); });
      host.append(button);
    });
  }

  function endpointLabel(value) {
    const row = byId && byId.get(value);
    if (row) return row.ref;
    const entry = (data.catalog.entries || []).find(function (item) { return item.id === value; });
    return entry ? entry.label : value;
  }

  function patternOf(id) {
    return (data.patterns.patterns || []).find(function (pattern) { return pattern.id === id; });
  }

  function connectionCard(edge) {
    const fromRow = byId.get(edge.from);
    const toRow = byId.get(edge.to);
    const spans = fromRow && toRow && fromRow.ot !== toRow.ot;
    const card = el("article", spans ? "pair span" : "pair");
    function side(title, value) {
      const column = el("div");
      column.append(el("h3", "", title));
      const row = byId.get(value);
      if (row) column.append(verseNode(row));
      else column.append(el("p", "", endpointLabel(value)));
      return column;
    }
    const leftTitle = fromRow ? (fromRow.ot ? "Old Testament" : "New Testament") : "From";
    const rightTitle = toRow ? (toRow.ot ? "Old Testament" : "New Testament") : "To";
    card.append(side(leftTitle, edge.from));
    if (spans) card.append(el("div", "arrow", "→"));
    card.append(side(rightTitle, edge.to));
    const meta = el("p", "meta");
    meta.append(
      chip(edge.evidence_class, edge.evidence_class === "TEXT" ? "Text" : edge.evidence_class === "INFERENCE" ? "Inference" : "Typology"),
      document.createTextNode((RELATION[edge.relationship] || edge.relationship) + " · "),
      reviewMark(edge.review_status)
    );
    card.append(meta);
    if (!(fromRow && toRow)) {
      const passages = el("div");
      edge.source_passages.forEach(function (ref) {
        const row = byId.get(ref);
        passages.append(row ? verseNode(row) : missingVerse(ref));
      });
      card.append(passages);
    }
    return card;
  }

  function recordCard(record, open) {
    const details = el("details", "record");
    if (open) details.open = true;
    const summary = el("summary", "", record.title);
    details.append(summary);
    const body = el("div");
    if (record.category) body.append(el("p", "meta", record.category));
    if (record.outcome) body.append(el("p", "", record.outcome));
    (record.labels || []).forEach(function (label) {
      body.append(chip(label, label === "TEXT" ? "Text" : label === "INFERENCE" ? "Inference" : "Typology"));
    });
    (record.parts || []).forEach(function (part) {
      const block = el("div", "part");
      const heading = el("h4", "", part.heading);
      if (part.claim) heading.prepend(chip(part.claim, part.claim === "TEXT" ? "Text" : "Inference"));
      block.append(heading);
      if (part.observation) {
        const obs = el("p");
        obs.append(el("span", "tag", "Observation"), document.createTextNode(" " + part.observation));
        block.append(obs);
      }
      if (part.verse_ids && part.verse_ids.length) block.append(versesFor(part.verse_ids));
      if (part.inference) {
        const inf = el("p");
        inf.append(chip("INFERENCE", "Inference"), document.createTextNode(part.inference));
        block.append(inf);
      }
      body.append(block);
    });
    details.append(body);
    return details;
  }

  function deviationCard(record, open) {
    const details = el("details", "record");
    if (open) details.open = true;
    details.append(el("summary", "", record.title));
    const body = el("div");
    body.append(el("p", "meta", record.category || ""));
    const reason = el("p");
    reason.append(chip("DEVIATION", "Deviation"), document.createTextNode(record.reason));
    body.append(reason);
    body.append(el("p", "", "Departs from the pattern " + record.deviates_from + ". " + (REVIEW[record.review_status] || "")));
    const evidence = el("p");
    evidence.append(chip(record.evidence_class, record.evidence_class === "INFERENCE" ? "Inference" : "Text"));
    body.append(evidence);
    if (record.observation) body.append(el("p", "", record.observation));
    record.source_passages.forEach(function (ref) {
      const row = byId.get(ref);
      body.append(row ? verseNode(row) : missingVerse(ref));
    });
    details.append(body);
    return details;
  }

  function matchedStudies(terms, query) {
    return data.studies.studies.filter(function (study) {
      return (study.keywords || []).some(function (keyword) { return terms.includes(keyword) || keyword === query; });
    });
  }

  function matchedRecords(terms, query) {
    return data.records.records.filter(function (record) {
      return (record.topics || []).some(function (topic) { return terms.includes(topic) || topic === query; });
    });
  }

  function matchedEdges(terms, verseIds) {
    return data.edges.edges.filter(function (edge) {
      if (edge.review_status === "rejected") return false;
      if ((edge.topics || []).some(function (topic) { return terms.includes(topic); })) return true;
      return (edge.source_passages || []).some(function (ref) { return verseIds.has(ref); });
    });
  }

  function matchedDeviations(terms) {
    return data.deviations.deviations.filter(function (record) {
      return (record.topics || []).some(function (topic) { return terms.includes(topic); });
    });
  }

  function wordHits(term) {
    const phrase = " " + term + " ";
    const book = data.canon.find(function (name) { return name.toLowerCase() === term; });
    return rows.filter(function (row) {
      return row.words.includes(phrase) || (book && row.book === book);
    });
  }

  function renderStudy(host, query) {
    const terms = termsOf(query);
    const studies = matchedStudies(terms, query);
    const records = matchedRecords(terms, query);
    const deviations = matchedDeviations(terms);
    const gathered = new Set();
    studies.forEach(function (study) { (study.verse_ids || []).forEach(function (id) { gathered.add(id); }); });
    const groups = terms.map(function (term) {
      return { term: term, rows: wordHits(term).filter(function (row) { return !gathered.has(row.id); }) };
    });
    const passageRefs = new Set();
    gathered.forEach(function (id) {
      const row = byId.get(id);
      if (row) passageRefs.add(row.ref);
    });
    groups.forEach(function (group) {
      group.rows.forEach(function (row) { passageRefs.add(row.ref); });
    });
    const edges = matchedEdges(terms, passageRefs);
    const prose = studies.some(function (study) {
      return study.intro || study.inference || study.plain_note || (study.checklist || []).length;
    });
    const plus = isPlusQuery(query);
    const studyBody = el("div", "study-body");

    host.replaceChildren();
    const head = el("section", "panel");
    head.id = "study-results";
    const title = studies.length === 1 ? studies[0].title : "“" + query + "”";
    head.append(el("h2", "", title));
    const counts = el("div", "counts");
    [
      ["Verses", uniqueVerseCount(gathered, groups)],
      ["Connections", edges.length],
      ["Records", records.length],
      ["Deviations", deviations.length]
    ].forEach(function (pair) {
      counts.append(el("span", "", pair[0] + " " + pair[1]));
    });
    head.append(counts);
    if (!prose && !records.length) {
      head.append(el("p", "note", edges.length
        ? "No curated study write-up is stored for this topic. The connections below are ones already recorded. Nothing new was written."
        : "No curated study is stored for this topic yet. No recorded connection matched it. The verses are the King James matches only."));
    }
    studies.forEach(function (study) {
      if (study.intro) studyBody.append(el("p", "", study.intro));
      if (study.plain_note) studyBody.append(el("p", "note", study.plain_note));
      if (study.inference) {
        const inf = el("p");
        inf.append(chip("INFERENCE", "Inference"), document.createTextNode(study.inference));
        studyBody.append(inf);
      }
      (study.checklist || []).forEach(function (row, index) {
        const block = el("div", "check");
        const heading = el("h3", "", (index + 1) + ". " + row.label);
        heading.prepend(chip(row.claim, row.claim === "TEXT" ? "Text" : row.claim === "TYPOLOGY" ? "Typology" : "Inference"));
        block.append(heading);
        if (row.verse_ids && row.verse_ids.length) block.append(versesFor(row.verse_ids));
        if (row.summary) block.append(el("p", "", row.summary));
        if (row.sara_reading) {
          const sara = el("p");
          sara.append(chip("INFERENCE", "Inference"), document.createTextNode((row.sara_label ? row.sara_label + " " : "") + row.sara_reading));
          block.append(sara);
        }
        studyBody.append(block);
      });
    });
    if (!plus) head.append.apply(head, Array.from(studyBody.childNodes));
    host.append(head);

    if (plus) {
      const meet = el("section", "panel");
      meet.id = "where-they-meet";
      const shared = sharedVerses(terms.map(wordHits));
      meet.append(el("h2", "", "Where they meet"));
      const names = terms.map(function (term) { return "“" + term + "”"; });
      const joined = names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
      if (shared.length) {
        meet.append(el("p", "group-label", (shared.length === 1 ? "1 verse contains " : shared.length + " verses contain ") + (terms.length === 2 ? "both " : "all of ") + joined));
        const box = el("div");
        paged(box, shared, verseNode, "verses");
        meet.append(box);
      } else {
        meet.append(el("p", "empty", terms.length === 2 ? "No verse contains both words." : "No verse contains all of these words."));
      }
      host.append(meet);
    }

    const versePanel = el("section", "panel");
    versePanel.id = "verses";
    versePanel.append(el("h2", "", "Verses"));
    if (gathered.size) {
      versePanel.append(el("p", "group-label", "Gathered for this study"));
      const box = el("div");
      paged(box, Array.from(gathered).map(function (id) { return byId.get(id) || { missing: id }; }), function (row) {
        return row.missing ? missingVerse(row.missing) : verseNode(row);
      }, "verses");
      versePanel.append(box);
    }
    groups.forEach(function (group) {
      const book = data.canon.find(function (name) { return name.toLowerCase() === group.term; });
      versePanel.append(el("p", "group-label", book ? "The book of " + book : "Verses containing “" + group.term + "”"));
      if (!group.rows.length) {
        versePanel.append(el("p", "empty", "No further verse contains that wording."));
        return;
      }
      const box = el("div");
      paged(box, group.rows, verseNode, "verses");
      versePanel.append(box);
    });
    host.append(versePanel);

    const linkPanel = el("section", "panel");
    linkPanel.id = "cross-links";
    const between = plus ? connectionsBetween(terms) : [];
    linkPanel.append(el("h2", "", "Recorded connections"));
    if (edges.length || between.length) linkPanel.append(el("p", "note", "Proposed connections have not been reviewed yet."));
    if (plus) {
      const names = terms.map(function (term) { return "“" + term + "”"; });
      const joined = names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
      linkPanel.append(el("p", "group-label", "Between records tagged " + joined + " · " + between.length));
      if (!between.length) {
        linkPanel.append(el("p", "empty", "No recorded connection joins records tagged " + joined + "."));
      } else {
        const box = el("div");
        paged(box, between, connectionCard, "connections");
        linkPanel.append(box);
      }
      const others = edges.filter(function (edge) { return between.indexOf(edge) === -1; });
      if (others.length) {
        linkPanel.append(el("p", "group-label", "Other recorded connections for either topic · " + others.length));
        const box = el("div");
        paged(box, others, connectionCard, "connections");
        linkPanel.append(box);
      }
    } else if (!edges.length) {
      linkPanel.append(el("p", "empty", "No recorded connection matched this topic."));
    } else {
      const seen = new Set();
      edges.forEach(function (edge) {
        if (seen.has(edge.pattern_id)) return;
        seen.add(edge.pattern_id);
        const pattern = patternOf(edge.pattern_id);
        if (pattern && pattern.summary) linkPanel.append(el("p", "note", pattern.summary + " Status: " + pattern.status));
      });
      const span = edges.filter(function (edge) {
        const from = byId.get(edge.from);
        const to = byId.get(edge.to);
        return from && to && from.ot !== to.ot;
      });
      const rest = edges.filter(function (edge) { return span.indexOf(edge) === -1; });
      if (span.length) {
        linkPanel.append(el("p", "group-label", "Old Testament and New Testament"));
        const box = el("div");
        paged(box, span, connectionCard, "connections");
        linkPanel.append(box);
      }
      if (rest.length) {
        linkPanel.append(el("p", "group-label", "Other recorded connections"));
        const box = el("div");
        paged(box, rest, connectionCard, "connections");
        linkPanel.append(box);
      }
    }
    host.append(linkPanel);

    if (plus && studyBody.childNodes.length) {
      const studyPanel = el("section", "panel");
      studyPanel.id = "curated-studies";
      studyPanel.append(el("h2", "", studies.length === 1 ? "Curated study" : "Curated studies"));
      studies.forEach(function (study) { studyPanel.append(el("p", "group-label", study.title)); });
      studyPanel.append(studyBody);
      host.append(studyPanel);
    }

    const recordPanel = el("section", "panel");
    recordPanel.id = "records";
    recordPanel.append(el("h2", "", "Records"));
    const filters = el("div", "chips");
    filters.setAttribute("role", "group");
    filters.setAttribute("aria-label", "Filter records");
    let current = "all";
    const filterDefs = [
      ["all", "All"],
      ["TEXT", "Text"],
      ["INFERENCE", "Inference"],
      ["TYPOLOGY", "Typology"],
      ["DEVIATION", "Deviation"]
    ];
    const list = el("div");
    function drawRecords() {
      filters.querySelectorAll("button").forEach(function (button) {
        button.setAttribute("aria-pressed", String(button.dataset.filter === current));
      });
      list.replaceChildren();
      const showDeviation = current === "all" || current === "DEVIATION";
      const showRecords = current !== "DEVIATION";
      if (showDeviation) {
        list.append(el("p", "group-label", "Deviations · " + deviations.length));
        if (!deviations.length) list.append(el("p", "empty", "No deviation is recorded for this topic."));
        deviations.forEach(function (record, index) { list.append(deviationCard(record, index === 0 && current === "DEVIATION")); });
      }
      if (showRecords) {
        const visible = records.filter(function (record) {
          if (current === "all") return true;
          return (record.labels || []).includes(current);
        });
        if (!visible.length) list.append(el("p", "empty", "No record in this filter."));
        visible.forEach(function (record, index) { list.append(recordCard(record, index === 0)); });
      }
    }
    filterDefs.forEach(function (pair) {
      const button = el("button", "chip", pair[1]);
      button.type = "button";
      button.dataset.filter = pair[0];
      button.addEventListener("click", function () {
        current = pair[0];
        drawRecords();
      });
      filters.append(button);
    });
    recordPanel.append(filters, list);
    drawRecords();
    host.append(recordPanel);
  }

  function showRecent() {
    const recentHost = document.getElementById("recent");
    const recentLabel = document.getElementById("recent-label");
    if (!recentHost) return;
    const recent = readRecent();
    if (recentLabel) recentLabel.hidden = recent.length === 0;
    renderChips(recentHost, recent.map(function (item) { return { label: item, value: item }; }), function (value) {
      setQuery(value, true);
    });
  }

  function setQuery(value, pushRecent) {
    const input = document.getElementById("study-q");
    const host = document.getElementById("study-out");
    input.value = value;
    const query = value.trim();
    const url = new URL(location.href);
    if (query) url.searchParams.set("q", query);
    else url.searchParams.delete("q");
    history.replaceState(null, "", url);
    if (!query) {
      host.replaceChildren(el("p", "empty", "Type a topic to begin."));
      return;
    }
    const token = ++searchToken;
    host.replaceChildren(el("p", "note", "Opening the King James text…"));
    loadKjv().then(function () {
      if (token !== searchToken) return;
      if (pushRecent) {
        saveRecent(query);
        showRecent();
      }
      renderStudy(host, query);
    }).catch(function () {
      if (token !== searchToken) return;
      host.replaceChildren(el("p", "empty", "The King James text could not be opened on this device. No verse was typed in its place."));
    });
  }

  function initReview() {
    const host = document.getElementById("review-out");
    host.replaceChildren(el("p", "note", "Opening the review queue…"));
    const pending = data.edges.edges.filter(function (edge) { return edge.review_status === "unreviewed"; });
    host.replaceChildren();
    host.append(el("h2", "", "Unreviewed connections"));
    host.append(el("p", "", "Count: " + pending.length + ". Each one is Proposed. Nothing here is approved."));
    const seen = new Set();
    pending.forEach(function (edge) {
      if (seen.has(edge.pattern_id)) return;
      seen.add(edge.pattern_id);
      const pattern = patternOf(edge.pattern_id);
      const block = el("section", "panel");
      block.append(el("h2", "", pattern ? pattern.title : edge.pattern_id));
      if (pattern) block.append(el("p", "note", pattern.summary + " Status: " + pattern.status));
      pending.filter(function (item) { return item.pattern_id === edge.pattern_id; }).forEach(function (item) {
        const row = el("p");
        row.append(document.createTextNode(endpointLabel(item.from) + " → " + endpointLabel(item.to) + " "));
        row.append(chip(item.evidence_class, item.evidence_class === "TEXT" ? "Text" : item.evidence_class === "INFERENCE" ? "Inference" : "Typology"));
        row.append(el("span", "", " " + item.id));
        block.append(row);
      });
      host.append(block);
    });
    const dev = el("section", "panel");
    dev.id = "deviations";
    dev.append(el("h2", "", "Deviations"));
    dev.append(el("p", "", "Count: " + data.deviations.deviations.length + ". These are only passages the existing notes already set aside. A topic with none says so in Deep Study."));
    if (!data.deviations.deviations.length) dev.append(el("p", "empty", "No deviation is recorded."));
    data.deviations.deviations.forEach(function (record) {
      const block = el("article", "check");
      block.append(el("h3", "", record.title));
      block.append(el("p", "", "Reason already in the notes: " + record.reason));
      block.append(el("p", "", "Departs from " + record.deviates_from + ". " + (REVIEW[record.review_status] || "")));
      block.append(el("p", "meta", record.source_passages.join("; ")));
      dev.append(block);
    });
    host.append(dev);
  }

  function initStudy() {
    renderChips(document.getElementById("presets"), data.studies.studies.filter(function (study) {
      return study.preset;
    }).map(function (study) {
      return { label: study.preset, value: study.query };
    }), function (value) { setQuery(value, true); });
    showRecent();
    document.getElementById("study-form").addEventListener("submit", function (event) {
      event.preventDefault();
      setQuery(document.getElementById("study-q").value, true);
    });
    const initial = new URL(location.href).searchParams.get("q");
    if (initial) setQuery(initial, false);
  }

  Promise.all([
    loadJson("data/deep-study/canon.json"),
    loadJson("data/deep-study/studies.json"),
    loadJson("data/deep-study/records.json"),
    loadJson("data/deep-study/edges.json"),
    loadJson("data/deep-study/deviations.json"),
    loadJson("data/deep-study/catalog.json"),
    loadJson("data/deep-study/patterns.json")
  ]).then(function (files) {
    data.canon = files[0];
    data.studies = files[1];
    data.records = files[2];
    data.edges = files[3];
    data.deviations = files[4];
    data.catalog = files[5];
    data.patterns = files[6];
    if (document.body.dataset.page === "review") initReview();
    else initStudy();
  }).catch(function () {
    const host = document.getElementById("study-out") || document.getElementById("review-out");
    if (host) host.textContent = "The study files could not be opened. They are part of this site, not a separate service.";
  });
}());
