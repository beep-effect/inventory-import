---
type: Standard
title: One sweep at a time
description: A sweep, a change of hundreds of files made by a command, opens as a pull request labelled sweep that beep pr open refuses while another is open; the command lands first, the sweep is only its output on fresh main and merges the same hour, and a branch that meets it reruns the command and never merges by hand.
tags: [engineering, git]
status: draft
reach: own
---

A sweep is a change that touches files across the repository because a rule changed, not because a feature did:
a formatter's new option, an import's new path, a ledger emptied. Pull requests 126, 130, 118, 95 and 139 changed
260 to 730 files each, and 140 of the 253 source conflicts in the census were in the 8 merges where a sweep met a
feature branch ([research 01](../../explorations/merge-conflicts/research/01-conflict-census.md)). My rule,
2026-11-29 ([the decision](../../explorations/merge-conflicts/decisions/2026-11-29-sweep-protocol.md)): a sweep's
diff is reproducible, so a conflict with it is settled by running it again, never by hand.

## The protocol

1. **The command lands first.** The codemod is a command on the CLI that owns it
   ([commands only](commands-only.md)), merged in its own pull request with its test, and run on nothing yet.
2. **The sweep is the command's output alone.** On a branch made from fresh `main`, run the command, commit what it
   wrote and nothing else. The commit message names the command and its arguments, so anyone can make the same
   diff.
3. **It opens labelled `sweep`, one at a time.** `bun run beep pr open --sweep --title <title> --body-file <md>`
   labels it `sweep`, and refuses while another open pull request has that label. The refusal names the open sweep.
4. **It merges the same hour.** A sweep left open meets every branch opened after it. If main moves under it, it is
   not merged with main: the branch is remade from fresh `main` and the command run again.
5. **A branch that meets it takes `main`'s side and reruns the command.** After the sweep merges, a feature branch
   whose merge conflicts in the sweep's files takes `main`'s version of each, runs the same command over its own
   change, and commits that. It never resolves a sweep's hunks by hand.

## Its check

`beep pr open --sweep` asks GitHub for the open pull requests labelled `sweep` and refuses when one is on another
branch (`packages/tooling/tool/cli/src/commands/Pr/Pr.task.ts`, `oneSweep`; its tests are in
`packages/tooling/tool/cli/test/Pr.test.ts`). A sweep opened without the flag is not caught: the label is what makes
a pull request one.

## Not a sweep

A change a person wrote across many files for one feature is not a sweep: it is not the output of a command, and
running it again makes nothing. It opens as any pull request does.
