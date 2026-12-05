/**
 * What a `turbo.json` key and input say, each read once by its schema into a union (goals/schema-and-unions, step 7:
 * cluster C09). The check, the config sync, the patches check and the model-inputs law each took a task's name apart
 * by its `//#` and `#`, and an input by its `$TURBO_DEFAULT$`, `$TURBO_ROOT$/` and `!`. Each is a union here, told
 * apart with its `.match` and `.guards`.
 *
 * The one thing not to break: encoding gives back the text as turbo reads it, so a name or an input written again is
 * the one that was read.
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
 * A task of a `turbo.json`, as its key names it: a root task (`//#name`), one package's task (`package#task`), or a
 * task every package that has it runs (`task`).
 *
 * @category schemas
 */
export const TurboTask = S.TaggedUnion({
  Root: { name: S.String.pipe(S.annotateKey({ description: "The root task's name, after //#" })) },
  InPackage: {
    package: S.String.pipe(S.annotateKey({ description: "The package, before the first #" })),
    task: S.String.pipe(S.annotateKey({ description: "The task, after the first #" }))
  },
  Every: { task: S.String.pipe(S.annotateKey({ description: "The task, run in every package that has it" })) }
}).pipe($I.annotate("TurboTask", { description: "The task a turbo.json key names" }))

/** A task a `turbo.json` key names. */
export type TurboTask = typeof TurboTask.Type

/** The encoded value of `TurboTask`, written out. */
export declare namespace TurboTask {
  export type Root = Extract<TurboTask, { readonly _tag: "Root" }>
  export namespace Root {
    export interface Encoded {
      readonly _tag: "Root"
      readonly name: string
    }
  }
  export type InPackage = Extract<TurboTask, { readonly _tag: "InPackage" }>
  export namespace InPackage {
    export interface Encoded {
      readonly _tag: "InPackage"
      readonly package: string
      readonly task: string
    }
  }
  export type Every = Extract<TurboTask, { readonly _tag: "Every" }>
  export namespace Every {
    export interface Encoded {
      readonly _tag: "Every"
      readonly task: string
    }
  }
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
 * A `turbo.json` task key read into the task it names. Every key names one, so it always decodes.
 *
 * @category schemas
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

/** The decoded value of `TurboTaskKey`. */
export type TurboTaskKey = typeof TurboTaskKey.Type

/** The encoded value of `TurboTaskKey`, written out. */
export declare namespace TurboTaskKey {
  export type Encoded = string
}

/**
 * What an input of a turbo task reads: every file of the package (`$TURBO_DEFAULT$`), a glob from the repository's
 * root (`$TURBO_ROOT$/…`), or a glob from the package.
 *
 * @category schemas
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

/** The files an input of a turbo task names. */
export type TurboGlob = typeof TurboGlob.Type

/** The encoded value of `TurboGlob`, written out. */
export declare namespace TurboGlob {
  export type Default = Extract<TurboGlob, { readonly _tag: "Default" }>
  export namespace Default {
    export interface Encoded {
      readonly _tag: "Default"
    }
  }
  export type FromRoot = Extract<TurboGlob, { readonly _tag: "FromRoot" }>
  export namespace FromRoot {
    export interface Encoded {
      readonly _tag: "FromRoot"
      readonly glob: string
    }
  }
  export type Local = Extract<TurboGlob, { readonly _tag: "Local" }>
  export namespace Local {
    export interface Encoded {
      readonly _tag: "Local"
      readonly glob: string
    }
  }
  export type Encoded = Default.Encoded | FromRoot.Encoded | Local.Encoded
}

/**
 * An input of a turbo task: the files it reads, or (written after a `!`) the files it takes out of what the others
 * read.
 *
 * @category schemas
 */
export const TurboInput = S.TaggedUnion({
  Reads: { files: TurboGlob.pipe(S.annotateKey({ description: "The files the input reads" })) },
  TakesOut: { files: TurboGlob.pipe(S.annotateKey({ description: "The files the input takes out" })) }
}).pipe($I.annotate("TurboInput", { description: "An input of a turbo task" }))

/** An input of a turbo task. */
export type TurboInput = typeof TurboInput.Type

/** The encoded value of `TurboInput`, written out. */
export declare namespace TurboInput {
  export type Reads = Extract<TurboInput, { readonly _tag: "Reads" }>
  export namespace Reads {
    export interface Encoded {
      readonly _tag: "Reads"
      readonly files: TurboGlob.Encoded
    }
  }
  export type TakesOut = Extract<TurboInput, { readonly _tag: "TakesOut" }>
  export namespace TakesOut {
    export interface Encoded {
      readonly _tag: "TakesOut"
      readonly files: TurboGlob.Encoded
    }
  }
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
 * An input of a turbo task as `turbo.json` writes it, read into what it does. Every string is an input, so it always
 * decodes.
 *
 * @category schemas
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

/** The decoded value of `TurboInputText`. */
export type TurboInputText = typeof TurboInputText.Type

/** The encoded value of `TurboInputText`, written out. */
export declare namespace TurboInputText {
  export type Encoded = string
}

/**
 * The name of the root task a `turbo.json` key names (`//#name`), or nothing for a package's task.
 *
 * @category rules
 */
export const rootTaskOf = (key: string): O.Option<string> =>
  O.map(O.filter(TurboTaskKey.decodeOption(key), TurboTask.guards.Root), ({ name }) => name)

/**
 * The name of the task every package that has it runs (`name`, no `//#` and no `#`), or nothing for a root task or one
 * package's.
 *
 * @category rules
 */
export const everyTaskOf = (key: string): O.Option<string> =>
  O.map(O.filter(TurboTaskKey.decodeOption(key), TurboTask.guards.Every), ({ task }) => task)

/**
 * A task's name without where it runs: `//#words:check` and `@beep/repo-cli#words:check` are both `words:check`.
 *
 * @category rules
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
 * Package scripts for extracting and checking documentation in a TypeScript workspace: the model, and every
 * documentation law's findings of the package in one start of the CLI (`doc-findings`).
 */
export const docPackageScripts = {
  "doc-findings": "beep-cli laws doc-findings",
  "doc-inputs": "beep-cli docs model --package . --inputs-only --use-prepared-inputs",
  "docs:model": "beep-cli docs model --package . --force --use-prepared-inputs"
}

/** The package whose `turbo.json` declares the laws, which left the root (goals/root-scripts). */
export const lawPackage = "@beep/repo-cli"

/** A workspace documentation ledger check runs in the tooling package after all finding producers. */
export const isDocLedgerTask = (key: string): boolean => key === `${lawPackage}#doc-ledgers:check`

/** That package's folder, from the root. */
export const lawPackageDir = "packages/tooling/tool/cli"

/**
 * The laws a package's `turbo.json` declares: each task its keys name for every package (`name`) that the root's keys
 * do not, so a task that only extends the root's (`test`) is not one. Both are given as the keys are written.
 *
 * @example lawsOf({ root: ["check", "test"], own: ["test", "words:check"] }) // ["words:check"]
 *
 * @category rules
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
