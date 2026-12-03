---
status: open
started: 2026-12-03
template: probe
libraries: 
---

# identity

What does the identity package look like when it is designed for one composer per package in internal/identity.ts, and every name is written once?

The exploration is `explorations/identity/`; its decisions bind what is here.

## What was tried

- **Four call-site shapes**, each as tested code over the same eight scenarios: `tokens` (the composer mints only
  what Effect's own constructors take), `names` (`$I("X").id`), `free` (free functions with reasons in the
  refusals) and `makers` (`$I.Class`, `$I.TaggedError`). Judged under three lenses; in history at `4bb3af5b`.
- **The chosen design** at the root: `Identity.ts` (the whole package), `internal/identity.ts` (a package's one
  line), `scenarios.ts` (the eight scenarios), `scenarios.test.ts` and `types.test-d.ts`.
- **Real files rewritten with it** in `rewrites/`: errors and services of four packages, value schemas of five, and
  a real aggregate with its decisions under the library's prover.
- **The identity law** as a pure function in `law/`, with fixtures and a census of every owned workspace
  (`law/CENSUS.md`); its autofix in `law-fix/` with a measurement (`law-fix/MEASURE.md`); a sceptic's audit of both
  (`law-audit/AUDIT.md`).
- **Three adversarial reviews** of `Identity.ts`: its types, its run time and what the verbs cannot name. Their
  reproductions are in history at `f9724cf2`; their fixes are in `Identity.ts` and its tests.
- **A review of the packet** under five lenses, and a second pass over `Identity.ts` with a sceptic behind it.

## What was found

- Wrapping Effect's constructors (`makers`) blinds the Effect language service: a wrong `Self` compiles. The
  composer mints what the constructors take and stays out of their way.
- Three verbs reach everything in scope: `id` where a string is taken, `annotate` for a plain schema, `named` for a
  block's record and a schema's wire side.
- The language service's `package-identifier` pattern is `<package>/<file stem>/<Class>`; it cannot hold
  `<package>/<Name>`, so a law does.
- A check's identifier names every schema that ends with the check, so a check takes no name.
- A name is one PascalCase literal: the type refuses everything else with its reason, for about 0.1 s of type-check
  over the repository.
- Only a tagged union needs its statics carried over an `annotate`; Effect's rebuilt schema owns the rest.
- The law needs no types and runs in about 4 s. Its autofix converts 856 files and leaves 158 findings for a
  person, of which 91 are descriptions nobody wrote.
- Read as an owned package's file, `Identity.ts` was refused by five laws (one `as`, one form of a two-value
  function, an absence test, unions of literals, a missing `readonly`). It now passes their readers, and its one
  compiler claim is an `unsafeAssert` Benjamin approved.
- `annotate`'s record takes a declaration's keys (`toCodecArbitrary`, `toEquivalence`, `toFormatter`), checked
  against the schema's own type parameters, so a declared schema is named like any other.
- `law/` and `law-fix/` predate round four: they hold a name equal to its declaration, accept `$I.named` on a
  check and would convert a request context's key. The goal's law follows the decisions.

The full account is `explorations/identity/research/08-the-proof-round.md`.
