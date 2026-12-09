/**
 * Every law task names the files it reads in its `turbo.json` `inputs`, or is listed by name as reading the whole tree
 * (`WholeTreeLaw`), so a change that touches none of a law's inputs can leave the law out. The laws are the tasks
 * `check laws` runs: the tooling package's own and the documentation ledgers' task the root declares for it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { decodeJsonc } from "../../Text.schema.ts"
import { isDocLedgerTask, lawPackageDir, lawsOf, rootTaskOf, taskNameOf } from "../../Turbo.schema.ts"
import { $I } from "../../internal/identity.ts"
import { WholeTreeLaw, wholeTreeReasons } from "../Check/WholeTreeLaws.schema.ts"

/**
 * The tasks of a turbo.json, each with the inputs it names
 *
 * **Details**
 *
 * The tasks of a `turbo.json` as this law reads them: each task's `inputs` where it writes the key, whatever globs it
 * names, and nothing where it does not.
 *
 * @category models
 */
export class TaskInputsFile extends S.Class<TaskInputsFile, { readonly brand: unique symbol }>($I.id("TaskInputsFile"))(
  {
    tasks: S.Record(
      S.String,
      S.Struct({
        inputs: S.Unknown.pipe(
          S.Array,
          S.annotateKey({ description: "The globs the task's hash is taken from, where the key is written" }),
          S.OptionFromOptionalKey
        )
      })
    ).pipe(S.annotateKey({ description: "The tasks, a root task as //#name, a package's as name#task" }))
  },
  { description: "The tasks of a turbo.json, each with the inputs it names" }
) {}

export declare namespace TaskInputsFile {
  /**
   * `TaskInputsFile` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly tasks: { readonly [key: string]: { readonly inputs?: ReadonlyArray<unknown> } }
  }
}

/** Why a listed task reads the whole tree, in brackets after a space; nothing for a task that is not listed. */
const reasonOf = (task: string): string => {
  const name = taskNameOf(task)
  return S.is(WholeTreeLaw)(name) ? ` (${wholeTreeReasons[name]})` : ""
}

/**
 * Every law task names its inputs or is listed as reading the whole tree, or a refusal and each task that does neither
 *
 * **Details**
 *
 * What `laws law-inputs` finds: every law task names its inputs or is listed by name as reading the whole tree, or a
 * refusal and each law task that names no inputs and is not listed, each listed name that names inputs, and each
 * listed name that is no law task.
 *
 * @category models
 */
export const LawInputsFinding = S.TaggedUnion({
  Clean: {
    laws: S.Int.pipe(S.annotateKey({ description: "How many law tasks were read" }))
  },
  Refused: {},
  Unnamed: {
    file: S.String.pipe(S.annotateKey({ description: "The turbo.json that declares the task, from the root" })),
    task: S.String.pipe(S.annotateKey({ description: "The law task, as its turbo.json keys it" }))
  },
  Listed: {
    file: S.String.pipe(S.annotateKey({ description: "The turbo.json that declares the task, from the root" })),
    task: S.String.pipe(S.annotateKey({ description: "The law task, as its turbo.json keys it" }))
  },
  Stray: {
    task: S.String.pipe(S.annotateKey({ description: "The listed name that is no law task" }))
  }
}).pipe(
  $I.annotate("LawInputsFinding", {
    description:
      "Every law task names its inputs or is listed as reading the whole tree, or a refusal and each task that does neither"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    lawInputsSentence: schema.match({
      Clean: ({ laws }) =>
        out(
          `law-inputs:check OK  each of the ${laws} law tasks names the files it reads in its inputs, or is listed as reading the whole tree`
        ),
      Refused: () =>
        err(
          "law-inputs:check FAIL  a law task names the files it reads in its turbo.json inputs, so a change that touches none of them can leave it out, or is listed by name as reading the whole tree (WholeTreeLaw, src/commands/Check/WholeTreeLaws.schema.ts):"
        ),
      Unnamed: ({ file, task }) =>
        err(
          `  ${file}: ${task} names no inputs: write the files it reads as its "inputs" (from the root as $TURBO_ROOT$/…, its own source as src/**), or, when any file of the tree can change its answer, add it to WholeTreeLaw with the reason`
        ),
      Listed: ({ file, task }) =>
        err(
          `  ${file}: ${task} names its inputs but is listed as reading the whole tree${reasonOf(task)}: take it off WholeTreeLaw, or take its inputs out`
        ),
      Stray: ({ task }) =>
        err(`  ${task} is listed as reading the whole tree but is no law task: take it off WholeTreeLaw`)
    })
  }))
)

export type LawInputsFinding = typeof LawInputsFinding.Type

