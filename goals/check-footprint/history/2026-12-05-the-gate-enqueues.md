---
type: History
title: The gate enqueues
description: Why `pr merge` could not queue a pull request where main has a merge queue and auto-merge is off, the call that does, what the gate now does with each answer GitHub can give, and what was removed because it rested on a wrong reading.
date: 2026-12-05
---

# The gate enqueues

## What was wrong

`bun run beep pr merge <n> --wait --head <sha>` submitted a merge with
`gh pr merge <n> --merge --match-head-commit <sha>`. Where the base has a merge queue, `gh` turns that request into
GitHub's `enablePullRequestAutoMerge`, and this repository has auto-merge turned off on purpose (`allow_auto_merge`
false: `--auto` is gone since 2026-11-30). GitHub answers
`Auto merge is not allowed for this repository (enablePullRequestAutoMerge)`.

The gate read that answer as "a check has not reported yet" and asked again, a minute apart, five times. On pull
request 1130 every check had reported: the rollup was SUCCESS, the two required checks SUCCESS, `mergeStateStatus`
CLEAN, and main green. All six asks got the same refusal. The direct call then queued it at once:

```
gh api graphql -f query='mutation($id:ID!,$oid:GitObjectID!){enqueuePullRequest(input:{pullRequestId:$id,expectedHeadOid:$oid}){mergeQueueEntry{position state}}}' -f id=<the pull request's node id> -f oid=<head sha>
```

It answered `{"data":{"enqueuePullRequest":{"mergeQueueEntry":{"position":2,"state":"QUEUED"}}}}`. The same call had
queued pull request 1124 earlier. So the gate's submission did not work where main has a merge queue and auto-merge is
off. The merges that landed that day were queued by something else.

## What the gate does now

The [decision](../../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-merge-queue-checks-the-merge-not-the-workstation.md)
this implements is unchanged: where main has a merge queue, the queue checks the head merged with main.

- **Where main has a merge queue** (the pull request's `isMergeQueueEnabled`, read as before), the gate submits with
  `enqueuePullRequest`, the pull request's node id and the checked head as `expectedHeadOid`, through
  `gh api graphql`. The node id comes from the read the gate already makes of the pull request (`gh pr view --json`
  with `id` added). The queue's own settings decide how the pull request lands; `--merge` is the direct path's only.
- **Before asking**, it reads where the pull request stands: its head and its `mergeQueueEntry`. GitHub's API
  documents that field ("the merge queue entry of the pull request in the base branch's merge queue") and documents
  no words for the enqueue's refusals, so the gate decides by the field, never by a sentence. A pull request already in
  the queue (a service queues those labelled `queue-when-green`) is `Queued` with its place, and nothing is asked. A
  head other than the one checked is refused, naming both heads, as the gate's other refusals do.
- **GitHub's answer** is decoded from the wire: the entry's position and state, and GraphQL's `errors`, which
  `gh api graphql` prints on standard output with exit code 1. An entry is `Queued`, and the sentence says its place.
  A refusal makes the gate read the standing again: a push since is the refusal naming both heads, a queueing since is
  `Queued`, and anything else is a `RepoError` with GitHub's words.
- **Where main has no merge queue**, the request is `gh pr merge --merge --match-head-commit`, as before.

## What was removed

`ChecksPending`, `checksNotReported` and the re-ask a minute apart (five at most) rested on the reading above. On the
queue path the gate no longer asks for auto-merge, and on the direct path `gh pr merge` merges directly and never
asks for auto-merge, so the words "Auto merge is not allowed" cannot come from a missing check on either path. With
them went the guard that kept the check here from running twice on the same main when the gate asked again, and the
sentence for a merge GitHub landed directly though the gate had queued it: neither has a case now. `MergeSubmission`
is Merged, Queued (with its place when GitHub gives it) and HeadMoved.

`--wait` keeps its other meaning: it waits for the pull request's own run while it is still running (six waits at
most). The refusals are unchanged: a red main unless the pull request mends it, the pull request's own run red or
running, and a head other than the one named.

## What was checked

Nothing ran here: no test, type check or law, by the rule of the day that CI is the check. GitHub's schema was read
by introspection (`enqueuePullRequest`'s input and `MergeQueueEntry`'s fields) and a pull request's standing was
read with a query; no mutation was sent. The queue's positions start at 1, read from main's queue that day. The tests
in `packages/tooling/tool/cli/test/PrMerge.test.ts` cover the queue path sending the enqueue with the named head and
never `gh pr merge`, a pull request already queued, a head moved before asking and after a refusal, another refusal,
and the direct path unchanged; they stand in for GitHub, so the wire decoding of the live service is not under test.
