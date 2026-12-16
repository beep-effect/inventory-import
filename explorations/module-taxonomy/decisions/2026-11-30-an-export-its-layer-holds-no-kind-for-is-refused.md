---
type: Decision
title: "an export its layer holds no kind for is refused"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/BlockFiles.check.ts
  - packages/tooling/tool/cli/test/BlockFiles.test.ts
---

Rule `holds` of `laws block-files`, built in step 6 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), refuses
an export its kind's file does not hold and names the file of its kind beside it. As first built it passed an export
that had no such file: `packages/client` holds no `.data.ts` and no `.hook.ts`, so a literal constant or a hook in a
client `.atoms.ts` (`export const limit = 3`) was not refused. On 2026-11-30 no file did this, so no ledger number
rested on the answer. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: what does rule `holds` do with a literal constant or a hook in a client `.atoms.ts`, which the client
  holds no kind for?
- Answer: "Refuse it (Recommended)": the rule refuses the export and says the layer holds no kind for it, so it moves
  to the package that uses it. The rule says the same of any export its row refuses and its layer holds no kind for.
  The registry is unchanged.
- Rationale: the syntax can tell, and passing it hides a breach; it is the same answer as
  [the client holds no word tables](2026-11-30-the-client-holds-no-word-tables.md). Rejected: "Keep passing it" (the
  first such export gets in unseen); "Client gets a data kind" (the registry's `data` kind gains a layer nobody uses
  today, and every law that reads the registry follows).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, the `block-files` rule `holds` pull
  request.
- Reverse: add `client` to the `heldBy` of the kind that should take the export; the sentence follows by itself,
  since it asks the registry.
