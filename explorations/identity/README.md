---
type: Exploration
title: Identity
description: What the identity package looks like when it is designed for one composer per package in internal/identity.ts, every name written once, and its use held by a law across schemas, services and the model's blocks.
status: graduated
stage: graduated
next: graduated to goals/identity; step 1 (the package, under the provisional name) can start, and this folder keeps taking the decisions the goal asks for
---

# Identity

Benjamin asked for the identity package to be redesigned from first principles, with no upstream, to suit how this
repository uses it: each package keeps its composer in `src/internal/identity.ts`, and the line that builds it reads
badly today. He also asked that its use be enforced, since schema annotations, `Context.Service` keys and the
annotations of `@alchemy.run/domain` blocks do not go through it consistently. His words are in
[CAPTURE.md](CAPTURE.md).

The designs are tried in the scratchpad experiment `scratchpad/experiments/identity/`. Each decision is one file in
[decisions/](decisions/).

## Research

- [01 How the composer is used](research/01-composer-usage.md)
- [02 Names written by hand](research/02-unidentified-sites.md)
- [03 Names and annotations in the model's blocks](research/03-alchemy-domain-naming.md)
- [04 What an identity string reaches](research/04-stored-and-wire-exposure.md)
- [05 How a rule is enforced here, and what leaving the vendored copy means](research/05-enforcement-machinery.md)
- [06 The upstream pattern](research/06-beep-effect-upstream.md)
- [07 Every Effect API that takes a name](research/07-effect-naming-apis.md)
- [08 The proof round, and the review of the packet](research/08-the-proof-round.md)

## Trail

- 2026-12-03: opened. The packet, the capture and the scratchpad experiment; seven research lanes started.
- 2026-12-03: the seven reports written. Round one answered, each as recommended: an identifier starts with the
  package's npm name; it is the package and a name with nothing between; every owned workspace has
  `internal/identity.ts` and a law requires it (this morning's public-surface decision superseded); the RDF half is
  dropped.
- 2026-12-03: round two answered, each as recommended: the owned package keeps the name `@beep/identity` and the
  vendored schema and utils are patched in the sync; every schema class and every exported schema takes its name
  from the composer; the law lands first and covers a package from the pull request that converts it; a description
  is required by the type. Four candidate designs started in `scratchpad/experiments/identity/candidates/`.
- 2026-12-03: four candidates built and judged (`tokens`, `names`, `free`, `makers`; 70 tests). `makers`, where the
  composer wraps Effect's constructors, is ruled out: the Effect language service no longer sees the declaration, so
  a wrong `Self` compiles. A judge's probe corrected a claim of round one: the language service's
  `package-identifier` pattern is `<package>/<file stem>/<Class>`, so it cannot hold `<package>/<Name>`, and the
  identity law refuses literal keys instead.
- 2026-12-03: round three answered, each as recommended: three verbs on the composer (`$I.id`, `$I.annotate`,
  `$I.named`); a class's or an error's record stays plain and the law holds its description; the law reads `src`
  only; the composer adds no title. The chosen design is built at the root of the experiment from `tokens` and
  `free`.
- 2026-12-03: the proof round ([research 08](research/08-the-proof-round.md)). Nine agents used the design on real
  errors, services, value schemas and blocks, wrote the law as a pure function with its autofix and ran both over
  every owned workspace, and attacked `Identity.ts` on its types, its run time and its reach. Round four answered,
  each as recommended: a repeated name ends with its declaration's name; a check carries a plain record and no
  name; a request context keeps its key; a name is PascalCase by the type.
- 2026-12-03: the brief and the goal's SPEC and PLAN drafted, then read by five reviewers. Rounds five and six
  answered, each as recommended: the law covers a package by its `identity.ts`; the new package is built under a
  provisional name; `annotate`'s one claim is an `unsafeAssert`; tests use the package's composer; a schema another
  file can reach is an export; a wire side may repeat its schema's name; `defect` moves to `@beep/utils`; a sweep
  writes a missing description. `Identity.ts` was brought under the laws an owned package is read by.
- 2026-12-03: Benjamin said [the brief matches](decisions/2026-12-03-the-identity-brief-matches.md). Graduated to the goal
  [identity](../../goals/identity/SPEC.md). Its sweeps
  [merge through the gate](decisions/2026-12-03-sweeps-merge-through-the-gate.md); steps 1, 2 and 30 wait for him.

## Goals

List this packet’s goals and their status with `bun run beep docs links explorations/identity`, or find their specifications with `rg -lUP '\A\x{FEFF}?---\h*\R(?:(?!^---\h*\r?$).*\n)*?^[\x22\x27]?from[\x22\x27]?\h*:\h*[\x22\x27]?explorations/identity[\x22\x27]?\h*(?:#[^\r\n]*)?\r?$' goals/*/SPEC.md`.
