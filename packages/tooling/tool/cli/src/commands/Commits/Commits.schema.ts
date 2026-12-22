/**
 * The vocabulary of a commit: the class of each path it changed, the change classes of its `Change-Class` trailer,
 * the goal step of its `Advances` trailer, and the commits of a log. The census and the commit commands read this
 * one module.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { readerOf } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The kind of change a commit made, the value of its `Change-Class` trailer
 *
 * **Details**
 *
 * Fifteen classes, each with the checks a change of it needs. Every class but `doc-comment` is
 * derived from a changed path's `PathClass`; `doc-comment` (a doc block in source, every changed line a comment) is the
 * one an author adds, since a path cannot show it.
 *
 * @see {@link ChangeClass.Encoded} for the input alternatives including `"decision"` and `"packet"`
 * @see {@link PathClass} for the classes assigned to individual paths
 * @category models
 */
// literal-case: the values of the Change-Class commit trailer, written in lowercase in commit messages as git trailers are
export const ChangeClass = LiteralKit([
  "decision",
  "packet",
  "guidance",
  "docs",
  "doc-comment",
  "schema",
  "ui",
  "logic",
  "test",
  "migration",
  "tooling",
  "generated",
  "build",
  "scratch",
  "other"
]).pipe(
  $I.annotate("ChangeClass", {
    description: "The kind of change a commit made, the value of its `Change-Class` trailer"
  })
)

export type ChangeClass = typeof ChangeClass.Type

export declare namespace ChangeClass {
  /**
   * `ChangeClass` encodes as one of its fifteen names.
   *
   * @see {@link ChangeClass} for the schema that distinguishes the cases including `"decision"` and `"packet"`
   * @category models
   */
  export type Encoded =
    | "decision"
    | "packet"
    | "guidance"
    | "docs"
    | "doc-comment"
    | "schema"
    | "ui"
    | "logic"
    | "test"
    | "migration"
    | "tooling"
    | "generated"
    | "build"
    | "scratch"
    | "other"
}

/**
 * The class of a changed path: what kind of file it is to a check that has to run for it
 *
 * **Details**
 *
 * The class of one path a commit changed, read from the path alone: a
 * decision, the rest of a packet, an agent's guidance, a generated file, other documentation, the scratchpad, a CI
 * workflow, a dependency, a configuration file, a migration, a test, a screen, a schema, the repository's tooling,
 * other source, or anything else. The first that fits is the one: a test of a screen is a test.
 *
 * @see {@link PathClass.Encoded} for the input alternatives including `"Decision"` and `"Packet"`
 * @category models
 */
export const PathClass = LiteralKit([
  "Decision",
  "Packet",
  "Agent",
  "Generated",
  "Docs",
  "Scratch",
  "Ci",
  "Dependency",
  "Config",
  "Migration",
  "Test",
  "Ui",
  "Schema",
  "Tooling",
  "Source",
  "Other"
]).pipe(
  $I.annotate("PathClass", {
    description: "The class of a changed path: what kind of file it is to a check that has to run for it"
  }),
  withStatics((schema) => ({
    /**
     * Whether a check of code has to run for a path of the class: false for documents, guidance and the scratchpad.
     *
     * @category predicates
     */
    isCode: schema.match({
      Decision: () => false,
      Packet: () => false,
      Agent: () => false,
      Generated: () => true,
      Docs: () => false,
      Scratch: () => false,
      Ci: () => true,
      Dependency: () => true,
      Config: () => true,
      Migration: () => true,
      Test: () => true,
      Ui: () => true,
      Schema: () => true,
      Tooling: () => true,
      Source: () => true,
      Other: () => true
    }),
    /**
     * The change class a path of the class gives a commit: a dependency, configuration and a CI workflow are all
     * `build`, other source is `logic`, an agent's guidance is `guidance`.
     *
     * @category getters
     */
    changeClass: schema.match({
      Decision: (): ChangeClass => "decision",
      Packet: (): ChangeClass => "packet",
      Agent: (): ChangeClass => "guidance",
      Generated: (): ChangeClass => "generated",
      Docs: (): ChangeClass => "docs",
      Scratch: (): ChangeClass => "scratch",
      Ci: (): ChangeClass => "build",
      Dependency: (): ChangeClass => "build",
      Config: (): ChangeClass => "build",
      Migration: (): ChangeClass => "migration",
      Test: (): ChangeClass => "test",
      Ui: (): ChangeClass => "ui",
      Schema: (): ChangeClass => "schema",
      Tooling: (): ChangeClass => "tooling",
      Source: (): ChangeClass => "logic",
      Other: (): ChangeClass => "other"
    })
  }))
)

