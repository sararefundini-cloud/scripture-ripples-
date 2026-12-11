# Limitations

Deep Study is a set of files in this repository. It does not call a model, an API, or a paid service. If something is missing, the page says so. It does not fill the gap.

## What the page will not invent

- No inference text is written for a topic that has none. The page says no curated study is stored.
- No deviation is added unless the Stonings companion already called the passage a counter-case or said the Law was misused. Other topics show: “No deviation is recorded for this topic.”
- Attempts, threats, and fears stay in that companion group. They are not reclassified as deviations.
- The large remainder of death verses that sit in no explaining motif is a count. It is not turned into deviations.
- OpenBible rows, the reading-plan cross-reference file, and motif overlap counts are not copied in. Those sources do not assign Text, Inference, or Typology. Copying them would mean choosing a class they do not have.
- Overlap rows store how many verses are shared. They do not list those verses, so they cannot be source passages.

## What “Text” does and does not mean

Text means a cited word is present in the cited King James verse. It does not mean a whole doctrine is proved. The Moab → Ruth connection is Text for the words it cites. The history line says the verses do not say Moab begat Ruth. Sara can change that class.

A check refuses a record marked Text when the cited word is not in the verse. The same check refuses a deviation that does not name its pattern or does not quote a real word.

## Review

Every migrated connection and deviation is `unreviewed`. The review queue and `review.html` list them. The page does not store Sara’s decision. A decision is a change to the data file: status `reviewed` or `rejected`, plus a changelog line.

Rejected connections are left out of Deep Study results. Deleted ones are removed from the live list. The checker can keep a deleted copy so the note is not thrown away. No live record has been deleted.

Loop, cone, Y, and the Lot → Moab → Ruth chain are proposals. See `docs/PATTERNS.md` and `docs/DECISIONS.md`.

## Verse text

Quoted verses are read from `data/kjv.js` when the page opens. They are not typed into the study files. If that file does not open, the page says so and shows no substitute wording.

The death motif has far more tagged verses than a word search for “death”. Deep Study shows the word search, plus any study verses and connections that were recorded. The full tagged lists remain on the stones in the pond.

A verse range in an older comparison, such as Mark 11:12–14, is opened as the single verses inside that chapter, up to eight verses. The comparison’s own sentence is labeled observation or inference. It is not presented as the verse.

## Search

A search is a whole word or phrase, or several of them joined with `+`. Recent searches stay in this browser only. If storage is blocked, the search still runs and nothing is saved.

“Stone” does not automatically open the stoning study. The stoning button uses “stoning”. “Stones” does open it, because that word is one of its keywords.

## Shapes

The cone stops at the first ring. It does not follow a connection onward.

The loop only notices a return when the connections of one pattern are already in path order. A pile of unrelated connections is not described as a loop.

A shared-verse count in the pond is not a Y. A Y needs two recorded connections that name the meeting point.

## Offline and the service worker

The service worker cache name is bumped when these files change, so an old cache does not hide them. The King James file was already cached. The reading-plan cross-reference file is still loaded only by Bible in a Year, because Deep Study does not use it.

The iOS and Android wrappers skip the service worker and read the files that ship with the app. This feature is still static files. It does not need a server.

## Checks

`node --test test/deep-study.test.js` checks false verses, missing passages, duplicate connections, a Text label without the word in the verse, the gold-standard chain, deviations, and the review report. GitHub Actions runs that command on pull requests. The action does not deploy the site.
