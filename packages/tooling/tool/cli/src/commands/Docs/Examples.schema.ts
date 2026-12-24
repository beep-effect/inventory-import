/**
 * The examples of the doc blocks, as the example runner reads and writes them: one `ts` fence of a doc block, how it
 * runs, what one run of `docs examples` is asked, and what it finds.
 *
 * **Details**
 *
 * A fence opened ```` ```ts ```` is type-checked and run as a test, each `// =>` line an assertion on the value of the
 * expression it trails. One opened ```` ```ts check ```` needs a service a test cannot give it, so it is type-checked
 * and not run. One opened ```` ```ts broken ```` fails today: it is neither type-checked nor run, and it waits in a
 * ledger that only falls. A fence of another language is no example the runner reads.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { unlistedCase, unreadPackageCase } from "../Laws/internal/listed.ts"

/**
 * How a fence runs: Run (type-checked and run), Check (type-checked only) or Broken (neither)
 *
 * **Details**
 *
 * How a fence runs: `Run` is type-checked and run, `Check` (```` ```ts check ````) type-checked only, `Broken`
 * (```` ```ts broken ````) neither, since it fails today.
 *
 * @see {@link FenceMode.Encoded} for the input alternatives including `"Run"` and `"Check"`
 * @category models
 */
export const FenceMode = LiteralKit(["Run", "Check", "Broken"]).pipe(
  $I.annotate("FenceMode", {
    description: "How a fence runs: Run (type-checked and run), Check (type-checked only) or Broken (neither)"
  })
)

export type FenceMode = typeof FenceMode.Type

export declare namespace FenceMode {
  /**
   * `FenceMode` encodes as `"Run"`, `"Check"`, or `"Broken"`.
   *
   * @see {@link FenceMode} for the schema that distinguishes the cases including `"Run"` and `"Check"`
   * @category models
   */
  export type Encoded = "Run" | "Check" | "Broken"
}

/**
 * One ts fence of a doc block: its line, its title, how it runs and its code
 *
 * **Details**
 *
 * One `ts` fence of a doc block: where it is, the example's title when it has one, how it runs, and its code.
 *
 * @see {@link DocFence.Encoded} for fields such as `line` and `title`
 * @see {@link FenceMode} for how an example is checked
 * @category models
 */
export class DocFence extends S.Opaque<DocFence, { readonly brand: unique symbol }>()(
  S.Struct({
    line: S.Int.pipe(S.annotateKey({ description: "The line of the fence's first line of code, from 1" })),
    title: S.Option(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The title of the **Example** heading above the fence, when there is one" })
    ),
    mode: FenceMode.pipe(S.annotateKey({ description: "How the fence runs" })),
    code: S.String.pipe(S.annotateKey({ description: "The code of the fence, without the fence lines" }))
  }).pipe(
    $I.annotate("DocFence", {
      description: "One ts fence of a doc block: its line, its title, how it runs and its code"
    })
  )
) {}

export declare namespace DocFence {
  /**
   * The encoded form accepted by the `DocFence` schema.
   *
   * @see {@link DocFence} for the schema that checks fields such as `line` and `title`
   * @category models
   */
  export interface Encoded {
    readonly line: number
    readonly title: O.Option<string>
    readonly mode: FenceMode.Encoded
    readonly code: string
  }
}

/**
 * A fence's code as a module, with the place of each // => line its test requires to have run
 *
 * **Details**
 *
 * A fence's code made a module of its own: its text, and the place of each `// =>` line it holds, as
 * `<file>:<line>` from the root, which the fence's test requires to have run.
 *
 * @see {@link FenceModule.Encoded} for the `text` and `assertions` fields
 * @category models
 */
export class FenceModule extends S.Opaque<FenceModule, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "The module, as it is written under the package's tests" })),
    assertions: S.Array(S.String).pipe(
      S.annotateKey({
        description: "The place of each // => line, file and line from the root, in the order written"
      })
    )
  }).pipe(
    $I.annotate("FenceModule", {
      description: "A fence's code as a module, with the place of each // => line its test requires to have run"
    })
  )
) {}

