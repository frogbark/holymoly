---
# NEGATIVE FIXTURE — a cue names a stanza sub-cue (#s<n>) on a block whose type
# carries no stanzas at all. Only hymn, psalm, and song blocks have stanza
# sub-cues (SPEC §7.1); dialogue is not among them. Expected: E-BAD-CUE,
# distinct from the "block does not exist" case (05-bad-cue-ref).
worship: "0.1"
packs: [liturgy]
service:
  date: 2026-11-29
  languages: [en]
congregation:
  ref: "5f1c9a70-3e42-4b8d-a1f6-08c2d94e7b31"
roles:
  presider: P
  assembly: C
cues:
  sequence: [block:greeting#s1]
---

## Gathering {#gathering .section}

### Greeting {#greeting type=dialogue}

> **P** Peace to this synthetic assembly.
> **C** And peace to you.
