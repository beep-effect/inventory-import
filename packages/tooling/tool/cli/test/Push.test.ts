/**
 * The guarded command's refusals and the exact Git commands used for publication.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import type { RepoError } from "../src/Cli.errors.ts"
import type { Repo, ToolAnswer } from "../src/Repo.service.ts"
import { toolAnswer } from "../src/Repo.service.ts"
import { pushFeatureBranch } from "../src/commands/Pr/Push.command.ts"
import { featurePushArgs, pushOrigin } from "../src/commands/Pr/Push.rules.ts"
import { PushUrl } from "../src/commands/Pr/Push.schema.ts"
import { inTree, repoRunLayer } from "./support/tree.ts"

const url = "git@github.com:beep-effect/inventory-import.git"
const ref = "refs/heads/feat/widgets"
const head = Str.repeat(40)("a")
const behind = Str.repeat(40)("b")
const receipt = `${head}\t${ref}`
const answer =
  (code: number) =>
  (stdout = "") =>
    toolAnswer({ bytes: new Uint8Array(), stdout, stderr: "", code })
const branchReply = answer(0)(`${ref}\n`)
const originReply = answer(0)(`${url}\n`)
const checked = [branchReply, answer(1)(), originReply]
const localHead = answer(0)(`${head}\n`)
const remoteHead = answer(0)(`${behind}\t${ref}\n`)

const gitCases = (answers: ReadonlyArray<ToolAnswer>) =>
  Effect.fnUntraced(function* <T, E>(
    run: Effect.Effect<T, E, Repo>
  ): Effect.fn.Return<
    {
      readonly value: T
      readonly calls: ReadonlyArray<ReadonlyArray<string>>
    },
    E | RepoError
  > {
    const calls = yield* Ref.make(A.empty<ReadonlyArray<string>>())
    const scripted = repoRunLayer((_command, args) =>
      calls.pipe(
        Ref.getAndUpdate(A.append(args)),
        Effect.map((earlier) => O.getOrThrow(A.get(answers, earlier.length)))
      )
    )
    const value = yield* inTree(
      {},
      Layer.build(scripted).pipe(Effect.flatMap((context) => Effect.provideContext(run, context)))
    )
    return { value, calls: yield* Ref.get(calls) }
  })

it("accepts only a single push URL for this GitHub repository", () => {
  expect(pushOrigin(`${url}\n`)).toEqual(O.some(url))
  expect(pushOrigin("https://github.com/beep-effect/inventory-import\n")).toEqual(
    O.some("https://github.com/beep-effect/inventory-import")
  )
  assertNone(pushOrigin(`${url}\n${url}\n`))
  assertNone(pushOrigin("https://github.com/someone/inventory-import.git\n"))
  assertNone(pushOrigin("https://github.com/beep-effect/inventory-import-extra.git\n"))
  assertNone(pushOrigin(`${url}\n\n`))
})

it("generates valid push URLs", () => {
  new TestSchema.Asserts(PushUrl).arbitrary().verifyGeneration()
})

it("uses an exact refspec even with push defaults, and passes through only --no-verify", () => {
  const config = ["-c", "push.followTags=false", "-c", "push.recurseSubmodules=no", "-c", "remote.origin.mirror=false"]
  const destination = ["--set-upstream", "origin", `${ref}:${ref}`]
  expect(featurePushArgs(ref, false)).toEqual([...config, "push", ...destination])
  expect(featurePushArgs(ref, true)).toEqual([...config, "push", "--no-verify", ...destination])
})

it.effect.each([
  { replies: [answer(1)()], words: "HEAD is detached" },
  { replies: [answer(0)("refs/heads/main\n")], words: "reserves `main`" },
  { replies: [answer(0)("refs/heads/release/1\n")], words: "reserves the release branch" },
  { replies: [answer(0)("refs/heads/refs/feature\n")], words: "starts with refs/" },
  { replies: [branchReply, answer(0)()], words: "reserves the tag `feat/widgets`" },
  {
    replies: [branchReply, answer(1)(), answer(0)("git@github.com:other/inventory-import.git\n")],
    words: "exactly one push URL"
  },
  { replies: [...checked, remoteHead, localHead, answer(1)()], words: "Fetch and merge the remote branch" }
])(
  "refuses $words before pushing",
  Effect.fnUntraced(function* ({
    replies,
    words
  }: {
    readonly replies: ReadonlyArray<ToolAnswer>
    readonly words: string
  }): Effect.fn.Return<void, RepoError> {
    const { value, calls } = yield* pushFeatureBranch(false).pipe(Effect.result, gitCases(replies))
    expect(value.pipe(Result.getFailure, O.getOrThrow).message).toContain(words)
    expect(A.some(calls, A.contains("push"))).toBe(false)
  })
)

const httpsChecked = [branchReply, answer(1)(), answer(0)("https://github.com/beep-effect/inventory-import.git\n")]
const missingUsername = toolAnswer({
  code: 128,
  bytes: new Uint8Array(),
  stdout: "",
  stderr: "fatal: could not read Username for 'https://github.com': No such device or address"
})

it.effect.each([
  { stage: "remote lookup", replies: [...httpsChecked, missingUsername] },
  { stage: "push", replies: [...httpsChecked, answer(2)(), localHead, missingUsername] },
  { stage: "verification", replies: [...httpsChecked, answer(2)(), localHead, answer(0)(), missingUsername] }
])(
  "gives clone-scoped credential commands when Git cannot read a username during $stage",
  Effect.fnUntraced(function* ({
    replies
  }: {
    readonly replies: ReadonlyArray<ToolAnswer>
  }): Effect.fn.Return<void, RepoError> {
    const { value } = yield* pushFeatureBranch(true).pipe(Effect.result, gitCases(replies))
    const message = value.pipe(Result.getFailure, O.getOrThrow).message
    expect(message).toContain("git config --local --replace-all credential.https://github.com.helper ''")
    expect(message).toContain("git config --local --add credential.https://github.com.helper '!gh auth git-credential'")
    expect(message).not.toContain("merge any remote changes")
  })
)

it.effect(
  "pushes an existing fast-forward branch and verifies it at the push URL",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
    const { value, calls } = yield* pushFeatureBranch(true).pipe(
      gitCases([...checked, remoteHead, localHead, answer(0)(), answer(0)(), answer(0)(`${receipt}\n`)])
    )
    const lookup = ["ls-remote", "--exit-code", "--refs", "--", url, ref]
    expect(calls).toEqual([
      ["symbolic-ref", "--quiet", "HEAD"],
      ["show-ref", "--verify", "--quiet", "refs/tags/feat/widgets"],
      ["remote", "get-url", "--push", "--all", "origin"],
      lookup,
      ["rev-parse", "--verify", "HEAD"],
      ["merge-base", "--is-ancestor", behind, head],
      featurePushArgs(ref, true),
      lookup
    ])
    expect(value).toBe(receipt)
  })
)

it.effect(
  "refuses to print a receipt if the remote ref does not match HEAD after pushing a new branch",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
    const { value, calls } = yield* pushFeatureBranch(false).pipe(
      Effect.result,
      gitCases([...checked, answer(2)(), localHead, answer(0)(), remoteHead])
    )
    expect(value.pipe(Result.getFailure, O.getOrThrow).message).toContain("origin did not verify")
    expect(A.some(calls, A.contains("merge-base"))).toBe(false)
  })
)
