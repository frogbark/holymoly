---
# NEGATIVE FIXTURE — a cue names a stanza sub-cue whose number exceeds the
# block's actual stanza count. Stanzas are counted from `~` separators and
# number from 1 in document order (SPEC §4.3, §7.1); this hymn has only two.
# Expected: E-BAD-CUE, distinct from the wrong-type case (11).
worship: "0.1"
packs: [liturgy]
service:
  date: 2026-11-29
  languages: [en]
congregation:
  ref: "5f1c9a70-3e42-4b8d-a1f6-08c2d94e7b31"
roles: [presider, assembly]
cues:
  sequence: [block:opening-hymn#s5]
---

## Gathering {#gathering .section}

### Opening Hymn {#opening-hymn type=hymn}

A synthetic stanza written only for tests.
~
A second synthetic stanza, equally unreal.
