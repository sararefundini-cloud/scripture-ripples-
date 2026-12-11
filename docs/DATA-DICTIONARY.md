# Data dictionary

Deep Study keeps its records in `data/deep-study/`. The verse wording is not copied into those files. The page reads it from `data/kjv.js`.

Every row below is **Proposed - awaiting Sara**. Nothing in this dictionary is approved until Sara changes that status.

## Edge

An edge is one recorded connection. File: `data/deep-study/edges.json`.

| Field | Allowed values | Meaning | Decided by / Status |
| --- | --- | --- | --- |
| id | A unique text id | The name of this connection in the review queue. | Proposed - awaiting Sara |
| record_type | `edge` | Marks this record as a connection, not a deviation. | Proposed - awaiting Sara |
| from | A verse reference, or an id in `catalog.json` | Where the connection starts. `lot` is a person. `Exodus 16:4` is a verse. | Proposed - awaiting Sara |
| to | A verse reference, or an id in `catalog.json` | Where the connection ends. | Proposed - awaiting Sara |
| relationship | `genealogical`, `typological_echo`, `rock_connection`, `literary_return` | The kind of connection. Family or people; a traditional echo; a rock note; a return to a passage already read. | Proposed - awaiting Sara |
| pattern_id | An id in `patterns.json` | The pattern this connection belongs to. | Proposed - awaiting Sara |
| evidence_class | `TEXT`, `INFERENCE`, `TYPOLOGY` | Text means the cited words are in the King James verses. Inference means a reading. Typology means a traditional connection this project already recorded. | Proposed - awaiting Sara |
| source_passages | One or more verse references, such as `Ruth 1:4` | The verses a reader can open. Each one must exist in the bundled King James text. | Proposed - awaiting Sara |
| verbatim_support | A list of `{ "ref", "token" }` | A word or phrase copied exactly from that verse. Every source passage needs at least one. | Proposed - awaiting Sara |
| review_status | `unreviewed`, `reviewed`, `rejected` | Whether Sara has accepted it. New records stay `unreviewed`. Rejected connections are hidden in Deep Study. | Proposed - awaiting Sara |
| topics | Lowercase words | Search words that should bring this connection up. | Proposed - awaiting Sara |
| changelog | A list of `{ "version", "op", "date", "note" }` | The history of the record, oldest first. Version numbers start at 1. | Proposed - awaiting Sara |
| version | A whole number | Must equal the number of changelog lines. | Proposed - awaiting Sara |

## Deviation

A deviation is a passage the existing notes already set aside from a pattern. File: `data/deep-study/deviations.json`.

| Field | Allowed values | Meaning | Decided by / Status |
| --- | --- | --- | --- |
| id | A unique text id | The name of this deviation in the review queue. | Proposed - awaiting Sara |
| record_type | `deviation` | Marks this record as a place the pattern does not hold. | Proposed - awaiting Sara |
| title | Text | The title already used in the Stonings companion. | Proposed - awaiting Sara |
| category | Text | The companion group, such as “Other uses and counter-cases”. | Proposed - awaiting Sara |
| deviates_from | A pattern id | The pattern this passage departs from. Required. | Proposed - awaiting Sara |
| reason | A short existing verdict | Copied from the companion. Not a new sentence. | Proposed - awaiting Sara |
| observation | Text, may be empty | The companion’s existing observation, copied. | Proposed - awaiting Sara |
| evidence_class | `TEXT` or `INFERENCE` | Text when the verse wording itself is the counter-case. Inference when the verdict is the companion’s reading, as with “the Law was misused”. | Proposed - awaiting Sara |
| source_passages | Verse references | The verses the companion already cited. | Proposed - awaiting Sara |
| verbatim_support | `{ "ref", "token" }` | A word that really appears in that verse. Required. | Proposed - awaiting Sara |
| review_status | `unreviewed`, `reviewed`, `rejected` | Same as an edge. | Proposed - awaiting Sara |
| topics | Lowercase words | Currently `stoning` only, because that is where the notes already mark departures. | Proposed - awaiting Sara |
| changelog | Same shape as an edge | History. The first op is `propose_deviation`. | Proposed - awaiting Sara |
| version | A whole number | Must match the changelog length. | Proposed - awaiting Sara |

## Actions

These are not stored as the live file. The checker accepts them when a record needs to change. Each action needs a date `YYYY-MM-DD` and a reason, except the two propose actions, which carry the new record.

| Action | What it does | Decided by / Status |
| --- | --- | --- |
| `propose_edge` | Adds a connection. | Proposed - awaiting Sara |
| `change_edge` | Changes allowed fields. It cannot change `id`, `from`, `to`, or the record type. A change that would call a reading Text without a verbatim word is refused. | Proposed - awaiting Sara |
| `reject_edge` | Sets review status to rejected and keeps the history. | Proposed - awaiting Sara |
| `delete_edge` | Removes it from the live list and keeps a copy with the delete note. | Proposed - awaiting Sara |
| `propose_deviation` | Adds a deviation. | Proposed - awaiting Sara |
| `change_deviation` | Same limits as change_edge. | Proposed - awaiting Sara |
| `reject_deviation` | Marks the deviation rejected. | Proposed - awaiting Sara |
| `delete_deviation` | Removes the deviation from the live list and keeps the history. | Proposed - awaiting Sara |

## Study, record, pattern, catalog

These files feed the page. They are not edges.

| Field | Where | Meaning | Decided by / Status |
| --- | --- | --- | --- |
| preset | studies.json | The button label. Empty means no button. | Proposed - awaiting Sara |
| query | studies.json | The search the button runs. | Proposed - awaiting Sara |
| keywords | studies.json | Words that open this study. A match is the whole word, not part of a word. | Proposed - awaiting Sara |
| intro | studies.json | Opening note copied from the project. May be empty. | Proposed - awaiting Sara |
| inference | studies.json | A reading copied from the project. May be empty. | Proposed - awaiting Sara |
| plain_note | studies.json | A note that no write-up exists, or a warning copied from the project. | Proposed - awaiting Sara |
| verse_ids | studies.json | Verse ids gathered for the study, such as the 54 stoning verses. The words are still read from the King James file. | Proposed - awaiting Sara |
| checklist | studies.json | The stoning ledger: id, label, claim, summary, sara_label, sara_reading, verse_ids. | Proposed - awaiting Sara |
| topics | records.json | Search words for a curated card. | Proposed - awaiting Sara |
| category | records.json | The existing group or section title. | Proposed - awaiting Sara |
| title, outcome, verdict | records.json | Copied from the existing card. Verdict may be empty. | Proposed - awaiting Sara |
| labels | records.json | `TEXT`, `INFERENCE`, or `TYPOLOGY`, based on what the card already contains. | Proposed - awaiting Sara |
| parts | records.json | heading, verse_ids, observation, inference, and sometimes claim. | Proposed - awaiting Sara |
| patterns.json summary | patterns | A plain description of the pattern. | Proposed - awaiting Sara |
| patterns.json status | patterns | `Proposed - awaiting Sara` until Sara changes it. | Proposed - awaiting Sara |
| catalog.json entries | catalog | id, label, and kind for stones and for Lot, Moab, and Ruth. | Proposed - awaiting Sara |

## Shapes

Loop, cone, and Y intersection are defined in `docs/PATTERNS.md`. Those definitions are also proposed.
