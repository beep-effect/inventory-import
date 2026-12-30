/**
 * A model's tasks name what they read, or turbo replays an old pass: a file a model's blocks import from outside a
 * task's inputs can change and leave that task green on the model as it was (CLAUDE.md, "A model's task names what
 * it reads"). For every workspace whose `beep.layer` is `domain`, and
 * every other with a `mutants.json` in a mutants folder (a contract, the review), this holds each of these tasks its `turbo.json`
 * declares: `verify`, `mutants` and `mutants:sample`, which read the whole model, from every `*.model.ts` and `*.api.ts`
 * of `src`; and `prove`, which reads the blocks a proof runs, from every `*.aggregate.ts` and `*.decision.ts` of `src`. Each task's walk also starts from every code file of the
 * package (`.ts`, `.tsx`, `.mts`, `.cts`; its `node_modules` and dot folders left out) that the task's own inputs
 * read: its tests, its proofs' helpers, its mutants, its vitest config, so what they import is held too. The walks of
 * `mutants` and `mutants:sample` start as well from the package's `mutants.json` and every file it names (its
 * story files, and each mutant's proof and the file it changes), since the runner runs those whether or not an input
 * names them; a name that is no file of the package is refused. From each
 * start it walks the relative imports, file to file, anywhere they lead (the package's `src`, a folder beside it,
 * another package by a relative path), and refuses every file reached that no input glob of the task matches, naming
 * the task, the file and the glob to add: the file's ending under its top folder (every `*.view.ts` of `src`), the file
 * itself when its name has no ending, or the file under `$TURBO_ROOT$/` when it is outside the package. When a `!`
 * glob is what takes the file out, the refusal names that glob, to remove or narrow, since no glob added can help. A
 * relative import that names no file is refused too.
 *
 * **Details**
 *
 * What it reads as turbo does: the package's `turbo.json` with its comments; a glob relative to the package, one
 * under `$TURBO_ROOT$/` relative to the root, `$TURBO_DEFAULT$` as every file inside the package (none reached through
 * `../`), a `!` glob as one taken out; `**`, `*`, `?` and `{a,b}`. Turbo's `$TURBO_DEFAULT$` leaves out what git
 * ignores; this does not tell a git-ignored file inside the package apart, and takes it as read. A task with no
 * `inputs` reads what turbo reads then, `$TURBO_DEFAULT$`: its walks start from every code file of the package, and a
 * file one reaches outside the package is refused, naming the inputs to write. A workspace the package declares does
 * not bring its files: turbo folds another package's files into a task's hash only through a task it depends on
 * (`transit`), and this does not read `dependsOn`, so such a file is named under `$TURBO_ROOT$/` too. A relative
 * import is found as the bundler finds it: its `?query` or `#hash` cut off (`a.csv?raw` names `a.csv`), then as
 * written, a `.js`, `.jsx`, `.mjs` or `.cjs` written for its `.ts`, `.tsx`, `.mts` or `.cts`, with `.ts` or `.tsx`
 * added, or a folder's `index.ts`. What it does not follow: an import of
 * a package by its name (the kernel, the contract: their folders are listed whole, by hand), and an import whose path
 * is built at run time (a template with nothing put into it is followed). Type-only imports
 * are followed, the type form of `import(…)` included: what a block's types read is what its proofs read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cache from "effect/Cache"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { relativePathOf } from "../../Specifier.schema.ts"
import { literally } from "../../Sync.rules.ts"
import { CodeFile, RepoPath, TypeScriptFile, decodeJsonc } from "../../Text.schema.ts"
import { TurboGlob, TurboInput, TurboInputText } from "../../Turbo.schema.ts"
import { $I } from "../../internal/identity.ts"
import { plural } from "../../internal/reportFormatting.ts"
import { MutantsFile, mutantsFile } from "../Mutants/Mutants.schema.ts"
import { encodedTestFile } from "./Encoded.check.ts"
import { readImports } from "./internal/importsCode.ts"

/**
 * Whether a file is imported, or named by a mutants file
 *
 * **Details**
 *
 * How a walk came to a file: a file imports it, or the package's mutants file names it.
 *
 * @see {@link ReachedBy.Encoded} for the input alternatives `"Imports"` and `"Names"`
 * @category models
 */
export const ReachedBy = LiteralKit(["Imports", "Names"]).pipe(
  $I.annotate("ReachedBy", { description: "Whether a file is imported, or named by a mutants file" }),
  withStatics((schema) => ({
    /** The verb each way of reaching a file is printed as, in the sentence that names the file it was reached from. */
    reachedWords: schema.match({
      Imports: () => "imports",
      Names: () => "names"
    })
  }))
)
export type ReachedBy = typeof ReachedBy.Type

