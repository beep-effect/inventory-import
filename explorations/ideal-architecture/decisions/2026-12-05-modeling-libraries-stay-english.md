---
type: Decision
title: "The ported modeling libraries' messages stay English"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Modeling libraries stay English"
  - "Messages through @beep/locale"
recommended: "Modeling libraries stay English"
answer: "Modeling libraries stay English"
decides: goals/modeling-ports#8
---

# The ported modeling libraries' messages stay English

## Question

semver's error messages choose "constraint(s)" and "version(s)" by count, and upstream's tests assert them. The
plural-helpers law refuses a count-chosen plural outside `packages/tooling/`, `packages/infra/`, the app CLI and
`apps/docs/`, the paths the docs-and-cli-stay-english decision keeps in English. Are the ported libraries' messages
screen text?

## Answer

"Modeling libraries stay English". The ported packages' messages are developer-facing errors, not text a person
reads on a screen. The port adds the ported packages' folders under `packages/foundation/modeling/` to the locale
laws' English-only list in `Locale.check.ts` (`readerTextLeftOut`), named one by one, beside tooling and the CLI.
Upstream's messages and their tests stay as they are. A message the app shows to a person still goes through
`@beep/locale` where the app shows it.

- Rejected: "Messages through @beep/locale", which makes every ported library depend on the locale package for
  developer errors.
- Lands with: [goals/modeling-ports](../../../goals/modeling-ports/SPEC.md).
- Reverse: take the folders out of the list and move the messages into the catalog.
