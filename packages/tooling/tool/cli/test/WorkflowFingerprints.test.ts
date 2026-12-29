import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { CheckFailed, RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { emit, render } from "../src/Report.schema.ts"
import { verifyPrePushWorkflows } from "../src/commands/Ci/PrePushPlan.task.ts"
import { plannedWorkflows } from "../src/commands/Ci/PrePushWorkflows.data.ts"
import { WorkflowDrift, WorkflowFingerprint } from "../src/commands/Ci/PrePushWorkflows.schema.ts"
import {
  WorkflowFingerprintsFinding,
  workflowDrift,
  workflowFingerprints
} from "../src/commands/Laws/WorkflowFingerprints.check.ts"
import { inTree, printed } from "./support/tree.ts"

const folder = ".github/workflows"
const stale = Str.repeat("0", 64)

// ci.yml was reviewed as it is; deploy.yml changed since; new.yml and a bare .yml were never reviewed; gone.yml left
// the folder.
// notes.md and a folder are no workflow files.
const tree = {
  [`${folder}/ci.yml`]: "name: CI\n",
  [`${folder}/deploy.yml`]: "name: Deploy\n# changed\n",
  [`${folder}/new.yml`]: "name: New\n",
  [`${folder}/.yml`]: "name: Bare\n",
  [`${folder}/notes.md`]: "not a workflow\n",
  [`${folder}/nested/inner.yml`]: "name: Inner\n"
}

const encoder = new TextEncoder()

const table = "packages/tooling/tool/cli/src/commands/Ci/PrePushWorkflows.data.ts"

/** A table of fingerprints as the repository's own is written, its rows given. */
const tableOf = (rows: ReadonlyArray<WorkflowFingerprint>) =>
  `export const plannedWorkflows: ReadonlyArray<WorkflowFingerprint> = [\n${A.join(
    A.map(
      rows,
      ({ file, sha256 }) => `  WorkflowFingerprint.make({\n    file: "${file}",\n    sha256: "${sha256}"\n  })`
    ),
    ",\n"
  )}\n]\n`

/** The plan the fixture is compared with, ci.yml's fingerprint taken from its bytes. */
const plan = Effect.gen(function* () {
  const repo = yield* Repo
  const ci = yield* repo.sha256(encoder.encode("name: CI\n"))
  const deploy = yield* repo.sha256(encoder.encode("name: Deploy\n# changed\n"))
  return {
    deploy,
    planned: [
      WorkflowFingerprint.make({ file: "ci.yml", sha256: ci }),
      WorkflowFingerprint.make({ file: "deploy.yml", sha256: stale }),
      WorkflowFingerprint.make({ file: "gone.yml", sha256: stale })
    ]
  }
})

describe("laws workflow-fingerprints", () => {
  it.effect(
    "names the changed, unplanned and missing file, with the planned and actual hash of the changed one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { drifts, deploy } = yield* inTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          const { planned, deploy } = yield* plan
          const drifts = yield* workflowDrift({ folder: repo.join(repo.root, folder), planned })
          return { drifts, deploy }
        })
      )
      expect(drifts).toEqual([
        WorkflowDrift.cases.Changed.make({ file: "deploy.yml", planned: stale, actual: deploy }),
        WorkflowDrift.cases.Missing.make({ file: "gone.yml" }),
        WorkflowDrift.cases.Unplanned.make({ file: ".yml" }),
        WorkflowDrift.cases.Unplanned.make({ file: "new.yml" })
      ])
    })
  )

  it.effect(
    "finds nothing when every workflow file matches its fingerprint",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const drifts = yield* inTree(
        R.singleton(`${folder}/ci.yml`, "name: CI\n"),
        Effect.gen(function* () {
          const repo = yield* Repo
          const { planned } = yield* plan
          return yield* workflowDrift({ folder: repo.join(repo.root, folder), planned: A.take(planned, 1) })
        })
      )
      expect(drifts).toEqual([])
    })
  )

  it.effect(
    "prints OK naming the count, or FAIL and one line per drift with the hash to write, and fails the command",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const matched = render(WorkflowFingerprintsFinding.workflowFingerprintsSentence)([
        WorkflowFingerprintsFinding.cases.Matched.make({ count: 5 })
      ])
      expect(printed(matched)).toEqual([
        "out: workflow-fingerprints:check OK  the 5 workflow files match the fingerprints the pre-push plan was reviewed against (PrePushWorkflows.data.ts)"
      ])
      const actual = Str.repeat("a", 64)
      const refused = render(WorkflowFingerprintsFinding.workflowFingerprintsSentence)([
        WorkflowFingerprintsFinding.cases.Refused.make({}),
        WorkflowFingerprintsFinding.cases.Changed.make({
          file: "ci.yml",
          planned: "9530066b" + Str.repeat("0", 56),
          actual
        }),
        WorkflowFingerprintsFinding.cases.Unplanned.make({ file: "new.yml" }),
        WorkflowFingerprintsFinding.cases.Missing.make({ file: "gone.yml" })
      ])
      expect(refused.failed).toBe(true)
      expect(printed(refused)).toEqual([
        "err: workflow-fingerprints:check FAIL  the pre-push plan was reviewed against other workflow files:",
        `err:   .github/workflows/ci.yml changed: the plan holds 9530066b…, the file is ${actual}. Review its jobs and conditions against PrePushPlan.task.ts, then write ${actual} for ci.yml in PrePushWorkflows.data.ts`,
        "err:   .github/workflows/new.yml is not in the plan: review it against PrePushPlan.task.ts and add it with its fingerprint",
        "err:   .github/workflows/gone.yml is in the plan and not in the folder: take it out of PrePushWorkflows.data.ts"
      ])
      // The law over a folder that holds none of the planned files: each one missing, and the stranger unplanned.
      const found = yield* inTree(R.singleton(`${folder}/new.yml`, "name: New\n"), workflowFingerprints())
      expect(found).toEqual([
        WorkflowFingerprintsFinding.cases.Refused.make({}),
        ...A.map(plannedWorkflows, ({ file }) => WorkflowFingerprintsFinding.cases.Missing.make({ file })),
        WorkflowFingerprintsFinding.cases.Unplanned.make({ file: "new.yml" })
      ])
      const emitted = yield* Effect.result(emit(WorkflowFingerprintsFinding.workflowFingerprintsSentence)(found))
      expect(Result.isFailure(emitted) && CheckFailed.is(emitted.failure)).toBe(true)
    })
  )

  it.effect(
    "the hook refuses on the same drift the law reports: ci.yml changed with the plan unchanged (#1043)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const changed = "name: CI\n# probe\n"
      const { refused, actual, drifts } = yield* inTree(
        { ...plannedFiles, [`${folder}/ci.yml`]: changed, [table]: tableOf(plannedWorkflows) },
        Effect.gen(function* () {
          const repo = yield* Repo
          const actual = yield* repo.sha256(encoder.encode(changed))
          const drifts = yield* workflowDrift({ folder: repo.join(repo.root, folder), planned: plannedWorkflows })
          const refused = yield* Effect.result(verifyPrePushWorkflows(repo.root))
          return { refused, actual, drifts }
        })
      )
      expect(drifts).toContainEqual(WorkflowDrift.cases.Changed.make({ file: "ci.yml", planned: ciPlanned, actual }))
      expect(Result.isFailure(refused) && RepoError.is(refused.failure)).toBe(true)
      const message = Result.isFailure(refused) && RepoError.is(refused.failure) ? refused.failure.message : ""
      expect(message).toContain(`Review ci.yml against the publication plan and update its fingerprint to ${actual}`)
      // Every drift the law reports, the hook names, with the fingerprint to write.
      const named = A.filter(drifts, (drift) => Str.includes(drift.file)(message))
      expect(named).toEqual(drifts)
      const written = A.filter(drifts, (drift) =>
        WorkflowDrift.guards.Changed(drift) ? Str.includes(drift.actual)(message) : true
      )
      expect(written).toEqual(drifts)
    })
  )

  it.effect(
    "the hook judges a push by the fingerprints of the checkout it tests, and refuses one that is wrong, missing or unreadable",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const right = yield* inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          const sha256 = yield* repo.sha256(encoder.encode("name: New\n"))
          return WorkflowFingerprint.make({ file: "ci.yml", sha256 })
        })
      )
      const wrong = WorkflowFingerprint.make({ file: "ci.yml", sha256: stale })
      const pushed = (files: Readonly<Record<string, string>>) =>
        inTree(
          { [`${folder}/ci.yml`]: "name: New\n", ...files },
          Effect.gen(function* () {
            const repo = yield* Repo
            const ended = yield* Effect.result(verifyPrePushWorkflows(repo.root))
            return Result.isSuccess(ended)
          })
        )
      const inWords = 'WorkflowFingerprint.make({ file: "ci.yml", sha256: digestOf("ci.yml") })'
      // The program's own table never names this ci.yml, so only the checkout's can pass it.
      const passed = yield* Effect.all(
        {
          right: pushed({ [table]: tableOf([right]) }),
          besideAComment: pushed({ [table]: `// ${inWords}\n${tableOf([right])}` }),
          wrong: pushed({ [table]: tableOf([wrong]) }),
          unnamed: pushed({ [table]: tableOf([right]), [`${folder}/new.yml`]: "name: New\n" }),
          empty: pushed({ [table]: tableOf([]) }),
          inWords: pushed({ [table]: `${tableOf([right])}${inWords}\n` }),
          noTable: pushed({})
        },
        { concurrency: 1 }
      )
      expect(passed).toEqual({
        right: true,
        besideAComment: true,
        wrong: false,
        unnamed: false,
        empty: false,
        inWords: false,
        noTable: false
      })
    })
  )
})

layer(Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer)))(
  "the repository's own table",
  (it) => {
    it.effect(
      "is read as text as the program holds it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
        const repo = yield* Repo
        const source = yield* repo.text(repo.join(repo.root, table))
        expect(WorkflowFingerprint.inSource(source)).toEqual(O.some(plannedWorkflows))
      })
    )
  }
)

// Every planned file, each with bytes the plan never saw: the hook and the law read the same tree.
const plannedFiles = R.fromIterableWith(plannedWorkflows, ({ file }) => [`${folder}/${file}`, `name: ${file}\n`])

const ciPlanned = O.getOrThrow(A.findFirst(plannedWorkflows, ({ file }) => file === "ci.yml")).sha256