export declare namespace ReachedBy {
  /**
   * The encoded value of `ReachedBy`, written out.
   *
   * @see {@link ReachedBy} for the schema that distinguishes the cases `"Imports"` and `"Names"`
   * @category models
   */
  export type Encoded = "Imports" | "Names"
}

/** A file a walk reached, where from and how, and the turbo.json of the task that reads it. */
const reached = {
  file: S.String.pipe(S.annotateKey({ description: "The file reached, from the root" })),
  from: S.String.pipe(S.annotateKey({ description: "The file the walk that reaches it started from" })),
  by: ReachedBy.pipe(S.annotateKey({ description: "Whether that file imports it or names it" })),
  turbo: S.String.pipe(S.annotateKey({ description: "The turbo.json that declares the task" }))
}

/**
 * Every file a model imports in the inputs of each task that reads it, or each one missing
 *
 * **Details**
 *
 * What `laws model-inputs` finds: every file a model reaches in the inputs of each task that reads it, or each one that
 * is not (missing, taken out by a `!` glob, or outside the package of a task that names no inputs), each relative
 * import that names no file, and each path a mutants file names that is no file of its package.
 *
 * @see {@link ModelInputsFinding.Encoded} for the input alternatives including `Held.Encoded` and `Refused.Encoded`
 * @see {@link ReachedBy} for how an import or a mutants file points to the input
 * @category models
 */
export const ModelInputsFinding = S.TaggedUnion({
  Held: {
    walked: S.Int.pipe(
      S.annotateKey({
        description:
          "How many files the walks started from: models, Apis, aggregates, decisions and each task's own code"
      })
    ),
    files: S.Int.pipe(
      S.annotateKey({ description: "How many files they reach, each an input of every task that reads it" })
    )
  },
  Refused: {},
  Unmatched: {
    task: S.String.pipe(S.annotateKey({ description: "The task whose inputs do not read the file" })),
    ...reached,
    glob: S.String.pipe(S.annotateKey({ description: "The input to add, by the file's ending" }))
  },
  Outside: {
    task: S.String.pipe(S.annotateKey({ description: "The task that names no inputs, so reads its package's files" })),
    file: S.String.pipe(S.annotateKey({ description: "The file reached outside the package, from the root" })),
    from: S.String.pipe(S.annotateKey({ description: "The file the walk that reaches it started from" })),
    by: ReachedBy.pipe(S.annotateKey({ description: "Whether that file imports it or names it" })),
    turbo: S.String.pipe(S.annotateKey({ description: "The turbo.json that declares the task" })),
    dir: S.String.pipe(S.annotateKey({ description: "The package's folder, from the root" })),
    glob: S.String.pipe(S.annotateKey({ description: "The input to write beside $TURBO_DEFAULT$" }))
  },
  TakenOut: {
    task: S.String.pipe(S.annotateKey({ description: "The task whose inputs take the file out" })),
    ...reached,
    glob: S.String.pipe(S.annotateKey({ description: "The ! glob that takes it out, as written" }))
  },
  Unresolved: {
    file: S.String.pipe(S.annotateKey({ description: "The file that imports, from the root" })),
    specifier: S.String.pipe(S.annotateKey({ description: "The relative path it imports, as written" }))
  },
  NotAFile: {
    file: S.String.pipe(S.annotateKey({ description: "The mutants file, from the root" })),
    named: S.String.pipe(S.annotateKey({ description: "The path it names, from the package, as written" })),
    dir: S.String.pipe(S.annotateKey({ description: "The package's folder, from the root" }))
  }
}).pipe(
  $I.annotate("ModelInputsFinding", {
    description: "Every file a model imports in the inputs of each task that reads it, or each one missing"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    modelInputsSentence: schema.match({
      Held: ({ walked, files }) =>
        out(
          `model-inputs:check OK  ${plural(walked, "start reaches", "starts reach")} ${plural(files, "file", "files")} (the models, Apis, aggregates and decisions, and the code each task reads), each an input of every task of its package that reads it`
        ),
      Refused: () =>
        err(
          "model-inputs:check FAIL  a model reaches a file a task of its package does not read, so a change to it would replay an old pass:"
        ),
      Unmatched: ({ task, file, from, by, turbo, glob }) =>
        err(
          `  ${file}${file === from ? "" : `, which ${from} ${ReachedBy.reachedWords(by)},`} is in no input of ${task} in ${turbo}: add "${glob}" to its inputs`
        ),
      Outside: ({ task, file, from, by, turbo, dir, glob }) =>
        err(
          `  ${file}${file === from ? "" : `, which ${from} ${ReachedBy.reachedWords(by)},`} is outside ${dir}, and ${task} in ${turbo} names no inputs, so it reads only the package's own files: write its inputs as "${turboDefault}" and "${glob}"`
        ),
      TakenOut: ({ task, file, from, by, turbo, glob }) =>
        err(
          `  ${file}${file === from ? "" : `, which ${from} ${ReachedBy.reachedWords(by)},`} is taken out of the inputs of ${task} in ${turbo} by "${glob}": remove that glob, or narrow it so it leaves this file in`
        ),
      Unresolved: ({ file, specifier }) =>
        err(`  ${file} imports "${specifier}", which names no file: write the path of the file it means`),
      NotAFile: ({ file, named, dir }) =>
        err(`  ${file} names ${named}, which is no file of ${dir}: write the path of the test it means`)
    })
  }))
)

