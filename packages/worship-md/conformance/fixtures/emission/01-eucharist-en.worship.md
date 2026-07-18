---
worship: "0.1"
packs: [liturgy]
service:
  date: 2026-11-29
  time: "10:00"
  rite: elw-holy-communion
  occasion: rcl/year-b/advent-1
  languages: [en]
congregation:
  ref: "5f1c9a70-3e42-4b8d-a1f6-08c2d94e7b31"
  display_name: Trinity Lutheran Church
roles:
  presider: P
  assembly: C
  lector: L
surfaces:
  main: { language: primary }
  stage: { language: primary, show: [current, next], clock: true }
  operator: {}
  print: { language: primary }
cues:
  on:
    pre-roll: { playlist: announcements, state: idle }
    service-start: { go: block:opening-hymn }
media:
  - id: bg-advent1
    kind: image
    hash: "sha256:1f4e0c6b9a2d8e7f3c5a0b1d2e4f6a8c9b0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f"
    source: "library:rcl/year-b/advent-1/03"
    license: { tag: example-synthetic }
meta:
  generator: "hand-authored spec example"
---

## Gathering {#gathering .section}

### Restore Us, O God {#opening-hymn type=hymn background=bg-advent1}

Restore us, O God of hosts, we pray;
your face upon your people shine.
~
As watchmen wait upon the dawn,
so waits my soul upon your word.

### Greeting {#greeting type=dialogue}

> **P** The grace of our Lord Jesus Christ, the love of God, and the communion of the Holy Spirit be with you all.
> **C** And also with you.

## Word {#word .section}

### First Reading {#first-reading type=reading citation="Isaiah 64:1-9" translation=web}

*The lector reads the appointed lesson.*

### Psalm 80:1-7 {#psalm type=psalm .responsive antiphon=v7 convention=elw}

> **L** Hear us, Shepherd of Israel, you who lead Joseph like a flock,
> **C** you who sit above the cherubim, shine out.
> **L** Before Ephraim, Benjamin, and Manasseh, stir up your might!
> **C** Come to save us.
~
> **L** Turn us again, God of Armies.
> **C** Cause your face to shine, and we will be saved.

### Sermon {#sermon type=sermon-slot minutes=15}

### Creed {#creed type=creed .corporate}

> **C** I believe in God, the Father almighty, creator of heaven and earth. …

## Meal {#meal .section}

### Words of Institution {#institution type=institution}

*The presider speaks the words of institution over the bread and cup.*

## Sending {#sending .section}

### Blessing and Dismissal {#dismissal type=dialogue}

> **P** Go in peace. Serve the Lord.
> **C** Thanks be to God.
