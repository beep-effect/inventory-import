/**
 * `pr body <n>`, `pr footer --pr <n>` and `pr merge <n>` refuse a number no pull request can have before anything
 * runs: no body file is read, no GitHub is asked, no footer is built. A pull request's number is 1 to 1,000,000,000
 * (`PrNumber`).
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as TestConsole from "effect/testing/TestConsole"

import { Repo } from "../src/Repo.service.ts"
import { HostBudget } from "../src/commands/Check/HostBudget.service.ts"
import { RoleStore } from "../src/commands/Orchestrator/RoleStore.service.ts"
import { GitHub } from "../src/commands/Pr/GitHub.service.ts"
import { MergeCheck } from "../src/commands/Pr/MergeCheck.service.ts"
import { MergeGitHub } from "../src/commands/Pr/MergeGitHub.service.ts"
import { prCommand } from "../src/commands/Pr/Pr.command.ts"
import { SessionSources } from "../src/commands/Pr/SessionSources.service.ts"

const runPr = Command.runWith(prCommand, { version: "0.0.0" })

// GitHub, the session's sources and the host are stand-ins with nothing implemented: a handler that ran would die on its first
// lookup. The repository is this checkout's, read only.
const Unreached = Layer.mergeAll(
  Layer.mock(GitHub)({}),
  Layer.mock(MergeCheck)({}),
  Layer.mock(MergeGitHub)({}),
  Layer.mock(SessionSources)({}),
  Layer.mock(HostBudget)({}),
  Layer.mock(RoleStore)({}),
  Repo.layer()
).pipe(
  Layer.provideMerge(Layer.merge(NodeServices.layer, Digest.layerWebCrypto)),
  Layer.provideMerge(TestConsole.layer)
)

layer(Unreached)((it) => {
  for (const [args, said] of [
    [
      ["body", "0", "--body-file", "/no/such/body.md"],
      'Invalid value for argument <number>: "0". Expected: Schema validation failed: Expected a value between 1 and 1000000000'
    ],
    [
      ["footer", "--pr", "0"],
      'Invalid value for flag --pr: "0". Expected: Schema validation failed: Expected a value between 1 and 1000000000'
    ],
    [
      ["merge", "1000000001"],
      'Invalid value for argument <number>: "1000000001". Expected: Schema validation failed: Expected a value between 1 and 1000000000'
    ]
  ] as const) {
    it.effect(
      `refuses pr ${A.join(args, " ")} before it reads a file or asks GitHub`,
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        never,
        Command.Environment | GitHub | MergeCheck | MergeGitHub | SessionSources | Repo | HostBudget | RoleStore
      > {
        // Every input is checked before the handler runs, so the run ends with the refusal on the console alone.
        yield* Effect.ignore(runPr(args))
        const errors = yield* TestConsole.errorLines
        expect(A.join(A.map(errors, String), "\n")).toContain(said)
      })
    )
  }
})