export type ModelInputsFinding = typeof ModelInputsFinding.Type

export declare namespace ModelInputsFinding {
  /**
   * Narrows `ModelInputsFinding` to records whose `_tag` is `"Held"`.
   *
   * @category models
   */
  export type Held = Extract<ModelInputsFinding, { readonly _tag: "Held" }>
  /**
   * The wire representation of the `Held` case of `ModelInputsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `ModelInputsFinding` in its serialized form, with `walked`, `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly walked: number
      readonly files: number
    }
  }
  /**
   * Narrows `ModelInputsFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<ModelInputsFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `ModelInputsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `ModelInputsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `ModelInputsFinding` to records whose `_tag` is `"Unmatched"`.
   *
   * @category models
   */
  export type Unmatched = Extract<ModelInputsFinding, { readonly _tag: "Unmatched" }>
  /**
   * The wire representation of the `Unmatched` case of `ModelInputsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unmatched {
    /**
     * The `Unmatched` case of `ModelInputsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unmatched"
      readonly task: string
      readonly file: string
      readonly from: string
      readonly by: ReachedBy.Encoded
      readonly turbo: string
      readonly glob: string
    }
  }
  /**
   * Narrows `ModelInputsFinding` to records whose `_tag` is `"Outside"`.
   *
   * @category models
   */
  export type Outside = Extract<ModelInputsFinding, { readonly _tag: "Outside" }>
  /**
   * The wire representation of the `Outside` case of `ModelInputsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Outside {
    /**
     * The `Outside` case of `ModelInputsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Outside"
      readonly task: string
      readonly file: string
      readonly from: string
      readonly by: ReachedBy.Encoded
      readonly turbo: string
      readonly dir: string
      readonly glob: string
    }
  }
  /**
   * Narrows `ModelInputsFinding` to records whose `_tag` is `"TakenOut"`.
   *
   * @category models
   */
  export type TakenOut = Extract<ModelInputsFinding, { readonly _tag: "TakenOut" }>
  /**
   * The wire representation of the `TakenOut` case of `ModelInputsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TakenOut {
    /**
     * The `TakenOut` case of `ModelInputsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TakenOut"
      readonly task: string
      readonly file: string
      readonly from: string
      readonly by: ReachedBy.Encoded
      readonly turbo: string
      readonly glob: string
    }
  }
  /**
   * Narrows `ModelInputsFinding` to records whose `_tag` is `"Unresolved"`.
   *
   * @category models
   */
  export type Unresolved = Extract<ModelInputsFinding, { readonly _tag: "Unresolved" }>
  /**
   * The wire representation of the `Unresolved` case of `ModelInputsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unresolved {
    /**
     * The `Unresolved` case of `ModelInputsFinding` in its serialized form, with `file`, `specifier`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unresolved"
      readonly file: string
      readonly specifier: string
    }
  }
  /**
   * Narrows `ModelInputsFinding` to records whose `_tag` is `"NotAFile"`.
   *
   * @category models
   */
  export type NotAFile = Extract<ModelInputsFinding, { readonly _tag: "NotAFile" }>
  /**
   * The wire representation of the `NotAFile` case of `ModelInputsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotAFile {
    /**
     * The `NotAFile` case of `ModelInputsFinding` in its serialized form, with `file`, `named`, `dir`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotAFile"
      readonly file: string
      readonly named: string
      readonly dir: string
    }
  }
  /**
   * The encoded form accepted by the `ModelInputsFinding` schema.
   *
   * @see {@link ModelInputsFinding} for the schema that distinguishes the cases including `Held.Encoded` and `Refused.Encoded`
   * @category models
   */
  export type Encoded =
    | Held.Encoded
    | Refused.Encoded
    | Unmatched.Encoded
    | Outside.Encoded
    | TakenOut.Encoded
    | Unresolved.Encoded
    | NotAFile.Encoded
}

