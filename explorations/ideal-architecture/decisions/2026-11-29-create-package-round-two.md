---
type: Decision
title: "`beep create-package`, round two: families, contents, templates and proof"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/test/CreatePackage.slow.test.ts
---

Round one settled that `bun run beep create-package` makes one package a run in this repository's shell and registers
it in every list a check reads. Four questions on what it offers and how it is held. I chose; the agent recommended
the same each time.

- Which families does the first version offer? Options: "Every repeating family (Recommended)"; "Context layers and
  drivers first"; "Every repeating family, plus apps". Answer: context (each of contract, domain, host, web), drivers,
  foundation (each kind), tooling and ui-system. The singletons (kernel, infra, ontology, web-kit) and apps are
  refused with a sentence saying so: there is one of each, and an app is a Worker with migrations and deploy wiring,
  a design of its own.
- What does a new package hold? Options: "Shell plus one smoke test (Recommended)"; "Shell plus a starter Module";
  "Shell only, no test". Answer: `src/internal/identity.ts` and one test proving the package resolves and its
  identity composes. No invented Module. A web package also gets `components.json` and `.oxlintrc.json`; a domain
  package the multi-project vitest config and its `turbo.json`. Whether every law accepts a package this empty was not
  verified when I answered: the goal's first step proves it, and a law that refuses comes back to me.
- How are the templates kept? Options: "TypeScript data, manifest by schema (Recommended)"; "Handlebars files".
  Answer: functions in a `*.data.ts` taking a decoded input schema, as `scratch new` has; `package.json` is built as a
  value and encoded through a schema, never from text. No handlebars dependency.
- How is the generator held? Options: "Slow test scaffolds each family (Recommended)"; "That, plus
  `delete-package`"; "Fast parity test only". Answer: a `*.slow.test.ts` generates one package of every family and
  layer and runs the laws and its type-check on each, and a fast test holds each family's file plan equal to an
  existing package's file list. No `delete-package` yet: removal stays by hand until it is wanted.

Reverse: each is a property of the command; narrowing the families or swapping the templates changes no package
already made.
