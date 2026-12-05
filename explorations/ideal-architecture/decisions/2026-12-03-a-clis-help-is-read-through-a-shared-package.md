---
type: Decision
title: "A CLI's help is read as data through one shared package"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/Door.data.ts
  - packages/foundation/primitive/cli-help/src/HelpTree.schema.ts
---

Asked by dialog on 2026-12-03, through the orchestrator, while building step 5 of `goals/root-scripts`. I chose; the
agent recommended the same.

- Question: `docs check` must hold every command, flag and argument of the three CLIs to a description and every
  command to an example ([--help is the source](2026-12-03-help-is-the-source-of-the-commands-documentation.md)), and
  step 6 generates `docs/commands.md` from that help. `@beep/repo-cli` starts the app's and the ontology's CLIs and
  never imports them ([beep is the one door](2026-12-03-beep-is-the-one-door-to-every-cli.md)). How does `beep` read
  their help?
- Answer: "Shared help package (Recommended)". A foundation package, `@beep/cli-help`, made with
  `bun run beep create-package cli-help --family foundation --kind primitive`, holds the help tree's schema, the walk
  that reads it from an `effect/cli` command, the unlisted command that prints it as JSON, and the rule that names what
  a tree lacks. The app's and the ontology's CLIs each mount that command; `beep` starts them and decodes what they
  print, and reads its own tree in its own process. One walk, one contract, three CLIs.
- Rejected: the walk and its schema copied into each CLI (three copies that drift); `beep` parsing the formatted
  `--help` text of each path (the check rests on the formatter's layout and wrapping); each CLI checking itself in its
  own tests, with hand-written page rows for the app and the ontology (the page is not generated for them).
- Where: `packages/foundation/primitive/cli-help`, the `help-tree` command of `apps/inventory/cli` and
  `packages/ontology`, `packages/tooling/tool/cli/src/commands/Docs/`.
- Reverse: the package is removed and each CLI checks its own help in its tests.
