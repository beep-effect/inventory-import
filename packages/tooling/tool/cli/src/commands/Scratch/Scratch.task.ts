/**
 * The scratchpad: a folder beside the workspaces, not one of them (the root's `scratchpad`), whose experiments import every
 * package of the repository from the root's install. An idea is tried in a folder of its own,
 * named for it under the scratchpad's `experiments`; the root's install, build and deploy stay independent. The root check
 * type-checks its TypeScript with the shared Effect profile and applies the formatter, the experiment layout and the
 * source laws.
 *
 * **Details**
 *
 * - `scratch new <name> --template <template>` writes an experiment whose test already passes, and its `NOTE.md`.
 * - `scratch list` says what is open and how old, warns past 30 days or 200 files, and reads back the log.
 * - `scratch check` holds what keeps the scratchpad small: no install inside an experiment (a `package.json`, a
 *   lockfile, a `node_modules`), a note that says what the experiment is, every library of the scratchpad named by an
 *   experiment's note and none the root's install already has, the scratchpad's own lockfile beside its libraries, its
 *   configuration as the CLI writes it; then the type-checker with the Effect diagnostics.
 * - `scratch graduate` and `scratch drop` end an experiment: its folder is deleted, the libraries only it named are
 *   removed, and one line of what was learned is appended to the scratchpad's `LOG.md`. Moving code into a package is the
 *   person's, before graduating.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { scratchpadFolder } from "../../Repo.schema.ts"
import { Repo, toolDisplay } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { entriesOf, objectOf, renderObject } from "../../Sync.rules.ts"
import { PathCover, collapsedLine, decodeJsonc } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { plural } from "../../internal/reportFormatting.ts"
import { CivilDay } from "../../internal/time.ts"
import {
  diagnosticLines,
  expectError,
  ignore,
  ignoredLines,
  leakingComments,
  leakingLines,
  noCheck,
  uncheckedLines
} from "./ScratchDirectives.rules.ts"
import { scratchpadFiles } from "./ScratchFiles.data.ts"
import type { TemplateFile } from "./ScratchTemplates.data.ts"
import { Template, filesOf, templateFile } from "./ScratchTemplates.data.ts"
import type { Install, Listing, RunTests } from "./ScratchTools.task.ts"
import { lastLines } from "./ScratchTools.task.ts"

// What the tests and the other commands import from this path, which keeps serving them.
/**
 * Read TypeScript comments in source order while excluding comment-like text inside strings.
 *
 * @category getters
 */
export { commentsOf } from "./ScratchDirectives.rules.ts"

/**
 * Locate comments that disable an Effect diagnostic.
 *
 * @category getters
 */
export { diagnosticLines } from "./ScratchDirectives.rules.ts"

/**
 * The directive that requires the following line to have a type error.
 *
 * @category constants
 */
export { expectError } from "./ScratchDirectives.rules.ts"

/**
 * The directive that hides a type error on the next line.
 *
 * @category constants
 */
export { ignore } from "./ScratchDirectives.rules.ts"

/**
 * Locate comments that suppress type errors on the following line.
 *
 * @category getters
 */
export { ignoredLines } from "./ScratchDirectives.rules.ts"

/**
 * The diagnostic directives that permit a service to escape its scope.
 *
 * @category constants
 */
export { leakingComments } from "./ScratchDirectives.rules.ts"

/**
 * Find lines containing service-leak directives in actual comments.
 *
 * @category getters
 */
export { leakingLines } from "./ScratchDirectives.rules.ts"

/**
 * The directive that suppresses type checking for the whole file.
 *
 * @category constants
 */
export { noCheck } from "./ScratchDirectives.rules.ts"

/**
 * Locate whole-file type-check suppressions regardless of capitalization.
 *
 * @category getters
 */
export { uncheckedLines } from "./ScratchDirectives.rules.ts"
/**
 * Ask the compiler which files it includes when checking the scratchpad.
 *
 * @category programs
 */
export { bunFiles } from "./ScratchTools.task.ts"

/**
 * Install dependencies with the scratchpad’s own lockfile.
 *
 * @category programs
 */
export { bunInstall } from "./ScratchTools.task.ts"

/**
 * Type-check the experiments selected by the scratchpad configuration.
 *
 * @category programs
 */
export { bunTypes } from "./ScratchTools.task.ts"

/**
 * A scratchpad installation run with its output and exit status.
 *
 * @category models
 */
export { type Install } from "./ScratchTools.task.ts"

/**
 * A program that lists the absolute paths included by the scratchpad compiler.
 *
 * @category models
 */
export { type Listing } from "./ScratchTools.task.ts"

/**
 * Extract TypeScript filenames from the compiler’s file listing.
 *
 * @category converting
 */
export { programFiles } from "./ScratchTools.task.ts"

const scratchpad = scratchpadFolder
/**
 * An experiment older than this many days is named when the experiments are listed.
 *
 * @category constants
 */
export const oldAfter = Duration.days(30)
/**
 * An experiment with more files than this is named when the experiments are listed.
 *
 * @category constants
 */
export const largeAfterFiles = 200

/**
 * Where an experiment may graduate to, from the root
 *
 * **Details**
 *
 * Where an experiment may graduate to, as a path from the root: outside the scratchpad, inside the repository, and
 * with no space in it. Whether it is there is asked of the disk, not of the path.
 *
 * **Example** (Where an experiment may graduate to, from the root)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { GraduationPath } from "./Scratch.task.ts"
 *
 * S.is(GraduationPath)("packages/x/src/Y.ts") // => true
 * S.is(GraduationPath)("scratchpad/y") // => false
 * ```
 *
 * @see {@link GraduationPath.Encoded} for the graduation path supplied as a string
 * @category models
 */