export declare namespace LawInputsFinding {
  /**
   * Narrows `LawInputsFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<LawInputsFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `LawInputsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `LawInputsFinding` in its serialized form, with `laws`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
      readonly laws: number
    }
  }
  /**
   * Narrows `LawInputsFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<LawInputsFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `LawInputsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `LawInputsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `LawInputsFinding` to records whose `_tag` is `"Unnamed"`.
   *
   * @category models
   */
  export type Unnamed = Extract<LawInputsFinding, { readonly _tag: "Unnamed" }>
  /**
   * The wire representation of the `Unnamed` case of `LawInputsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unnamed {
    /**
     * The `Unnamed` case of `LawInputsFinding` in its serialized form, with `file`, `task`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unnamed"
      readonly file: string
      readonly task: string
    }
  }
  /**
   * Narrows `LawInputsFinding` to records whose `_tag` is `"Listed"`.
   *
   * @category models
   */
  export type Listed = Extract<LawInputsFinding, { readonly _tag: "Listed" }>
  /**
   * The wire representation of the `Listed` case of `LawInputsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Listed {
    /**
     * The `Listed` case of `LawInputsFinding` in its serialized form, with `file`, `task`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Listed"
      readonly file: string
      readonly task: string
    }
  }
  /**
   * Narrows `LawInputsFinding` to records whose `_tag` is `"Stray"`.
   *
   * @category models
   */
  export type Stray = Extract<LawInputsFinding, { readonly _tag: "Stray" }>
  /**
   * The wire representation of the `Stray` case of `LawInputsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Stray {
    /**
     * The `Stray` case of `LawInputsFinding` in its serialized form, with `task`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Stray"
      readonly task: string
    }
  }
  /**
   * The encoded form accepted by the `LawInputsFinding` schema.
   *
   * @category models
   */
  export type Encoded = Clean.Encoded | Refused.Encoded | Unnamed.Encoded | Listed.Encoded | Stray.Encoded
}

/** One law task: the file that declares it, its key there, and whether it names inputs. */
interface LawTask {
  readonly file: string
  readonly task: string
  readonly names: boolean
}

/** Whether a task names any input: a written `inputs` that is not empty. */
const namesInputs = (inputs: O.Option<ReadonlyArray<unknown>>): boolean => O.exists(inputs, A.isReadonlyArrayNonEmpty)

/**
 * The law tasks of the root's `turbo.json` and the tooling package's, each judged against `WholeTreeLaw`: a refusal
 * and each task that names no inputs and is not listed, each listed one that names inputs and each listed name that is
 * no law task; or how many law tasks there are.
 *
 * **Example** (Refusing a law task that names nothing)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { LawInputsFinding, lawInputsOf } from "./LawInputs.check.ts"
 *
 * const found = lawInputsOf({
 *   root: { file: "turbo.json", tasks: {} },
 *   own: { file: "packages/tooling/tool/cli/turbo.json", tasks: { "words:check": { inputs: O.none() } } }
 * })
 * found[1] // => LawInputsFinding.cases.Unnamed.make({ file: "packages/tooling/tool/cli/turbo.json", task: "words:check" })
 * ```
 *
 * @category getters
 */
export const lawInputsOf = (turbo: {
  readonly root: { readonly file: string; readonly tasks: TaskInputsFile["tasks"] }
  readonly own: { readonly file: string; readonly tasks: TaskInputsFile["tasks"] }
}): ReadonlyArray<LawInputsFinding> => {
  const { root, own } = turbo
  const inOwn = lawsOf({ root: R.keys(root.tasks), own: R.keys(own.tasks) })
  const laws: ReadonlyArray<LawTask> = [
    ...A.flatMap(R.toEntries(root.tasks), ([task, entry]) =>
      O.isSome(rootTaskOf(task)) || isDocLedgerTask(task)
        ? [{ file: root.file, task, names: namesInputs(entry.inputs) }]
        : []
    ),
    ...A.flatMap(R.toEntries(own.tasks), ([task, entry]) =>
      A.contains(inOwn, task) ? [{ file: own.file, task, names: namesInputs(entry.inputs) }] : []
    )
  ]
  const listed = (law: LawTask) => A.contains(WholeTreeLaw.literals, taskNameOf(law.task))
  const found: ReadonlyArray<LawInputsFinding> = [
    ...A.flatMap(laws, (law) =>
      !law.names && !listed(law) ? [LawInputsFinding.cases.Unnamed.make({ file: law.file, task: law.task })] : []
    ),
    ...A.flatMap(laws, (law) =>
      law.names && listed(law) ? [LawInputsFinding.cases.Listed.make({ file: law.file, task: law.task })] : []
    ),
    ...A.flatMap(WholeTreeLaw.literals, (task) =>
      A.some(laws, (law) => taskNameOf(law.task) === task) ? [] : [LawInputsFinding.cases.Stray.make({ task })]
    )
  ]
  return A.isReadonlyArrayNonEmpty(found)
    ? A.prepend<LawInputsFinding, LawInputsFinding>(found, LawInputsFinding.cases.Refused.make({}))
    : A.of<LawInputsFinding>(LawInputsFinding.cases.Clean.make({ laws: A.length(laws) }))
}

/**
 * Reads the root's `turbo.json` and the tooling package's, where it has one, and judges their law tasks
 * (`lawInputsOf`).
 *
 * @category programs
 */
export const lawInputs = Effect.fn("LawInputs.lawInputs")(function* (): Effect.fn.Return<
  ReadonlyArray<LawInputsFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const read = Effect.fnUntraced(function* (file: string): Effect.fn.Return<TaskInputsFile, RepoError> {
    const text = yield* repo.text(repo.join(repo.root, file))
    return yield* decodeJsonc(TaskInputsFile)(file, text)
  })
  const root = yield* read("turbo.json")
  const ownFile = `${lawPackageDir}/turbo.json`
  // A repository built by a test may have no tooling package: it then has the root's laws alone.
  const ownThere = yield* repo.exists(repo.join(repo.root, ownFile))
  const own = ownThere ? (yield* read(ownFile)).tasks : {}
  return lawInputsOf({ root: { file: "turbo.json", tasks: root.tasks }, own: { file: ownFile, tasks: own } })
})
