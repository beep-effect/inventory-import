/**
 * A refusing step of `ci.yml` is a late check or an edit-stage law, and the edit stage's list is the laws `hook edit`
 * runs.
 *
 * **Details**
 *
 * Installation guards, supported read trials and plan verification also refuse. `beep check profile` only reports
 * which checks apply.
 * A step refuses when its `run` calls `beep check`, `beep laws`, `beep commits check`, `beep app journey`,
 * `beep app build`, `beep infra plan-check`, `beep ci work`, `beep ci fallow-tests`, `beep ci similar-code`, `beep ci security`,
 * `turbo run`, `grid:keys`, `two-reviewers` or `test:reference`, or when the step uses `fallow-rs/fallow`. An unnamed
 * step is named by its job when that name is written out. Install, cache and echo steps match none of these. The
 * edit-stage names are read from `EditStage.data.ts` and from each `law:` string in `EditHook.task.ts`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import type { Repo } from "../../Repo.service.ts"
import { Repo as RepoService } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { partitions } from "../Check/CiPartitions.data.ts"
import { lateChecks, lateSteps } from "../Check/LateChecks.data.ts"
import { ByFileLaw } from "../Check/LawsByFile.schema.ts"
import { editStageLaws } from "../Hook/EditStage.data.ts"

/** A step's command refuses. `similar-code` also matches `similar-code-scan`. */
const refusingRun =
  /\b(?:git diff --exit-code|git ls-files --error-unmatch|bun run (?:--cwd \S+ )?test|beep check(?! profile\b)|beep laws|beep commits check|beep app journey|beep app build|beep infra plan-check|beep ci (?:plan|work|fallow-tests|similar-code(?:-scan)?|security)|turbo run|grid:keys|two-reviewers|test:reference)\b/

/** The Fallow audit refuses through the Action, and that step has no name. */
const refusingUses = /uses:\s*fallow-rs\/fallow\b/

const jobKeyLine = /^ {2}([a-z0-9-]+):\s*$/
const jobNameLine = /^ {4}name:\s+(.+?)\s*$/
const stepHead = /^ {6}- (?:name:\s+(.+)|uses:|run:)\s*(.*)$/

/** A line that is not indented under a step ends it. */
const endsStep = (line: string): boolean => Str.startsWith(" ")(line) === false || /^ {1,6}\S/.test(line)

const runHeader = /^( {6}- | {8})run:(.*)$/
const stepProperty = /^ {8}(?:name|id|if|uses|with|env|shell|working-directory|timeout-minutes|continue-on-error):/

const isRunContinuation = (input: { readonly line: string; readonly indent: number }): boolean =>
  Str.isEmpty(Str.trim(input.line)) ||
  (Str.startsWith(Str.repeat(input.indent)(" "))(input.line) && !stepProperty.test(input.line))

/** Extracts the `run:` command text from a step's lines so `if:`, `with:` and `env:` lines are not matched as commands. */
const runBodyOf = (lines: ReadonlyArray<string>): string => {
  const collected: Array<string> = []
  let inRun = false
  let indent = 0
  for (const line of lines) {
    const started = Str.match(runHeader)(line)
    if (O.isSome(started)) {
      inRun = true
      indent = Str.startsWith("        ")(started.value[1] ?? "") ? 9 : 8
      collected.push(started.value[2] ?? "")
      continue
    }
    if (inRun && isRunContinuation({ line, indent })) {
      collected.push(line)
      continue
    }
    inRun = false
  }
  return A.join(collected, "\n")
}

const isRefusing = (lines: ReadonlyArray<string>): boolean =>
  refusingRun.test(runBodyOf(lines)) || refusingUses.test(A.join(lines, "\n"))

/** A job name written in the file, not one GitHub fills from a matrix. */
const writtenName = (name: string): O.Option<string> =>
  Str.isEmpty(name) || Str.includes("${{")(name) ? O.none() : O.some(name)

/** One refusing step of a workflow file: the check's name and the job it sits in. */
interface WorkflowCheck {
  readonly check: string
  readonly job: string
}

