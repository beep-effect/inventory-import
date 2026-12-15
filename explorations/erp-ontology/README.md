---
type: Exploration
title: ERP ontology
description: A taxonomy and ontology for an operations ERP and WMS such as Sutton, built from published ontologies and what is public about Sutton, and tied to this repository's domain model.
status: graduated
stage: graduated
next: Build goals/catalog-and-shacl from report 19, starting with the stored record and test boundary placement and Slice 2 open decisions.
---

# ERP ontology

The question: what are the things an operations ERP and WMS like Sutton deals in, how do they relate, and how does
this repository's domain model point at them?

The thin thread is the first deliverable (decision 8). It answers two questions: who belongs to which organization
with which role (CQ-P06), and at which scope (CQ-P11). [Report 14](research/14-thin-thread.md) is its one specification. Section 1.1 says what counts as
done and section 5 gives the question and its expected answer. Decisions 112 to 118 update the design. Nothing is
owed from Benjamin for the thread now. Benjamin said the brief matches (119), and the exploration graduated to the goal
[erp-vocabulary](../../goals/erp-vocabulary/SPEC.md). Its SPEC carries the five forbidden conclusions he signed (117,
121), and the thread's gate 8 runs CQ-P11 beside CQ-P06 (120). A commit that changes an
expected-rows file says so, and the release notes name the question with its old and new answer (118). The
thread is built and merged to `main` as pull request 8: the goal's
[PLAN](../../goals/erp-vocabulary/PLAN.md) says what was built and checked. Slice 1 is built too and merged to
`main` as pull request 23 on 2026-11-26: its [PLAN](../../goals/party-slice/PLAN.md) says what was built and
checked. The [December 14 decision](decisions/2026-12-14-catalog-terms-with-shacl-is-the-second-slice.md) settles the order under decision 124. Catalog terms and SHACL come second, tenant lists and values third. [Report 19](research/19-catalog-and-shacl.md) prepares the next goal.

The goal `party-slice` has no brief of its own: decision 147 opened it, one goal per slice, and its SPEC cites that
decision and this packet's brief.

ROBOT v1.9.11 was approved and tried outside the repository (112). Its jar is 82,708,624 bytes, sha256
`53cd275c8e4c0dad1fc2c1c34174876795cd7d6b6926e1444adcbb0cb3c7ab26`. Under Java 17.0.2 the DL profile check
passed a small test ontology, HermiT found it consistent with exit 0, and an inconsistent variant exited 1. Java 17
is pinned by major version (113); Java 27 was never tried and is not the pin. CI runs gate 9 in its own job (passing on GitHub since 2026-11-23), with
the jar restored from a cache keyed by its sha256, fetched only on a miss and hash-checked (114).

Slice 1, the party slice, follows the thread and is specified as [goals/party-slice](../../goals/party-slice/SPEC.md),
whose nineteen questions (O1 to O19) Benjamin answered on 2026-11-26 as decisions 129 to 147, with 148 to 153; 154 to 175
answer report 18's questions, 176 accepts it as the text of the slice's terms, and 177 to 179 answer what the steps
that built them set aside. Benjamin will take each of the 45 open decisions with a concrete record
when the slice that needs it is specified; slice 1's were answered on 2026-11-26, and 56 and 90 on 2026-11-29
(pull request 134). Decision 116 asks how a grant names the location or field it covers;
organization scope remains enough for the thread (115). Gate 10 is not built (decision 27, answered (a)).