export const GraduationPath = S.String.check(
  S.isPattern(/^\S*$/, { expected: "a path with no space in it" }),
  S.makeFilter(
    (path: string) => path !== scratchpad && !Str.startsWith(`${scratchpad}/`)(path) && !Str.startsWith("..")(path),
    { expected: "a path inside the repository and outside the scratchpad" }
  )
).pipe(
  $I.annotate("GraduationPath", { description: "Where an experiment may graduate to, from the root" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type GraduationPath = typeof GraduationPath.Type

export declare namespace GraduationPath {
  /**
   * The encoded value of `GraduationPath`, written out.
   *
   * @see {@link GraduationPath} for the schema that checks the graduation path supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Open, graduated into a package, or dropped
 *
 * **Details**
 *
 * Where an experiment stands. Only `open` is ever in a note: an experiment that graduated or was dropped has no
 * folder, and its line in the log says which.
 *
 * @see {@link Status.Encoded} for the input alternatives including `"open"` and `"graduated"`
 * @category models
 */
// literal-case: the status words people write in an experiment note
export const Status = LiteralKit(["open", "graduated", "dropped"]).pipe(
  $I.annotate("Status", { description: "Open, graduated into a package, or dropped" })
)
export type Status = typeof Status.Type
export declare namespace Status {
  /**
   * `Status` encodes as `"open"`, `"graduated"`, or `"dropped"`.
   *
   * @see {@link Status} for the schema that distinguishes the cases including `"open"` and `"graduated"`
   * @category models
   */
  export type Encoded = "open" | "graduated" | "dropped"
}

const day = CivilDay.pipe(
  S.annotateKey({ description: "A day, as 2026-11-22" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * What an experiment is, when it started and the libraries only it needs
 *
 * **Details**
 *
 * The head of an experiment's `NOTE.md`: what it is, since when, and what it needs that nothing else does.
 *
 * @see {@link Note.Encoded} for fields such as `status` and `started`
 * @category models
 */
export class Note extends S.Class<Note, { readonly brand: unique symbol }>($I.id("Note"))(
  {
    // literal-case: the status words people write in an experiment note
    status: S.Literal("open").pipe(S.annotateKey({ description: "An experiment with a folder is open" })),
    started: day,
    template: Template.pipe(S.annotateKey({ description: "What it started from" })),
    libraries: S.Array(S.String).pipe(
      S.annotateKey({
        description: "The libraries only this experiment needs, as the scratchpad's package.json names them"
      })
    )
  },
  { description: "What an experiment is, when it started and the libraries only it needs" }
) {}
export declare namespace Note {
  /**
   * `Note` on the wire.
   *
   * @see {@link Note} for the schema that checks fields such as `status` and `started`
   * @category models
   */
  export interface Encoded {
    readonly status: "open"
    readonly started: string
    readonly template: Template.Encoded
    readonly libraries: ReadonlyArray<string>
  }
}

class NoteFrontmatter extends S.Opaque<NoteFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Note.fields,
    started: S.toEncoded(day),
    libraries: S.String.pipe(
      S.annotateKey({ description: "Comma-separated package names from the note header" }),
      S.decodeTo(
        S.Array(S.String),
        SchemaTransformation.transform<ReadonlyArray<string>, string>({
          decode: (text) => A.filter(A.map(Str.split(",")(text), Str.trim), Str.isNonEmpty),
          encode: A.join(", ")
        })
      ),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    )
  }).pipe(
    $I.annotate("ScratchNoteFrontmatter", {
      description: "An experiment note with comma-separated libraries in its header"
    })
  )
) {}

const NoteFromFrontmatter = NoteFrontmatter.pipe(
  S.decodeTo(Note),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

/**
 * Graduated to a place in the repository, or dropped
 *
 * **Details**
 *
 * How an experiment ended.
 *
 * @see {@link Ending.Encoded} for the input alternatives `Graduated.Encoded` and `Dropped.Encoded`
 * @category models
 */
export const Ending = S.TaggedUnion({
  Graduated: { to: S.String.pipe(S.annotateKey({ description: "Where its code went, from the root" })) },
  Dropped: {}
}).pipe(
  $I.annotate("Ending", { description: "Graduated to a place in the repository, or dropped" }),
  withStatics((schema) => ({
    endingWords: schema.match({
      Graduated: ({ to }) => `graduated to ${to}`,
      Dropped: () => "dropped"
    })
  }))
)

export type Ending = typeof Ending.Type
export declare namespace Ending {
  /**
   * Narrows `Ending` to records whose `_tag` is `"Graduated"`. Read the decoded payload from `to`.
   *
   * @category models
   */
  export type Graduated = Extract<Ending, { readonly _tag: "Graduated" }>
  /**
   * The wire representation of the `Graduated` case of `Ending` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Graduated {
    /**
     * The `Graduated` case of `Ending` in its serialized form, with `to`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Graduated"
      readonly to: string
    }
  }
  /**
   * Narrows `Ending` to records whose `_tag` is `"Dropped"`.
   *
   * @category models
   */
  export type Dropped = Extract<Ending, { readonly _tag: "Dropped" }>
  /**
   * The wire representation of the `Dropped` case of `Ending` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Dropped {
    /**
     * The `Dropped` case of `Ending` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Dropped"
    }
  }
  /**
   * The encoded form accepted by the `Ending` schema.
   *
   * @see {@link Ending} for the schema that distinguishes the cases `Graduated.Encoded` and `Dropped.Encoded`
   * @category models
   */
  export type Encoded = Graduated.Encoded | Dropped.Encoded
}

/**
 * An experiment that ended, how, and what was learned
 *
 * **Details**
 *
 * One line of the log: an experiment that ended, and what was learned.
 *
 * @see {@link Ended.Encoded} for fields such as `day` and `name`
 * @category models
 */
export class Ended extends S.Class<Ended, { readonly brand: unique symbol }>($I.id("Ended"))(
  {
    day,
    name: S.String.pipe(S.annotateKey({ description: "The experiment's name" })),
    ending: Ending.pipe(S.annotateKey({ description: "Graduated and where to, or dropped" })),
    learned: S.String.pipe(S.annotateKey({ description: "What was learned, in one line" }))
  },
  { description: "An experiment that ended, how, and what was learned" }
) {}
export declare namespace Ended {
  /**
   * `Ended` on the wire.
   *
   * @see {@link Ended} for the schema that checks fields such as `day` and `name`
   * @category models
   */
  export interface Encoded {
    readonly day: string
    readonly name: string
    readonly ending: Ending.Encoded
    readonly learned: string
  }
}

/**
 * The scratchpad's name and what it depends on
 *
 * **Details**
 *
 * The parts of the scratchpad's `package.json` its rules read.
 *
 * @see {@link ScratchPackage.Encoded} for fields such as `name` and `dependencies`
 * @category models
 */
export class ScratchPackage extends S.Class<ScratchPackage, { readonly brand: unique symbol }>($I.id("ScratchPackage"))(
  {
    name: S.String.pipe(S.annotateKey({ description: "The scratchpad's package name" })),
    dependencies: S.Record(S.String, S.String).pipe(
      S.optionalKey,
      S.annotateKey({ description: "The libraries experiments added, and nothing the root's install has" })
    ),
    devDependencies: S.Record(S.String, S.String).pipe(
      S.optionalKey,
      S.annotateKey({ description: "What experiments are checked and tested with" })
    ),
    scripts: S.Record(S.String, S.String).pipe(
      S.withDecodingDefaultKey(Effect.succeed({})),
      S.annotateKey({ description: "The scratchpad's checks, run as the CLI writes them; none when absent" })
    )
  },
  { description: "The scratchpad's name and what it depends on" }
) {
  static readonly FromJson = S.fromJsonString(ScratchPackage).pipe(
    withStatics((codec) => ({
      decodeOption: S.decodeOption(codec)
    }))
  )
}
export declare namespace ScratchPackage {
  /**
   * `ScratchPackage` on the wire.
   *
   * @see {@link ScratchPackage} for the schema that checks fields such as `name` and `dependencies`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly dependencies?: { readonly [key: string]: string }
    readonly devDependencies?: { readonly [key: string]: string }
    readonly scripts?: { readonly [key: string]: string }
  }
}

const name = S.String.pipe(S.annotateKey({ description: "The experiment's name" }))

/**
 * What a scratch command made, found, listed or ended
 *
 * **Details**
 *
 * What the scratch commands say.
 *
 * @see {@link ScratchFinding.Encoded} for the input alternatives including `Created.Encoded` and `Next.Encoded`
 * @category models
 */
export const ScratchFinding = S.TaggedUnion({
  Created: {
    name,
    template: Template.pipe(S.annotateKey({ description: "What it started from" })),
    files: S.Array(S.String).pipe(S.annotateKey({ description: "The files written, from the root" }))
  },
  Next: { text: S.String.pipe(S.annotateKey({ description: "A command to run next, and what it does" })) },
  None: {},
  Listed: { open: S.Int.pipe(S.annotateKey({ description: "How many experiments are open" })) },
  Open: {
    name,
    template: Template.pipe(S.annotateKey({ description: "What it started from" })),
    started: day,
    days: S.Int.pipe(
      S.decodeTo(S.Duration, SchemaTransformation.transform({ decode: Duration.days, encode: Duration.toDays })),
      S.annotateKey({ description: "How many days ago it started" })
    ),
    files: S.Int.pipe(S.annotateKey({ description: "How many files it holds" }))
  },
  Warned: { name, why: S.String.pipe(S.annotateKey({ description: "What is past its limit" })) },
  Learned: { ended: Ended.pipe(S.annotateKey({ description: "A line of the log" })) },
  Kept: {
    experiments: S.Int.pipe(S.annotateKey({ description: "How many experiments were read" })),
    dependencies: S.Int.pipe(S.annotateKey({ description: "How many dependencies were accounted for" }))
  },
  Refused: { problems: S.Int.pipe(S.annotateKey({ description: "How many problems were found" })) },
  Problem: {
    where: S.String.pipe(S.annotateKey({ description: "The file or folder, from the root" })),
    message: S.String.pipe(S.annotateKey({ description: "What is wrong and what to do" }))
  },
  Typed: { experiments: S.Int.pipe(S.annotateKey({ description: "How many experiments were type-checked" })) },
  TestsPassed: {
    name: S.String.pipe(S.annotateKey({ description: "Which tests ran: every experiment's, or one's" })),
    output: S.String.pipe(S.annotateKey({ description: "What the test runner said" }))
  },
  TestsFailed: {
    name: S.String.pipe(S.annotateKey({ description: "Which tests ran: every experiment's, or one's" })),
    output: S.String.pipe(S.annotateKey({ description: "What the test runner said" }))
  },
  NoTests: {
    name: S.String.pipe(S.annotateKey({ description: "The experiment whose tests were asked for" })),
    folder: S.String.pipe(S.annotateKey({ description: "Its folder, under the scratchpad" })),
    output: S.String.pipe(S.annotateKey({ description: "What the test runner said" }))
  },
  TypeErrors: { output: S.String.pipe(S.annotateKey({ description: "What the type-checker said" })) },
  Over: {
    ended: Ended.pipe(S.annotateKey({ description: "The line appended to the log" })),
    files: S.Int.pipe(S.annotateKey({ description: "How many files were deleted" })),
    libraries: S.Array(S.String).pipe(S.annotateKey({ description: "The libraries removed with it" }))
  }
}).pipe(
  $I.annotate("ScratchFinding", { description: "What a scratch command made, found, listed or ended" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    scratchSentence: schema.match({
      Created: ({ name: slug, template, files }) =>
        out(
          `scratch:new  ${slug}, from the ${template} template: ${plural(files.length, "file", "files")} in ${scratchpad}/experiments/${slug}`
        ),
      Next: ({ text }) => out(`  ${text}`),
      None: () => out("scratch:list  no experiment is open"),
      Listed: ({ open }) => out(`scratch:list  ${plural(open, "experiment is", "experiments are")} open`),
      Open: ({ name: slug, template, started, days, files }) =>
        out(
          `  open  ${slug} (${template}), since ${DateTime.formatIsoDateUtc(started)}: ${days.pipe(Duration.toDays, plural("day", "days"))}, ${plural(files, "file", "files")}`
        ),
      Warned: ({ name: slug, why }) =>
        out(
          `  look  ${slug} ${why}: graduate it (\`bun run beep scratch graduate\`) or drop it (\`bun run beep scratch drop\`)`
        ),
      Learned: ({ ended }) => out(`  ${Str.slice(2)(logLine(ended))}`),
      Kept: ({ experiments, dependencies }) =>
        out(
          `scratch:check OK  ${plural(experiments, "experiment", "experiments")}, none with an install of its own; ${plural(dependencies, "dependency", "dependencies")} accounted for`
        ),
      Refused: ({ problems }) => err(`scratch:check FAIL  ${plural(problems, "problem", "problems")}`),
      Problem: ({ where, message }) => err(`  ${where}: ${message}`),
      Typed: ({ experiments }) =>
        out(
          `scratch:check OK  the scratchpad's configuration and ${plural(experiments, "experiment pass", "experiments pass")} the type-checker and the Effect diagnostics`
        ),
      TestsPassed: ({ name: which, output }) => out(`scratch:test OK  ${which}\n${output}`),
      TestsFailed: ({ name: which, output }) => err(`scratch:test FAIL  ${which}\n${output}`),
      NoTests: ({ name: which, folder, output }) =>
        err(
          `scratch:test FAIL  ${which}\n${output}\n${folder} has no test file: an experiment starts with one (\`bun run beep scratch new\`)`
        ),
      TypeErrors: ({ output }) =>
        err(`scratch:check FAIL  the type-checker, with the Effect diagnostics, over the experiments:\n${output}`),
      Over: ({ ended, files, libraries }) =>
        out(
          `scratch  ${ended.name} ${Ending.endingWords(ended.ending)}: ${plural(files, "file", "files")} deleted${
            A.isReadonlyArrayEmpty(libraries)
              ? ""
              : `, ${A.join(libraries, ", ")} removed from the scratchpad's package.json`
          }, one line added to ${scratchpad}/LOG.md`
        )
    })
  }))
)

export type ScratchFinding = typeof ScratchFinding.Type
export declare namespace ScratchFinding {
  /**
   * Narrows `ScratchFinding` to records whose `_tag` is `"Created"`.
   *
   * @category models
   */
  export type Created = Extract<ScratchFinding, { readonly _tag: "Created" }>
  /**
   * The wire representation of the `Created` case of `ScratchFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Created {
    /**
     * The `Created` case of `ScratchFinding` in its serialized form, with `name`, `template`, `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Created"
      readonly name: string
      readonly template: Template.Encoded
      readonly files: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `ScratchFinding` to records whose `_tag` is `"Next"`. Read the decoded payload from `text`.
   *
   * @category models
   */
  export type Next = Extract<ScratchFinding, { readonly _tag: "Next" }>
  /**
   * The wire representation of the `Next` case of `ScratchFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Next {
    /**
     * The `Next` case of `ScratchFinding` in its serialized form, with `text`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Next"
      readonly text: string
    }
  }
  /**
   * Narrows `ScratchFinding` to records whose `_tag` is `"None"`.
   *
   * @category models
   */
  export type None = Extract<ScratchFinding, { readonly _tag: "None" }>
  /**
   * The wire representation of the `None` case of `ScratchFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace None {
    /**
     * The `None` case of `ScratchFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "None"
    }
  }
  /**
   * Narrows `ScratchFinding` to records whose `_tag` is `"Listed"`. Read the decoded payload from `open`.
   *
   * @category models
   */
  export type Listed = Extract<ScratchFinding, { readonly _tag: "Listed" }>
  /**
   * The wire representation of the `Listed` case of `ScratchFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Listed {
    /**
     * The `Listed` case of `ScratchFinding` in its serialized form, with `open`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Listed"
      readonly open: number
    }
  }
  /**
   * Narrows `ScratchFinding` to records whose `_tag` is `"Open"`.
   *
   * @category models
   */
  export type Open = Extract<ScratchFinding, { readonly _tag: "Open" }>
  /**
   * The wire representation of the `Open` case of `ScratchFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Open {
    /**
     * The `Open` case of `ScratchFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Open"
      readonly name: string
      readonly template: Template.Encoded
      readonly started: string
      readonly days: number
      readonly files: number
    }
  }
  /**
   * Narrows `ScratchFinding` to records whose `_tag` is `"Warned"`.
   *
   * @category models
   */
  export type Warned = Extract<ScratchFinding, { readonly _tag: "Warned" }>
  /**
   * The wire representation of the `Warned` case of `ScratchFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Warned {
    /**
     * The `Warned` case of `ScratchFinding` in its serialized form, with `name`, `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Warned"
      readonly name: string
      readonly why: string
    }
  }
  /**
   * Narrows `ScratchFinding` to records whose `_tag` is `"Learned"`. Read the decoded payload from `ended`.
   *
   * @category models
   */
  export type Learned = Extract<ScratchFinding, { readonly _tag: "Learned" }>
  /**
   * The wire representation of the `Learned` case of `ScratchFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Learned {
    /**
     * The `Learned` case of `ScratchFinding` in its serialized form, with `ended`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Learned"
      readonly ended: Ended.Encoded
    }
  }
  /**
   * Narrows `ScratchFinding` to records whose `_tag` is `"Kept"`.
   *
   * @category models
   */
  export type Kept = Extract<ScratchFinding, { readonly _tag: "Kept" }>
  /**
   * The wire representation of the `Kept` case of `ScratchFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Kept {
    /**
     * The `Kept` case of `ScratchFinding` in its serialized form, with `experiments`, `dependencies`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Kept"
      readonly experiments: number
      readonly dependencies: number
    }
  }
  /**
   * Narrows `ScratchFinding` to records whose `_tag` is `"Refused"`. Read the decoded payload from `problems`.
   *
   * @category models
   */
  export type Refused = Extract<ScratchFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `ScratchFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `ScratchFinding` in its serialized form, with `problems`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly problems: number
    }
  }
  /**
   * Narrows `ScratchFinding` to records whose `_tag` is `"Problem"`.
   *
   * @category models
   */
  export type Problem = Extract<ScratchFinding, { readonly _tag: "Problem" }>
  /**
   * The wire representation of the `Problem` case of `ScratchFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Problem {
    /**
     * The `Problem` case of `ScratchFinding` in its serialized form, with `where`, `message`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Problem"
      readonly where: string
      readonly message: string
    }
  }
  /**
   * Narrows `ScratchFinding` to records whose `_tag` is `"Typed"`. Read the decoded payload from `experiments`.
   *
   * @category models
   */
  export type Typed = Extract<ScratchFinding, { readonly _tag: "Typed" }>
  /**
   * The wire representation of the `Typed` case of `ScratchFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Typed {
    /**
     * The `Typed` case of `ScratchFinding` in its serialized form, with `experiments`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Typed"
      readonly experiments: number
    }
  }
  /**
   * Narrows `ScratchFinding` to records whose `_tag` is `"TestsPassed"`.
   *
   * @category models
   */
  export type TestsPassed = Extract<ScratchFinding, { readonly _tag: "TestsPassed" }>
  /**
   * The wire representation of the `TestsPassed` case of `ScratchFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TestsPassed {
    /**
     * The `TestsPassed` case of `ScratchFinding` in its serialized form, with `name`, `output`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TestsPassed"
      readonly name: string
      readonly output: string
    }
  }
  /**
   * Narrows `ScratchFinding` to records whose `_tag` is `"TestsFailed"`.
   *
   * @category models
   */
  export type TestsFailed = Extract<ScratchFinding, { readonly _tag: "TestsFailed" }>
  /**
   * The wire representation of the `TestsFailed` case of `ScratchFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TestsFailed {
    /**
     * The `TestsFailed` case of `ScratchFinding` in its serialized form, with `name`, `output`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TestsFailed"
      readonly name: string
      readonly output: string
    }
  }
  /**
   * Narrows `ScratchFinding` to records whose `_tag` is `"NoTests"`.
   *
   * @category models
   */
  export type NoTests = Extract<ScratchFinding, { readonly _tag: "NoTests" }>
  /**
   * The wire representation of the `NoTests` case of `ScratchFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoTests {
    /**
     * The `NoTests` case of `ScratchFinding` in its serialized form, with `name`, `folder`, `output`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoTests"
      readonly name: string
      readonly folder: string
      readonly output: string
    }
  }
  /**
   * Narrows `ScratchFinding` to records whose `_tag` is `"TypeErrors"`. Read the decoded payload from `output`.
   *
   * @category models
   */
  export type TypeErrors = Extract<ScratchFinding, { readonly _tag: "TypeErrors" }>
  /**
   * The wire representation of the `TypeErrors` case of `ScratchFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TypeErrors {
    /**
     * The `TypeErrors` case of `ScratchFinding` in its serialized form, with `output`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TypeErrors"
      readonly output: string
    }
  }
  /**
   * Narrows `ScratchFinding` to records whose `_tag` is `"Over"`.
   *
   * @category models
   */
  export type Over = Extract<ScratchFinding, { readonly _tag: "Over" }>
  /**
   * The wire representation of the `Over` case of `ScratchFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Over {
    /**
     * The `Over` case of `ScratchFinding` in its serialized form, with `ended`, `files`, `libraries`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Over"
      readonly ended: Ended.Encoded
      readonly files: number
      readonly libraries: ReadonlyArray<string>
    }
  }
  /**
   * The encoded form accepted by the `ScratchFinding` schema.
   *
   * @see {@link ScratchFinding} for the schema that distinguishes the cases including `Created.Encoded` and `Next.Encoded`
   * @category models
   */
  export type Encoded =
    | Created.Encoded
    | Next.Encoded
    | None.Encoded
    | Listed.Encoded
    | Open.Encoded
    | Warned.Encoded
    | Learned.Encoded
    | Kept.Encoded
    | Refused.Encoded
    | Problem.Encoded
    | Typed.Encoded
    | TestsPassed.Encoded
    | TestsFailed.Encoded
    | NoTests.Encoded
    | TypeErrors.Encoded
    | Over.Encoded
}

/**
 * An ended experiment as its line of the log.
 *
 * @category converting
 */
export const logLine = (ended: Ended): string =>
  `- ${DateTime.formatIsoDateUtc(ended.day)} ${ended.name}: ${Ending.endingWords(ended.ending)}. ${ended.learned}`

/** A line of the log: `- <day> <name>: graduated to <where>. <learned>`, or `dropped.` for the ending. */
const logLinePattern = /^- (\d{4}-\d{2}-\d{2}) ([a-z][a-z0-9-]*): (?:graduated to (\S+)|dropped)\. (.+)$/

/**
 * An ended experiment as its line of the log
 *
 * **Details**
 *
 * An ended experiment as its line of the log (`logLine`), read back: a line that is not one (the heading, the
 * paragraph under it) does not decode.
 *
 * @see {@link EndedLogLine.Encoded} for the ended log line supplied as a string
 * @see {@link Ended} for the experiment record decoded from the log line
 * @category models
 */
export const EndedLogLine = S.String.pipe(
  S.decodeTo(S.toType(Ended), {
    decode: SchemaGetter.transformEffect((line: string) =>
      Str.match(logLinePattern)(line).pipe(
        O.flatMap((match) =>
          O.map(
            O.all({
              day: O.flatMap(A.get(match, 1), day.decodeOption),
              name: A.get(match, 2),
              learned: A.get(match, 4)
            }),
            (said) =>
              Ended.make({
                ...said,
                ending: A.get(match, 3).pipe(
                  O.flatMap(O.fromUndefinedOr),
                  O.match({
                    onNone: () => Ending.cases.Dropped.make({}),
                    onSome: (to) => Ending.cases.Graduated.make({ to })
                  })
                )
              })
          )
        ),
        Effect.fromOption,
        Effect.mapError(() => new SchemaIssue.InvalidValue({ message: "no line of the log" }, O.some(line)))
      )
    ),
    encode: SchemaGetter.transform(logLine)
  }),
  $I.annotate("EndedLogLine", { description: "An ended experiment as its line of the log" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type EndedLogLine = typeof EndedLogLine.Type

export declare namespace EndedLogLine {
  /**
   * The encoded value of `EndedLogLine`, written out.
   *
   * @see {@link EndedLogLine} for the schema that checks the ended log line supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A line of the log read back; a line that is not one (the heading, the paragraph under it) is none.
 *
 * @category converting
 */
export const readLogLine = (line: string): O.Option<Ended> => EndedLogLine.decodeOption(line)

const refuse: {
  (message: string): (path: string) => RepoError
  (path: string, message: string): RepoError
} = dual(2, (path: string, message: string): RepoError => RepoError.make({ path, message }))
/** An experiment's name: small letters, digits and single hyphens, starting with a letter, at most 40 characters. */
const ExperimentName = S.String.check(S.isPattern(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/), S.isMaxLength(40)).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** A library the root installs for every package: Effect's, and React's. */
const RootOwnedName = S.String.check(S.isPattern(/^(?:effect$|@effect\/|react)/)).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
const installs = ["package.json", "bun.lock", "bun.lockb", "package-lock.json", "pnpm-lock.yaml", "yarn.lock"]
const ownState = (path: string) =>
  A.some([".state", "node_modules", "dist"], (folder) => A.contains(Str.split("/")(path), folder))

/**
 * The head of a `NOTE.md` (the lines between its two `---`) as a note; what does not read as one is none.
 *
 * @category converting
 */
export const readNote = (text: string): O.Option<Note> => {
  // A note saved on Windows, or with a byte-order mark, is the same note.
  const plain = Str.replace(/\r\n?/g, "\n")(Str.replace(/^\uFEFF/, "")(text))
  const head = O.fromNullishOr(/^---\n([\s\S]*?)\n---/.exec(plain)?.[1])
  const fields = O.map(head, (found) =>
    R.fromEntries(
      A.flatMap(Str.split("\n")(found), (line) =>
        O.match(O.fromNullishOr(/^([a-z]+):\s*(.*)$/.exec(line)), {
          onNone: () => A.empty<readonly [string, string]>(),
          onSome: (match) => [[match[1] ?? "", Str.trim(match[2] ?? "")] as const]
        })
      )
    )
  )
  return O.flatMap(fields, NoteFromFrontmatter.decodeUnknownOption)
}

/**
 * A new experiment's `NOTE.md`.
 *
 * @category formatting
 */
export const noteText = (options: { readonly name: string; readonly note: Note; readonly question: string }): string =>
  A.join(
    [
      "---",
      `status: ${options.note.status}`,
      `started: ${DateTime.formatIsoDateUtc(options.note.started)}`,
      `template: ${options.note.template}`,
      `libraries: ${A.join(options.note.libraries, ", ")}`,
      "---",
      "",
      `# ${options.name}`,
      "",
      Str.isEmpty(options.question) ? "What is this experiment trying to find out? One sentence." : options.question,
      "",
      "## What was tried",
      "",
      "## What was found",
      ""
    ],
    "\n"
  )

/** The part of a tsconfig file the scan reads. */
class Included extends S.Opaque<Included, { readonly brand: unique symbol }>()(
  S.Struct({ include: S.String.pipe(S.Array, S.optionalKey) }).pipe(
    $I.annotate("Included", { description: "The part of a tsconfig file the scan reads." })
  )
) {}

/**
 * A tsconfig `include` entry, read for what it names: a file whole (no `*`, and a code or JSON extension), or a
 * folder, cut at its first `*`, with its closing slash (`src`, and a pattern under it cut at its first `*`, both name the folder `src`). Read one way.
 */
const IncludeEntry = S.String.pipe(
  S.decodeTo(PathCover, {
    decode: SchemaGetter.transform((entry: string): PathCover =>
      !Str.includes("*")(entry) && /\.(?:[cm]?[jt]sx?|json)$/.test(entry)
        ? PathCover.cases.File.make({ path: entry })
        : PathCover.cases.Folder.make({ prefix: `${Str.replace(/\/+$/, "")(Str.replace(/\*.*$/, "")(entry))}/` })
    ),
    encode: SchemaGetter.forbidden(() => "an include entry is not written back from what it names")
  }),
  $I.annotate("IncludeEntry", { description: "A tsconfig include entry, read as the file or folder it names" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

// What the projects of one workspace read: the `include` of every tsconfig file in its folder, each entry absolute. A
// folder ends in a slash and stands for everything under it (`src`, and a pattern under it cut at its first `*`); a file
// is named whole.
const includedBy = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const entries = yield* repo.entries(dir)
  const configs = A.filter(entries, (entry) => !entry.directory && /^tsconfig(?:\..+)?\.json$/.test(entry.name))
  const included = yield* Effect.forEach(
    configs,
    Effect.fnUntraced(function* (config): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
      const text = yield* repo.text(config.path)
      const decoded = yield* decodeJsonc(Included)(config.path, text)
      return decoded.include ?? []
    }),
    { concurrency: 1 }
  )
  return A.filterMap(
    A.flatten(included),
    Filter.fromPredicateOption((entry) =>
      O.map(
        IncludeEntry.decodeOption(entry),
        PathCover.match({
          File: ({ path }) => repo.normalize(repo.join(dir, path)),
          Folder: ({ prefix }) => `${Str.replace(/\/+$/, "")(repo.normalize(repo.join(dir, prefix)))}/`
        })
      )
    )
  )
})

/**
 * vitest in the scratchpad, through its `tests` script, limited to the files under one folder: the folder ends in a
 * slash, so `experiments/xlsx-dates/` never matches `experiments/xlsx-dates-2/`.
 *
 * @category programs
 */
export const bunTests: RunTests = Effect.fn("Scratch.bunTests")(function* (
  folder: string
): Effect.fn.Return<{ readonly code: number; readonly output: string }, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("bun", ["run", "tests", `${folder}/`], { cwd: repo.join(repo.root, scratchpad) })
  return toolDisplay(answer)
})

/**
 * `scratch test [name]`: every experiment's tests, or one experiment's only. The name is a folder, so `xlsx-dates`
 * never runs `xlsx-dates-2` too (a test runner's name filter matches any part of a path).
 *
 * @category programs
 */
export const scratchTest: {
  /**
   * Data-last. Returning a failed test run to the command.
   *
   * **Example** (Returning a failed test run to the command)
   *
   * ```ts
   * import { scratchTest } from "./Scratch.task.ts"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { inTree } from "../../../test/support/tree.ts"
   *
   * const files = { "scratchpad/package.json": '{"name":"scratch"}', "scratchpad/experiments/.keep": "" }
   *
   * const run = () => Effect.succeed({ code: 1, output: "mismatch" })
   * const report = scratchTest(run)(O.none())
   * const findings = await Effect.runPromise(inTree(files, report))
   * findings[0]?._tag // => "TestsFailed"
   * ```
   */
  (run: RunTests): (name: O.Option<string>) => Effect.Effect<ReadonlyArray<ScratchFinding>, RepoError, Repo>
  /**
   * Data-first. Reporting the result for the whole scratchpad.
   *
   * **Example** (Reporting the result for the whole scratchpad)
   *
   * ```ts
   * import { scratchTest } from "./Scratch.task.ts"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { inTree } from "../../../test/support/tree.ts"
   *
   * const files = { "scratchpad/package.json": '{"name":"scratch"}', "scratchpad/experiments/.keep": "" }
   *
   * const report = scratchTest(O.none(), () => Effect.succeed({ code: 0, output: "passed" }))
   * const findings = await Effect.runPromise(inTree(files, report))
   * findings[0]?._tag // => "TestsPassed"
   * ```
   */
  (name: O.Option<string>, run: RunTests): Effect.Effect<ReadonlyArray<ScratchFinding>, RepoError, Repo>
} = dual(
  2,
  Effect.fn("Scratch.scratchTest")(function* (
    name: O.Option<string>,
    run: RunTests
  ): Effect.fn.Return<ReadonlyArray<ScratchFinding>, RepoError, Repo> {
    const state = yield* reading()
    if (O.isSome(name) && !A.some(state.experiments, (one) => one.slug === name.value)) {
      return yield* refuse(
        `${scratchpad}/experiments/${name.value}`,
        `${scratchpad}/experiments/${name.value} is not there. Open: ${
          A.isReadonlyArrayEmpty(state.experiments)
            ? "none"
            : A.join(
                A.map(state.experiments, (one) => one.slug),
                ", "
              )
        }`
      )
    }
    const folder = O.match(name, { onNone: () => "experiments", onSome: (slug) => `experiments/${slug}` })
    const ran = yield* run(folder)
    // An experiment with no test ran nothing, which is no pass: the scratchpad passes when empty, an experiment does not.
    if (O.isSome(name) && /No test files found/.test(ran.output)) {
      return A.of<ScratchFinding>(ScratchFinding.cases.NoTests.make({ name: name.value, folder, output: ran.output }))
    }
    const which = O.getOrElse(name, () => "every experiment")
    return A.of<ScratchFinding>(
      ran.code === 0
        ? ScratchFinding.cases.TestsPassed.make({ name: which, output: ran.output })
        : ScratchFinding.cases.TestsFailed.make({ name: which, output: ran.output })
    )
  })
)

/** One experiment as the rules read it: its folder, its note and every path under it. */
interface Experiment {
  readonly slug: string
  readonly folder: string
  readonly note: O.Option<Note>
  readonly paths: ReadonlyArray<string>
}

/** What `reading` finds: the scratchpad's folders, its experiments and its package.json. */
interface Reading {
  readonly dir: string
  readonly experimentsDir: string
  readonly experiments: ReadonlyArray<Experiment>
  readonly manifestFile: string
  readonly manifestText: string
  readonly manifest: ScratchPackage
}

const declaredDependencies = (manifest: ScratchPackage) =>
  R.union(
    manifest.dependencies ?? R.empty<string, string>(),
    manifest.devDependencies ?? R.empty<string, string>(),
    (_, next) => next
  )

/** Read the independent scratchpad manifest from the repository root. */
const readScratchManifest = Effect.fn("Scratch.readScratchManifest")(function* (): Effect.fn.Return<
  Pick<Reading, "dir" | "manifestFile" | "manifestText" | "manifest">,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const dir = repo.join(repo.root, scratchpad)
  const manifestFile = repo.join(dir, "package.json")
  if (!(yield* repo.exists(manifestFile))) {
    return yield* refuse(manifestFile, `${scratchpad}/package.json is not there: this repository has no scratchpad`)
  }
  const manifestText = yield* repo.text(manifestFile)
  const manifest = yield* decodeJsonc(ScratchPackage)(`${scratchpad}/package.json`, manifestText)
  return { dir, manifestFile, manifestText, manifest }
})

const missingLockfile = `lists libraries and ${scratchpad}/bun.lock is not there: run \`bun install --cwd ${scratchpad}\` and commit ${scratchpad}/bun.lock`

/**
 * Restore the scratchpad's locked libraries before a compiler, test runner or dev server loads an experiment.
 *
 * **Details**
 *
 * An empty scratchpad manifest can omit its lockfile. When a lockfile exists, the frozen install also checks that it
 * still agrees with the manifest after the last dependency is removed.
 *
 * @category programs
 */
export const scratchDependencies = Effect.fn("Scratch.scratchDependencies")(function* (
  install: Install
): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const { dir, manifest } = yield* readScratchManifest()
  const lockfile = `${scratchpad}/bun.lock`
  if (!(yield* repo.exists(repo.join(dir, "bun.lock")))) {
    const declared = declaredDependencies(manifest)
    if (R.isEmptyReadonlyRecord(declared)) return
    return yield* refuse(`${scratchpad}/package.json`, missingLockfile)
  }
  const installed = yield* install
  if (installed.code !== 0) {
    return yield* refuse(
      lockfile,
      `the frozen scratchpad install failed. If the manifest changed, run \`bun install --cwd ${scratchpad}\` and commit the updated lockfile. Bun reported:\n${lastLines(installed.output)}`
    )
  }
})

/** The scratchpad as the rules read it: its folders, its experiments and its package.json. */
const reading = Effect.fn("Scratch.reading")(function* (): Effect.fn.Return<Reading, RepoError, Repo> {
  const repo = yield* Repo
  const source = yield* readScratchManifest()
  const { dir } = source
  const experimentsDir = repo.join(dir, "experiments")
  const entries = yield* repo.entries(experimentsDir)
  const folders = A.sort(
    A.map(
      A.filter(entries, (entry) => entry.directory),
      (entry) => entry.name
    ),
    Order.String
  )
  const experiments = yield* Effect.forEach(
    folders,
    Effect.fnUntraced(function* (slug): Effect.fn.Return<Experiment, RepoError> {
      const folder = repo.join(experimentsDir, slug)
      const noteFile = repo.join(folder, "NOTE.md")
      const hasNote = yield* repo.exists(noteFile)
      const text = hasNote ? yield* repo.text(noteFile) : ""
      const paths = yield* repo.tree(folder)
      return { slug, folder, note: readNote(text), paths }
    }),
    { concurrency: 1 }
  )
  return { ...source, experimentsDir, experiments }
})

const today = Effect.map(DateTime.now, DateTime.startOf("day"))

/** A `package.json`'s text with one block of names and versions changed. */
const withBlock: {
  (
    block: string,
    change: (entries: ReadonlyArray<readonly [string, string]>) => ReadonlyArray<readonly [string, string]>
  ): (text: string) => string
  (
    text: string,
    block: string,
    change: (entries: ReadonlyArray<readonly [string, string]>) => ReadonlyArray<readonly [string, string]>
  ): string
} = dual(
  3,
  (
    text: string,
    block: string,
    change: (entries: ReadonlyArray<readonly [string, string]>) => ReadonlyArray<readonly [string, string]>
  ): string =>
    O.match(objectOf(block)(text), {
      onNone: () => text,
      onSome: (found) => {
        const entries = A.map(entriesOf(found)(text), ([key, value]) => [key.value, value.value] as const)
        const byName = Order.mapInput(Order.String, (entry: readonly [string, string]) => entry[0])
        const changed = A.sort(change(entries), byName)
        return `${Str.slice(0, found.start)(text)}${renderObject(found.indent)(changed)}${Str.slice(found.end)(text)}`
      }
    })
)

/**
 * `scratch new`: a folder for one experiment, from a template whose test already passes.
 *
 * @category programs
 */
export const scratchNew = Effect.fn("Scratch.scratchNew")(function* (options: {
  readonly name: string
  readonly template: Template
  readonly question: string
}): Effect.fn.Return<ReadonlyArray<ScratchFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const slug = options.name
  if (!ExperimentName.is(slug)) {
    return yield* refuse(
      slug,
      `"${slug}" cannot name an experiment: use small letters, digits and single hyphens, starting with a letter, at most 40 characters (stock-count, xlsx-dates-2)`
    )
  }
  const state = yield* reading()
  const folder = repo.join(state.experimentsDir, slug)
  const where = `${scratchpad}/experiments/${slug}`
  if (yield* repo.exists(folder)) {
    return yield* refuse(folder, `${where} is already there: choose another name, or end that experiment first`)
  }

  // The prover comes from the root's install, as every package of the repository does: it is there once a package
  // asks for it. A second copy in the scratchpad would be a second Effect beside the packages'.
  if (Template.needsProver(options.template)) {
    const prover = repo.join(repo.root, "node_modules", "@alchemy.run", "domain", "package.json")
    if (!(yield* repo.exists(prover))) {
      return yield* refuse(
        prover,
        `the ${options.template} template needs @alchemy.run/domain, and the root's install does not have it (no package asks for it yet, or \`bun install\` has not run). Until it does, start from ${A.join(
          A.filter(Template.literals, (template) => !Template.needsProver(template)),
          ", "
        )}`
      )
    }
  }

  const started = yield* today
  const note = Note.make({
    status: "open",
    started,
    template: options.template,
    libraries: []
  })
  const sources = filesOf(options.template)(slug)
  const formatter = repo.join(repo.root, "node_modules", ".bin", "oxfmt")
  const formatted = (yield* repo.exists(formatter))
    ? yield* Effect.forEach(
        sources,
        Effect.fnUntraced(function* (source: TemplateFile): Effect.fn.Return<TemplateFile, RepoError> {
          const file = repo.join(folder, source.name)
          const answer = yield* repo.run(formatter, [`--stdin-filepath=${file}`], { stdin: source.text })
          if (answer.code !== 0 || Str.isEmpty(answer.stdout)) {
            return yield* refuse(file, `could not format the generated file with oxfmt: ${toolDisplay(answer).output}`)
          }
          return templateFile({ name: source.name, text: answer.stdout })
        }),
        { concurrency: 1 }
      )
    : sources
  const files = A.prepend(formatted, {
    name: "NOTE.md",
    text: noteText({ name: slug, note, question: options.question })
  })
  yield* Effect.forEach(files, (file) => repo.write(repo.join(folder, file.name), file.text), {
    concurrency: 1,
    discard: true
  })
  // The scratchpad's own configuration, written where it is missing: the CLI is where it is kept.
  yield* Effect.forEach(
    scratchpadFiles,
    Effect.fnUntraced(function* (file): Effect.fn.Return<void, RepoError> {
      const absolute = repo.join(state.dir, file.name)
      if (!(yield* repo.exists(absolute))) yield* repo.write(absolute, file.text)
    }),
    { concurrency: 1, discard: true }
  )
  const next: ReadonlyArray<string> = A.flatten([
    [`bun run beep scratch test ${slug}    its test, which passes as written`],
    Template.servesPage(options.template)
      ? [`bun run beep scratch serve experiments/${slug}    its page, on http://localhost:5273`]
      : [],
    ["bun run beep scratch check    the type-checker and the Effect diagnostics, over every experiment"],
    [`${where}/NOTE.md    say what it is trying to find out`]
  ])
  return A.prepend<ScratchFinding, ScratchFinding>(
    A.map(next, (text): ScratchFinding => ScratchFinding.cases.Next.make({ text })),
    ScratchFinding.cases.Created.make({
      name: slug,
      template: options.template,
      files: A.map(files, (file) => `${where}/${file.name}`)
    })
  )
})

/**
 * `scratch list`: what is open, how old and how large, what is past a limit, and what the ended ones taught.
 *
 * @category programs
 */
export const scratchList = Effect.fn("Scratch.scratchList")(function* (): Effect.fn.Return<
  ReadonlyArray<ScratchFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const state = yield* reading()
  const now = yield* today
  const open = A.flatMap(state.experiments, (experiment): ReadonlyArray<ScratchFinding> => {
    const files = A.filter(experiment.paths, (path) => !ownState(path) && /\.[A-Za-z0-9]+$/.test(path)).length
    return O.match(experiment.note, {
      onNone: () => [
        ScratchFinding.cases.Warned.make({
          name: experiment.slug,
          why: "has no NOTE.md that says what it is (`bun run beep scratch check` says what is missing)"
        })
      ],
      onSome: (note) => {
        const age = DateTime.distance(note.started, now)
        const reasons = A.appendAll(
          Duration.isGreaterThan(age, oldAfter)
            ? [`is ${Duration.toDays(age)} days old (more than ${Duration.toDays(oldAfter)})`]
            : [],
          files > largeAfterFiles ? [`holds ${files} files (more than ${largeAfterFiles})`] : []
        )
        return A.prepend<ScratchFinding, ScratchFinding>(
          A.map(reasons, (why): ScratchFinding => ScratchFinding.cases.Warned.make({ name: experiment.slug, why })),
          ScratchFinding.cases.Open.make({
            name: experiment.slug,
            template: note.template,
            started: note.started,
            days: age,
            files
          })
        )
      }
    })
  })
  const logFile = repo.join(state.dir, "LOG.md")
  const hasLog = yield* repo.exists(logFile)
  const log = hasLog ? yield* repo.text(logFile) : ""
  const learned = A.map(
    A.filterMap(
      Str.split("\n")(log),
      Filter.fromPredicateOption((line) => readLogLine(line))
    ),
    (ended): ScratchFinding => ScratchFinding.cases.Learned.make({ ended })
  )
  const header = A.isReadonlyArrayEmpty(state.experiments)
    ? ScratchFinding.cases.None.make({})
    : ScratchFinding.cases.Listed.make({ open: state.experiments.length })
  return A.flatten<ReadonlyArray<ReadonlyArray<ScratchFinding>>>([[header], open, learned])
})

/**
 * `scratch check`: no install inside an experiment, a note for each, every dependency accounted for, and then the
 * type-checker with the Effect diagnostics over every experiment. The type-checker runs on an empty scratchpad too.
 *
 * @category programs
 */
export const scratchCheck: {
  /**
   * Data-last. Recording a successful type check without experiments.
   *
   * **Example** (Recording a successful type check without experiments)
   *
   * ```ts
   * import { scratchCheck } from "./Scratch.task.ts"
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import * as Effect from "effect/Effect"
   * import { inTree } from "../../../test/support/tree.ts"
   *
   * const tree = { "scratchpad/package.json": '{"name":"scratchpad"}' }
   * const files = Effect.succeed([])
   *
   * const types = Effect.succeed({ code: 0, output: "" })
   * const findings = await Effect.runPromise(inTree(tree, scratchCheck(files)(types)))
   * O.getOrThrow(A.last(findings))._tag // => "Typed"
   * ```
   */
  (files: Listing): (types: Install) => Effect.Effect<ReadonlyArray<ScratchFinding>, RepoError, Repo>
  /**
   * Data-first. Reporting a failed scratchpad type check.
   *
   * **Example** (Reporting a failed scratchpad type check)
   *
   * ```ts
   * import { scratchCheck } from "./Scratch.task.ts"
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import * as Effect from "effect/Effect"
   * import { inTree } from "../../../test/support/tree.ts"
   *
   * const tree = { "scratchpad/package.json": '{"name":"scratchpad"}' }
   * const files = Effect.succeed([])
   *
   * const types = Effect.succeed({ code: 1, output: "Type mismatch" })
   * const findings = await Effect.runPromise(inTree(tree, scratchCheck(types, files)))
   * O.getOrThrow(A.last(findings))._tag // => "TypeErrors"
   * ```
   */
  (types: Install, files: Listing): Effect.Effect<ReadonlyArray<ScratchFinding>, RepoError, Repo>
} = dual(
  2,
  Effect.fn("Scratch.scratchCheck")(function* (
    types: Install,
    files: Listing
  ): Effect.fn.Return<ReadonlyArray<ScratchFinding>, RepoError, Repo> {
    const repo = yield* Repo
    const state = yield* reading()
    const problem: {
      (message: string): (where: string) => ScratchFinding
      (where: string, message: string): ScratchFinding
    } = dual(2, (where: string, message: string): ScratchFinding =>
      ScratchFinding.cases.Problem.make({ where, message })
    )
    // A diagnostic turned off, which no file may. Read in the files the
    // compiler itself says it reads, so a file it reaches by an import or through a linked folder is read here too,
    // whatever its folder is called, and a file it never loads (JavaScript, a cache nothing imports) is not.
    const program = yield* files
    // The scratchpad's own two configuration files are in every list the compiler gives. One without them is not the
    // list (the command failed, or its flag never reached the compiler), and a scan of it would pass with nothing read.
    // (One that is missing from the folder is named below, as a configuration file that is not there.)
    const own = yield* Effect.filter(
      A.map(["vite.config.ts", "vitest.config.ts"], (name) => repo.join(state.dir, name)),
      (file) => repo.exists(file),
      { concurrency: 1 }
    )
    const unlisted = A.filter(own, (file) => !A.contains(program, file))
    const listing = A.isReadonlyArrayNonEmpty(unlisted)
      ? [
          problem(
            `${scratchpad}/tsconfig.json`,
            `the type-checker's list of the files it reads lacks ${A.join(
              A.map(unlisted, (file) => repo.relative(file, repo.root)),
              " and "
            )}, which it always reads. So the list is not whole, and a line that turns a check off may stand in a file nobody read: run \`bun run types --listFilesOnly\` in ${scratchpad} and see what it prints (its \`types\` script is \`tsrs -p tsconfig.json\`)`
          )
        ]
      : []
    const inScratchpad = (file: string) => Str.startsWith(`${state.dir}/`)(file)
    const packages = yield* repo.workspaces
    // What a workspace's own check reads is what the `include` of one of its tsconfig files names: `src` and `test` for
    // most, only `test` for one with no `src`, some folders of `src` for the app. A file elsewhere in its folder, a
    // `test` folder no project of it includes among them, is held by nothing.
    const included = yield* Effect.forEach(packages, (workspace) => includedBy(workspace.dir), { concurrency: 1 })
    const workspaces = A.flatten(included)
    // A library's file is one inside a package an install put in a `node_modules`: the folder after the last
    // `node_modules` of its path (two folders for a scoped name) holds a package.json. A file somebody wrote in a folder
    // of that name is the experiment's.
    const installed: (file: string) => Effect.Effect<boolean, RepoError> = (file) => {
      const segments = Str.split("/")(file)
      return O.match(
        A.findLastIndex(segments, (segment) => segment === "node_modules"),
        {
          onNone: () => Effect.succeed(false),
          onSome: (index) => {
            const scoped = O.exists(A.get(segments, index + 1), Str.startsWith("@"))
            const folder = A.take(segments, index + (scoped ? 3 : 2))
            return folder.length === segments.length
              ? Effect.succeed(false)
              : repo.exists(repo.join(A.join(folder, "/"), "package.json"))
          }
        }
      )
    }
    // Outside the scratchpad, a file one of the repository's workspaces includes in a project of its own is that
    // package's own, held by its own check; any other file an experiment reached (one loose in the repository, beside a package.json of its own, or
    // outside the repository) is the experiment's.
    const ours = yield* Effect.filter(
      A.filter(
        A.dedupe(program),
        (file) =>
          inScratchpad(file) ||
          !A.some(workspaces, (held) => (Str.endsWith("/")(held) ? Str.startsWith(held)(file) : held === file))
      ),
      (file) => Effect.map(installed(file), (library) => !library),
      { concurrency: 1 }
    )
    const code = A.sort(
      A.map(ours, (file) => repo.relative(file, repo.root)),
      Order.String
    )
    const turnedOff = yield* Effect.forEach(
      code,
      (path) =>
        Effect.map(repo.text(repo.join(repo.root, path)), (text) =>
          A.flatten([
            A.map(diagnosticLines(text), (line) =>
              problem(
                `${path}:${line}`,
                `turns an Effect diagnostic off. No file may: remove the line and fix what the diagnostic then says (an event or a rejection is built with \`.make\`, which the prover reads)`
              )
            ),
            A.map(uncheckedLines(path)(text), (line) =>
              problem(
                `${path}:${line}`,
                `names \`${noCheck}\`, which turns the type-checker and every Effect diagnostic off for a whole file. No file of the scratchpad may hold it: remove the line and fix what the type-checker then says`
              )
            ),
            A.map(ignoredLines(path)(text), (line) =>
              problem(
                `${path}:${line}`,
                `names \`${ignore}\`, which hides a type error on the next line and keeps hiding it after the code is fixed. Fix the error, or, where the experiment shows that a wrong call does not compile, write \`${expectError}\`, which fails by itself once the error is gone`
              )
            ),
            A.map(leakingLines(text), (line) =>
              problem(
                `${path}:${line}`,
                `names a comment that silences the \`leakingRequirements\` diagnostic (${A.join(
                  A.map(leakingComments, (comment) => `\`${comment}\``),
                  " or "
                )}). No file of the scratchpad may: give the service what it needs in its Layer, so no method requires it`
              )
            )
          ])
        ),
      { concurrency: 1 }
    )
    const testFile = /\.(?:test\.tsx?|types\.ts)$/
    const outsideExperiments = A.map(
      A.filter(
        code,
        (path) =>
          Str.startsWith(`${scratchpad}/`)(path) &&
          !A.some(state.experiments, (experiment) =>
            Str.startsWith(`${scratchpad}/experiments/${experiment.slug}/`)(path)
          ) &&
          testFile.test(path)
      ),
      (path) => problem(path, "put this test under its experiment's test/ folder")
    )
    const perExperiment = A.flatMap(state.experiments, (experiment) => {
      const where = `${scratchpad}/experiments/${experiment.slug}`
      const nested = A.filter(experiment.paths, (path) => {
        const segments = Str.split("/")(path)
        return (
          A.contains(
            installs,
            O.getOrElse(A.last(segments), () => "")
          ) || O.contains(A.last(segments), "node_modules")
        )
      })
      const misplaced = A.filter(experiment.paths, (path) => testFile.test(path) && !Str.startsWith("test/")(path))
      return A.appendAll(
        [
          ...A.map(misplaced, (path) =>
            problem(`${where}/${path}`, "put this test under the experiment's test/ folder")
          ),
          ...A.map(nested, (path) =>
            problem(
              `${where}/${path}`,
              "an experiment has no install of its own: a library goes in the scratchpad's package.json and is named in the experiment's NOTE.md (`libraries:`). Remove this"
            )
          )
        ],
        O.isSome(experiment.note)
          ? []
          : [
              problem(
                `${where}/NOTE.md`,
                `is missing or does not read as a note: it starts with status: open, started: a day, template: one of ${A.join(Template.literals, ", ")}, and libraries: (empty, or names separated by commas), between two lines of ---`
              )
            ]
      )
    })

    // A library of the scratchpad is an experiment's own: one the root's install already has (effect, react, a package
    // of the repository) comes from the root, as it is, and a second copy would be a second of it beside the packages'.
    const fromRoot = (name: string) => repo.exists(repo.join(repo.root, "node_modules", name, "package.json"))
    const named = A.flatMap(state.experiments, (experiment) =>
      O.match(experiment.note, {
        onNone: () => A.empty<{ readonly library: string; readonly slug: string }>(),
        onSome: (note) => A.map(note.libraries, (library) => ({ library, slug: experiment.slug }))
      })
    )
    const dependencies = declaredDependencies(state.manifest)
    const declared = R.toEntries(dependencies)
    const shared = yield* Effect.filter(
      A.map(declared, ([dependency]) => dependency),
      (dependency) => Effect.map(fromRoot(dependency), (installed) => installed || RootOwnedName.is(dependency)),
      { concurrency: 1 }
    )
    const sharedProblems = A.map(shared, (dependency) =>
      problem(
        `${scratchpad}/package.json`,
        `\`${dependency}\` comes from the root's install: an experiment imports it as the packages do. Remove it here (\`bun remove --cwd ${scratchpad} ${dependency}\`), so there is one copy`
      )
    )
    const unaccounted = A.map(
      A.filter(
        declared,
        ([dependency]) => !A.contains(shared, dependency) && !A.some(named, (one) => one.library === dependency)
      ),
      ([dependency]) =>
        problem(
          `${scratchpad}/package.json`,
          `\`${dependency}\` is a library no experiment's NOTE.md names (\`libraries:\`): name the experiment that needs it, or remove it`
        )
    )
    // The scratchpad's own lockfile is committed: bun writes it with the first library.
    const lockfile = repo.join(state.dir, "bun.lock")
    const hasLockfile = yield* repo.exists(lockfile)
    const unlocked =
      A.isReadonlyArrayNonEmpty(declared) && !hasLockfile
        ? [problem(`${scratchpad}/package.json`, missingLockfile)]
        : []
    // Its configuration is the CLI's (scratch new writes it): a file that differs would be read by nothing that checks it.
    const configs = yield* Effect.forEach(
      A.filter(scratchpadFiles, (file) => file.name !== "package.json"),
      Effect.fnUntraced(function* (file): Effect.fn.Return<ReadonlyArray<ScratchFinding>, RepoError> {
        const absolute = repo.join(state.dir, file.name)
        const there = yield* repo.exists(absolute)
        const text = there ? yield* repo.text(absolute) : ""
        return text === file.text
          ? A.empty<ScratchFinding>()
          : [
              problem(
                `${scratchpad}/${file.name}`,
                there
                  ? "differs from what the CLI writes (packages/tooling/tool/cli/src/commands/Scratch/ScratchFiles.data.ts): change both together"
                  : "is missing: `bun run beep scratch new` writes it"
              )
            ]
      }),
      { concurrency: 1 }
    )
    // Its scripts are the CLI's too: the type-check and the list of the files it reads are both `bun run types` there,
    // so a `types` script that says something else is another check, and its list another program's.
    const written = R.toEntries(state.manifest.scripts)
    const cliScripts = A.flatMap(
      O.toArray(A.findFirst(scratchpadFiles, (file) => file.name === "package.json")),
      (file) =>
        A.flatMap(O.toArray(ScratchPackage.FromJson.decodeOption(file.text)), ({ scripts }) => R.toEntries(scripts))
    )
    const scripts = A.flatMap(cliScripts, ([script, command]) => {
      const found = A.findFirst(written, ([name]) => name === script)
      return O.exists(found, ([, theirs]) => theirs === command)
        ? []
        : [
            problem(
              `${scratchpad}/package.json`,
              `its \`${script}\` script is ${O.match(found, {
                onNone: () => "missing",
                onSome: ([, theirs]) => `\`${theirs}\``
              })}, not \`${command}\` as the CLI writes it (packages/tooling/tool/cli/src/commands/Scratch/ScratchFiles.data.ts): the scratchpad's checks run through its scripts, so change both together`
            )
          ]
    })
    const undeclared = A.map(
      A.filter(named, (one) => !R.has(dependencies, one.library)),
      (one) =>
        problem(
          `${scratchpad}/experiments/${one.slug}/NOTE.md`,
          `names the library \`${one.library}\`, which is not in the scratchpad's package.json: add it there (\`bun add --cwd ${scratchpad} ${one.library}\`), or take it out of the note`
        )
    )
    const problems = A.flatten([
      perExperiment,
      outsideExperiments,
      listing,
      A.flatten(turnedOff),
      sharedProblems,
      unaccounted,
      undeclared,
      unlocked,
      A.flatten(configs),
      scripts
    ])
    const structure = A.isArrayNonEmpty(problems)
      ? A.prepend<ScratchFinding, ScratchFinding>(
          problems,
          ScratchFinding.cases.Refused.make({ problems: problems.length })
        )
      : A.of<ScratchFinding>(
          ScratchFinding.cases.Kept.make({ experiments: state.experiments.length, dependencies: declared.length })
        )
    // The type-checker runs on an empty scratchpad too: its own configuration files are in the project.
    const typed = yield* types
    return A.append<ScratchFinding, ScratchFinding>(
      structure,
      typed.code === 0
        ? ScratchFinding.cases.Typed.make({ experiments: state.experiments.length })
        : ScratchFinding.cases.TypeErrors.make({ output: typed.output })
    )
  })
)

/** Libraries that no other experiment needs after this one ends. */
const leavingLibraries = ({
  experiment,
  state
}: {
  readonly experiment: Experiment
  readonly state: Reading
}): ReadonlyArray<string> => {
  // The libraries only this experiment named go with it.
  const own = O.match(experiment.note, { onNone: () => A.empty<string>(), onSome: (note) => note.libraries })
  const librariesOf = (note: O.Option<Note>): ReadonlyArray<string> =>
    O.match(note, { onNone: () => A.empty<string>(), onSome: (found) => found.libraries })
  const others = A.flatMap(state.experiments, (one) => (one.slug === experiment.slug ? [] : librariesOf(one.note)))
  return A.filter(own, (library) => !A.contains(others, library))
}

/** Appends the experiment's ending to the log, creating it when absent. */
const appendEnding = Effect.fn("Scratch.appendEnding")(function* ({
  dir,
  ended
}: {
  readonly dir: string
  readonly ended: Ended
}): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const logFile = repo.join(dir, "LOG.md")
  const hasLog = yield* repo.exists(logFile)
  const log = hasLog ? yield* repo.text(logFile) : "# What the experiments taught\n\n"
  yield* repo.write(logFile, `${Str.endsWith("\n")(log) ? log : `${log}\n`}${logLine(ended)}\n`)
})

/** Checks that a graduation names existing code outside the scratchpad. */
const verifyGraduation = Effect.fn("Scratch.verifyGraduation")(function* (
  to: O.Option<string>
): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  if (O.isSome(to)) {
    const target = repo.join(repo.root, to.value)
    if (!GraduationPath.is(to.value) || !(yield* repo.exists(target))) {
      return yield* refuse(
        to.value,
        `an experiment graduates to where its code now is: a file or folder of this repository outside the scratchpad, with no space in its path. ${to.value} is not one. Move the code first, then graduate`
      )
    }
  }
})

/** The experiment names, or the word for an empty scratchpad. */
const openExperiments = (experiments: ReadonlyArray<Experiment>): string =>
  A.isReadonlyArrayEmpty(experiments)
    ? "none"
    : A.join(
        A.map(experiments, (one) => one.slug),
        ", "
      )

/** Refreshes installed dependencies after the manifest has changed. */
const finishRemoval = Effect.fn("Scratch.finishRemoval")(function* ({
  install,
  where,
  leaving
}: {
  readonly install: Install
  readonly where: string
  readonly leaving: ReadonlyArray<string>
}): Effect.fn.Return<void, RepoError, Repo> {
  const installed = yield* install
  if (installed.code !== 0) {
    return yield* refuse(
      "bun install",
      `${where} is deleted and logged, and ${A.join(leaving, ", ")} is out of the scratchpad's package.json, but \`bun install\` did not finish:\n${installed.output}`
    )
  }
})

/**
 * `scratch graduate` and `scratch drop`: the experiment's folder is deleted, the libraries only it named leave the
 * scratchpad's package.json, and one line of what was learned is appended to the log.
 *
 * @category programs
 */
export const scratchEnd: {
  /**
   * Data-last. Keeping an experiment until it records what was learned.
   *
   * **Example** (Keeping an experiment until it records what was learned)
   *
   * ```ts
   * import { scratchEnd } from "./Scratch.task.ts"
   * import * as Effect from "effect/Effect"
   * import { inTree } from "../../../test/support/tree.ts"
   * import * as O from "effect/Option"
   *
   * const install = Effect.succeed({ code: 0, output: "" })
   * const options = { name: "labels", to: O.none<string>(), learned: "Preserve the printed label." }
   *
   * const tree = { "scratchpad/package.json": '{"name":"scratchpad"}', "scratchpad/experiments/labels/sample.ts": "export {}" }
   * const failure = await Effect.runPromise(inTree(tree, Effect.flip(scratchEnd(install)({ ...options, learned: "" }))))
   * failure.message // => "say what was learned, in one line (--learned): it is all that stays of the experiment"
   * ```
   */
  (
    install: Install
  ): (options: {
    readonly name: string
    readonly to: O.Option<string>
    readonly learned: string
  }) => Effect.Effect<ReadonlyArray<ScratchFinding>, RepoError, Repo>
  /**
   * Data-first. Naming an experiment that is already gone.
   *
   * **Example** (Naming an experiment that is already gone)
   *
   * ```ts
   * import { scratchEnd } from "./Scratch.task.ts"
   * import * as Effect from "effect/Effect"
   * import { inTree } from "../../../test/support/tree.ts"
   * import * as O from "effect/Option"
   *
   * const install = Effect.succeed({ code: 0, output: "" })
   * const options = { name: "labels", to: O.none<string>(), learned: "Preserve the printed label." }
   *
   * const tree = { "scratchpad/package.json": '{"name":"scratchpad"}' }
   * const failure = await Effect.runPromise(inTree(tree, Effect.flip(scratchEnd(options, install))))
   * failure.path // => "scratchpad/experiments/labels"
   * ```
   */
  (
    options: { readonly name: string; readonly to: O.Option<string>; readonly learned: string },
    install: Install
  ): Effect.Effect<ReadonlyArray<ScratchFinding>, RepoError, Repo>
} = dual(
  2,
  Effect.fn("Scratch.scratchEnd")(function* (
    options: { readonly name: string; readonly to: O.Option<string>; readonly learned: string },
    install: Install
  ): Effect.fn.Return<ReadonlyArray<ScratchFinding>, RepoError, Repo> {
    const repo = yield* Repo
    const state = yield* reading()
    const slug = options.name
    const where = `${scratchpad}/experiments/${slug}`
    const experiment = A.findFirst(state.experiments, (one) => one.slug === slug)
    if (O.isNone(experiment)) {
      return yield* refuse(where, `${where} is not there. Open: ${openExperiments(state.experiments)}`)
    }
    const learned = collapsedLine(options.learned)
    if (Str.isEmpty(learned)) {
      return yield* refuse(
        where,
        "say what was learned, in one line (--learned): it is all that stays of the experiment"
      )
    }
    const to = O.map(options.to, (path) => repo.relative(repo.resolve(path), repo.root))
    yield* verifyGraduation(to)
    const ending = O.match(to, {
      onNone: () => Ending.cases.Dropped.make({}),
      onSome: (path) => Ending.cases.Graduated.make({ to: path })
    })
    const day = yield* today
    const ended = Ended.make({ day, name: slug, ending, learned })

    const leaving = leavingLibraries({ experiment: experiment.value, state })
    const without = (entries: ReadonlyArray<readonly [string, string]>) =>
      A.filter(entries, ([key]) => !A.contains(leaving, key))
    const manifestText = withBlock(withBlock(state.manifestText, "dependencies", without), "devDependencies", without)
    const removed = manifestText !== state.manifestText
    if (removed) yield* repo.write(state.manifestFile, manifestText)

    const files = A.filter(experiment.value.paths, (path) => !ownState(path) && /\.[A-Za-z0-9]+$/.test(path)).length
    yield* repo.remove(experiment.value.folder)
    yield* appendEnding({ dir: state.dir, ended })
    if (removed) yield* finishRemoval({ install, where, leaving })
    return A.of<ScratchFinding>(ScratchFinding.cases.Over.make({ ended, files, libraries: removed ? leaving : [] }))
  })
)
