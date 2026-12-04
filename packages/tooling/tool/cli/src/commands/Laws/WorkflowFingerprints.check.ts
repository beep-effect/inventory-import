/**
 * Every workflow file in `.github/workflows` has the fingerprint the pre-push plan was reviewed against
 * (`Ci/PrePushWorkflows.data.ts`), and the plan names no file the folder does not hold.
 *
 * The publication hook refuses every push while a workflow differs from its fingerprint. Without this law a pull
 * request that edits a workflow and not its fingerprint passes its own checks and merges, and the next push of every
 * other branch is refused (#1043). The law makes the pull request that edits the workflow fail instead, and the hook
 * reads the difference through the same `workflowDrift`, so the two cannot disagree. There is no `--write`: writing
 * the new fingerprint is the review of the changed workflow against `PrePushPlan.task.ts` (`docs/publication.md`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { plannedWorkflows } from "../Ci/PrePushWorkflows.data.ts"
import type { WorkflowFingerprint } from "../Ci/PrePushWorkflows.schema.ts"
import { Sha256Hex, WorkflowDrift, WorkflowFile } from "../Ci/PrePushWorkflows.schema.ts"

/** The workflows folder, from the root. */
const workflowsFolder = ".github/workflows"

/** A workflow file's name: what the hook has always read in the folder. */
const isWorkflowName = (name: string) => /\.ya?ml$/.test(name)

/**
 * How the workflow files in `folder` differ from the fingerprints `planned` holds: a planned file whose bytes have
 * another SHA-256, then a planned file the folder does not hold, in the plan's order; then each workflow file the plan
 * does not name, by name. Nothing when they agree.
 *
 * @category rules
 */
export const workflowDrift = Effect.fn("WorkflowFingerprints.workflowDrift")(function* ({
  folder,
  planned
}: {
  readonly folder: string
  readonly planned: ReadonlyArray<WorkflowFingerprint>
}): Effect.fn.Return<ReadonlyArray<WorkflowDrift>, RepoError, Repo> {
  const repo = yield* Repo
  const entries = yield* repo.entries(folder)
  const present = A.sort(
    A.map(
      A.filter(entries, (entry) => !entry.directory && isWorkflowName(entry.name)),
      (entry) => entry.name
    ),
    Str.Order
  )
  const named = A.map(planned, (fingerprint) => fingerprint.file)
  const changedOrMissing = yield* Effect.forEach(
    planned,
    Effect.fnUntraced(function* (
      fingerprint: WorkflowFingerprint
    ): Effect.fn.Return<ReadonlyArray<WorkflowDrift>, RepoError> {
      if (!A.contains(present, fingerprint.file)) return [WorkflowDrift.cases.Missing.make({ file: fingerprint.file })]
      const bytes = yield* repo.bytes(repo.join(folder, fingerprint.file))
      const actual = yield* repo.sha256(bytes)
      return actual === fingerprint.sha256
        ? []
        : [WorkflowDrift.cases.Changed.make({ file: fingerprint.file, planned: fingerprint.sha256, actual })]
    }),
    { concurrency: 1 }
  )
  const unplanned = A.map(
    A.filter(present, (name) => !A.contains(named, name)),
    (file) => WorkflowDrift.cases.Unplanned.make({ file })
  )
  return A.appendAll(A.flatten(changedOrMissing), unplanned)
})

/**
 * What `laws workflow-fingerprints` finds: every workflow file matching its fingerprint, or a refusal and each drift.
 *
 * @category schemas
 */
export const WorkflowFingerprintsFinding = S.TaggedUnion({
  Matched: {
    count: S.Int.pipe(S.annotateKey({ description: "How many workflow files match the fingerprints of the plan" }))
  },
  Refused: {},
  Changed: {
    file: WorkflowFile.pipe(S.annotateKey({ description: "The file in .github/workflows" })),
    planned: Sha256Hex.pipe(S.annotateKey({ description: "The fingerprint the plan holds" })),
    actual: Sha256Hex.pipe(S.annotateKey({ description: "The SHA-256 of the file's bytes now" }))
  },
  Unplanned: {
    file: WorkflowFile.pipe(S.annotateKey({ description: "A workflow file the plan does not name" }))
  },
  Missing: {
    file: WorkflowFile.pipe(S.annotateKey({ description: "A file the plan names and the folder does not hold" }))
  }
}).pipe(
  $I.annotate("WorkflowFingerprintsFinding", {
    description: "Every workflow file matching the fingerprint the pre-push plan was reviewed against, or each drift"
  })
)

