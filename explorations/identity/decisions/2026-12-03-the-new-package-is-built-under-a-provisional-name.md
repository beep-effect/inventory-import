---
type: Decision
title: "the new identity package is an owned package under a provisional name until the close"
date: 2026-12-03
state: answered
---

Raised by the review of the draft brief and goal. The draft put `Identity.ts` inside the still-vendored
`@beep/identity` as a local file. A reviewer found that the formatter's ignore list, oxlint, and the Effect-imports,
tags and defaults laws leave a vendored package's folder out, so nothing would hold the file until the close, and
that its tests could not import `LiteralKit` or the domain blocks: `@beep/schema` already depends on
`@beep/identity`. He was asked by dialog, with the recommended option first, and chose it.

- Question: where does the new `Identity.ts` live while 18 packages still use the old composer?
- Answer: "Provisional package (Recommended)". A new owned package made with `create-package` under the
  provisional name `@beep/identity-next`, with the experiment's tests moved whole. At the close the vendored
  package is deleted and this one takes the name `@beep/identity`: the import line of each `identity.ts` and each
  `package.json` dependency change, and nothing else imports the package by name.
- Rationale: the file is held by every law, the formatter and the lint from its first commit, which is what "the
  package is written to every law" asks; the rename is small because a package's code imports `$I` by relative
  path, never the package. Rejected: "Local file in the vendored one" (no rename, but unread by the laws for about
  two weeks, with the `LiteralKit` and block tests dropped) and "New permanent name" (the patched `@beep/schema`
  and `@beep/utils` would import an `@inventory` package, and beep-effect could not take the redesign back under
  its name).
- Not as the option said: "tests moved whole" holds only until the close. After it `@beep/schema` depends on this
  package, so a dev dependency back for the `LiteralKit` scenarios would be a cycle. Those scenarios, and the ones
  that use a domain block, are placed from step 1 in a package that already depends on both.
- Reverse: move the file into the vendored package as a `local` file with its own export.
