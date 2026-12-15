/**
 * A pricing package's verification cases. The test runner reads the changed copy to decide whether
 * the planted error is visible. Git, inventory, mutation and verdicts use the repository's own commands.
 *
 * @packageDocumentation
 */

import { expect } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { RepoError } from "../../src/Cli.errors.ts"
import { Repo, toolAnswer } from "../../src/Repo.service.ts"
import type { VerificationObligation } from "../../src/commands/Check/Verification.schema.ts"
import { checkVerification } from "../../src/commands/Check/Verification.task.ts"
import { TestCase, TestFile, VitestReport } from "../../src/commands/Mutants/Mutants.schema.ts"
import type { VitestAnswer, VitestShape } from "../../src/commands/Mutants/Vitest.service.ts"
import { Vitest } from "../../src/commands/Mutants/Vitest.service.ts"
import { json, repoRunLayer } from "./tree.ts"

export const pricing = "packages/pricing/domain"
export const registry = "verification/domains.json"
export const requirements = `${pricing}/test/verification.json`
const story = "test/Price.test.ts"
const source = "src/Price.ts"
const obligation = (title: string): VerificationObligation.Encoded => ({
  example: `A price change breaks the case ${title}.`,
  title,
  test: `${pricing}/${story}`,
  inputs: [`${pricing}/${source}`]
})
export const spec = {
  invariant: obligation("keeps the price"),
  refusal: obligation("refuses a negative price"),
  recovery: obligation("applies the change once"),
  mutant: "drop-price"
}

export const evidence = {
  [requirements]: json(spec),
  [`${pricing}/${source}`]: "export const price = 15",
  [`${pricing}/${story}`]: "// The runner below supplies the three observations.",
  [`${pricing}/mutants/mutants.json`]: json({
    stories: [story],
    sample: [],
    mutants: [
      {
        key: spec.mutant,
        target: "price",
        kind: "Field",
        file: source,
        anchors: ["price = "],
        old: "15",
        new: "0",
        expect: "Story",
        trialRules: [],
        trialStories: [spec.invariant.title]
      }
    ]
  })
}

interface Scenario {
  readonly detects: boolean
  readonly skipRefusal: boolean
  readonly duplicateTitle: boolean
  readonly enroll: O.Option<string>
  readonly base: O.Option<string>
}

export const scenario: Scenario = {
  detects: true,
  skipRefusal: false,
  duplicateTitle: false,
  enroll: O.none(),
  base: O.none()
}

export const verify = Effect.fnUntraced(function* (
  input: Scenario
): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem | Scope.Scope> {
  const repo = yield* Repo
  const runner = repoRunLayer((command, args, options) => {
    if (command !== "bun") return repo.run(command, args, options)
    expect(A.take(args, 6)).toEqual(["run", "--cwd", pricing, "test", story, "--reporter=json"])
    const output = A.findFirst(args, Str.startsWith("--outputFile.json="))
    if (O.isNone(output)) return Effect.fail(RepoError.make({ path: story, message: "no report path" }))
    const report = json({
      testResults: [
        {
          name: repo.join(repo.root, pricing, story),
          status: "passed",
          assertionResults: [
            { title: spec.invariant.title, status: "passed" },
            { title: spec.refusal.title, status: input.skipRefusal ? "skipped" : "passed" },
            ...(input.duplicateTitle ? [{ title: spec.refusal.title, status: "passed" }] : []),
            { title: spec.recovery.title, status: "passed" }
          ]
        }
      ]
    })
    return repo
      .write(Str.replace("--outputFile.json=", "")(output.value), report)
      .pipe(Effect.as(toolAnswer({ stdout: "report written", stderr: "", bytes: new Uint8Array(), code: 0 })))
  })
  const missing: VitestShape["missing"] = Effect.succeedNone
  const run: VitestShape["run"] = Effect.fnUntraced(function* (request): Effect.fn.Return<VitestAnswer, RepoError> {
    const text = yield* repo.text(repo.join(request.copy, source))
    const detected = input.detects && Str.endsWith("= 0")(text)
    const status = detected ? "failed" : "passed"
    const result = TestCase.make({
      title: spec.invariant.title,
      status,
      failureMessages: detected ? [O.some("AssertionError: expected 0 to be 15")] : []
    })
    const file = TestFile.make({ name: repo.join(request.copy, story), status, assertionResults: [result] })
    return Vitest.Answer.cases.Completed.make({
      report: O.some(VitestReport.make({ testResults: [file] })),
      exit: detected ? 1 : 0,
      tail: ""
    })
  })
  const layer = Layer.merge(runner, Layer.succeed(Vitest, Vitest.of({ missing, run })))
  const context = yield* Layer.build(layer)
  yield* Effect.provideContext(checkVerification(input), context)
}, Effect.scoped)