/**
 * The decoded value of `WorkflowFingerprintsFinding`.
 *
 * @category models
 */
export type WorkflowFingerprintsFinding = typeof WorkflowFingerprintsFinding.Type
/** `WorkflowFingerprintsFinding` encoded, and each of its cases. */
export declare namespace WorkflowFingerprintsFinding {
  export type Matched = Extract<WorkflowFingerprintsFinding, { readonly _tag: "Matched" }>
  export namespace Matched {
    export interface Encoded {
      readonly _tag: "Matched"
      readonly count: number
    }
  }
  export type Refused = Extract<WorkflowFingerprintsFinding, { readonly _tag: "Refused" }>
  export namespace Refused {
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  export type Changed = Extract<WorkflowFingerprintsFinding, { readonly _tag: "Changed" }>
  export namespace Changed {
    export interface Encoded {
      readonly _tag: "Changed"
      readonly file: string
      readonly planned: string
      readonly actual: string
    }
  }
  export type Unplanned = Extract<WorkflowFingerprintsFinding, { readonly _tag: "Unplanned" }>
  export namespace Unplanned {
    export interface Encoded {
      readonly _tag: "Unplanned"
      readonly file: string
    }
  }
  export type Missing = Extract<WorkflowFingerprintsFinding, { readonly _tag: "Missing" }>
  export namespace Missing {
    export interface Encoded {
      readonly _tag: "Missing"
      readonly file: string
    }
  }
  export type Encoded = Matched.Encoded | Refused.Encoded | Changed.Encoded | Unplanned.Encoded | Missing.Encoded
}

/** A drift, as the law's finding of the same name. */
const driftFinding: (drift: WorkflowDrift) => WorkflowFingerprintsFinding = WorkflowDrift.match({
  Changed: ({ file, planned, actual }) => WorkflowFingerprintsFinding.cases.Changed.make({ file, planned, actual }),
  Unplanned: ({ file }) => WorkflowFingerprintsFinding.cases.Unplanned.make({ file }),
  Missing: ({ file }) => WorkflowFingerprintsFinding.cases.Missing.make({ file })
})

/**
 * Compares the workflow files of the repository with the fingerprints of the pre-push plan.
 *
 * @category rules
 */
export const workflowFingerprints = Effect.fn("WorkflowFingerprints.workflowFingerprints")(
  function* (): Effect.fn.Return<ReadonlyArray<WorkflowFingerprintsFinding>, RepoError, Repo> {
    const repo = yield* Repo
    const drifts = yield* workflowDrift({ folder: repo.join(repo.root, workflowsFolder), planned: plannedWorkflows })
    return A.isReadonlyArrayNonEmpty(drifts)
      ? A.prepend<WorkflowFingerprintsFinding, WorkflowFingerprintsFinding>(
          A.map(drifts, driftFinding),
          WorkflowFingerprintsFinding.cases.Refused.make({})
        )
      : A.of<WorkflowFingerprintsFinding>(
          WorkflowFingerprintsFinding.cases.Matched.make({ count: plannedWorkflows.length })
        )
  }
)

/** The first digits of a fingerprint, enough to recognise it in a line. */
const short = (sha256: string) => `${Str.slice(0, 8)(sha256)}…`

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const workflowFingerprintsSentence: (finding: WorkflowFingerprintsFinding) => Line =
  WorkflowFingerprintsFinding.match({
    Matched: ({ count }) =>
      out(
        `workflow-fingerprints:check OK  the ${count} workflow files match the fingerprints the pre-push plan was reviewed against (PrePushWorkflows.data.ts)`
      ),
    Refused: () =>
      err("workflow-fingerprints:check FAIL  the pre-push plan was reviewed against other workflow files:"),
    Changed: ({ file, planned, actual }) =>
      err(
        `  ${workflowsFolder}/${file} changed: the plan holds ${short(planned)}, the file is ${actual}. Review its jobs and conditions against PrePushPlan.task.ts, then write ${actual} for ${file} in PrePushWorkflows.data.ts`
      ),
    Unplanned: ({ file }) =>
      err(
        `  ${workflowsFolder}/${file} is not in the plan: review it against PrePushPlan.task.ts and add it with its fingerprint`
      ),
    Missing: ({ file }) =>
      err(`  ${workflowsFolder}/${file} is in the plan and not in the folder: take it out of PrePushWorkflows.data.ts`)
  })