export type PathClass = typeof PathClass.Type

export declare namespace PathClass {
  /**
   * `PathClass` encodes as one of its sixteen names.
   *
   * @see {@link PathClass} for the schema that distinguishes the cases including `"Decision"` and `"Packet"`
   * @category models
   */
  export type Encoded =
    | "Decision"
    | "Packet"
    | "Agent"
    | "Generated"
    | "Docs"
    | "Scratch"
    | "Ci"
    | "Dependency"
    | "Config"
    | "Migration"
    | "Test"
    | "Ui"
    | "Schema"
    | "Tooling"
    | "Source"
    | "Other"
}

/**
 * A commit of a log: the commit, its day, its subject and the paths it changed
 *
 * **Details**
 *
 * One record of a log written `--format=%x1e%H%x09%cs%x09%s --name-only`: the commit, the day it was committed as
 * `YYYY-MM-DD`, its subject, and each path it changed, none for a commit that changed no file.
 *
 * @see {@link LoggedCommit.Encoded} for fields such as `commit` and `day`
 * @see {@link LoggedCommits} for how to decode a sequence of log entries
 * @category models
 */
export class LoggedCommit extends S.Class<LoggedCommit, { readonly brand: unique symbol }>($I.id("LoggedCommit"))(
  {
    commit: S.String.pipe(S.annotateKey({ description: "The commit" })),
    day: S.String.pipe(S.annotateKey({ description: "The day it was committed, as YYYY-MM-DD" })),
    subject: S.String.pipe(S.annotateKey({ description: "Its subject, the first line of its message" })),
    paths: S.Array(S.String).pipe(S.annotateKey({ description: "Each path it changed, from the repository's root" }))
  },
  { description: "A commit of a log: the commit, its day, its subject and the paths it changed" }
) {}

export declare namespace LoggedCommit {
  /**
   * The encoded form accepted by the `LoggedCommit` schema, with `commit`, `day`, `subject`, `paths`.
   *
   * @see {@link LoggedCommit} for the schema that checks fields such as `commit` and `day`
   * @category models
   */
  export interface Encoded {
    readonly commit: string
    readonly day: string
    readonly subject: string
    readonly paths: ReadonlyArray<string>
  }
}

/** The record separator the log is written with, before each commit's header line. */
const separator = "\u001e"

/** One record of the log: its header line, split at tabs, then the paths on the lines after it. */
const commitOf = (record: string): O.Option<LoggedCommit.Encoded> => {
  const lines = A.filter(Str.split("\n")(record), Str.isNonEmpty)
  return O.flatMap(A.head(lines), (header) => {
    const [commit, day = "", ...rest] = Str.split("\t")(header)
    return Str.isEmpty(commit)
      ? O.none()
      : O.some({ commit, day, subject: A.join(rest, "\t"), paths: A.drop(lines, 1) })
  })
}

/**
 * The commits of a log, each with the paths it changed
 *
 * **Details**
 *
 * The commits of a log written `--format=%x1e%H%x09%cs%x09%s --name-only`, cut at the record separator; encoded,
 * each as its record.
 *
 * @see {@link LoggedCommits.Encoded} for the logged commits supplied as a string
 * @see {@link LoggedCommit} for the record decoded from each entry
 * @category models
 */
export const LoggedCommits = S.String.pipe(
  S.decodeTo(S.Array(LoggedCommit), {
    decode: SchemaGetter.transform((text: string) => A.getSomes(A.map(Str.split(separator)(text), commitOf))),
    encode: SchemaGetter.transform((commits: ReadonlyArray<LoggedCommit.Encoded>) =>
      A.join(
        A.map(
          commits,
          ({ commit, day, subject, paths }) =>
            `${separator}${commit}\t${day}\t${subject}\n\n${A.join(
              A.map(paths, (path) => `${path}\n`),
              ""
            )}`
        ),
        ""
      )
    )
  }),
  $I.annotate("LoggedCommits", { description: "The commits of a log, each with the paths it changed" })
)