/** The capture at `at` of a match, when it is a non-empty string. */
const groupAt = (input: { readonly matched: O.Option<RegExpMatchArray>; readonly at: number }): O.Option<string> =>
  O.flatMap(input.matched, (found) => {
    const value = found[input.at]
    return value === undefined || Str.isEmpty(value) ? O.none() : O.some(value)
  })

/** Keep every occurrence so a shared step name cannot hide a later job. */
const refusingSteps = (workflow: string): ReadonlyArray<WorkflowCheck> => {
  const lines = Str.split("\n")(workflow)
  const found: Array<WorkflowCheck> = []
  let inJobs = false
  let job = ""
  let stepName = O.none<string>()
  let body: Array<string> = []
  let open = false

  const close = (): void => {
    if (!open) return
    const named = isRefusing(body) ? O.orElse(stepName, () => writtenName(job)) : O.none()
    if (O.isSome(named)) found.push({ check: named.value, job })
    open = false
    stepName = O.none()
    body = []
  }
  const enterJobs = (line: string): boolean => {
    if (inJobs) return false
    if (Str.startsWith("jobs:")(line)) inJobs = true
    return true
  }
  const finishStep = (line: string): boolean => {
    if (!(open && O.isNone(Str.match(stepHead)(line)) && endsStep(line))) return false
    close()
    return false
  }
  const readJobKey = (line: string): boolean => {
    const key = Str.match(jobKeyLine)(line)
    if (O.isNone(key)) return false
    close()
    job = O.getOrElse(groupAt({ matched: key, at: 1 }), () => "")
    return true
  }
  const readJobName = (line: string): boolean => {
    if (open) return false
    const namedJob = Str.match(jobNameLine)(line)
    if (O.isNone(namedJob)) return false
    job = O.getOrElse(groupAt({ matched: namedJob, at: 1 }), () => job)
    return true
  }
  const readStep = (line: string): boolean => {
    const head = Str.match(stepHead)(line)
    if (O.isNone(head)) return false
    close()
    open = true
    stepName = groupAt({ matched: head, at: 1 })
    body = [line]
    return true
  }
  const take = (line: string): void => {
    const handled = A.some([enterJobs, finishStep, readJobKey, readJobName, readStep], (read) => read(line))
    if (!handled && open) body.push(line)
  }
  A.forEach(lines, take)
  close()
  return found
}

/**
 * The refusing steps of a workflow file's text, in the order it names them, each name once.
 *
 * @category converting
 */
export const refusingChecks = (workflow: string): ReadonlyArray<WorkflowCheck> =>
  A.dedupeWith(refusingSteps(workflow), (left, right) => left.check === right.check)

/**
 * The jobs whose name is written in the file and that hold a refusing step.
 *
 * **Details**
 *
 * A matrix job's name is filled by GitHub, so it is not here: the partition table names those checks.
 *
 * @category converting
 */
export const staticLateJobs = (workflow: string): ReadonlyArray<string> =>
  A.dedupe(A.flatMap(refusingSteps(workflow), (one) => O.toArray(writtenName(one.job))))

/**
 * The `law:` names a hook source runs, in the order it names them, each once.
 *
 * @category getters
 */
export const hookLaws = (source: string): ReadonlyArray<string> => {
  const found: Array<string> = []
  let seen = HashSet.empty<string>()
  A.forEach(A.fromIterable(Str.matchAll(/law:\s*"([^"]+)"/g)(source)), (groups) => {
    const law = O.getOrElse(groupAt({ matched: O.some(groups), at: 1 }), () => "")
    if (Str.isEmpty(law) || HashSet.has(seen, law)) return
    seen = HashSet.add(seen, law)
    found.push(law)
  })
  return found
}

const checkName = S.NonEmptyString.pipe(S.annotateKey({ description: "The check or law" }))

/**
 * The late list and the edit stage agree with ci.yml and with hook edit, or each name that does not
 *
 * @see {@link LateChecksFinding.Encoded} for the input alternatives including `Held.Encoded` and `Fail.Encoded`
 * @category models
 */
