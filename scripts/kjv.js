"use strict";

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

function loadCanon(root) {
  return JSON.parse(fs.readFileSync(path.join(root, "data/deep-study/canon.json"), "utf8"));
}

function loadKjv(root) {
  const canon = loadCanon(root);
  const raw = fs.readFileSync(path.join(root, "data/kjv.js"), "utf8");
  const encoded = raw.slice(raw.indexOf("\"") + 1, raw.lastIndexOf("\""));
  const books = JSON.parse(zlib.gunzipSync(Buffer.from(encoded, "base64")).toString("utf8"));
  const verses = new Map();
  const order = [];
  books.forEach(function (chapters, bookIndex) {
    chapters.forEach(function (chapter, chapterIndex) {
      chapter.forEach(function (text, verseIndex) {
        const ref = canon[bookIndex] + " " + (chapterIndex + 1) + ":" + (verseIndex + 1);
        const id = canon[bookIndex] + "." + (chapterIndex + 1) + "." + (verseIndex + 1);
        const row = { ref: ref, id: id, text: text, ot: bookIndex < 39, book: canon[bookIndex] };
        verses.set(ref, text);
        verses.set(id, text);
        order.push(row);
      });
    });
  });
  return { canon: canon, verses: verses, order: order };
}

module.exports = { loadKjv: loadKjv };
