"use strict";

/* Runs the real deep-study.js against a small stand-in for the page, so the
   search results can be checked without a browser. */

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadKjv } = require("../scripts/kjv");

const root = path.join(__dirname, "..");
const kjv = loadKjv(root);
const canon = kjv.canon;
const studies = JSON.parse(fs.readFileSync(path.join(root, "data/deep-study/studies.json"), "utf8")).studies;

function makeElement(tag) {
  const node = {
    tagName: tag, children: [], attrs: {}, dataset: {}, handlers: {}, className: "", textContent: "",
    append() { for (const child of arguments) this.children.push(child); },
    prepend() { for (const child of arguments) this.children.unshift(child); },
    replaceChildren() { this.children = Array.from(arguments); },
    addEventListener(type, fn) { this.handlers[type] = fn; },
    setAttribute(name, value) { this.attrs[name] = value; },
    querySelectorAll() { return []; },
    remove() {}
  };
  Object.defineProperty(node, "childNodes", { get() { return this.children; } });
  return node;
}

function textOf(node) {
  if (typeof node === "string") return node;
  if (node.text !== undefined) return node.text;
  return (node.textContent || "") + node.children.map(textOf).join(" ");
}

function findAll(node, predicate, out) {
  out = out || [];
  if (typeof node !== "string" && node.text === undefined) {
    if (predicate(node)) out.push(node);
    node.children.forEach(function (child) { findAll(child, predicate, out); });
  }
  return out;
}

function byId(host, id) {
  return findAll(host, function (node) { return node.id === id; })[0];
}

function wait(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

async function openPage() {
  const elements = {};
  let kjvScripts = 0;
  const document = {
    body: { dataset: { page: "study" } },
    createElement: makeElement,
    createDocumentFragment() { return makeElement("fragment"); },
    createTextNode(text) { return { text: String(text) }; },
    getElementById(id) { return elements[id] || (elements[id] = makeElement(id)); },
    head: makeElement("head")
  };
  document.head.append = function (script) {
    kjvScripts += 1;
    setTimeout(function () {
      const raw = fs.readFileSync(path.join(root, "data/kjv.js"), "utf8");
      script.scriptureRipplesPacked = raw.slice(raw.indexOf('"') + 1, raw.lastIndexOf('"'));
      script.onload();
    }, 20);
  };
  const context = {
    document, console, setTimeout, URL, URLSearchParams, Uint8Array, Blob, Response, DecompressionStream, atob,
    localStorage: { getItem() { return null; }, setItem() {} },
    history: { replaceState() {} },
    location: { href: "http://localhost/deep-study.html" },
    fetch: async function (url) {
      return { ok: true, json: async function () { return JSON.parse(fs.readFileSync(path.join(root, url), "utf8")); } };
    }
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, "deep-study.js"), "utf8"), context);
  await wait(50);
  return {
    kjvScripts() { return kjvScripts; },
    async search(query) {
      document.getElementById("study-q").value = query;
      document.getElementById("study-form").handlers.submit({ preventDefault() {} });
      await wait(400);
      return document.getElementById("study-out");
    },
    submitWithoutWaiting(query) {
      document.getElementById("study-q").value = query;
      document.getElementById("study-form").handlers.submit({ preventDefault() {} });
    }
  };
}

function words(text) {
  return " " + text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
}

function hits(term) {
  const phrase = " " + term + " ";
  const book = canon.find(function (name) { return name.toLowerCase() === term; });
  return kjv.order.filter(function (row) { return words(row.text).includes(phrase) || (book && row.book === book); });
}

function termsOf(query) {
  return Array.from(new Set(query.toLowerCase().split("+").map(function (part) {
    return part.replace(/[^\p{L}\p{N}\s]+/gu, " ").replace(/\s+/g, " ").trim();
  }).filter(Boolean)));
}

function expectedUnique(query) {
  const terms = termsOf(query);
  const refs = new Set();
  studies.filter(function (study) {
    return (study.keywords || []).some(function (keyword) { return terms.includes(keyword) || keyword === query; });
  }).forEach(function (study) {
    (study.verse_ids || []).forEach(function (id) { refs.add(kjv.order.find(function (row) { return row.id === id; }).ref); });
  });
  terms.forEach(function (term) { hits(term).forEach(function (row) { refs.add(row.ref); }); });
  return refs.size;
}