| Report | Headline |
| --- | --- |
| [01 A starting model](research/01-starting-model.md) | A small gist core, a party model neither seed has, the seeds' stock and commitment distinctions kept whole, and every domain class carrying the IRI of its term. |
| [02 Schema as the source](research/02-schema-as-source.md) | TypeScript is the only hand-written source and Turtle is generated, but the terms live in one vocabulary module that records point at, not in the record schemas. |
| [03 The ontology skills reviewed](research/03-skills-review.md) | 121 checked findings in beep-effect's ontology skills: commands that fail or run backwards, a shared folder never copied here, and a BFO and hand-edited-Turtle design that this packet's decisions replace. |
| [04 Scope and competency questions](research/04-requirements.md) | Fifty competency questions from the repository's records and Sutton's public documents, 22 of them must, ten with drafted SPARQL (twelve query blocks that parse), and the import's provenance terms left to 09. |
| [05 The term model](research/05-term-model.md) | The vocabulary module's own schemas: class, property, scheme, concept, disjoint group and alignment entries, typed pointers and lift paths from records, and 26 rules one test can hold. |
| [06 Party and access terms](research/06-party-and-access-terms.md) | CQ-P01 reads customer and vendor flags on the tenant's `SourceRecord`, not on the `Organization` (decision 34; two more flags pending Q89). A `ContactAssignment` links a person to an account and carries the purpose and contact point (decisions 39 and 43). |
| [07 Catalog and value terms](research/07-catalog-and-value-terms.md) | The item as a specification with identifiers that never decide identity, bills, routings and price lists, and quantities, money and cost observations that keep the unit and the exact digits. |
| [08 Warehouse and stock terms](research/08-warehouse-and-stock-terms.md) | Places, lots, labels and serial units kept apart, stock positions whose measures overlap by stated arithmetic, and a flour pallet worked through every term. |
| [09 Commitment and event terms](research/09-commitment-and-event-terms.md) | Orders and lines met by events through allocations, EPCIS-shaped execution events, the accounting boundary, the import's own events, and how each meets the Alchemy domain layer. |
| [10 Taxonomies](research/10-taxonomies.md) | Forty concept schemes, each concept's notation equal to the record's literal, with sample counts and the code lists that get no scheme. |
| [11 The gist projection and alignments](research/11-gist-projection-and-alignments.md) | A gist 14.1.0 name enters when a slice needs it. Only stated disjointness pairs between admitted classes enter (24 across the full design, decisions 13 to 15). The four contact alignment rows return (decisions 39 and 43). |
| [12 Projection and checks](research/12-projection-and-checks.md) | The projector's mapping from every term-model construct to OWL, SKOS and SHACL, its determinism rules, and the twelve gates of decision 6 with what each catches. |
| [13 Term index](research/13-term-index.md) | Terms and properties across the nine designs, with counts, the collisions resolved and the Sutton-only or later terms not proposed. Which properties get a local name remains open (pending Q19). |
| [14 The thin thread](research/14-thin-thread.md) | The terms and records (sections 2 and 3), how the member's role answers the question (4 and 5), and how to check and package the result (6 to 8). |
| [15 What the foundational audit of the thread found](research/15-audit-findings.md) | The auditor's two runs, what its adversary landed, why the audit is advisory (decision 107) and five design points still to rule on. |
| [16 Sutton's API schema against the packet's Sutton rows](research/16-sutton-schema-check.md) | What the schema confirms and overturns in report 11's 28 Sutton rows, the records Sutton has that the packet lacks, and three questions (decisions 125 to 127). |
| [17 A plan for modelling Sutton whole](research/17-sutton-whole-model-plan.md) | Sutton's 200 record types placed against the packet, eight slices with what each waits on and which pointers run forward, 45 findings where schema and design disagree, 24 new questions, and what a review disputed. The readers' output is `assets/sutton/readings.json`. |
| [18 The party slice's terms](research/18-party-slice-terms.md) | Slice 1's terms for one accepting decision, final to decisions 154 to 175: 10 new classes, 53 properties (27 object, 26 datatype), 7 schemes and 24 concepts with `Member`'s and `membershipIn`'s new wording and `Party`'s exception entry, each property's evidence and step, fifteen gist links, the gist parents, disjoint pairs and gist properties read from the pinned file, Sutton's slice-1 fields as placed, the questions each term serves, the choices it makes and the questions answered since its first draft. Accepted as decision 176; steps 9 to 12 of `goals/party-slice` built its terms. |
| [19 Catalog terms and SHACL](research/19-catalog-and-shacl.md) | The stored item, candidate terms, expected answers and failing examples for gate 11. |

Inputs kept outside the repository: the two seed reports of 2026-11-22, and Benjamin's earlier private notes (a
first class list, a decision log and a product model read from public sources).

