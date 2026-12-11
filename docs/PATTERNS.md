# Patterns: loop, cone, and Y

**Status: Proposed - awaiting Sara.** These rules are not approved.

The checker in `data/deep-study/geometry.js` follows this page. Rejected connections are ignored.

## What the site already says

The Bible in a Year page, in the note “A Dante Sandwich”, says this:

> The return to the same words with a changed understanding is the literary loop.

Its example is Uriah. His name on the roster in 2 Samuel 23 sends the reader back to the letter in 2 Samuel 11, and then the roster reads differently. That note is labeled a literary interpretation.

The site does **not** use the word “cone”. It uses ripples and a blast radius. The helix note says ring size is the blast radius stated in the text. The project note says a story will be dropped onto the motif rocks it touches, and ring size will be the blast radius.

The site does **not** use the phrase “Y intersection”. When two motifs share verses, the pond stores a count, a PMI number, and a Jaccard number. It usually does not name the shared verse. A count alone is not a Y.

## Loop

Take the connections of one pattern, in the order they are listed.

Walk them as a path. The next connection counts only when it starts where the path just stopped.

It is a loop when a passage appears, a different passage comes after it, and then the first passage appears again.

A connection from a passage straight back to itself, with nothing in between, is not this loop.

The Uriah pair is a loop under this rule: 2 Samuel 23:39 → 2 Samuel 11:14 → 2 Samuel 23:39. The class on those two connections is Inference, because the year-plan note calls the return a literary interpretation. Review status: unreviewed.

## Cone

A cone is the first ring around one passage or stone.

It is every recorded connection whose start is that passage or stone. It does not keep walking outward.

That matches one ripple, not the whole pond.

Example already in the file: the cone of Exodus 16:4 includes the echo that ends at John 6:35.

## Y intersection

A Y is one of these shapes:

- Two or more connections **arrive** at the same place from different starts. That place is a meeting point.
- Two or more connections **leave** the same place for different ends. That place is a branch point.

A straight path is not a Y. Lot → Moab and Moab → Ruth share Moab, but one connection ends there and the other starts there. That is a path, not a meeting of two arrivals and not a branch of two departures.

Example already in the file: several bread echoes arrive at John 6:35. That verse is a meeting point. The class on those connections is Typology, copied from the existing echo list. Review status: unreviewed.

## Gold standard: Lot → Moab → Ruth

**Status: Proposed - awaiting Sara.**

The chain the page must reproduce is exactly the two connections in `data/deep-study/gold-standard.json`:

1. `lot` → `moab`
2. `moab` → `ruth`

Both are genealogical. Both are Text. Both are unreviewed. The pattern id is `lot_moab_ruth`.

Verses:

- Genesis 19:36 names Lot.
- Genesis 19:37 names Moab and calls him the father of the Moabites.
- Ruth 1:4 names Ruth among the women of Moab.
- Ruth 1:22 calls her the Moabitess.

The verses do not say that Moab begat Ruth. That limit is written on the second connection’s history line. Sara may change the second class to Inference.

This chain is a path. It is not a loop. It is not a Y.