function oldSum(query) {
  const terms = termsOf(query);
  const gathered = new Set();
  studies.filter(function (study) {
    return (study.keywords || []).some(function (keyword) { return terms.includes(keyword) || keyword === query; });
  }).forEach(function (study) { (study.verse_ids || []).forEach(function (id) { gathered.add(id); }); });
  return gathered.size + terms.reduce(function (sum, term) {
    return sum + hits(term).filter(function (row) { return !gathered.has(row.id); }).length;
  }, 0);
}

function verseCount(host) {
  const counts = findAll(host, function (node) { return node.className === "counts"; })[0];
  const match = /Verses (\d+)/.exec(textOf(counts).replace(/\s+/g, " "));
  return Number(match[1]);
}

function sectionOrder(host) {
  return host.children.map(function (child) { return child.id; });
}

test("the Verses count counts each verse once", async function () {
  const page = await openPage();
  for (const query of ["stoning", "bread", "bread + blood", "death + blood", "stone + stones", "bread + manna", "samson + david"]) {
    const host = await page.search(query);
    assert.equal(verseCount(host), expectedUnique(query), query);
  }
  assert.ok(oldSum("death + blood") > expectedUnique("death + blood"), "death + blood used to double-count");
  assert.ok(oldSum("bread + blood") > expectedUnique("bread + blood"), "bread + blood used to double-count");
});

test("a + search puts the shared verses first", async function () {
  const page = await openPage();
  const host = await page.search("bread + blood");
  assert.deepEqual(sectionOrder(host), ["study-results", "where-they-meet", "verses", "cross-links", "records"]);
  const meet = byId(host, "where-they-meet");
  const shared = hits("bread").filter(function (row) { return words(row.text).includes(" blood "); });
  assert.equal(shared.length, 4);
  assert.match(textOf(meet).replace(/\s+/g, " "), /4 verses contain both/);
  const refs = findAll(meet, function (node) { return node.className === "ref"; }).map(function (node) { return textOf(node).replace(/^\s*Text\s*/, "").trim(); });
  assert.deepEqual(refs, shared.map(function (row) { return row.ref; }));
});

test("a + search with no shared verse says so", async function () {
  const page = await openPage();
  const host = await page.search("stoning + stones");
  assert.match(textOf(byId(host, "where-they-meet")), /No verse contains both words\./);
  assert.ok(byId(host, "verses"));
  assert.ok(byId(host, "cross-links"));
});

test("a + search lists curated studies after the connections", async function () {
  const page = await openPage();
  const host = await page.search("death + blood");
  assert.deepEqual(sectionOrder(host), ["study-results", "where-they-meet", "verses", "cross-links", "curated-studies", "records"]);
});

test("a single-word search has no Where they meet section", async function () {
  const page = await openPage();
  const host = await page.search("stoning");
  assert.equal(byId(host, "where-they-meet"), undefined);
  assert.deepEqual(sectionOrder(host), ["study-results", "verses", "cross-links", "records"]);
  assert.equal(verseCount(host), 54);
});

test("connections are headed Recorded connections and carry a status mark", async function () {
  const page = await openPage();
  const host = await page.search("bread");
  const links = byId(host, "cross-links");
  const heading = findAll(links, function (node) { return node.tagName === "h2"; })[0];
  assert.equal(textOf(heading), "Recorded connections");
  assert.match(textOf(links), /Proposed connections have not been reviewed yet\./);
  const marks = findAll(links, function (node) { return /^status /.test(node.className); }).map(function (node) { return textOf(node).replace(/\s+/g, " ").trim(); });
  assert.ok(marks.length > 0);
  marks.forEach(function (mark) { assert.match(mark, /^(✓ Reviewed|◌ Proposed|× Rejected)$/); });
  assert.doesNotMatch(fs.readFileSync(path.join(root, "deep-study.js"), "utf8"), /Structural cross-links/);
});

test("rapid searches decode the King James text once", async function () {
  const page = await openPage();
  ["bread + blood", "death + blood", "stoning", "bread"].forEach(function (query) { page.submitWithoutWaiting(query); });
  await wait(500);
  assert.equal(page.kjvScripts(), 1);
});
