---
# Contemporary setlist/flow shape: core types only — no `packs:` key, because a
# document that uses only the tradition-neutral core needs no pack (SPEC §4.2).
# All CCLI numbers below are synthetic references to songs that do not exist;
# ccli= is a reference, never lyrics (SPEC §4.2.1) — the two songs that carry
# stanza text carry ORIGINAL placeholder verses written for this example.
worship: "0.1"
service:
  date: 2026-08-02
  time: "09:30"
  languages: [en]
congregation:
  ref: "7a3e5d91-4c28-4f6b-9e17-2b8d0c5f3a64"
  display_name: Riverbend Community Church
roles:
  worship-leader: WL
  host: Host
  assembly: All
surfaces:
  main: { language: primary }
  stage: { language: primary, show: [current, next], clock: true }
  operator: {}
cues:
  on:
    pre-roll: { go: block:pre-roll }
    service-start: { go: block:opening-song }
media:
  - id: pre-roll-loop
    kind: video
    hash: "sha256:3c9e1f5a7b2d4e6f8a0c2b4d6e8f0a1c3b5d7e9f1a3c5b7d9e1f3a5c7b9d1e3f"
    source: "tenant:media/pre-roll-loop.mp4"
    license: { tag: example-synthetic }
  - id: bg-summer
    kind: image
    hash: "sha256:9d2b4f6a8c0e1f3a5b7d9e1f3a5c7b9d1e3f5a7c9b1d3e5f7a9c1b3d5e7f9a1c"
    source: "tenant:media/bg-summer.png"
    license: { tag: example-synthetic }
meta:
  generator: "hand-authored spec example"
  license_attestations:
    - scope: block:opening-song
      basis: ccli
      note: "Rendered under the congregation's own CCLI license (synthetic)"
    - scope: block:river-of-mercy
      basis: owned
      note: "Original placeholder song written for this example"
---

## Pre-Service {#pre-service .section}

### Pre-Roll Loop {#pre-roll type=media ref=pre-roll-loop}

*Announcement loop runs until the band takes the stage.*

## Worship {#worship-set .section}

### Morning Light {#opening-song type=song ccli=9990101 background=bg-summer}

### Deeper Water {#second-song type=song ccli=9990214}

### River of Mercy {#river-of-mercy type=song ref=pd-river-of-mercy}

Down to the water we carry each stone,
naming the weight we have carried alone.
~
Up from the river we rise with the day,
singing the sorrow and silence away.

### Band Interlude {#interlude type=music-slot performer=worship-leader}

## Message {#message-section .section}

### Open Hands {#message type=message minutes=25}

## Response {#response .section}

### Life Together {#announcements type=announcement}

Midweek groups start Wednesday — sign up in the lobby or at the link on screen.

### Morning Light (Reprise) {#sending-song type=song ccli=9990101}