export type LoggedCommits = typeof LoggedCommits.Type

export declare namespace LoggedCommits {
  /**
   * The encoded value of `LoggedCommits`, written out.
   *
   * @see {@link LoggedCommits} for the schema that checks the logged commits supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Reads a `--format=%x1e%H%x09%cs%x09%s --name-only` log through `LoggedCommits`.
 *
 * @category converting
 */
export const readLoggedCommits = readerOf({ codec: LoggedCommits, name: "LoggedCommits" })

/**
 * The value of a `Change-Class` trailer: the change classes a commit made, written apart by commas
 *
 * **Details**
 *
 * Read from `logic, build` into `["logic", "build"]`, each name trimmed and an empty one dropped; a name that is not a
 * `ChangeClass` refuses the whole trailer. Written back with `, ` between the names.
 *
 * **Example** (A trailer's value read into its classes)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { ChangeClasses } from "./Commits.schema.ts"
 *
 * S.decodeOption(ChangeClasses)("logic, build") // => O.some(["logic", "build"] as const)
 * ```
 *
 * @see {@link ChangeClasses.Encoded} for the change classes supplied as a string
 * @see {@link ChangeClass} for the accepted class names
 * @category models
 */
export const ChangeClasses = S.String.pipe(
  S.decodeTo(S.Array(S.String), {
    decode: SchemaGetter.transform((text: string) => A.filter(A.map(Str.split(",")(text), Str.trim), Str.isNonEmpty)),
    encode: SchemaGetter.transform((names: ReadonlyArray<string>) => A.join(names, ", "))
  }),
  S.decodeTo(S.Array(ChangeClass), SchemaTransformation.passthroughSupertype()),
  $I.annotate("ChangeClasses", {
    description: "The value of a `Change-Class` trailer: the change classes a commit made, written apart by commas"
  })
)

export type ChangeClasses = typeof ChangeClasses.Type

export declare namespace ChangeClasses {
  /**
   * The encoded value of `ChangeClasses`, the trailer's value as written.
   *
   * @see {@link ChangeClasses} for the schema that checks the change classes supplied as a string
   * @category models
   */
  export type Encoded = string
}

/** A goal's slug: lowercase words joined by hyphens, the name of its folder under `goals/`. */
const GoalSlug = S.String.check(S.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { expected: "a goal's slug" }))

/** A step of a goal's plan, as its `PLAN.md` numbers it: `4`, or `3b`. */
const StepName = S.String.check(S.isPattern(/^[0-9]+[a-z]?$/, { expected: "a step of a plan" }))

/**
 * A goal, and the step of its plan when one is named
 *
 * @see {@link GoalStep.Encoded} for the `goal` and `step` fields
 * @category models
 */
export class GoalStep extends S.Class<GoalStep, { readonly brand: unique symbol }>($I.id("GoalStep"))(
  {
    goal: GoalSlug.pipe(S.annotateKey({ description: "The goal's slug, its folder under goals/" })),
    step: S.Option(StepName).pipe(S.annotateKey({ description: "The step of its plan, none for the goal as a whole" }))
  },
  { description: "A goal, and the step of its plan when one is named" }
) {}

export declare namespace GoalStep {
  /**
   * The encoded form accepted by the `GoalStep` schema, with `goal` and `step`.
   *
   * @see {@link GoalStep} for the schema that checks the `goal` and `step` fields
   * @category models
   */
  export interface Encoded {
    readonly goal: string
    readonly step: O.Option<string>
  }
}

