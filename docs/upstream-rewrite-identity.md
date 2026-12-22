---
type: Note
title: "Verify loses a rewrite loaded by both Vitest and Node"
description: How to reproduce a missing rewrite in Alchemy Verify and how the Usage verification project shares the source loader's module cache.
tags: [tooling, dependencies, verify]
---

# Verify loses a rewrite loaded by both Vitest and Node

In the build of `@alchemy.run/domain` at `6f7c0aa`, Verify can run a rewrite in stories and still say that
its source does not declare it. This report has not been sent upstream.

## Reproduction

In [the Usage verification project](../packages/usage/domain/vitest.config.ts), let Vitest transform the
model source by removing the `server.deps.external` setting. Run `CI=true bun run verify` in
`packages/usage/domain`. The [verification test](../packages/usage/domain/test/Usage.verify.test.ts) gets
`checked` for `ForgetAllowance` with a message that `Usage.model.ts` does not declare it.
[The failing run](https://github.com/beep-effect/inventory-import/actions/runs/50982442220/job/157397212578)
proved all ten allowance rules and exercised the rewrite 1,233 times.

## Why the lookup fails

Vitest loads the model and its classes. The prover imports the same files through Node.
In a probe on Node 22.23.4, `Paths.reach` loaded the rewrite file from the model and `Paths.find` found
the call with the right name and `of` field. The exported class differed by reference from the registered
class. `History.rewriteIn` requires the same reference, so even passing the rewrite's own file to
`Prove.rewriteReport` failed.

The source loader's `identityOf` recognizes `aggregateName` and several other class names. It omits
`rewriteName`, and the rewrite has no static `tag` for the loader to use. Recognizing rewrite classes by
their own name would let the loader pair the two copies as it already does for the aggregate.

## What works here

Only the Usage verify project lets Node load the package's model source. The probe then saw the same
class and both source paths returned `deletes: true` and `rewriteProved` true. All seven verification tests
passed. Alchemy accepts a delete by definition. The [two-organization story](../packages/usage/domain/test/Allowance.story.test.ts)
checks which records disappear and which remain.
