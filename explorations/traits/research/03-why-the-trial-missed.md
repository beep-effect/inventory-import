---
type: Research
title: "Why the Traits trial missed its bar, and what of that is ours to change"
description: "The first trial's three misses traced to their causes: a default decision model that answers differently each call, a rung 2 trait that needs worked examples and not a list of names, and labels two readers did not share. Seven other decision models run on the same 24 files with the same six traits; two meet the bar."
from: explorations/traits
---

# Why the trial missed, and what we control

Benjamin, on the first trial's result (`decisions/2026-12-03-investigate-the-miss.md`): "figure out why. Is it
something we can control?" It is. The six traits were not changed for any count below; only the decision model was.

## The answer

| | `~typesafe/jev-latest` (the setup guide's default) | `perplexity/pplx-decider-v1.2` | `liquid/d1.3-ultra` | Bar |
| --- | --- | --- | --- | --- |
| Known violations flagged | 9 of 12, 9 of 12 | 9 of 12 | 9 of 12 | 75 % |
| Violation findings wrong | 9 of 32 (28 %), 8 of 32 (25 %) | 2 of 31 (6 %) | 4 of 38 (11 %) | at most 25 % |
| ... counting arguable as wrong | 41 %, 38 % | 13 % | 16 % | |
| Second run agrees, by chunk | 21 of 32 (66 %) | 32 of 32 | 32 of 32 | 90 % |

**With either of the two other models the same six traits meet all three numbers of the bar.** The three known
files they miss are the same three: the two rung 2 files, and file 03, whose label the reviewer did not agree with.

## Cause 1: the default model answers differently each time

The same request, sent ten times to `~typesafe/jev-latest` (file 22 against `behaviour-sits-on-its-schema`, one
provider, TypeSafe), gave a violation probability of 0.66, 0.70, 0.49, 0.57, 0.59, 0.61, 0.63, 0.58, 0.64 and 0.63.
Sent with all six traits in one request, one of ten calls answered "compliant". Five whole runs of the 24 files
agreed pairwise on 19 to 29 of 32 chunks; 39 assessments were flagged in some run and 23 in every run.

It is the model, not Traits and not the batching. The same request six times to eleven other decision models:

| Model | File 22 (breaks rung 5): P(violation), six calls | File 19 (keeps it) |
| --- | --- | --- |
| `typesafe/jev-1.14` | 0.56 to 0.66 | compliant, 0.03 to 0.08 |
| `liquid/d1.3-ultra` | 0.94, six times the same | 0.03, the same |
| `perplexity/pplx-decider-v1.2` | 0.91, the same | 0.01, the same |
| `microsoft/microsoft-decision-1.1` | 0.99, the same | 0.00, the same |
| `google/gemini-decision-1` | 0.83, the same | 0.01, the same |
| `baseten/bison-1` | 0.99, the same | 0.05 (two values) |
| `heygen/heygen-decision-1` | 0.98, the same | 0.01, the same |
| `nace-ai/drex-max` | 1.00, the same | 0.00, the same |
| `openai/gpt-6-luna-decisions` | 0.74, the same | 0.26, the same |
| `morph/reflex` | 0.76 to 0.81 | 0.01 to 0.02 |
| `upstage/solar-decide` | 0.99 to 1.00, 6 s a call | mixed labels |
| `cloudflare/clef` | "not applicable", three providers | 0.03 to 0.05 |

Most answer identically on every call and sit far from one half. The Decisions API lists no seed or temperature for
any of them, so the model is the only control. **Ours to change: one line of `traits.ts`.**

## The seven models on the whole corpus

Same six traits, same 24 files, each model run twice. Every one agreed with itself on 32 of 32 chunks.

| Model | Known found | Findings | True / false / arguable | Inconclusive |
| --- | --- | --- | --- | --- |
| `perplexity/pplx-decider-v1.2` | 9 of 12 | 31 | 27 / 2 / 2 | 6 |
| `liquid/d1.3-ultra` | 9 of 12 | 38 | 32 / 4 / 2 | 0 |
| `google/gemini-decision-1` | 6 of 12 | 24 | 22 / 1 / 1 | 2 |
| `baseten/bison-1` | 10 of 12 | 50 | 21 not judged | 1 |
| `nace-ai/drex-max` | 8 of 12 | 31 | 12 not judged | 12 |
| `heygen/heygen-decision-1` | 7 of 12 | 37 | 15 not judged | 0 |
| `microsoft/microsoft-decision-1.1` | 5 of 12 | 15 | 4 not judged | 0 |

The first three had every finding judged (21 more verdicts, by the reviewer of the first 38, with the same
readings). For those two best models the probability means something: at 0.5 and over, Perplexity's findings are 23
true, 0 false, 1 arguable; Liquid's 27, 2 and 1. No model flagged a keeping file on its own trait.

Liquid's four wrong findings are all `behaviour-sits-on-its-schema`: of its 38 findings, 24 are that trait, and 20
of those are right. Most are a free exported function beside its schema, in the schema's own file.

## Cause 2: rung 2 needs examples, not a list

`reuse-the-shipped-schema` found neither known file with any model. Two things were wrong, both ours:

- **My list left out the answer.** Both known files rebuild `S.OptionFromNullOr` or `S.OptionFromOptionalKey` by
  hand. Those are in the index's `takes-a-schema` slice, which I did not put in the trait's body.
- **A name in a list is not enough anyway.** With that slice added, both models still answered compliant or not
  applicable on both files. With one worked example added to the body (the hand build of `OptionFromNullOr` beside
  its shipped form), file 12 was flagged by both (0.53 and 0.74), the keeping files stayed clean, and Perplexity's
  wrong flag on file 17 went. File 20, the `OptionFromOptionalKey` twin the example does not show, stayed missed.

So a classifier does not know what `effect/Schema` ships; it matches what the trait shows it. Rung 2 as one rule
("anything shipped") is not checkable this way. A trait for one named rebuild, with its example, is. The example
was written from file 12's own code, so that one hit proves little beyond the mechanism.

## Cause 3: what counted as wrong

- **Labels two readers did not share.** File 03 (a blank key treated as absent while a setting is read) was labelled
  a rung 1 breach by one sub-agent and judged not one by another; file 18's rung 4 breach was judged arguable. Rung 1
  has the fewest clear cases in this repository's history: its findings were 1 true, 1 false and 2 arguable.
- **One reading decides rung 5.** The reviewer counted a free helper in the schema's own file as a breach of
  `behaviour-sits-on-its-schema`. The trait's words say "not a free helper beside the business logic". The 25
  verdicts on that trait rest on that reading, and it is Benjamin's to confirm.
- **Chunks.** Traits cuts a file every 200 lines and shows the model one piece. File 24 states its rules in the
  first piece and re-checks them in the second, so the first piece's flag is wrong and the second's is right. Not
  ours to change without patching Traits; short files are not affected.

## What was not shown

- Two runs a model is thin proof of "always the same".
- One reviewer, a sub-agent, judged all 59 findings; the orchestrator read four. Benjamin judged none.
- The count of known files is still two a trait.
- Cost was read for the default model only (about one cent a run of 24 files). Perplexity's listed price is a
  quarter of it, Liquid's the same.
- `derive_trait`, Codex and a check during real work are still untried.
