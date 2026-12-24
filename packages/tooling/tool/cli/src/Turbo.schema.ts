/**
 * Decodes Turbo task keys and input patterns for the repository checks. Task keys distinguish root,
 * workspace and unqualified tasks. Input patterns distinguish defaults, root-relative paths and exclusions.
 * Encoding preserves the spelling Turbo expects.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * The task a turbo.json key names
 *
 * **Details**
 *
 * A task of a `turbo.json`, as its key names it: a root task (`//#name`), one package's task (`package#task`), or a
 * task every package that has it runs (`task`).
 *
 * A task a `turbo.json` key names.
 *
 * @see {@link TurboTask.Encoded} for the input alternatives including `Root.Encoded` and `InPackage.Encoded`
 * @see {@link TurboTaskKey} for how to read a task key in `turbo.json`
 * @category models
 */
export const TurboTask = S.TaggedUnion({
  Root: { name: S.String.pipe(S.annotateKey({ description: "The root task's name, after //#" })) },
  InPackage: {
    package: S.String.pipe(S.annotateKey({ description: "The package, before the first #" })),
    task: S.String.pipe(S.annotateKey({ description: "The task, after the first #" }))
  },
  Every: { task: S.String.pipe(S.annotateKey({ description: "The task, run in every package that has it" })) }
}).pipe($I.annotate("TurboTask", { description: "The task a turbo.json key names" }))

export type TurboTask = typeof TurboTask.Type