export const LateChecksFinding = S.TaggedUnion({
  Held: {
    checks: S.Int.pipe(S.annotateKey({ description: "How many refusing steps the workflow holds" })),
    laws: S.Int.pipe(S.annotateKey({ description: "How many laws the edit stage runs" }))
  },
  Fail: {},
  Unlisted: { check: checkName },
  Unknown: { check: checkName },
  HookOnly: { law: checkName },
  MissingByFile: { law: checkName },
  ListOnly: { law: checkName }
}).pipe(
  $I.annotate("LateChecksFinding", {
    description: "The late list and the edit stage agree with ci.yml and with hook edit, or each name that does not"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category formatting
     */
    lateChecksSentence: schema.match({
      Held: ({ checks, laws }) =>
        out(
          `late-checks:check OK  the ${checks} refusing steps of ci.yml are on the late list or are edit-stage laws, and the ${laws} edit-stage laws are the ones hook edit runs`
        ),
      Fail: () =>
        err(
          "late-checks:check FAIL  a refusing step of ci.yml is on neither the late list nor the edit stage, or the edit stage has drifted from hook edit:"
        ),
      Unlisted: ({ check }) =>
        err(
          `  ${check} refuses in ci.yml and is not a late check or an edit-stage law. Add it to LateChecks.data.ts, or to the edit stage when the edit runs it`
        ),
      Unknown: ({ check }) =>
        err(`  ${check} is on the late list and is not a refusing step of ci.yml. Take it off, or name the step`),
      HookOnly: ({ law }) => err(`  ${law} is a law hook edit runs and is not in EditStage.data.ts. Add it there`),
      MissingByFile: ({ law }) =>
        err(`  ByFileLaw includes ${law}. Add "${law}", to editStageLaws in EditStage.data.ts and run it in hook edit`),
      ListOnly: ({ law }) =>
        err(`  ${law} is in EditStage.data.ts and hook edit does not run it. Run it, or take it off the list`)
    })
  }))
)

export type LateChecksFinding = typeof LateChecksFinding.Type