export declare namespace FenceModule {
  /**
   * The encoded form accepted by the `FenceModule` schema, with `text`, `assertions`.
   *
   * @see {@link FenceModule} for the schema that checks the `text` and `assertions` fields
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly assertions: ReadonlyArray<string>
  }
}

/**
 * What one run of docs examples is asked
 *
 * **Details**
 *
 * What one run of `docs examples` is asked: whether to write, and the one package to look at, or every package.
 *
 * @see {@link ExamplesRun.Encoded} for the `write` and `only` fields
 * @category models
 */
export class ExamplesRun extends S.Opaque<ExamplesRun, { readonly brand: unique symbol }>()(
  S.Struct({
    write: S.Boolean.pipe(
      S.annotateKey({ description: "Write each generated file that is missing or stale, and remove one not needed" })
    ),
    only: S.Option(S.String).pipe(
      S.annotateKey({
        description: "The one package's folder, from where the command is run; none reads every package"
      })
    )
  }).pipe($I.annotate("ExamplesRun", { description: "What one run of docs examples is asked" }))
) {}

export declare namespace ExamplesRun {
  /**
   * The encoded form accepted by the `ExamplesRun` schema, with `write`, `only`.
   *
   * @see {@link ExamplesRun} for the schema that checks the `write` and `only` fields
   * @category models
   */
  export interface Encoded {
    readonly write: boolean
    readonly only: O.Option<string>
  }
}

/**
 * Whether each package's generated examples are current
 *
 * **Details**
 *
 * What `docs examples` finds: every package's generated examples are current, one was written, one is missing,
 * stale or not needed, a fence cannot be made a test as written, a package holds fences its own type-check or tests
 * would not reach, a package could not be read, git could not list the files, or the folder asked for holds no package.
 *
 * @see {@link ExamplesFinding.Encoded} for the cases tagged `Clean` and `Wrote` among others
 * @category models
 */
export const ExamplesFinding = S.TaggedUnion({
  Clean: {
    packages: S.Int.pipe(S.annotateKey({ description: "How many packages hold examples" })),
    run: S.Int.pipe(S.annotateKey({ description: "How many fences are type-checked and run" })),
    checked: S.Int.pipe(S.annotateKey({ description: "How many are type-checked only (ts check)" })),
    broken: S.Int.pipe(S.annotateKey({ description: "How many fail today and wait in their ledger (ts broken)" }))
  },
  Wrote: {
    file: S.String.pipe(S.annotateKey({ description: "A generated file written or removed, from the root" }))
  },
  Stale: {
    file: S.String.pipe(S.annotateKey({ description: "A generated file that is missing, stale or not needed" }))
  },
  Unreadable: {
    place: S.String.pipe(S.annotateKey({ description: "The fence's file and line, from the root" })),
    why: S.String.pipe(S.annotateKey({ description: "Why the fence cannot be made a test as written" }))
  },
  Untested: {
    folder: S.String.pipe(S.annotateKey({ description: "The package's folder, from the root" })),
    why: S.String.pipe(
      S.annotateKey({ description: "What the package lacks: a tsconfig that includes test, or a test script" })
    )
  },
  Unread: unreadPackageCase(),
  Unlisted: unlistedCase(),
  NoPackage: {
    folder: S.String.pipe(S.annotateKey({ description: "The folder asked for, from the root, that holds no package" }))
  }
}).pipe($I.annotate("ExamplesFinding", { description: "Whether each package's generated examples are current" }))

export type ExamplesFinding = typeof ExamplesFinding.Type

export declare namespace ExamplesFinding {
  /**
   * The encoded form accepted by the `ExamplesFinding` schema.
   *
   * @see {@link ExamplesFinding} for the schema that checks the cases tagged `Clean` and `Wrote` among others
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Clean"
        readonly packages: number
        readonly run: number
        readonly checked: number
        readonly broken: number
      }
    | { readonly _tag: "Wrote"; readonly file: string }
    | { readonly _tag: "Stale"; readonly file: string }
    | { readonly _tag: "Unreadable"; readonly place: string; readonly why: string }
    | { readonly _tag: "Untested"; readonly folder: string; readonly why: string }
    | { readonly _tag: "Unread"; readonly path: string; readonly why: string }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | { readonly _tag: "NoPackage"; readonly folder: string }
}