/** Every file inside the package, as turbo reads it: what a task with no `inputs` reads. */
const turboDefault = "$TURBO_DEFAULT$"

/** One task's inputs: the globs, or none written, which reads every file. */
class TaskInputs extends S.Opaque<TaskInputs, { readonly brand: unique symbol }>()(
  S.Struct({
    inputs: S.String.pipe(
      S.Array,
      S.OptionFromOptionalKey,
      S.annotateKey({ description: "The globs whose files the task's hash is taken from" })
    )
  }).pipe($I.annotate("TaskInputs", { description: "One task of a held package's turbo.json" }))
) {}

/** The part of a held package's `turbo.json` this reads: the inputs of the four tasks that read the model. */
class ModelTurbo extends S.Opaque<ModelTurbo, { readonly brand: unique symbol }>()(
  S.Struct({
    tasks: S.Struct({
      verify: S.OptionFromOptionalKey(TaskInputs).pipe(S.annotateKey({ description: "The search of the whole model" })),
      prove: S.OptionFromOptionalKey(TaskInputs).pipe(
        S.annotateKey({ description: "The proofs of the model's rules" })
      ),
      mutants: S.OptionFromOptionalKey(TaskInputs).pipe(S.annotateKey({ description: "Every mutant of the model" })),
      "mutants:sample": S.OptionFromOptionalKey(TaskInputs).pipe(
        S.annotateKey({ description: "A sample of the model's mutants" })
      )
    }).pipe(S.annotateKey({ description: "The package's tasks" }))
  }).pipe($I.annotate("ModelTurbo", { description: "The tasks of a held package's turbo.json that read the model" }))
) {}

/** Every glob `{a,b}` stands for, braces inside braces included. */
const expanded = (glob: string): ReadonlyArray<string> =>
  O.fromNullishOr(/\{([^{}]*)\}/.exec(glob)).pipe(
    O.flatMap((found) =>
      O.map(A.get(found, 1), (inner) => ({
        before: Str.slice(0, found.index)(glob),
        inner,
        after: Str.slice(found.index + found[0].length)(glob)
      }))
    ),
    O.match({
      onNone: () => A.of(glob),
      onSome: ({ before, inner, after }) =>
        A.flatMap(Str.split(",")(inner), (choice) => expanded(`${before}${choice}${after}`))
    })
  )

/**
 * Whether a path fits a glob as turbo reads one: `**` any folders (none included), `*` and `?` within a name, `{a,b}`
 * either.
 *
 * **Example** (Matching a view file at the root of a source tree)
 *
 * ```ts
 * import { globFits } from "./ModelInputs.check.ts"
 *
 * globFits("src/**\/*.view.ts")("src/Catalog.view.ts") // => true
 * ```
 *
 * @category predicates
 */
export const globFits = (glob: string): ((path: string) => boolean) => {
  const expressions = A.map(expanded(glob), (one) => {
    const body = A.join(
      A.map(A.fromIterable(Str.matchAll(/\*\*\/|\*\*|\*|\?|[^*?]+/g)(one)), (match) => {
        const token = match[0]
        return token === "**/"
          ? "(?:.*/)?"
          : token === "**"
            ? ".*"
            : token === "*"
              ? "[^/]*"
              : token === "?"
                ? "[^/]"
                : literally(token)
      }),
      ""
    )
    return new RegExp(`^${body}$`)
  })
  return (path) => A.some(expressions, (expression) => expression.test(path))
}

/** What a task's inputs make of one file: a glob reads it, a `!` glob (as written) takes it out, or no glob reads it. */
const Reading = S.TaggedUnion({ Read: {}, TakenOut: { glob: S.String }, Missing: {} })
type Reading = typeof Reading.Type

/**
 * What the inputs make of a file, given it from the package and from the root. `$TURBO_DEFAULT$` is every file inside
 * the package, as turbo reads only the package's own files for it: never one reached through `../`.
 */