export declare namespace LateChecksFinding {
  /**
   * `LateChecksFinding` as it is written.
   *
   * @see {@link LateChecksFinding} for the schema that distinguishes the cases including `Held.Encoded` and `Fail.Encoded`
   * @category models
   */
  export type Encoded =
    | Held.Encoded
    | Fail.Encoded
    | Unlisted.Encoded
    | Unknown.Encoded
    | HookOnly.Encoded
    | MissingByFile.Encoded
    | ListOnly.Encoded
  /**
   * The `Held` case.
   *
   * @category models
   */
  export type Held = Extract<LateChecksFinding, { readonly _tag: "Held" }>
  /**
   * The `Held` case, encoded.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `LateChecksFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly checks: number
      readonly laws: number
    }
  }
  /**
   * The `Fail` case.
   *
   * @category models
   */
  export type Fail = Extract<LateChecksFinding, { readonly _tag: "Fail" }>
  /**
   * The `Fail` case, encoded.
   *
   * @category models
   */
  export namespace Fail {
    /**
     * The `Fail` case of `LateChecksFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Fail"
    }
  }
  /**
   * The `Unlisted` case.
   *
   * @category models
   */
  export type Unlisted = Extract<LateChecksFinding, { readonly _tag: "Unlisted" }>
  /**
   * The `Unlisted` case, encoded.
   *
   * @category models
   */
  export namespace Unlisted {
    /**
     * The `Unlisted` case of `LateChecksFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unlisted"
      readonly check: string
    }
  }
  /**
   * The `Unknown` case.
   *
   * @category models
   */
  export type Unknown = Extract<LateChecksFinding, { readonly _tag: "Unknown" }>
  /**
   * The `Unknown` case, encoded.
   *
   * @category models
   */
  export namespace Unknown {
    /**
     * The `Unknown` case of `LateChecksFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unknown"
      readonly check: string
    }
  }
  /**
   * The `HookOnly` case.
   *
   * @category models
   */
  export type HookOnly = Extract<LateChecksFinding, { readonly _tag: "HookOnly" }>
  /**
   * The `HookOnly` case, encoded.
   *
   * @category models
   */
  export namespace HookOnly {
    /**
     * The `HookOnly` case of `LateChecksFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "HookOnly"
      readonly law: string
    }
  }
  /**
   * The `MissingByFile` case.
   *
   * @category models
   */
  export type MissingByFile = Extract<LateChecksFinding, { readonly _tag: "MissingByFile" }>
  /**
   * The `MissingByFile` case, encoded.
   *
   * @category models
   */
  export namespace MissingByFile {
    /**
     * The `MissingByFile` case of `LateChecksFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "MissingByFile"
      readonly law: string
    }
  }
  /**
   * The `ListOnly` case.
   *
   * @category models
   */
  export type ListOnly = Extract<LateChecksFinding, { readonly _tag: "ListOnly" }>
  /**
   * The `ListOnly` case, encoded.
   *
   * @category models
   */
  export namespace ListOnly {
    /**
     * The `ListOnly` case of `LateChecksFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ListOnly"
      readonly law: string
    }
  }
}

const absent = (input: {
  readonly from: ReadonlyArray<string>
  readonly held: HashSet.HashSet<string>
}): ReadonlyArray<string> =>
  A.sort(
    A.filter(input.from, (name) => !HashSet.has(input.held, name)),
    Order.String
  )

/**
 * Judges a workflow, the late list, the edit-stage list and the hook's source.
 *
 * @category converting
 */
export const lateCheckFindings = (input: {
  readonly workflow: string
  readonly jobs: ReadonlyArray<string>
  readonly listed: ReadonlyArray<string>
  readonly editStage: ReadonlyArray<string>
  readonly hookSource: string
}): ReadonlyArray<LateChecksFinding> => {
  const found = A.map(refusingChecks(input.workflow), (one) => one.check)
  const allowed = HashSet.fromIterable(A.appendAll(input.listed, input.editStage))
  const missingJobs = absent({
    from: input.jobs,
    held: HashSet.fromIterable(
      A.appendAll(
        A.map(lateChecks, (row) => row.check),
        input.editStage
      )
    )
  })
  const unlisted = A.map(A.dedupe(A.appendAll(missingJobs, absent({ from: found, held: allowed }))), (check) =>
    LateChecksFinding.cases.Unlisted.make({ check })
  )
  const unknown = A.map(absent({ from: input.listed, held: HashSet.fromIterable(found) }), (check) =>
    LateChecksFinding.cases.Unknown.make({ check })
  )
  const ran = hookLaws(input.hookSource)
  const stage = HashSet.fromIterable(input.editStage)
  const hookOnly = A.map(absent({ from: ran, held: stage }), (law) => LateChecksFinding.cases.HookOnly.make({ law }))
  const listOnly = A.map(absent({ from: input.editStage, held: HashSet.fromIterable(ran) }), (law) =>
    LateChecksFinding.cases.ListOnly.make({ law })
  )
  const missing = A.map(absent({ from: ByFileLaw.literals, held: stage }), (law) =>
    LateChecksFinding.cases.MissingByFile.make({ law })
  )
  const wrong = A.flatten([unlisted, unknown, hookOnly, listOnly, missing])
  return A.isReadonlyArrayNonEmpty(wrong)
    ? A.prepend<LateChecksFinding, LateChecksFinding>(wrong, LateChecksFinding.cases.Fail.make({}))
    : A.of<LateChecksFinding>(LateChecksFinding.cases.Held.make({ checks: found.length, laws: input.editStage.length }))
}

const workflowFile = ".github/workflows/fleet-ci.yml"
const hookFile = "packages/tooling/tool/cli/src/commands/Hook/EditHook.task.ts"

/**
 * Reads `ci.yml` and `hook edit`'s laws and judges the late list and the edit stage against them.
 *
 * @category programs
 */
export const judgeLateChecks = Effect.fn("LateChecks.judgeLateChecks")(function* (): Effect.fn.Return<
  ReadonlyArray<LateChecksFinding>,
  RepoError,
  Repo
> {
  const repo = yield* RepoService
  const caller = yield* repo.text(repo.join(repo.root, ".github/workflows/ci.yml"))
  const fleet = yield* repo.text(repo.join(repo.root, workflowFile))
  const workflow = `${caller}\n${fleet}`
  const jobs = A.dedupe(
    A.appendAll(
      staticLateJobs(workflow),
      A.map(partitions, (part) => part.name)
    )
  )
  const hookSource = yield* repo.text(repo.join(repo.root, hookFile))
  return lateCheckFindings({
    workflow,
    jobs,
    listed: A.map(lateSteps, (step) => step.check),
    editStage: editStageLaws,
    hookSource
  })
})