## Trail

- 2026-11-22: packet opened from Benjamin's request ([CAPTURE.md](CAPTURE.md)); first model written; four opening
  questions put to Benjamin ([DECISIONS.md](DECISIONS.md)).
- 2026-11-22: answers 1, 3 and 4 recorded (3 against the recommendation: Account is an Organization with role
  flags); beep-effect read and question 2 argued both ways ([02](research/02-schema-as-source.md)).
- 2026-11-22: questions 2 and 5 to 7 answered: a TypeScript vocabulary module is the source, a local projector
  writes the Turtle, a reasoner runs from the start, the namespace stays `example.org` for now.
- 2026-11-22: beep-effect's ontology skills reviewed before use ([03](research/03-skills-review.md)); nothing
  edited yet.
- 2026-11-22: the skills' defects fixed upstream in a beep-effect worktree (branch `fix/ontology-skills-review`,
  uncommitted); the adaptation for this repository not started.
- 2026-11-22: upstream fixes opened as beep-effect pull request 3480; the fixed skills and `_shared` copied here
  and adapted (`.agents/skills/_shared/project-profile.md` holds this packet's decisions for them).
- 2026-11-22: reports 04 to 12 designed in parallel and reconciled into report 13; their 106 questions, one new
  question and the brief's appetite merged into open decisions 8 to 87; the [brief](BRIEF.md) written; stage moved
  to shape.
- 2026-11-22: a sceptic's review of the whole design checked against the reports, gist 14.1.0 and the repository;
  the real problems fixed in place (report 13, "Changes after the sceptic review"), the recommendations of decisions
  34, 74 and 77 changed, and four questions added (88 to 91).
- 2026-11-22: Benjamin answered nineteen decisions, including the new decision 93, and chose the thin thread before
  the party slice. The [decision log](DECISIONS.md) records the answers.
- 2026-11-22: seven more answers (22, 26, 38, 46 and 94 to 96) settled the thread's terms, field pointers, engines
  and gates.
- 2026-11-22: decisions 24 and 97 to 101 settled versioning, the exception for a class with no gist parent, the audit
  fields, which records are enrolled, which People fields wait for the party slice, and what a scheme ruling covers.
  [Report 14](research/14-thin-thread.md) brings those answers together in sections 8, 2.1, 3 and 1.5.
- 2026-11-22: the foundational auditor ran twice on the thread's terms and its adversary failed every proposal
  ([report 15](research/15-audit-findings.md)); decisions 102 to 111 made the audit advisory and accepted the 18
  terms as a set.
- 2026-11-23: decisions 112 to 121 approved the reasoner (ROBOT v1.9.11 on Java 17, tried), put gate 9 in a CI job,
  added CQ-P11 to the thread and five signed forbidden conclusions; Benjamin said the brief matches (119) and the
  packet graduated to [goals/erp-vocabulary](../../goals/erp-vocabulary/SPEC.md).
- 2026-11-23: the thin thread built in thirteen steps and closed by review: the vocabulary module, the helpers'
  package, the projector, nine gates and the CI job for gate 9, on branch `docs/erp-ontology-packet`, merged to `main` as pull request 8.
- 2026-11-26: Sutton's API schema read with Benjamin's demo key ([report 16](research/16-sutton-schema-check.md));
  decision 123 allows its names here, decision 124 takes back the rule against modelling Sutton whole, and 125 to
  127 are open.
- 2026-11-26: six readers placed every Sutton record type against the packet and
  [report 17](research/17-sutton-whole-model-plan.md) plans the whole model in eight slices; four reviewers tried to refute it and their corrections are in it.
  Decision 128: the business things get terms, the settings and layouts do not. Nothing is built from it.
- 2026-11-26: Benjamin answered slice 1's open decisions and the alignment file's (12, 17 to 19, 27 to 31, 33, 35 to
  37, 44, 45, 87, 89, 125, 126) and report 17's P1 and P2, each on a `test_` fixture where it is about a record: his
  Sutton workspace is an empty trial (decision 36). Forty-seven are open; slice 1 waits on none but 47, which is deferred.
- 2026-11-26: slice 1 specified as the goal [party-slice](../../goals/party-slice/SPEC.md): six readers, a draft, two
  rounds of review. Nothing is built. Its rows O1 to O19 are open and not yet in this packet's Open table (its PLAN, step 6).
- 2026-11-26: steps 1 to 6 of `goals/party-slice` done. The metamodel, projector, gates 3 to 5, the lift and gate 8's
  groundwork are built with no term added; O1 to O19 and five readings are decisions 129 to 152, each answered as
  recommended, and 153 rules gist's `rangeIncludes` note a hint.
- 2026-11-26: step 8 of `goals/party-slice`: [report 18](research/18-party-slice-terms.md) designs slice 1's terms for
  one accepting decision (129). No term is added until Benjamin accepts it; its questions are his.
- 2026-11-26: report 18 revised to decisions 154 to 167, which answered its sixteen questions but the first and
  step 7's open points: four properties added (`membershipWorkspace`, `memberContactPoint`, `profileImage`,
  `profileText`), four gist links, and the gist parents, pairs and properties read from the pinned file. Five
  questions remain, the first the accepting decision's number.