const readingOf: {
  (fromPackage: string, fromRoot: string): (inputs: ReadonlyArray<string>) => Reading
  (inputs: ReadonlyArray<string>, fromPackage: string, fromRoot: string): Reading
} = dual(3, (inputs: ReadonlyArray<string>, fromPackage: string, fromRoot: string): Reading => {
  const fits = TurboGlob.match({
    Default: () => !Str.startsWith("../")(fromPackage),
    FromRoot: ({ glob }) => globFits(glob)(fromRoot),
    Local: ({ glob }) => globFits(glob)(fromPackage)
  })
  const read = A.filterMap(
    inputs,
    Filter.fromPredicateOption((written) =>
      O.map(TurboInputText.decodeOption(written), (input) => ({ written, input }))
    )
  )
  return O.match(
    A.findFirst(read, ({ input }) => TurboInput.guards.TakesOut(input) && fits(input.files)),
    {
      onSome: ({ written }): Reading => Reading.cases.TakenOut.make({ glob: written }),
      onNone: (): Reading =>
        A.some(read, ({ input }) => TurboInput.guards.Reads(input) && fits(input.files))
          ? Reading.cases.Read.make({})
          : Reading.cases.Missing.make({})
    }
  )
})

/** The input that reads a file and every file of its kind: its ending under its top folder, or the file itself. */
const globFor: {
  (fromRoot: string): (fromPackage: string) => string
  (fromPackage: string, fromRoot: string): string
} = dual(2, (fromPackage: string, fromRoot: string): string => {
  if (Str.startsWith("../")(fromPackage)) return `$TURBO_ROOT$/${fromRoot}`
  const segments = Str.split("/")(fromPackage)
  const kind = O.flatMap(RepoPath.decodeOption(fromPackage), (parts) =>
    O.all({ ending: parts.ending, extension: parts.extension })
  )
  return kind.pipe(
    O.filter(() => segments.length > 1),
    O.match({
      onNone: () => fromPackage,
      onSome: ({ ending, extension }) => `${A.headNonEmpty(segments)}/**/*.${ending}.${extension}`
    })
  )
})

/** The two kinds of walk: from the whole model, or from the blocks a proof runs. */
type Side = "Model" | "Proof"

/** Where each task's walk starts: the whole model for Verify and the mutants, the blocks a proof runs for `prove`. */
const startsOf: R.ReadonlyRecord<Side, (file: string) => boolean> = {
  Model: (file: string): boolean => O.isSome(Str.match(/\.(model|api)\.tsx?$/)(file)),
  Proof: (file: string): boolean => O.isSome(Str.match(/\.(aggregate|decision)\.tsx?$/)(file))
}

/** A TypeScript file of the package a task's inputs may name, so a walk starts from it: a test, a helper, a mutant. */

/**
 * The paths a relative import may mean, in the order the bundler tries them.
 *
 * **Example** (Reading the files an import with no ending may name)
 *
 * ```ts
 * import { candidatesOf } from "./ModelInputs.check.ts"
 *
 * candidatesOf("src/a") // => ["src/a", "src/a.ts", "src/a.tsx", "src/a/index.ts", "src/a/index.tsx"]
 * ```
 *
 * @category getters
 */
export const candidatesOf = (base: string): ReadonlyArray<string> =>
  A.appendAll(
    A.map(
      A.filter(
        [
          [".js", ".ts"],
          [".js", ".tsx"],
          [".jsx", ".tsx"],
          [".mjs", ".mts"],
          [".cjs", ".cts"]
        ] as const,
        ([written]) => Str.endsWith(written)(base)
      ),
      ([written, meant]) => `${Str.slice(0, base.length - written.length)(base)}${meant}`
    ),
    [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]
  )

/** A relative import that names no file: the file that writes it, from the root, and the path as written. */
interface Unresolved {
  readonly file: string
  readonly specifier: string
}

/** What one file imports: the files its relative imports name, and those that name no file. */
interface Imported {
  readonly found: ReadonlyArray<string>
  readonly unresolved: ReadonlyArray<Unresolved>
}

/** The current read wave and the files already discovered by the walk. */
interface ImportFrontier {
  readonly frontier: ReadonlyArray<string>
  readonly seen: HashSet.HashSet<string>
}

/** One file the walk reached, the file it started from, and whether that file imports it or names it. */
interface Reached {
  readonly file: string
  readonly from: string
  readonly by: ReachedBy
}

/** One start's walk: the file it starts from, every file it reaches (itself first), and the imports naming no file. */
interface Walk extends Imported {
  readonly start: string
  readonly files: ReadonlyArray<Reached>
}