export declare namespace TurboTask {
  /**
   * Narrows `TurboTask` to records whose `_tag` is `"Root"`. Read the decoded payload from `name`.
   *
   * @category models
   */
  export type Root = Extract<TurboTask, { readonly _tag: "Root" }>
  /**
   * The wire representation of the `Root` case of `TurboTask` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Root {
    /**
     * The `Root` case of `TurboTask` in its serialized form, with `name`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Root"
      readonly name: string
    }
  }
  /**
   * Narrows `TurboTask` to records whose `_tag` is `"InPackage"`.
   *
   * @category models
   */
  export type InPackage = Extract<TurboTask, { readonly _tag: "InPackage" }>
  /**
   * The wire representation of the `InPackage` case of `TurboTask` is available as `Encoded`.
   *
   * @category models
   */
  export namespace InPackage {
    /**
     * The `InPackage` case of `TurboTask` in its serialized form, with `package`, `task`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "InPackage"
      readonly package: string
      readonly task: string
    }
  }
  /**
   * Narrows `TurboTask` to records whose `_tag` is `"Every"`. Read the decoded payload from `task`.
   *
   * @category models
   */
  export type Every = Extract<TurboTask, { readonly _tag: "Every" }>
  /**
   * The wire representation of the `Every` case of `TurboTask` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Every {
    /**
     * The `Every` case of `TurboTask` in its serialized form, with `task`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Every"
      readonly task: string
    }
  }
  /**
   * The encoded form accepted by the `TurboTask` schema.
   *
   * @see {@link TurboTask} for the schema that distinguishes the cases including `Root.Encoded` and `InPackage.Encoded`
   * @category models
   */
  export type Encoded = Root.Encoded | InPackage.Encoded | Every.Encoded
}

const rootMark = "//#"

/** The task a key names: `//#` first makes a root task, else the first `#` parts a package from its task. */
const taskOf = (key: string): TurboTask => {
  if (Str.startsWith(rootMark)(key)) return TurboTask.cases.Root.make({ name: Str.slice(rootMark.length)(key) })
  return O.match(Str.indexOf("#")(key), {
    onNone: () => TurboTask.cases.Every.make({ task: key }),
    onSome: (at) => TurboTask.cases.InPackage.make({ package: Str.slice(0, at)(key), task: Str.slice(at + 1)(key) })
  })
}

/**
 * A turbo.json task key, read into the task it names
 *
 * **Details**
 *
 * A `turbo.json` task key read into the task it names. Every key names one, so it always decodes.
 *
 * @see {@link TurboTaskKey.Encoded} for the turbo task key supplied as a string
 * @see {@link TurboTask} for the task decoded from the key
 * @category models
 */
export const TurboTaskKey = S.String.pipe(
  S.decodeTo(S.toType(TurboTask), {
    decode: SchemaGetter.transform(taskOf),
    encode: SchemaGetter.transform(
      TurboTask.match({
        Root: ({ name }) => `${rootMark}${name}`,
        InPackage: ({ package: owner, task }) => `${owner}#${task}`,
        Every: ({ task }) => task
      })
    )
  }),
  $I.annotate("TurboTaskKey", { description: "A turbo.json task key, read into the task it names" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type TurboTaskKey = typeof TurboTaskKey.Type

export declare namespace TurboTaskKey {
  /**
   * The encoded value of `TurboTaskKey`, written out.
   *
   * @see {@link TurboTaskKey} for how each key is decoded into a task
   * @category models
   */
  export type Encoded = string
}

/**
 * The files an input of a turbo task names
 *
 * **Details**
 *
 * What an input of a turbo task reads: every file of the package (`$TURBO_DEFAULT$`), a glob from the repository's
 * root (`$TURBO_ROOT$/…`), or a glob from the package.
 *
 * @see {@link TurboGlob.Encoded} for the input alternatives including `Default.Encoded` and `FromRoot.Encoded`
 * @category models
 */
export const TurboGlob = S.TaggedUnion({
  Default: {},
  FromRoot: { glob: S.String.pipe(S.annotateKey({ description: "The glob after $TURBO_ROOT$/" })) },
  Local: { glob: S.String.pipe(S.annotateKey({ description: "The glob, from the package's folder" })) }
}).pipe(
  $I.annotate("TurboGlob", { description: "The files an input of a turbo task names" }),
  withStatics((schema) => ({
    /** A glob written as turbo reads it. */
    globText: schema.match({
      Default: () => defaultMark,
      FromRoot: ({ glob }) => `${fromRootMark}${glob}`,
      Local: ({ glob }) => glob
    })
  }))
)

export type TurboGlob = typeof TurboGlob.Type

export declare namespace TurboGlob {
  /**
   * Narrows `TurboGlob` to records whose `_tag` is `"Default"`.
   *
   * @category models
   */
  export type Default = Extract<TurboGlob, { readonly _tag: "Default" }>
  /**
   * The wire representation of the `Default` case of `TurboGlob` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Default {
    /**
     * The `Default` case of `TurboGlob` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Default"
    }
  }
  /**
   * Narrows `TurboGlob` to records whose `_tag` is `"FromRoot"`. Read the decoded payload from `glob`.
   *
   * @category models
   */
  export type FromRoot = Extract<TurboGlob, { readonly _tag: "FromRoot" }>
  /**
   * The wire representation of the `FromRoot` case of `TurboGlob` is available as `Encoded`.
   *
   * @category models
   */
  export namespace FromRoot {
    /**
     * The `FromRoot` case of `TurboGlob` in its serialized form, with `glob`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "FromRoot"
      readonly glob: string
    }
  }
  /**
   * Narrows `TurboGlob` to records whose `_tag` is `"Local"`. Read the decoded payload from `glob`.
   *
   * @category models
   */
  export type Local = Extract<TurboGlob, { readonly _tag: "Local" }>
  /**
   * The wire representation of the `Local` case of `TurboGlob` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Local {
    /**
     * The `Local` case of `TurboGlob` in its serialized form, with `glob`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Local"
      readonly glob: string
    }
  }
  /**
   * The encoded form accepted by the `TurboGlob` schema.
   *
   * @see {@link TurboGlob} for the schema that distinguishes the cases including `Default.Encoded` and `FromRoot.Encoded`
   * @category models
   */
  export type Encoded = Default.Encoded | FromRoot.Encoded | Local.Encoded
}

/**
 * An input of a turbo task
 *
 * **Details**
 *
 * An input of a turbo task: the files it reads, or (written after a `!`) the files it takes out of what the others
 * read.
 *
 * An input of a turbo task.
 *
 * @see {@link TurboInput.Encoded} for the input alternatives `Reads.Encoded` and `TakesOut.Encoded`
 * @see {@link TurboInputText} for how a leading `!` changes the meaning of the pattern
 * @see {@link TurboGlob} for the file pattern carried by both cases
 * @category models
 */
export const TurboInput = S.TaggedUnion({
  Reads: { files: TurboGlob.pipe(S.annotateKey({ description: "The files the input reads" })) },
  TakesOut: { files: TurboGlob.pipe(S.annotateKey({ description: "The files the input takes out" })) }
}).pipe($I.annotate("TurboInput", { description: "An input of a turbo task" }))

export type TurboInput = typeof TurboInput.Type

export declare namespace TurboInput {
  /**
   * Narrows `TurboInput` to records whose `_tag` is `"Reads"`. Read the decoded payload from `files`.
   *
   * @category models
   */
  export type Reads = Extract<TurboInput, { readonly _tag: "Reads" }>
  /**
   * The wire representation of the `Reads` case of `TurboInput` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Reads {
    /**
     * The `Reads` case of `TurboInput` in its serialized form, with `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Reads"
      readonly files: TurboGlob.Encoded
    }
  }
  /**
   * Narrows `TurboInput` to records whose `_tag` is `"TakesOut"`. Read the decoded payload from `files`.
   *
   * @category models
   */
  export type TakesOut = Extract<TurboInput, { readonly _tag: "TakesOut" }>
  /**
   * The wire representation of the `TakesOut` case of `TurboInput` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TakesOut {
    /**
     * The `TakesOut` case of `TurboInput` in its serialized form, with `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TakesOut"
      readonly files: TurboGlob.Encoded
    }
  }
  /**
   * The encoded form accepted by the `TurboInput` schema.
   *
   * @see {@link TurboInput} for the schema that distinguishes the cases `Reads.Encoded` and `TakesOut.Encoded`
   * @category models
   */
  export type Encoded = Reads.Encoded | TakesOut.Encoded
}

const defaultMark = "$TURBO_DEFAULT$"
const fromRootMark = "$TURBO_ROOT$/"
const takeOutMark = "!"

/** The files a glob names, its marks read. */
const globOf = (glob: string): TurboGlob =>
  glob === defaultMark
    ? TurboGlob.cases.Default.make({})
    : Str.startsWith(fromRootMark)(glob)
      ? TurboGlob.cases.FromRoot.make({ glob: Str.slice(fromRootMark.length)(glob) })
      : TurboGlob.cases.Local.make({ glob })

/**
 * An input of a turbo task, read into what it does
 *
 * **Details**
 *
 * An input of a turbo task as `turbo.json` writes it, read into what it does. Every string is an input, so it always
 * decodes.
 *
 * @see {@link TurboInputText.Encoded} for the turbo input text supplied as a string
 * @see {@link TurboInput} for the decoded effect of the pattern
 * @category models
 */
export const TurboInputText = S.String.pipe(
  S.decodeTo(S.toType(TurboInput), {
    decode: SchemaGetter.transform((written: string) =>
      Str.startsWith(takeOutMark)(written)
        ? TurboInput.cases.TakesOut.make({ files: globOf(Str.slice(takeOutMark.length)(written)) })
        : TurboInput.cases.Reads.make({ files: globOf(written) })
    ),
    encode: SchemaGetter.transform(
      TurboInput.match({
        Reads: ({ files }) => TurboGlob.globText(files),
        TakesOut: ({ files }) => `${takeOutMark}${TurboGlob.globText(files)}`
      })
    )
  }),
  $I.annotate("TurboInputText", { description: "An input of a turbo task, read into what it does" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    encodeOption: S.encodeOption(schema)
  }))
)

export type TurboInputText = typeof TurboInputText.Type

export declare namespace TurboInputText {
  /**
   * The encoded value of `TurboInputText`, written out.
   *
   * @see {@link TurboInputText} for how each string becomes an inclusion or exclusion
   * @category models
   */
  export type Encoded = string
}

/**
 * The name of the root task a `turbo.json` key names (`//#name`), or nothing for a package's task.
 *
 * @category getters
 */
export const rootTaskOf = (key: string): O.Option<string> =>
  TurboTaskKey.decodeOption(key).pipe(
    O.filter(TurboTask.guards.Root),
    O.map(({ name }) => name)
  )

/**
 * The name of the task every package that has it runs (`name`, no `//#` and no `#`), or nothing for a root task or one
 * package's.
 *
 * @category getters
 */
export const everyTaskOf = (key: string): O.Option<string> =>
  TurboTaskKey.decodeOption(key).pipe(
    O.filter(TurboTask.guards.Every),
    O.map(({ task }) => task)
  )

/**
 * A task's name without where it runs: `//#words:check` and `@beep/repo-cli#words:check` are both `words:check`.
 *
 * @category getters
 */
export const taskNameOf = (key: string): string =>
  O.match(TurboTaskKey.decodeOption(key), {
    onNone: () => key,
    onSome: TurboTask.match({
      Root: ({ name }) => name,
      InPackage: ({ task }) => task,
      Every: ({ task }) => task
    })
  })

/**
 * Package scripts for extracting and checking the documentation of one TypeScript package from a terminal: the model,
 * and every documentation law's findings of the package in one start of the CLI (`doc-findings`). No turbo task runs
 * them: the check reads every package in one process.
 *
 * @category constants
 */
export const docPackageScripts = {
  "doc-findings": "beep-cli laws doc-findings",
  "doc-inputs": "beep-cli docs model --package . --inputs-only --use-prepared-inputs",
  "docs:model": "beep-cli docs model --package . --force --use-prepared-inputs"
}

/**
 * The workspace that declares the repository law tasks.
 *
 * @category constants
 */
export const lawPackage = "@beep/repo-cli"

/**
 * The task that writes every package's documentation model in one TypeScript pass.
 *
 * @category constants
 */
export const docModelsTask = `${lawPackage}#doc-workspace-inputs`

/**
 * A workspace documentation ledger check runs in the tooling package after the pass that writes every model.
 *
 * @category predicates
 */
export const isDocLedgerTask = (key: string): boolean => key === `${lawPackage}#doc-ledgers:check`

/**
 * That package's folder, from the root.
 *
 * @category constants
 */
export const lawPackageDir = "packages/tooling/tool/cli"

/**
 * The laws a package's `turbo.json` declares: each task its keys name for every package (`name`) that the root's keys
 * do not, so a task that only extends the root's (`test`) is not one. Both are given as the keys are written.
 *
 * **Example** (Selecting package laws absent from the root scripts)
 *
 * ```ts
 * import { lawsOf } from "./Turbo.schema.ts"
 *
 * lawsOf({ root: ["check", "test"], own: ["test", "words:check"] }) // => ["words:check"]
 * ```
 *
 * @category getters
 */
export const lawsOf = (keys: {
  readonly root: ReadonlyArray<string>
  readonly own: ReadonlyArray<string>
}): ReadonlyArray<string> => {
  const shared = A.filterMap(
    keys.root,
    Filter.fromPredicateOption((key) => everyTaskOf(key))
  )
  return [
    ...A.map(A.filter(keys.root, isDocLedgerTask), taskNameOf),
    ...A.filter(
      A.filterMap(
        keys.own,
        Filter.fromPredicateOption((key) => everyTaskOf(key))
      ),
      (task) => !A.contains(shared, task)
    )
  ]
}