- 2026-11-26: report 18's second review added questions 6 to 10, and decisions 168 to 175 answered its second list's
  questions 2 to 10, each as recommended. The report is final to them: `membershipIn` reworded, `Party` stores no id,
  the flags only on a trading account's record, `memberContactPoint` under `gist:hasAddress`, and no count of terms
  moved. One question remains, the accepting decision's number (recommended: 176).
- 2026-11-26: Benjamin accepted report 18 as decision 176. Decisions 154 to 175 answered its questions; no term is in the
  module yet (steps 9 to 12 of `goals/party-slice`).
- 2026-11-26: steps 9 to 14 of `goals/party-slice` built the slice: report 18's terms in the module (17 classes, 62
  properties, 9 schemes, 28 concepts), the access records enrolled, CQ-P01 to CQ-P05, CQ-P07 and CQ-P09's party half
  on `test_` fixtures, gate 9 on each fixture, and gate 4 reading report 18's coverage table against the module;
  decisions 177 to 179 answered what steps 9 to 12 set aside. Step 15 corrected the documents the build made false.
- 2026-11-26: `goals/party-slice` is done: its closing review found no required finding. The branch is not pushed.
- 2026-11-26: `goal/party-slice` pushed and merged to `main` as pull request 23 (merge commit `64885a89`).
- 2026-11-29: Benjamin answered 56 (the review outcome scheme has five concepts) and 90 (the SKU match key keeps
  punctuation), merged as pull request 134. Forty-five are open. Which slice comes second is logged as deferred
  under decision 124: the brief's Map and report 17 section 3 disagree, and only the next goal waits on it. Report
  17's P3 to P19 and P21 to P24 are pointed to from the Open section, each deferred to the slice that needs it.
- 2026-11-29: the brief's dated status note lists the counts, decision numbers and paths it gave that are no longer
  so.

- 2026-12-15 — [Report 19](research/19-catalog-and-shacl.md) follows the December 14 order and identifies the first stored examples for Slice 2.
- 2026-12-15 — Benjamin answered [the next-wave decision](../../decisions/2026-12-15-start-app-sandbox-and-catalog-and-shacl.md) to seed and start [catalog-and-shacl](../../goals/catalog-and-shacl/SPEC.md).

## Goals

List this packet’s goals and their status with `bun run beep docs links explorations/erp-ontology`, or find their specifications with `rg -lUP '\A\x{FEFF}?---\h*\R(?:(?!^---\h*\r?$).*\n)*?^[\x22\x27]?from[\x22\x27]?\h*:\h*[\x22\x27]?explorations/erp-ontology[\x22\x27]?\h*(?:#[^\r\n]*)?\r?$' goals/*/SPEC.md`.
