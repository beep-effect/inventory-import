---
type: Research
title: "Multilingual ontologies: how FOLIO and the standards carry a label in every language"
description: "Reads FOLIO's OWL file, its Python library and its Explorer, the W3C and IETF rules for language-tagged labels (RDF 1.2, BCP 47, SKOS, SHACL, OntoLex), QUDT, gist and Wikidata, and this repository's vocabulary, projector and gates, and says where English is fixed today and what a label, definition and altLabels per language would take."
from: explorations/i18n
---

# Multilingual ontologies: how FOLIO and the standards carry a label in every language

Read on 2026-12-03. FOLIO figures are counted from `FOLIO.owl` as fetched that day from
https://raw.githubusercontent.com/alea-institute/FOLIO/main/FOLIO.owl (18,335,854 bytes; last push to the repository
2026-05-27, https://api.github.com/repos/alea-institute/FOLIO). Repository claims are read in the worktree
`.claude/worktrees/i18n-exploration` at commit `942b3b18a`.

## 1. FOLIO

### 1.1 How the translations are stored

FOLIO keeps a term's main name as an untagged `rdfs:label`, and puts every translation in `skos:altLabel` with a
region-qualified language tag. It does not use `skos:prefLabel` per language. The class shown in Benjamin's screenshot,
`Actor Attributes` (https://folio.openlegalstandard.org/R8nREeU6lB0zs0dt9N339nm), is stored like this in `FOLIO.owl`:

```xml
<rdfs:label>Actor Attributes</rdfs:label>
<skos:altLabel xml:lang="en-gb">Actor Attributes</skos:altLabel>
<skos:altLabel xml:lang="es-es">Atributos del Actor</skos:altLabel>
<skos:altLabel xml:lang="es-mx">Atributos del Actor</skos:altLabel>
<skos:altLabel xml:lang="pt-br">Atributos do ator</skos:altLabel>
<skos:altLabel xml:lang="fr-fr">Attributs d&apos;acteur</skos:altLabel>
<skos:altLabel xml:lang="de-de">Schauspielerattribute</skos:altLabel>
<skos:altLabel xml:lang="he-il">תכונות השחקן</skos:altLabel>
<skos:altLabel xml:lang="hi-in">अभिनेता गुणधर्म</skos:altLabel>
<skos:altLabel xml:lang="ja-jp">俳優属性</skos:altLabel>
<skos:altLabel xml:lang="zh-cn">演员属性</skos:altLabel>
<skos:definition>Actor Attributes: Characteristics or qualities that define the role or position of a person ...</skos:definition>
```

Counts from the same file (a throwaway parse with Python's `xml.etree`, not committed):

| Measure | Count |
| --- | --- |
| `owl:Class` elements | 18,327 |
| Classes with at least one language-tagged `skos:altLabel` | 5,731 (31 %) |
| Classes with all ten main tags (en-gb, es-es, es-mx, pt-br, fr-fr, de-de, he-il, hi-in, ja-jp, zh-cn) | 4,722 |
| `xml:lang` uses: zh-cn, pt-br, ja-jp, fr-fr, de-de | 5,450 each |
| `xml:lang` uses: en-gb / he-il / hi-in / es-mx / es-es | 5,012 / 4,994 / 4,988 / 4,970 / 4,969 |
| Stray tags: en-us 36, en-ca 25, fr 4, en-au 2, en 2, and one each of zh, ru-ru, ko-kr, ja, it-it, hi, he, es, en-in, ar-sa | 78 |
| Elements carrying a tag: `skos:altLabel` / `skos:prefLabel` / `skos:definition` / `skos:example` / `rdfs:label` | 52,238 / 7 / 3 / 1 / 1 |
| `skos:definition` on classes: untagged / `en` / `en-us` | 15,525 / 2 / 1 |
| Classes with both es-es and es-mx, and of those with the same text in both | 4,961, and 3,894 identical (78 %) |
| Classes with en-gb whose en-gb text differs from `rdfs:label` | 493 of 4,981 |
| Classes with two or more altLabels under one tag | 75 |

What follows from the counts:

- **Only labels are translated.** No definition is in any language but English, and the definitions carry no
  language tag at all (15,525 untagged).
- **The tags are always language-region**, even where the region adds nothing: es-es and es-mx are the same text in
  78 % of the classes that have both, and en-gb repeats `rdfs:label` in 90 %. No bare `es`, `de` or `fr` holds the
  shared text, so a reader asking for `es-AR` or `de-AT` finds nothing by RFC 4647 lookup (section 2.2) unless the
  reader adds its own fallback.
- **The translations are not constrained by SKOS.** Because they are altLabels, SKOS's "one prefLabel per language
  tag" (S14) never applies to them, and 75 classes have two altLabels under one tag. Nothing in the file says which of
  the two is the name to show.
- **Translation without domain review shows.** In the class above, "Actor" means a party to a legal matter, yet the
  German `Schauspielerattribute` and the Japanese `俳優属性` both say a stage actor. This is my reading of the two
  words; a native speaker has not checked it.

### 1.2 How they were produced

- The FOLIO README promises "Translations for the ten most common languages" and states the licences: data under
  CC BY 4.0, source under MIT. The repository's licence field reads `NOASSERTION` because two licences are named
  (https://github.com/alea-institute/FOLIO, https://api.github.com/repos/alea-institute/FOLIO).
- FOLIO grew out of SALI's LMSS. A news item of 12 September 2023 says Michael Bommarito of 273 Ventures "provided
  the translations" into German, French, Chinese, Brazilian Portuguese, Japanese, Peninsular Spanish, Mexican Spanish,
  Hindi, Hebrew and UK English. It also says SALI added definitions to all 12,000 tags, and that the draft was expected
  in a general release in early 2024 (https://www.bespacific.com/?p=100537). The item does not say whether the
  translations came from a machine, a language model or a human. **Not verified:** how the 2023 translations were made.
- Later translations come from coding agents. The commit `2bdfe3722b` of 2026-03-06, "Add synonyms for Driving Under
  the Influence", adds "translations for Arabic, Italian, Korean, and Russian" and is co-authored by "Claude Opus
  4.6". The commit `e36f3f8e7e` of 2026-05-27 moves an English altLabel and is co-authored by "Claude Opus 4.7"
  (https://api.github.com/repos/alea-institute/FOLIO/commits). Those added languages explain the single stray ar-sa,
  it-it, ko-kr and ru-ru tags above. No review step is named in either commit.
- I found no FOLIO document on a translation review process. **Not verified:** whether anyone reviewed the
  translations.

### 1.3 How the library, the API and the Explorer serve them

- `folio-python` gives each class `translations: Dict[str, str]`, "translations from other languages", alongside
  `preferred_label` and `alternative_labels` (https://github.com/alea-institute/folio-python/blob/main/folio/models.py,
  line 144). The parser fills it from every `skos:altLabel` that has an `xml:lang`, as
  `owl_class.translations[lang] = child.text`, and also appends the text to `alternative_labels` "for search
  indexing" (https://github.com/alea-institute/folio-python/blob/main/folio/graph.py, about line 777). A dictionary
  keyed by tag keeps only the last altLabel under each tag, so for the 75 classes with two, the API silently drops one.
  That is my inference from the code; I did not compare an API response against one of the 75.
- On output, the JSON-LD writer emits the translations back as `skos:altLabel` values `{"@value", "@language"}`, and
  the OWL writer emits them as `skos:altLabel` elements with `xml:lang` (`models.py`, lines 252 to 259 and 480 to 483).
- The API answers a class IRI with JSON. `curl -H "Accept: application/json"
  https://folio.openlegalstandard.org/R8nREeU6lB0zs0dt9N339nm` returned `"preferred_label": null`, the ten translations
  inside `alternative_labels` with no language, and a `"translations"` object keyed by tag. The API's routes also
  serve a class as Markdown, JSON-LD, XML and HTML (`get_class_markdown`, `get_class_jsonld`, `get_class_xml`,
  `get_class_html` in https://github.com/alea-institute/folio-api/blob/main/folio_api/routes/root.py). Its licence is
  MIT (https://github.com/alea-institute/folio-api/blob/main/LICENSE).
- The Explorer's Translations panel is a Jinja loop over `class_data.translations`: one row a tag, a flag picked from
  a table of tags (falling back to the first two letters, then a globe), the tag in monospace and the text in italics
  (https://github.com/alea-institute/folio-api/blob/main/folio_api/templates/jinja2/components/class_details.html,
  lines 147 to 190). The page chrome itself is English only; the panel shows translations, it does not switch the
  Explorer's language. I saw no language switch in the template. **Not verified** on the live site.

### 1.4 What to take from FOLIO and what to leave

| FOLIO does | Take or leave | Why |
| --- | --- | --- |
| One IRI a concept, labels per language attached to it | Take | It is what Benjamin's screenshot shows, and the standards agree (section 2) |
| A panel listing one label per tag | Take, as a view | A ratification screen for translations needs exactly this view |
| Translations as `skos:altLabel` | Leave | SKOS gives the one name to show per language to `skos:prefLabel` (S14); altLabels are "other names" and allow many |
| Untagged English `rdfs:label` as the main name | Leave | The repository writes `skos:prefLabel "…"@en` already (decision 11) |
| A region on every tag (en-gb, de-de) | Leave | BCP 47 asks for "as precise a tag as necessary but no more"; duplicates such as es-es = es-mx are a maintenance cost (section 2.2) |
| Labels translated, definitions not | Open choice | Definitions are what the help text would show (section 3.5) |
| Machine or agent translations committed without a named review | Leave | The `Actor` mistranslation; this packet's rule is that Benjamin ratifies terms |

## 2. The standards

### 2.1 RDF: language-tagged strings and base direction

- RDF 1.2 Concepts is a W3C Candidate Recommendation Draft dated 16 November 2026. A literal with a language tag and
  no base direction is a language-tagged string, datatype `rdf:langString`. With a base direction, `ltr` or `rtl`, it is
  a directional language-tagged string, datatype `rdf:dirLangString`
  (https://www.w3.org/TR/rdf12-concepts/).
- The tag must be well-formed BCP 47 and is compared case-insensitively. RDF 1.2 makes `"chat"@fr` and `"chat"@FR`
  the same literal, a change from RDF 1.1; a syntax may lower-case the tag or keep its case
  (https://www.w3.org/TR/rdf12-concepts/).
- In Turtle 1.2 a direction is written after a double hyphen, `"שלום"@he--rtl`. **Not verified** against the Turtle
  1.2 draft text in this session; the `n3` 2.13.12 package the repository depends on returns `rdf:dirLangString` when
  a tag contains `--` and gives each literal a `direction`
  (`node_modules/n3/src/N3DataFactory.js`, lines 126 to 171, in the primary clone's install).
- Base direction only matters for right-to-left languages (Hebrew, Arabic). FOLIO has he-il labels and states no
  direction; they are plain `rdf:langString`.

### 2.2 BCP 47 tags and fallback

- A tag is language, then optional script, region and variants (`es`, `es-MX`, `zh-Hans-CN`). RFC 5646 section 4.1
  advises using as precise a tag as necessary, but no more
  (https://www.rfc-editor.org/rfc/rfc5646#section-4.1). Under that advice the shared Spanish text is `es`, and `es-MX`
  is written only where Mexican usage differs.
- RFC 4647 gives two ways to match a request to stored tags. Filtering (used by SPARQL's `langMatches` and by SHACL's
  `sh:languageIn`) returns every tag a range covers: the range `es` matches `es`, `es-ES` and `es-MX`. Lookup returns
  one best tag by removing subtags from the right: a request for `es-MX` tries `es-MX`, then `es`, then a default
  (https://www.rfc-editor.org/rfc/rfc4647#section-3.3, https://www.rfc-editor.org/rfc/rfc4647#section-3.4).
- Lookup is what a screen needs: one label, the closest. It works only if the general tag exists. With FOLIO's data
  (only es-es and es-mx), `es-AR` finds nothing. With `es` plus a few `es-MX` overrides, every Spanish request finds
  something.
- The browser's `Intl` APIs expect canonical case (`pt-BR`), while the repository lowers tags when it reads Turtle
  (section 3.1). The case is a boundary conversion, not a data difference, under RDF 1.2's case-insensitive rule.

### 2.3 SKOS, SKOS-XL and OWL annotations

- SKOS integrity condition S14: "A resource has no more than one value of skos:prefLabel per language tag." S13:
  `skos:prefLabel`, `skos:altLabel` and `skos:hiddenLabel` are pairwise disjoint, so the same text cannot be both the
  preferred and an alternative label in one language (https://www.w3.org/TR/skos-reference/).
- `skos:hiddenLabel` is for search only: a misspelling or an old code that should find the concept but is never shown
  (https://www.w3.org/TR/skos-reference/). For an import that matches messy spreadsheet headers and values, hidden
  labels per language are where "Qté", "Cant." or "Stk" would go.
- `skos:definition` has no cardinality rule; one definition per language is a convention, not a SKOS rule
  (https://www.w3.org/TR/skos-reference/).
- SKOS-XL (Appendix B of the SKOS Reference) makes a label a resource, `skosxl:Label`, with its text in
  `skosxl:literalForm` and links `skosxl:prefLabel`, `skosxl:altLabel`, `skosxl:hiddenLabel`
  (https://www.w3.org/TR/skos-reference/#xl). A label that is a resource can carry statements of its own: who made
  it, whether it was machine-made, which decision ratified it. Plain SKOS labels are literals and cannot. **Not
  verified:** the exact text of Appendix B, which my fetch did not reach.
- OWL treats `rdfs:label`, `skos:prefLabel` and `skos:definition` as annotation properties: they carry no logical
  meaning, so adding languages never changes what a reasoner infers (https://www.w3.org/TR/owl2-syntax/#Annotations).
  **Not verified** in this session; this is standard OWL 2 and the repository already declares the three as
  `owl:AnnotationProperty` (`packages/ontology/src/Project.rules.ts`, `owlProjection`).

### 2.4 Lexical layers: OntoLex-Lemon

- OntoLex-Lemon is a W3C Community Group Final Report of 10 May 2016, not a W3C standard. A `LexicalEntry` has a
  canonical `Form` with a language-tagged `writtenRep`, other forms (`otherForm`) for inflections such as plurals, and
  a `LexicalSense` whose `reference` points at the ontology element; `denotes` is the shortcut
  (https://www.w3.org/2016/05/ontolex/).
- What it adds over SKOS is grammar: a plural, a gender, a part of speech per language. A screen sentence such as
  "24 of 200 rows need a decision" needs the plural of a term in each language. ICU MessageFormat with CLDR plural
  rules does this for UI strings without an ontology; OntoLex is the ontology-side way to state the same forms. It is
  heavy for an ERP vocabulary of a few hundred terms. I would read it as a later layer, not a first step.

### 2.5 SHACL

- `sh:languageIn` (section 4.4.4): each value node must have a language tag matching one of the listed basic language
  ranges, using SPARQL `langMatches` filtering. `sh:languageIn ("es")` therefore accepts `es`, `es-es` and `es-mx`
  (https://www.w3.org/TR/shacl/#LanguageInConstraintComponent).
- `sh:uniqueLang true` (section 4.4.5): no two value nodes may share a language tag; property shapes only
  (https://www.w3.org/TR/shacl/#UniqueLangConstraintComponent). This is S14 as a SHACL check.
- SHACL Core has no single component for "one value in each of these languages". It can be written with one
  `sh:qualifiedValueShape [ sh:languageIn ("es") ]` and `sh:qualifiedMinCount 1` a language, or as one SHACL-SPARQL
  constraint. This construction is mine, drawn from the definitions above; I have not run it in a SHACL engine.
- SHACL's own words are localizable: `sh:name` and `sh:description` "may have multiple values, but should only have
  one value per language tag", and `sh:message` may be language-tagged with at most one value per tag; validation
  results carry `sh:resultMessage` under the same rule (https://www.w3.org/TR/shacl/, sections 2.1.5, 2.3.2.1,
  3.6.2.7). A shape's failure message is therefore an error message with a language, the same surface this packet's
  error-message work covers.

### 2.6 Vocabularies with labels in many languages

| Vocabulary | How it stores a name per language | Source |
| --- | --- | --- |
| QUDT units | `rdfs:label` once a language, 24 tags on `unit:M` (`"Metre"@en`, `"Meter"@en-US`, `"Mètre"@fr`, `"メートル"@ja`, `"米"@zh` ...), plus one untagged `"Metre"`, and `qudt:uneceCommonCode "MTR"` | `curl -H "Accept: text/turtle" https://qudt.org/vocab/unit/M` |
| Wikidata | A label, a description and aliases per language on each item; labels the same in every language can be stored once under the code `mul`, and lookup falls back through per-language chains to `mul` and then `en` | https://www.wikidata.org/wiki/Help:Default_values_for_labels_and_aliases |
| gist 14.1.0 | 226 `skos:prefLabel`, all `^^xsd:string`, no language tag at all, lower-case ("altitude") | https://raw.githubusercontent.com/semanticarts/gist/v14.1.0/ontologies/gistCore.ttl |
| schema.org | English `rdfs:label` and `rdfs:comment` only. **Not verified** in this session | https://schema.org/docs/developers.html |
| CLDR units | Each locale names each unit in long, short and narrow width with plural forms; ECMA-402 `Intl.NumberFormat` with `style: "unit"` renders a fixed list of these (meter, kilogram, liter, centimeter, inch ...). **Not verified** in this session | https://cldr.unicode.org/translation/units, https://tc39.es/ecma402/#table-sanctioned-single-unit-identifiers |
| UN/CEFACT Rec 20 | Common codes (MTR, KGM, LTR, EA, BX) with English names. **Not verified:** whether official names exist in other languages | https://unece.org/trade/uncefact/cl-recommendations |

Two consequences for this repository:

- **gist will not supply translations.** Its labels are untagged English. Any gist term the projector copies gets its
  other languages from us, or none (decision 11 notes gist's 226 prefLabels:
  `explorations/erp-ontology/DECISIONS.md`, decision 11).
- **Most unit names need no translator.** The unit scheme's concepts KG, M, L, cm and in (decisions 61 and 63,
  `explorations/erp-ontology/DECISIONS.md`) each have a CLDR name in every locale and a QUDT label in many. Each (EA) and
  Box (BX) are not CLDR units and need our own words. A unit concept could take its labels from QUDT through its
  alignment row, or the screen could ask `Intl` for the name; the second keeps the ontology's English label and lets
  the locale data name the unit. Which one is a choice (section 5, question 6).

## 3. This repository

### 3.1 Where English is fixed today

| Place | What fixes it | File |
| --- | --- | --- |
| The rule | Decision 11: labels and definitions are `skos:prefLabel` and `skos:definition`, "in English" | `explorations/erp-ontology/DECISIONS.md`, decision 11 |
| The term model | `Label` is "A name for people, in English" (trimmed, 1 to 80 characters); `Definition` one sentence, 12 to 400 characters; each term has one `prefLabel`, `altLabels` (default empty) and one `definition` as plain strings | `packages/foundation/modeling/vocabulary/src/Model.schema.ts`, lines 159 to 183 and 560 to 570 |
| The vocabulary | Every term's `prefLabel`, `altLabels` and `definition` are English literals, "word for word" what Benjamin accepted; the module says to change one only with a decision | `packages/kernel/src/Terms.vocab.ts`, lines 1 to 25 and from line 80 |
| The projector | `const language = "en"` ("The language every label and definition is written in (decision 11)"); `wordsOf` writes the one prefLabel, each altLabel and the definition with it | `packages/ontology/src/Project.rules.ts`, lines 127 to 184 |
| Generated sentences | A retired term's `skos:historyNote` is a sentence the projector writes, `Deprecated in ${since}.`, tagged `en` | `packages/ontology/src/Project.rules.ts`, `retirementOf`, about lines 195 to 205 |
| The graph model | `TextNode.language` is a string matched by `^[a-z]{2,3}(?:-[a-z0-9]{1,8})*$`, lower-cased on decode; there is no direction field | `packages/ontology/src/Graph.schema.ts`, lines 79 to 92 |
| The Turtle reader and writer | The reader keeps `term.language` and lowers it; the writer prints `"…"@lang` | `packages/ontology/src/Turtle.rules.ts`, line 132; `packages/ontology/src/Write.rules.ts`, line 242 |
| The generated files | Every label and definition is `@en` | `packages/ontology/generated/inventory.owl.ttl`, `packages/ontology/generated/inventory.skos.ttl` |
| The gate plan | Gate 4 asks "one prefLabel and definition `@en`, no empty text"; report 12's class row reads "One prefLabel and one definition per language" | `explorations/erp-ontology/research/12-projection-and-checks.md`, lines 193 and 428 |
| SHACL | Planned as `sh:name "R" ; sh:description "<description>"@en`; no SHACL file is generated yet (`generated/` holds the OWL and SKOS files only) | `explorations/erp-ontology/research/12-projection-and-checks.md`, line 256; `packages/ontology/generated/` |
| Record schemas | A field points at its term (`aboutClass("inv:Member")`, `aboutProperty("inv:membershipIn")`) and, beside the pointer, carries its own English `description` | `packages/kernel/src/Member.schema.ts`, lines 115 to 141; `packages/kernel/src/Terms.rules.ts` |
| Screen words | `importWords` ("Imported", "Already there", "Taken back" ...) and `reviewStepWords`, English constants | `packages/catalog/web/src/internal/format.tsx`, lines 28 to 42 |

Two smaller facts from the same reading. The coherence rules C1 to C16 rely on the decoded value for "a label and a
definition are not empty" (`packages/foundation/modeling/vocabulary/src/Rules.rules.ts`, lines 10 to 15), so a coverage
rule per language would be new. And the `TextNode` pattern would refuse a direction suffix (`he--rtl` has an empty
segment), while `n3` hands the direction separately; a right-to-left label read back from Turtle would lose its
direction without an error. That is my reading of the two files; no test exercises it.

### 3.2 What a term would need to hold words per language

The smallest change keeps every accepted English field exactly as it is and adds translations beside it, so no
ratified English text moves:

```ts
// A sketch for discussion, not a proposal of record. Model.schema.ts.
export const LanguageTag = S.String.check(/* BCP 47 well-formed, then lower-cased as TextNode does */)
export class TermWords extends S.Class<TermWords>("TermWords")({
  prefLabel: Label,                   // one a language: S14 holds by construction
  altLabels: S.Array(Label),          // other names people use in that language
  hiddenLabels: S.Array(Label),       // search only: header spellings an import should still match
  definition: S.optionalKey(Definition),
  ratification: S.optionalKey(Ratification), // absent = proposed, not yet accepted
  source: TranslationSource           // LiteralKit: "human" | "machine" | "agent" | "external" (QUDT, CLDR)
}) {}
// on each term: translations: S.Record(LanguageTag, TermWords), default {}
// on the vocabulary: languages: the supported tags, e.g. ["es", "es-mx", "pt-br", "fr", "de"]
```

What each other part would change:

- **`Label` and `Definition`.** "in English" leaves the description. The length limits are counted in characters:
  German definitions run longer than English ones, and 400 may be too few for a faithful one; 12 may be too many for
  a Chinese label. Each limit is either kept for all languages or set per script. **Not verified:** how long the
  current definitions would run in German.
- **The projector.** `wordsOf` takes `(language, words)` pairs: English from the fields as today, then each entry of
  `translations` that the chosen rule allows (only ratified ones, or all, section 4). `const language = "en"` becomes
  the source language of the vocabulary. The predicate lists in `owlPredicates`, `skosPredicates` and
  `allowedPredicates` (gate 3) do not change for prefLabel, altLabel and definition; `skos:hiddenLabel` would be added
  to both (`packages/ontology/src/Project.rules.ts`, lines 290 to 320; `packages/ontology/src/Constructs.rules.ts`,
  lines 215 to 250).
- **Generated sentences.** `Deprecated in 0.3.0.` is the projector's own sentence. It either stays English with `@en`
  only, or becomes a message with a translation per language like any screen string.
- **The graph and the Turtle reader.** `TextNode` gains an optional `direction` (`ltr`, `rtl`) if any right-to-left
  language is supported, and the reader keeps `n3`'s `direction`.
- **The byte-compared files.** More languages make `inventory.owl.ttl` and `inventory.skos.ttl` grow by one line a
  label a language. The writer already sorts by code point (`byCodePoint` in `Graph.schema.ts`); the order of
  language-tagged values of one predicate must be fixed too, or the byte compare flaps. **Not verified:** whether the
  writer sorts objects of one predicate today.

### 3.3 How the gates would extend

| Gate | Today | With languages |
| --- | --- | --- |
| Decoding the vocabulary | One `prefLabel`, one `definition`, non-empty | Each `translations` key is a well-formed tag in `vocabulary.languages`; each entry has exactly one `prefLabel` (by the type); within one language a text is not both `prefLabel` and an altLabel or hiddenLabel (SKOS S13) |
| Gate 4, coherence (a new rule beside C1 to C16) | none for languages | Coverage: every live term has an entry, or a ratified entry, for every supported language; a finding names the term and the missing tags. Whether a missing definition is a finding or a warning is open |
| Gate 1 and 2, the generated files re-parsed | `@en` only | Count `(subject, skos:prefLabel, lang)`: at most one (S14), and every supported tag present for every live term; the same rule read from the bytes, so a hand edit is caught |
| SHACL over the ontology itself | not built | One meta-shape on `skos:Concept` and `owl:Class`: `skos:prefLabel` with `sh:uniqueLang true`, `sh:languageIn` the supported list, and one `sh:qualifiedValueShape [ sh:languageIn ("es") ] ; sh:qualifiedMinCount 1` a required language |
| SHACL over the data (report 12's record shapes) | planned, `@en` | `sh:name`, `sh:description` and `sh:message` written once a language from the same words the vocabulary holds for the pointed term |
| Label coverage reported by the validator skill | English only | One row a language: terms with a ratified label, a proposed one, none |

The "at most one each" half costs nothing if the type holds one `prefLabel` a language: it cannot be broken in the
module, and the Turtle-level count only guards the generated bytes. The "every supported language" half is the real
rule, and it is the one that decides whether a new term can be added before it is translated.

### 3.4 One translation for the vocabulary, the screens and the schema annotations

The pieces exist:

1. **A field knows its term.** Record schemas carry `aboutClass`, `aboutProperty` and `aboutScheme` pointers next to
   their `description` (`packages/kernel/src/Member.schema.ts`, line 115 and following;
   `packages/foundation/modeling/vocabulary/src/Pointer.ts`, which reads the marks back as data).
2. **The vocabulary owning a screen word is already proposed.** Open decision 58 recommends that the vocabulary own
   the shared concept labels and that catalog web take "a labels-only projection of them for `importWords`", because
   "Taken back" is spelled twice (`explorations/erp-ontology/DECISIONS.md`, decision 58, open).

With words per language on each term, the flow would be:

- The ontology CLI writes, beside the Turtle, one generated labels file a language, keyed by CURIE
  (`inv:Member`, `inv:MembershipStatusScheme-active`), holding the prefLabel, the altLabels and the definition. It is
  generated from the module, like the Turtle, and is never edited by hand.
- A screen asks for a column header by the field's pointer: field → term CURIE → labels file for the person's locale,
  found by RFC 4647 lookup (`es-MX` → `es` → `en`). A field with no pointer (`noTerm`) keeps its screen string in the
  UI catalog.
- A schema field's `title` and `description`, and so the OpenAPI document, take the term's label and definition when
  the field points at a term. The English `description` on such a field is then a second home of the same fact, which
  decision 2 forbids (`explorations/erp-ontology/DECISIONS.md`, decision 2); a check could require that a pointed
  field have no hand-written description, or that it match.
- Concept labels feed the status words: `inv:MembershipStatusScheme-active` gives "Active" in every language, the
  screen keeps the pill.

Limits of this flow, which the other reports of this packet must cover:

- **Most screen words are not terms.** "All", "Not recorded", "Cancel", "24 of 200 rows need a decision" have no
  term. They need a message catalog with plurals (CLDR rules) whatever the ontology does.
- **A definition is not help text.** Definitions here are written genus-then-difference for an ontologist ("A
  relationship between one person and one tenant, made when ..."; `packages/kernel/src/Terms.vocab.ts`, `Member`).
  A form's help line wants something shorter. `skos:scopeNote` or a separate usage note is the SKOS place for it;
  the model has no field for one yet (`Model.schema.ts`, `termFields`).
- **Screens want inflection.** A header is a citation form ("Member"); a sentence needs a plural or a case. Either
  the UI catalog builds sentences around the label, or the term carries forms (OntoLex, section 2.4).
- **Labels a person sees and labels an ontologist writes can differ.** Decision 57 (open) already meets this: the
  outcome is "Imported" on screen and "Created" in a term
  (`explorations/erp-ontology/DECISIONS.md`, decision 57).

## 4. Where translations are written, and who accepts them

### 4.1 Three homes

| | A. In the vocabulary module, beside the term | B. A sidecar file a language, keyed by CURIE or IRI | C. A translation service keyed by IRI (General Translation or another) |
| --- | --- | --- | --- |
| Where the text lives | `packages/kernel/src/Terms.vocab.ts`, in each term's `translations` | e.g. `packages/kernel/src/terms/es.words.ts`, one `satisfies` record typed by the vocabulary's own keys | The service's store; the repository holds the source strings and, if pulled, a generated copy |
| Decision 2 (one TypeScript module owns every term fact) | Holds as written | Holds if the sidecars are TypeScript typed by the module: a stray or missing key fails to compile | Broken unless the service's output is pulled into committed files that the build reads |
| Review in a pull request | One diff shows the English and the translations of a term together | One diff a language; a translator sees only their file | Review happens in the service's editor; the pull request shows a pulled file, or nothing |
| A new term | Its pull request must carry every language, or coverage fails | It can land in English; each language file follows; coverage decides whether that blocks | Lands in English; the service proposes the rest |
| Size | 1,113 lines today; ten languages make the module several times longer | The module stays as it is | The module stays as it is |
| Translator tooling (XLIFF, PO, translation memory) | None | Possible by a generated export and import command | Built in |
| Reverse | Move entries out into sidecars by a command | Fold them back in | Pull everything and stop the sync |

B and C are not exclusive: a service can propose, and a command can write its proposals into the sidecar as
unratified entries (section 4.2). The service comparison itself belongs to report 05
(`explorations/i18n/research/05-translation-services.md`).

### 4.2 Ratifying translated terms

- In the ERP packet, the module holds ratified entries only: every term names the decision that accepted it, and gate
  4 checks the decision exists (decision 32, as described in
  `explorations/erp-ontology/research/12-projection-and-checks.md`, line 428; `ratification` in
  `packages/kernel/src/Terms.vocab.ts`).
- A translated prefLabel is a term's name in another language, so the same rule would ask Benjamin to ratify each one.
  He reads English; whether he ratifies Spanish or Japanese himself, or names a reviewer for a language, is his call.
- FOLIO is the cautionary case. Its translations have no review record in the file, and its `Actor` came out as a
  stage actor in German and Japanese (section 1.1). The same risk exists here: "Member" (a membership relationship),
  "Tenant" (a workspace owner, not a renter) and "Grant" (access, not money) are words a translator without the
  definition will get wrong.
- Ways to record it, from lightest to heaviest:
  1. A `ratification` (and `source`) on each `TermWords` entry, as in section 3.2. The projector writes only ratified
     entries, or writes all and lists the proposed ones in a report.
  2. One ratification for a whole language file at a version ("the es words of 0.3.0, decision N").
  3. SKOS-XL labels with their own provenance in the generated files, so a consumer can see which labels were
     ratified. It doubles the triples of every label and nothing here consumes it yet.
- Giving the translator the definition removes most of the ambiguity: a request that sends "Tenant" with "An
  organization for which this application keeps a workspace ..." gets a different word than "Tenant" alone. General
  Translation and most services accept a context note per string. **Not verified:** General Translation's field for it.

## 5. What this leaves for Benjamin to decide

1. **Which property carries a translated name?**
   - (a) `skos:prefLabel` per language tag, other names as `skos:altLabel` per tag (Recommended). It is the SKOS rule
     (S14), the repository already writes prefLabel `@en` (decision 11), and the "one each" check becomes structural.
   - (b) FOLIO's way, translations as tagged `skos:altLabel` with English as the one preferred label. It matches the
     Explorer's data but gives no "name to show" per language and allows two.
   - (c) SKOS-XL labels as resources. Room for provenance on every label, at twice the triples.

2. **Where are translations written?**
   - (a) A sidecar TypeScript file a language, typed by the vocabulary's keys, with a command that exports and imports
     a service's format (Recommended). Decision 2 holds, the module stays readable, and a service can feed it.
   - (b) In the module beside each term. Simplest to review, but the module grows several times over.
   - (c) In a translation service, pulled at build time. Least work for a translator, and the fact leaves the
     repository.

3. **Who ratifies a translated term, and what is projected before?**
   - (a) Each entry carries `ratification` and `source`; only ratified ones are projected and shown, proposed ones
     appear in a review list (Recommended). The ERP packet's rule extends as it stands, and no machine word reaches a
     person unseen.
   - (b) A whole language is ratified at once, by version. Less ceremony, coarser record.
   - (c) Machine or agent translations are projected at once, marked as proposed. Fastest; the FOLIO risk.

4. **What does coverage require?**
   - (a) Every live term has a ratified prefLabel in every supported language before a release; a new term may land
     in English and is reported until then (Recommended). Releases are complete without blocking daily work.
   - (b) Every pull request that adds a term carries all languages. Strict; slows every term.
   - (c) Coverage is reported, never required. The screens then fall back to English silently.

5. **Are definitions translated, and what is help text?**
   - (a) Labels and altLabels first; definitions translated too, but a missing one is a warning; a separate usage note
     (`skos:scopeNote`) becomes the help text a screen shows (Recommended). Definitions stay precise, help stays short.
   - (b) Labels only, as FOLIO does. Cheapest; the screens have no help text beyond English.
   - (c) Labels and definitions both required, the definition shown as help.

6. **How are tags chosen, and where do unit names come from?**
   - (a) The least specific tag that is true (`es`, `pt`, `fr`), a regional tag only where the words differ, RFC 4647
     lookup to English; units named by CLDR through `Intl` where CLDR has them, and by our own words for Each and Box
     (Recommended). No duplicated files, and unit names in every locale without a translator.
   - (b) FOLIO's language-region tags everywhere. Explicit, and es-es and es-mx are kept apart even when equal.
   - (c) As (a), but unit labels copied from QUDT through the alignment rows into the ontology. The ontology then
     carries the unit names itself, from a source we do not ratify.

7. **Is a right-to-left language in scope?**
   - (a) Not in the first set of languages; `TextNode` gets its `direction` field when one is added (Recommended).
     Nothing to build now, and the gap is named.
   - (b) Yes now: Hebrew or Arabic labels written `@he--rtl`, which the `TextNode` pattern would need to accept.

8. **Do screens take column headers and status words from the ontology?** This is open decision 58, widened.
   - (a) Yes for fields with a term pointer and for concept labels, through a generated labels file a language; all
     other screen words in the UI catalog (Recommended). One translation serves the Turtle, the screens and the
     OpenAPI text for pointed fields.
   - (b) No: the UI catalog owns every screen word, and a check compares shared ones with the prefLabels.