/**
 * Walks the relative imports of every model, Api, aggregate and decision of every package it holds, and of every code
 * file of the package a task's inputs read, and holds each file reached to the inputs of each task that reads it.
 *
 * @category programs
 */
export const modelInputs = Effect.fn("ModelInputs.modelInputs")(function* (): Effect.fn.Return<
  ReadonlyArray<ModelInputsFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const all = yield* repo.workspaces
  // A domain package, or any package with mutants: a contract's or the review's mutants are run by the same runner,
  // and their tasks name what they read the same way.
  const models = yield* Effect.filter(
    all,
    (workspace) =>
      O.exists(workspace.manifest.beep, (block) => O.contains(block.layer, "domain"))
        ? Effect.succeed(true)
        : repo.exists(repo.join(workspace.dir, mutantsFile)),
    { concurrency: 1 }
  )

  // Whether a path is a file: it is there, and its folder lists it as no folder.
  const isFile = Effect.fnUntraced(function* (path: string): Effect.fn.Return<boolean, RepoError> {
    if (!(yield* repo.exists(path))) return false
    const siblings = yield* repo.entries(repo.dirname(path))
    return A.some(siblings, (entry) => entry.path === path && !entry.directory)
  })
  // The file a relative import's path names, or none.
  const target: {
    (path: string): (self: string) => Effect.Effect<O.Option<string>, RepoError>
    (self: string, path: string): Effect.Effect<O.Option<string>, RepoError>
  } = dual(
    2,
    Effect.fnUntraced(function* (from: string, path: string): Effect.fn.Return<O.Option<string>, RepoError> {
      const base = repo.resolve(repo.dirname(from), path)
      for (const candidate of candidatesOf(base)) {
        if (yield* isFile(candidate)) return O.some(candidate)
      }
      return O.none<string>()
    })
  )
  // The files one file imports, and the relative imports that name no file.
  const importsOf = Effect.fnUntraced(function* (file: string): Effect.fn.Return<Imported, RepoError> {
    const nothing: Imported = { found: [], unresolved: [] }
    if (!CodeFile.is(file)) return nothing
    const source = yield* repo.text(file)
    // Each relative import, as written and by the path it names, its `?query` and `#fragment` cut off.
    const relatives = A.filterMap(
      A.dedupe(readImports({ file, source })),
      Filter.fromPredicateOption((specifier) => O.map(relativePathOf(specifier), (path) => ({ specifier, path })))
    )
    const resolved = yield* Effect.forEach(
      relatives,
      ({ path, specifier }) => Effect.map(target(file, path), (found) => ({ specifier, found })),
      { concurrency: 1 }
    )
    const imported: Imported = {
      found: A.filterMap(
        resolved,
        Filter.fromPredicateOption((one) => one.found)
      ),
      unresolved: A.flatMap(resolved, (one) =>
        O.isSome(one.found) ? [] : [{ file: repo.relative(file, repo.root), specifier: one.specifier }]
      )
    }
    return imported
  })
  // Most files are reached from many starts, and none changes while the law runs: each is read once a run. The next run
  // reads them again.
  const kept = yield* Cache.make({ lookup: importsOf, capacity: Number.POSITIVE_INFINITY })
  // Every file one start reaches, itself first, with the imports on the way that name no file.
  const reached = Effect.fnUntraced(function* (start: string): Effect.fn.Return<Omit<Walk, "start">, RepoError> {
    const initial: ImportFrontier = {
      frontier: [start],
      seen: HashSet.make(start)
    }
    const waves = yield* Stream.runCollect(
      Stream.unfold(
        initial,
        Effect.fnUntraced(function* ({
          frontier,
          seen
        }: ImportFrontier): Effect.fn.Return<readonly [Imported, ImportFrontier] | undefined, RepoError> {
          if (A.isReadonlyArrayEmpty(frontier)) return undefined
          const next = yield* Effect.forEach(frontier, (file) => Cache.get(kept, file), { concurrency: 1 })
          const unresolved = A.flatMap(next, (one) => one.unresolved)
          const found = A.dedupe(
            A.filter(
              A.flatMap(next, (one) => one.found),
              (file) => !HashSet.has(seen, file)
            )
          )
          return [
            { found, unresolved },
            { frontier: found, seen: HashSet.union(seen, HashSet.fromIterable(found)) }
          ] as const
        })
      )
    )
    const found = A.prepend(
      A.flatMap(waves, (wave) => wave.found),
      start
    )
    const walk: Omit<Walk, "start"> = {
      found,
      unresolved: A.flatMap(waves, (wave) => wave.unresolved),
      files: A.map(found, (file): Reached => ({ file, from: start, by: ReachedBy.Enum.Imports }))
    }
    return walk
  })

  // Every TypeScript file under a folder, its `node_modules` and dot folders (`.turbo`) left out.
  const codeUnder: (dir: string) => Effect.Effect<ReadonlyArray<string>, RepoError> = Effect.fnUntraced(function* (
    dir: string
  ): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
    const found = yield* repo.entries(dir)
    const nested = yield* Effect.forEach(
      found,
      (entry) =>
        entry.directory
          ? entry.name === "node_modules" || Str.startsWith(".")(entry.name)
            ? Effect.succeed(A.empty<string>())
            : codeUnder(entry.path)
          : // The drift test of the written-out Encoded types is generated and git-ignored, its imports type-only:
            // one left by another branch, or before `generated:write` has run since, is not read.
            Effect.succeed(
              TypeScriptFile.is(entry.path) && !Str.endsWith(`/${encodedTestFile}`)(entry.path)
                ? A.of(entry.path)
                : A.empty<string>()
            ),
      { concurrency: 1 }
    )
    return A.flatten(nested)
  })

  const perPackage = yield* Effect.forEach(
    models,
    Effect.fnUntraced(function* (workspace): Effect.fn.Return<
      {
        readonly walked: ReadonlyArray<string>
        readonly files: ReadonlyArray<string>
        readonly findings: ReadonlyArray<ModelInputsFinding>
      },
      RepoError
    > {
      const turboFile = repo.join(workspace.dir, "turbo.json")
      const none = { walked: A.empty<string>(), files: A.empty<string>(), findings: A.empty<ModelInputsFinding>() }
      if (!(yield* repo.exists(turboFile))) return none
      const text = yield* repo.text(turboFile)
      const turbo = yield* decodeJsonc(ModelTurbo)(turboFile, text)
      const tasks = [
        { task: "verify", side: "Model", runsMutants: false, declared: turbo.tasks.verify },
        { task: "mutants", side: "Model", runsMutants: true, declared: turbo.tasks.mutants },
        { task: "mutants:sample", side: "Model", runsMutants: true, declared: turbo.tasks["mutants:sample"] },
        { task: "prove", side: "Proof", runsMutants: false, declared: turbo.tasks.prove }
      ] as const
      const held = A.filter(tasks, (one) => O.isSome(one.declared))
      if (!A.isReadonlyArrayNonEmpty(held)) return none
      // What the mutants' runner runs whatever the inputs say: the mutants file, its story files, and each mutant's
      // proof and the file it changes. The mutants' tasks walk from each, and from the mutants file itself.
      const mutantsPath = repo.join(workspace.dir, mutantsFile)
      const runsMutants = A.some(held, (one) => one.runsMutants) && (yield* repo.exists(mutantsPath))
      const mutantsOf = runsMutants ? yield* Effect.asSome(repo.json(MutantsFile)(mutantsPath)) : O.none<MutantsFile>()
      const names = O.match(mutantsOf, {
        onNone: () => A.empty<string>(),
        onSome: (file) =>
          A.dedupe([...file.stories, ...A.flatMap(file.mutants, (m) => [...O.toArray(m.proof), m.file])])
      })
      const checked = yield* Effect.forEach(
        names,
        (name) => Effect.map(isFile(repo.join(workspace.dir, name)), (there) => ({ name, there })),
        { concurrency: 1 }
      )
      const notFiles = A.map(
        A.filter(checked, (one) => !one.there),
        (one) =>
          ModelInputsFinding.cases.NotAFile.make({
            file: repo.relative(mutantsPath, repo.root),
            named: one.name,
            dir: repo.relative(workspace.dir, repo.root)
          })
      )
      const named = A.map(
        A.filter(checked, (one) => one.there),
        (one) => repo.join(workspace.dir, one.name)
      )
      const mutantsStarts = O.isSome(mutantsOf) ? A.prepend(named, mutantsPath) : A.empty<string>()
      // In the order of their paths, so the refusals come out the same on every machine.
      const listed = yield* repo.files(repo.join(workspace.dir, "src"))
      const everything = A.sort(listed, Order.String)
      const ownFiles = yield* codeUnder(workspace.dir)
      const code = A.sort(ownFiles, Order.String)
      const readingFor: {
        (file: string): (globs: ReadonlyArray<string>) => Reading
        (globs: ReadonlyArray<string>, file: string): Reading
      } = dual(2, (globs: ReadonlyArray<string>, file: string): Reading =>
        readingOf(globs, repo.relative(file, workspace.dir), repo.relative(file, repo.root))
      )
      // Each task's starts: the blocks of its side first, then every code file of the package its inputs read. A task
      // with no inputs reads what turbo reads then: every file of its package.
      const planned = A.map(held, ({ task, side, runsMutants: mutantsTask, declared }) => {
        const globs = O.flatMap(declared, (one) => one.inputs)
        const inputs = O.getOrElse(globs, () => A.of(turboDefault))
        const own = A.filter(code, (file) => Reading.guards.Read(readingFor(inputs, file)))
        const extra = mutantsTask ? mutantsStarts : A.empty<string>()
        return {
          task,
          inputs,
          written: O.isSome(globs),
          mutantsTask,
          starts: A.dedupe([...A.filter(everything, startsOf[side]), ...own, ...extra])
        }
      })
      const walks: ReadonlyArray<Walk> = yield* Effect.forEach(
        A.dedupe(A.flatMap(planned, (one) => one.starts)),
        (start) => Effect.map(reached(start), (walk): Walk => ({ start, ...walk })),
        { concurrency: 1 }
      )
      const written: ReadonlyArray<Unresolved> = A.flatMap(walks, (walk) => walk.unresolved)
      const unresolved = A.map(
        A.dedupeWith(written, (a, b) => a.file === b.file && a.specifier === b.specifier),
        (one) => ModelInputsFinding.cases.Unresolved.make(one)
      )
      // Every file a task's starts reach, each once, with the first start that reaches it. For the mutants' tasks, a
      // file the mutants file names is reached from it.
      const reachedFrom: {
        (mutantsTask: boolean): (starts: ReadonlyArray<string>) => ReadonlyArray<Reached>
        (starts: ReadonlyArray<string>, mutantsTask: boolean): ReadonlyArray<Reached>
      } = dual(2, (starts: ReadonlyArray<string>, mutantsTask: boolean): ReadonlyArray<Reached> => {
        const files: ReadonlyArray<Reached> = A.flatMap(starts, (start) =>
          A.flatMap(
            A.filter(walks, (walk: Walk) => walk.start === start),
            (walk: Walk): ReadonlyArray<Reached> =>
              A.map(walk.files, (one) =>
                mutantsTask && one.file === start && A.contains(named, start)
                  ? { file: start, from: mutantsPath, by: ReachedBy.Enum.Names }
                  : one
              )
          )
        )
        return A.dedupeWith(files, (a, b) => a.file === b.file)
      })
      const unmatched = A.flatMap(planned, ({ task, inputs, written, starts, mutantsTask }) =>
        A.flatMap(reachedFrom(starts, mutantsTask), ({ file, from, by }) => {
          const reading = readingFor(inputs, file)
          const fromPackage = repo.relative(file, workspace.dir)
          const fromRoot = repo.relative(file, repo.root)
          const where = {
            task,
            file: fromRoot,
            from: repo.relative(from, repo.root),
            by,
            turbo: repo.relative(turboFile, repo.root)
          }
          const toAdd = globFor(fromPackage, fromRoot)
          return Reading.match(reading, {
            TakenOut: ({ glob }) =>
              A.of<ModelInputsFinding>(ModelInputsFinding.cases.TakenOut.make({ ...where, glob })),
            Read: () => A.empty<ModelInputsFinding>(),
            Missing: () =>
              A.of<ModelInputsFinding>(
                written
                  ? ModelInputsFinding.cases.Unmatched.make({ ...where, glob: toAdd })
                  : ModelInputsFinding.cases.Outside.make({
                      ...where,
                      dir: repo.relative(workspace.dir, repo.root),
                      glob: toAdd
                    })
              )
          })
        })
      )
      return {
        walked: A.map(walks, (walk) => walk.start),
        files: A.dedupe(A.flatMap(walks, (walk) => A.map(walk.files, (one) => one.file))),
        findings: [...notFiles, ...unresolved, ...unmatched]
      }
    }),
    { concurrency: 1 }
  )
  const problems = A.flatMap(perPackage, (one) => one.findings)
  return A.isArrayNonEmpty(problems)
    ? A.prepend<ModelInputsFinding, ModelInputsFinding>(problems, ModelInputsFinding.cases.Refused.make({}))
    : A.of<ModelInputsFinding>(
        ModelInputsFinding.cases.Held.make({
          walked: A.reduce(perPackage, 0, (sum, one) => sum + one.walked.length),
          files: A.reduce(perPackage, 0, (sum, one) => sum + one.files.length)
        })
      )
})