/** The goal a trailer's value names, and the step after its `#`; for any other form, an empty goal no slug fits. */
const goalStepOf = (text: string): GoalStep.Encoded =>
  O.match(Str.match(/^goals\/([^/#]+)(?:#(.+))?$/)(Str.trim(text)), {
    onNone: () => ({ goal: "", step: O.none() }),
    onSome: (found) => ({ goal: found[1] ?? "", step: O.fromNullishOr(found[2]) })
  })

/**
 * The value of an `Advances` trailer: the goal a commit advances, and the step of its plan when one is named
 *
 * **Details**
 *
 * Written as a decision's `decides:` is: the folder `goals` and the goal's slug, then `#` and the step when one is
 * named. Whether the goal and the step exist is the commit check's to ask; this reads only the form.
 *
 * **Example** (A trailer's value read into its goal and step)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { Advances } from "./Commits.schema.ts"
 *
 * O.map(S.decodeOption(Advances)("goals/commit-record#1"), (one) => one.goal) // => O.some("commit-record")
 * ```
 *
 * @see {@link Advances.Encoded} for the advances supplied as a string
 * @see {@link GoalStep} for the goal and optional step decoded from the trailer
 * @category models
 */
export const Advances = S.String.pipe(
  S.decodeTo(GoalStep, {
    decode: SchemaGetter.transform(goalStepOf),
    encode: SchemaGetter.transform(({ goal, step }: GoalStep.Encoded) =>
      O.match(step, { onNone: () => `goals/${goal}`, onSome: (one) => `goals/${goal}#${one}` })
    )
  }),
  $I.annotate("Advances", {
    description:
      "The value of an `Advances` trailer: the goal a commit advances, and the step of its plan when one is named"
  })
)

export type Advances = typeof Advances.Type

export declare namespace Advances {
  /**
   * The encoded value of `Advances`, the trailer's value as written.
   *
   * @see {@link Advances} for the schema that checks the advances supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The type a conventional header may declare
 *
 * @see {@link ConventionalType.Encoded} for the input alternatives including `"feat"` and `"fix"`
 * @category models
 */
// literal-case: the types of a conventional commit header, written in lowercase as every commit message writes them
export const ConventionalType = LiteralKit([
  "feat",
  "fix",
  "docs",
  "style",
  "refactor",
  "perf",
  "test",
  "build",
  "ci",
  "chore",
  "revert"
]).pipe($I.annotate("ConventionalType", { description: "The type a conventional header may declare" }))

export type ConventionalType = typeof ConventionalType.Type

export declare namespace ConventionalType {
  /**
   * `ConventionalType` encodes as one of its eleven names.
   *
   * @see {@link ConventionalType} for the schema that distinguishes the cases including `"feat"` and `"fix"`
   * @category models
   */
  export type Encoded =
    | "feat"
    | "fix"
    | "docs"
    | "style"
    | "refactor"
    | "perf"
    | "test"
    | "build"
    | "ci"
    | "chore"
    | "revert"
}

/**
 * The header of a commit's message as commitlint's parser reads it: its type, its scope, its subject
 *
 * @see {@link CommitHeader.Encoded} for fields such as `type` and `scope`
 * @category models
 */
export class CommitHeader extends S.Class<CommitHeader, { readonly brand: unique symbol }>($I.id("CommitHeader"))(
  {
    type: S.Option(S.String).pipe(S.annotateKey({ description: "The declared type, none for a header with no type" })),
    scope: S.Option(S.String).pipe(S.annotateKey({ description: "The declared scope, none when none is written" })),
    subject: S.String.pipe(S.annotateKey({ description: "The first line of the message" }))
  },
  { description: "The header of a commit's message as commitlint's parser reads it: its type, its scope, its subject" }
) {}

export declare namespace CommitHeader {
  /**
   * The encoded form accepted by the `CommitHeader` schema, with `type`, `scope` and `subject`.
   *
   * @see {@link CommitHeader} for the schema that checks fields such as `type` and `scope`
   * @category models
   */
  export interface Encoded {
    readonly type: O.Option<string>
    readonly scope: O.Option<string>
    readonly subject: string
  }
}

/**
 * A commit the check reads: its message, its two trailers' values as written, and the paths it changed
 *
 * @see {@link MessagedCommit.Encoded} for fields such as `commit` and `message`
 * @category models
 */
export class MessagedCommit extends S.Class<MessagedCommit, { readonly brand: unique symbol }>($I.id("MessagedCommit"))(
  {
    commit: S.String.pipe(S.annotateKey({ description: "The commit" })),
    message: S.String.pipe(S.annotateKey({ description: "Its whole message" })),
    changeClass: S.Option(S.String).pipe(
      S.annotateKey({ description: "Its Change-Class trailer's value, none when it has none" })
    ),
    advances: S.Option(S.String).pipe(
      S.annotateKey({ description: "Its Advances trailer's value, none when it has none" })
    ),
    paths: S.Array(S.String).pipe(S.annotateKey({ description: "Each path it changed, from the repository's root" }))
  },
  {
    description: "A commit the check reads: its message, its two trailers' values as written, and the paths it changed"
  }
) {}

export declare namespace MessagedCommit {
  /**
   * The encoded form accepted by the `MessagedCommit` schema.
   *
   * @see {@link MessagedCommit} for the schema that checks fields such as `commit` and `message`
   * @category models
   */
  export interface Encoded {
    readonly commit: string
    readonly message: string
    readonly changeClass: O.Option<string>
    readonly advances: O.Option<string>
    readonly paths: ReadonlyArray<string>
  }
}

/** The separator between the fields of one commit's record. */
const fieldSeparator = "\u001f"

/** The end of each path `git log -z` writes, unquoted; the paths begin after one of them and a line break. */
const pathEnd = "\u0000"

/** The paths of a record, without the NUL and line break `git log -z` writes before the first. */
const pathsOf = (field: string): string =>
  Str.startsWith(`${pathEnd}\n`)(field) ? Str.slice(Str.length(pathEnd) + 1)(field) : field

/** A trailer's value as git wrote it: none when the commit has no such trailer. */
const trailerOf = (field: string): O.Option<string> => O.filter(O.some(Str.trim(field)), Str.isNonEmpty)

/** One record of the log: the commit, its message, the two trailers, then the paths on the lines after them. */
const messagedOf = (record: string): O.Option<MessagedCommit.Encoded> => {
  const [commit, message = "", changeClass = "", advances = "", paths = ""] = Str.split(fieldSeparator)(record)
  return Str.isEmpty(commit)
    ? O.none()
    : O.some({
        commit,
        message: Str.trim(message),
        changeClass: trailerOf(changeClass),
        advances: trailerOf(advances),
        paths: A.filter(Str.split(pathEnd)(pathsOf(paths)), Str.isNonEmpty)
      })
}

/**
 * The format `git log -z --name-only` writes `MessagedCommits` in: the commit, its message and its two trailers'
 * values, each field ended by the unit separator; the paths follow, unquoted, each ended by a NUL.
 *
 * @category constants
 */
export const messagedFormat =
  "--format=%x1e%H%x1f%B%x1f%(trailers:key=Change-Class,valueonly,separator=%x2C)%x1f%(trailers:key=Advances,valueonly,separator=%x2C)%x1f"

/** Encodes one `-z` log record: unit-separated fields followed by NUL-terminated unquoted paths. */
const encodeZRecord = (input: {
  readonly fields: ReadonlyArray<string>
  readonly paths: ReadonlyArray<string>
}): string =>
  `${separator}${A.join(input.fields, fieldSeparator)}${fieldSeparator}${pathEnd}\n${A.join(
    A.map(input.paths, (path) => `${path}${pathEnd}`),
    ""
  )}`

/** The decode/encode transforms for a `-z` log codec split on `separator`. */
const zLogTransforms = <E>(input: {
  readonly decodeOne: (record: string) => O.Option<E>
  readonly encodeOne: (item: E) => { readonly fields: ReadonlyArray<string>; readonly paths: ReadonlyArray<string> }
}) => ({
  decode: SchemaGetter.transform((text: string) => A.getSomes(A.map(Str.split(separator)(text), input.decodeOne))),
  encode: SchemaGetter.transform((commits: ReadonlyArray<E>) =>
    A.join(
      A.map(commits, (commit) => encodeZRecord(input.encodeOne(commit))),
      ""
    )
  )
})

/**
 * The commits of a log, each with its message, its trailers and the paths it changed
 *
 * **Details**
 *
 * Read from a log written with `-z` in `messagedFormat`, cut at the record separator; encoded, each as its record.
 *
 * @see {@link MessagedCommits.Encoded} for the messaged commits supplied as a string
 * @see {@link MessagedCommit} for the record decoded for each commit
 * @category models
 */
export const MessagedCommits = S.String.pipe(
  S.decodeTo(
    S.Array(MessagedCommit),
    zLogTransforms<MessagedCommit.Encoded>({
      decodeOne: messagedOf,
      encodeOne: ({ commit, message, changeClass, advances, paths }) => ({
        fields: [commit, message, O.getOrElse(changeClass, () => ""), O.getOrElse(advances, () => "")],
        paths
      })
    })
  ),
  $I.annotate("MessagedCommits", {
    description: "The commits of a log, each with its message, its trailers and the paths it changed"
  })
)

export type MessagedCommits = typeof MessagedCommits.Type

export declare namespace MessagedCommits {
  /**
   * The encoded value of `MessagedCommits`, the log as git wrote it.
   *
   * @see {@link MessagedCommits} for the schema that checks the messaged commits supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Reads a log written in `messagedFormat` through `MessagedCommits`.
 *
 * @category converting
 */
export const readMessagedCommits = readerOf({ codec: MessagedCommits, name: "MessagedCommits" })

/**
 * A goal and the steps its plan numbers
 *
 * @see {@link GoalPlan.Encoded} for the `slug` and `steps` fields
 * @category models
 */
export class GoalPlan extends S.Class<GoalPlan, { readonly brand: unique symbol }>($I.id("GoalPlan"))(
  {
    slug: S.String.pipe(S.annotateKey({ description: "The goal's slug, its folder's name" })),
    steps: S.Array(S.String).pipe(S.annotateKey({ description: "The steps its plan's table numbers, in order" }))
  },
  { description: "A goal and the steps its plan numbers" }
) {}

export declare namespace GoalPlan {
  /**
   * The encoded form accepted by the `GoalPlan` schema, with `slug` and `steps`.
   *
   * @see {@link GoalPlan} for the schema that checks the `slug` and `steps` fields
   * @category models
   */
  export interface Encoded {
    readonly slug: string
    readonly steps: ReadonlyArray<string>
  }
}

/**
 * What a scope may name and what an `Advances` trailer may point at
 *
 * **Details**
 *
 * The places (each workspace by its short name, `scratch` and `repo`), the explorations' slugs, and each goal with
 * the steps its plan numbers.
 *
 * @see {@link CheckPlaces.Encoded} for fields such as `places` and `explorations`
 * @see {@link GoalPlan} for the plan associated with a goal
 * @category models
 */
export class CheckPlaces extends S.Class<CheckPlaces, { readonly brand: unique symbol }>($I.id("CheckPlaces"))(
  {
    places: S.Array(S.String).pipe(
      S.annotateKey({ description: "Each workspace by its short name, scratch and repo" })
    ),
    explorations: S.Array(S.String).pipe(S.annotateKey({ description: "Each exploration's slug" })),
    goals: S.Array(GoalPlan).pipe(S.annotateKey({ description: "Each goal, with the steps its plan numbers" }))
  },
  { description: "What a scope may name and what an `Advances` trailer may point at" }
) {}

export declare namespace CheckPlaces {
  /**
   * The encoded form accepted by the `CheckPlaces` schema.
   *
   * @see {@link CheckPlaces} for the schema that checks fields such as `places` and `explorations`
   * @category models
   */
  export interface Encoded {
    readonly places: ReadonlyArray<string>
    readonly explorations: ReadonlyArray<string>
    readonly goals: ReadonlyArray<GoalPlan.Encoded>
  }
}

/**
 * A commit read for querying: its hash, day, subject, two trailers and changed paths
 *
 * @see {@link RecordedCommit.Encoded} for fields such as `commit` and `day`
 * @category models
 */
export class RecordedCommit extends S.Class<RecordedCommit, { readonly brand: unique symbol }>($I.id("RecordedCommit"))(
  {
    commit: S.String.pipe(S.annotateKey({ description: "The commit" })),
    day: S.String.pipe(S.annotateKey({ description: "The day it was committed, as YYYY-MM-DD" })),
    subject: S.String.pipe(S.annotateKey({ description: "Its subject, the first line of its message" })),
    changeClass: S.Option(S.String).pipe(
      S.annotateKey({ description: "Its Change-Class trailer value, none when it has none" })
    ),
    advances: S.Option(S.String).pipe(
      S.annotateKey({ description: "Its Advances trailer value, none when it has none" })
    ),
    paths: S.Array(S.String).pipe(S.annotateKey({ description: "Each path it changed, from the repository's root" }))
  },
  { description: "A commit read for querying: its hash, day, subject, two trailers and changed paths" }
) {}

export declare namespace RecordedCommit {
  /**
   * The encoded form accepted by the `RecordedCommit` schema.
   *
   * @see {@link RecordedCommit} for the schema that checks fields such as `commit` and `day`
   * @category models
   */
  export interface Encoded {
    readonly commit: string
    readonly day: string
    readonly subject: string
    readonly changeClass: O.Option<string>
    readonly advances: O.Option<string>
    readonly paths: ReadonlyArray<string>
  }
}

/** One record of the query log: commit, day, subject, two trailers, then NUL-terminated paths. */
const recordedOf = (record: string): O.Option<RecordedCommit.Encoded> => {
  const [commit, day = "", subject = "", classes = "", advances = "", paths = ""] = Str.split(fieldSeparator)(record)
  return Str.isEmpty(commit)
    ? O.none()
    : O.some({
        commit,
        day,
        subject,
        changeClass: trailerOf(classes),
        advances: trailerOf(advances),
        paths: A.filter(Str.split(pathEnd)(pathsOf(paths)), Str.isNonEmpty)
      })
}

/**
 * The format `git log -z --name-only` writes `RecordedCommits` in: commit, day, subject and the two trailers' values
 * separated by the unit separator, followed by NUL-terminated unquoted paths.
 *
 * @category constants
 */
export const recordedFormat =
  "--format=%x1e%H%x1f%cs%x1f%s%x1f%(trailers:key=Change-Class,valueonly,separator=%x2C)%x1f%(trailers:key=Advances,valueonly,separator=%x2C)%x1f"

/**
 * The commits of a log read for querying, each with its day, subject, trailers and changed paths
 *
 * @see {@link RecordedCommits.Encoded} for the recorded commits supplied as a string
 * @see {@link RecordedCommit} for the record decoded for each commit
 * @category models
 */
export const RecordedCommits = S.String.pipe(
  S.decodeTo(
    S.Array(RecordedCommit),
    zLogTransforms<RecordedCommit.Encoded>({
      decodeOne: recordedOf,
      encodeOne: ({ commit, day, subject, changeClass, advances, paths }) => ({
        fields: [commit, day, subject, O.getOrElse(changeClass, () => ""), O.getOrElse(advances, () => "")],
        paths
      })
    })
  ),
  $I.annotate("RecordedCommits", {
    description: "The commits of a log read for querying, each with its day, subject, trailers and changed paths"
  })
)

export type RecordedCommits = typeof RecordedCommits.Type

export declare namespace RecordedCommits {
  /**
   * The encoded value of `RecordedCommits`, the log as git wrote it.
   *
   * @see {@link RecordedCommits} for the schema that checks the recorded commits supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Reads a log written in `recordedFormat` through `RecordedCommits`.
 *
 * @category converting
 */
export const readRecordedCommits = readerOf({ codec: RecordedCommits, name: "RecordedCommits" })

/**
 * One commit answered by `commits query`, ready to encode as a JSON line
 *
 * @see {@link QueriedCommit.Encoded} for fields such as `commit` and `day`
 * @category models
 */
export class QueriedCommit extends S.Class<QueriedCommit, { readonly brand: unique symbol }>($I.id("QueriedCommit"))(
  {
    commit: S.String.pipe(S.annotateKey({ description: "The commit" })),
    day: S.String.pipe(S.annotateKey({ description: "The day it was committed, as YYYY-MM-DD" })),
    subject: S.String.pipe(S.annotateKey({ description: "The first line of its message" })),
    type: S.OptionFromNullOr(S.String).pipe(
      S.annotateKey({ description: "Its conventional header type, null when the subject has none" })
    ),
    scope: S.OptionFromNullOr(S.String).pipe(
      S.annotateKey({ description: "Its scope resolved through the alias table, null when none is written" })
    ),
    classes: S.Array(ChangeClass).pipe(
      S.annotateKey({ description: "Its change classes from the Change-Class trailer when valid, else from its paths" })
    ),
    advances: S.OptionFromNullOr(S.String).pipe(
      S.annotateKey({ description: "Its Advances trailer value, null when it has none" })
    ),
    paths: S.Array(S.String).pipe(S.annotateKey({ description: "Each path it changed, from the repository's root" }))
  },
  { description: "One commit answered by `commits query`, ready to encode as a JSON line" }
) {
  static readonly FromJson = S.fromJsonString(QueriedCommit).pipe(
    withStatics((schema) => ({
      encodeEffect: S.encodeEffect(schema)
    }))
  )
}

export declare namespace QueriedCommit {
  /**
   * The encoded form of `QueriedCommit`, written as one JSON line.
   *
   * @see {@link QueriedCommit} for the schema that checks fields such as `commit` and `day`
   * @category models
   */
  export interface Encoded {
    readonly commit: string
    readonly day: string
    readonly subject: string
    readonly type: string | null
    readonly scope: string | null
    readonly classes: ReadonlyArray<ChangeClass.Encoded>
    readonly advances: string | null
    readonly paths: ReadonlyArray<string>
  }
}

/**
 * The filters a `commits query` run applies to each commit
 *
 * @see {@link QueryFilter.Encoded} for fields such as `changeClass` and `scope`
 * @category models
 */
export class QueryFilter extends S.Class<QueryFilter, { readonly brand: unique symbol }>($I.id("QueryFilter"))(
  {
    changeClass: S.Option(ChangeClass).pipe(
      S.annotateKey({ description: "Keep only commits carrying this change class" })
    ),
    scope: S.Option(S.String).pipe(
      S.annotateKey({ description: "Keep only commits whose resolved scope matches this place" })
    ),
    goal: S.Option(S.String).pipe(
      S.annotateKey({ description: "Keep only commits whose Advances trailer names this goal or goal step" })
    ),
    type: S.Option(S.String).pipe(
      S.annotateKey({ description: "Keep only commits whose conventional header declares this type" })
    )
  },
  { description: "The filters a `commits query` run applies to each commit" }
) {}

export declare namespace QueryFilter {
  /**
   * The encoded form accepted by the `QueryFilter` schema.
   *
   * @see {@link QueryFilter} for the schema that checks fields such as `changeClass` and `scope`
   * @category models
   */
  export interface Encoded {
    readonly changeClass: O.Option<ChangeClass.Encoded>
    readonly scope: O.Option<string>
    readonly goal: O.Option<string>
    readonly type: O.Option<string>
  }
}

/**
 * The rolled-up trailers of a commit range or two-parent merge: the union of change classes and Advances references
 *
 * @see {@link CommitRecord.Encoded} for the `classes` and `advances` fields
 * @category models
 */
export class CommitRecord extends S.Class<CommitRecord, { readonly brand: unique symbol }>($I.id("CommitRecord"))(
  {
    classes: S.Array(ChangeClass).pipe(
      S.annotateKey({ description: "Every change class across the range, in ChangeClass order" })
    ),
    advances: S.Array(S.String).pipe(
      S.annotateKey({ description: "Every distinct Advances trailer value across the range" })
    )
  },
  {
    description:
      "The rolled-up trailers of a commit range or two-parent merge: the union of change classes and Advances references"
  }
) {
  static readonly FromJson = S.fromJsonString(CommitRecord).pipe(
    withStatics((schema) => ({
      decodeOption: S.decodeOption(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )
}

export declare namespace CommitRecord {
  /**
   * The encoded form of `CommitRecord`, written as JSON.
   *
   * @see {@link CommitRecord} for the schema that checks the `classes` and `advances` fields
   * @category models
   */
  export interface Encoded {
    readonly classes: ReadonlyArray<ChangeClass.Encoded>
    readonly advances: ReadonlyArray<string>
  }
}
