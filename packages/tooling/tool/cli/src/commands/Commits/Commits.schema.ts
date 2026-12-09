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
   * @category models
   */
  export type Encoded = string
}
