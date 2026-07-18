---
# Bilingual (es/en) hybrid shape: a contemporary flow that declares the liturgy
# pack and blends core types (song, message) with pack types (dialogue, prayer)
# in one document — one vocabulary, two traditions (SPEC §3.4, §4.2).
# CCLI numbers are synthetic; the song that carries stanza text carries an
# ORIGINAL placeholder verse written for this example, in both languages.
worship: "0.1"
packs: [liturgy]
service:
  date: 2026-08-09
  time: "11:00"
  languages: [es, en]
congregation:
  ref: "4e8b2c6f-9a1d-4735-b0e8-5c3f7a2d9b16"
  display_name: Comunidad Nueva Vida
roles:
  pastor: P
  worship-leader: WL
  assembly: C
surfaces:
  main: { language: both-stacked }
  stage: { language: primary }
  print: { language: both-side-by-side }
meta:
  generator: "hand-authored spec example"
---

## Alabanza · Praise {#praise .section title="{ es: 'Alabanza', en: 'Praise' }"}

### Luz de la Mañana {#primera-cancion type=song ccli=9990307}

### Saludo · Greeting {#greeting type=dialogue}

> **P** @es: El Señor esté con ustedes.
> **P** @en: The Lord be with you.
> **C** @es: Y también contigo.
> **C** @en: And also with you.

## Palabra · Word {#word .section title="{ es: 'Palabra', en: 'Word' }"}

### Lectura · Reading {#reading type=reading citation="Salmo 46" translation=rv1909}

*@es: El lector proclama el salmo.*
*@en: The lector proclaims the psalm.*

### Dios con Nosotros {#mensaje type=message minutes=20}

### Oración · Prayer {#prayer type=prayer .corporate}

> **C** @es: Señor, en tu misericordia, escucha nuestra oración.
> **C** @en: Lord, in your mercy, hear our prayer.

## Envío · Sending {#sending .section title="{ es: 'Envío', en: 'Sending' }"}

### Río de Gracia {#cancion-final type=song ref=pd-rio-de-gracia}

@es: Corre, río de gracia, por este lugar,
@es: llena cada corazón que viene a adorar.
~
@en: Flow now, river of goodness, through this place we share,
@en: fill every open heart that gathers here in prayer.

### Bendición · Blessing {#blessing type=dialogue}

> **P** @es: Vayan en la paz de Cristo.
> **P** @en: Go in the peace of Christ.
> **C** @es: Demos gracias a Dios.
> **C** @en: Thanks be to God.
