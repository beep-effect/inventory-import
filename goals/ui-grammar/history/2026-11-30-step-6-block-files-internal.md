---
type: History
title: "Step 6, block-files-internal: in a UI package src/internal/ holds identity.ts and nothing else"
description: The first of step 6's three block-files rules, what it reads and leaves out, block-files' first ledger with its count by package, what was proven by breaking it, and what was not checked.
from: goals/ui-grammar
---

# block-files-internal, 2026-11-30

The rule of two decisions of 2026-11-29 in explorations/ideal-architecture:
[internal/ is no exemption in a UI package](../../../explorations/ideal-architecture/decisions/2026-11-29-internal-is-no-exemption-in-a-ui-package.md)
and [identity.ts is the one file internal/ holds](../../../explorations/ideal-architecture/decisions/2026-11-29-identity-ts-is-the-one-file-internal-holds-in-a-ui-package.md).
It is a rule of the existing `laws block-files`, not a law of its own: the command, the script `block-files:check`
and the turbo task keep their names.

## What it reads, and what it leaves out

- A file is UI by `isUiFile` (`Laws/internal/uiPackages.ts`), never by a list of this law's own: a slice's web
  package, the client, the review kit, the kit and the form package, and an app's `src/web/` alone. The kit's
  vendored `src/components/` and `src/hooks/` are not UI files there, so they keep the exemption.
- `place()` in `Kinds.schema.ts` takes a third input, `ui`. In UI, a file under any `internal/` folder is the new
  `Placement` case `Internal`, but `src/internal/identity.ts` (`isUiIdentity`). A nested `src/<Module>/internal/` is
  refused too, its `identity.ts` included, and so is `src/internal/identity.tsx`: the generator writes `.ts`.
- block-files reads what it read before (each package's `src`, a domain's `test`, tests and `.d.ts` left out), so a
  UI package's `test/internal/` is not read by this rule.
- A domain, a contract, a host, the kernel, a driver, a tool, the infrastructure, the ontology, a modeling library
  and an app's `src/server`, `src/api` and `src/build` keep the exemption as before. On the branch's base (395f2419) the
  law said `OK 1306 files in 34 packages`; with this rule and no ledger it printed 88 lines, every one a file under a
  UI package's `internal/`, so it finds for every other package exactly what it found there.
- Each refusal is one line: `<file> sits in an internal/ folder, and in a UI package internal/ holds identity.ts and
  nothing else: move it to the folder of its module and give it the ending of its kind, <stem>.<kind>.<ext> with a
  kind the registry holds for <layer> (Kinds.schema.ts); private means left out of the package's exports`. A file
  whose name already holds at the path it moves to (`receipt.schema.ts` in the client, a library's `errorMessage.ts`)
  is told instead to move, `keeping its name <name>`, so a right name is never read as wrong.

## The ledger

block-files' first ledger, `<package>/ledgers/block-files.json` through `internal/ledger.ts`, each file keyed by its
path from the root with the number of the law's lines that name it. Every line that names a file the law reads counts
toward that number, whatever rule said it (`counted` in `BlockFiles.check.ts`); a file the parser could not read is
never listed. Its count is the law's own first run on this branch, merged with main at ca2e9825,
96 files at 1 each:

| Package | Files | Two of them |
| --- | --- | --- |
| packages/catalog/web | 40 | `src/internal/format.tsx`, `src/internal/spreadsheet/read.ts` |
| packages/review | 35 | `src/internal/ReviewGrid.tsx`, `src/internal/draft/words.ts` |
| packages/client | 7 | `src/internal/receipt.schema.ts`, `src/internal/writeRetry.ts` |
| packages/access/web | 8 | `src/internal/Session.decode.ts`, `src/internal/roleWords.ts` |
| packages/foundation/ui-system/ui | 4 | `src/internal/FontFamily.codec.ts`, `src/internal/browser.ts` |
| packages/foundation/ui-system/form | 2 | `src/internal/NormalizedFieldProblem.ts`, `src/internal/errorMessage.ts` |
| apps/inventory (`src/web/`) | 0 | no `internal/` folder |

The design's census said 82 (client 3, form 0). Main has moved since: the client holds 7 files under `internal/`
today, four `.schema.ts` among them (pull request 374), and the form package 2 beside its `identity.ts` (pull
request 379), which made 88 at the branch's base; access/web's quality loop (pull request 399) then added four
(`People.atoms.ts`, `firstOrganization.ts`, `pageContext.ts`, `roleWords.ts`), which made 92 once main was merged at b2eee347; the live review's cutover (pull request 403) added four more
(catalog/web's `retryQueuedReviewAct.ts`, `reviewActOutcome.ts` and `reviewHistoryAct.ts`, and the review kit's
`schema/history.ts`), which made 96 at ca2e9825. No pilot file is listed:
`packages/catalog/web/src/Notices/`, the kit's `PageHeader.component.tsx` and `Views.component.tsx` are not under
`internal/`.

turbo's `//#block-files:check` is `cache: false` now, as every law whose ledger is compared with main's; its inputs
named `packages/**` only although the law reads `apps/inventory`, and they now name the apps, every package's tests (the
law reads a domain's) and the ledger too.

## Proven, each by breaking it once and seeing the tests fail

In `packages/tooling/tool/cli/test/BlockFiles.test.ts` and `Kinds.test.ts`: `place()` holding every internal file
(five tests failed); `isUiIdentity` taking any `internal/identity.ts` (two); every file taken for UI (eight, the
domain's and the driver's exemption among them); a grown file's lines dropped (one); a second rule's line not counted
(one); no comparison with main (two); the ledger not consulted (three). On the real tree, a line taken off the
client's ledger made the law refuse that file, and putting it back made it pass.

## Not checked

- No source file moved: the rule lists today's failures and fixes none.
- The next two rules, block-files-state and block-files-holds, add lines to the same files' numbers. The ledger only
  falls against main's (`ledgerAgainst`), so the lane that adds a rule finds its new lines refused as a number that
  rose, or a file main does not list; how such a lane lands its rise is not settled here.
- The law counts the git-ignored `Encoded.types.test.ts` a domain's `test/` holds once `encoded:write` has run
  (1306 files before, 1309 after on this checkout); it did before this change, and it lists none of them.
