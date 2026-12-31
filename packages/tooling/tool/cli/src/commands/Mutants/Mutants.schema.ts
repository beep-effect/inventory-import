/**
 * A domain package's mutants, as `beep mutants` reads them: the package's own `mutants.json`, in its mutants folder, which names its
 * story files, its sample and every mutant, each one text replaced in one file of its `src`; vitest's JSON report of
 * one run; and what one run of a mutant found.
 *
 * **Details**
 *
 * Nothing about a package is written here: a package that has mutants keeps its file, and the runner reads it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoFile } from "../../Sync.schema.ts"
import { $I } from "../../internal/identity.ts"
import { Seconds } from "../../internal/time.ts"

/**
 * Where a package keeps its mutants, from the package's folder.
 *
 * @category constants
 */
export const mutantsFile = "mutants/mutants.json"

/**
 * What a comparing run leaves beside its results: what it saw of each mutant.
 *
 * @category constants
 */
export const observedFile = "observed.json"

/**
 * A check removed, a field given a wrong value, or an act made empty
 *
 * **Details**
 *
 * What a mutant changes: a check of a `decide` removed, one field of an event given a wrong value, or an accepted act
 * made to record nothing.
 *
 * @see {@link MutantKind.Encoded} for the input alternatives including `"Check"` and `"Field"`
 * @category models
 */
export const MutantKind = LiteralKit(["Check", "Field", "Nothing"]).pipe(
  $I.annotate("MutantKind", { description: "A check removed, a field given a wrong value, or an act made empty" }),
  withStatics((schema) => ({
    /** What a run prints for a mutant's kind. */
    mutantKindWords: schema.match({
      Check: () => "check",
      Field: () => "field",
      Nothing: () => "nothing"
    })
  }))
)
export type MutantKind = typeof MutantKind.Type

export declare namespace MutantKind {
  /**
   * `MutantKind` as it is written.
   *
   * @see {@link MutantKind} for the schema that distinguishes the cases including `"Check"` and `"Field"`
   * @category models
   */
  export type Encoded = "Check" | "Field" | "Nothing"
}

/**
 * A rule violated in the proof, or a story that fails
 *
 * **Details**
 *
 * What must go on holding a mutant, as its first run found: a rule the proof gives as violated, or a story.
 *
 * @see {@link Holder.Encoded} for the input alternatives `"Rule"` and `"Story"`
 * @category models
 */
export const Holder = LiteralKit(["Rule", "Story"]).pipe(
  $I.annotate("Holder", { description: "A rule violated in the proof, or a story that fails" }),
  withStatics((schema) => ({
    /** What a run prints for what holds a mutant. */
    holderWords: schema.match({ Rule: () => "rule", Story: () => "story" })
  }))
)
export type Holder = typeof Holder.Type

export declare namespace Holder {
  /**
   * `Holder` as it is written.
   *
   * @see {@link Holder} for the schema that distinguishes the cases `"Rule"` and `"Story"`
   * @category models
   */
  export type Encoded = "Rule" | "Story"
}

/**
 * A mutant's name: letters, digits, - and _, so never a path
 *
 * **Details**
 *
 * A mutant's key: letters, digits, `-` and `_`, starting with a letter or a digit. Its copy's folder is named after it
 * and removed whole when its run ends, so a key holds no `/` and no `..` that would take that folder elsewhere.
 *
 * @see {@link MutantKey.Encoded} for the mutant key supplied as a string
 * @category models
 */
export const MutantKey = S.String.check(S.isPattern(/^[A-Za-z0-9][A-Za-z0-9_-]*$/)).pipe(
  $I.annotate("MutantKey", { description: "A mutant's name: letters, digits, - and _, so never a path" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type MutantKey = typeof MutantKey.Type

export declare namespace MutantKey {
  /**
   * `MutantKey` as it is written.
   *
   * @see {@link MutantKey} for the schema that checks the mutant key supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A file from the package's folder: relative, with no . or .. segment, so it stays inside a copy
 *
 * **Details**
 *
 * A file named from the package's folder: relative, with no `.` or `..` segment, so joined to a copy it stays inside
 * the copy. A mutant's change and the proof's time limit are written to it there.
 *
 * @see {@link PackageFile.Encoded} for the package file supplied as a string
 * @category models
 */
export const PackageFile = RepoFile.pipe(
  $I.annotate("PackageFile", {
    description: "A file from the package's folder: relative, with no . or .. segment, so it stays inside a copy"
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type PackageFile = typeof PackageFile.Type

export declare namespace PackageFile {
  /**
   * `PackageFile` as it is written.
   *
   * @see {@link PackageFile} for the schema that checks the package file supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * One change to a model's source that its proof or its stories must notice
 *
 * **Details**
 *
 * One mutant: the text `old`, found exactly once after its anchors and before `until`, replaced by `new` in `file`.
 *
 * @see {@link Mutant.Encoded} for fields such as `key` and `target`
 * @category models
 */
export class Mutant extends S.Class<Mutant, { readonly brand: unique symbol }>($I.id("Mutant"))(
  {
    key: MutantKey.pipe(S.annotateKey({ description: "Its name, unique in the package" })),
    target: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The command or decision it changes, as the summary groups them" })
    ),
    kind: MutantKind.pipe(S.annotateKey({ description: "What kind of change it is" })),
    file: PackageFile.pipe(S.annotateKey({ description: "The file it changes, from the package's folder" })),
    anchors: S.NonEmptyArray(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Texts found in this order; the change lands after the last" })
    ),
    until: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Where the region ends; the end of the file when it is left out" }),
      S.OptionFromOptionalKey
    ),
    old: S.NonEmptyString.pipe(S.annotateKey({ description: "The exact text replaced, line ends included" })),
    new: S.String.pipe(S.annotateKey({ description: "What it becomes; empty removes it" })),
    proof: PackageFile.pipe(
      S.annotateKey({
        description:
          "The proof file of its target, from the package; left out where no proof reads the code, and then only a story can hold it"
      }),
      S.OptionFromOptionalKey
    ),
    expect: Holder.pipe(S.annotateKey({ description: "What held it in its first run, and must go on holding it" })),
    trialRules: S.Array(S.String).pipe(
      S.annotateKey({ description: "The rules seen violated in that run, each of which must stay named" })
    ),
    trialStories: S.Array(S.String).pipe(S.annotateKey({ description: "The stories seen failing in that run" })),
    seconds: Seconds.pipe(
      S.annotateKey({
        description:
          "The seconds its recorded evidence alone takes on a hosted runner, by which a night's parts are dealt; left out until one is known"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  { description: "One change to a model's source that its proof or its stories must notice" }
) {
  static readonly encodeResult = S.encodeResult(Mutant)
}

export declare namespace Mutant {
  /**
   * `Mutant` as it is written.
   *
   * @see {@link Mutant} for the schema that checks fields such as `key` and `target`
   * @category models
   */
  export interface Encoded {
    readonly key: MutantKey.Encoded
    readonly target: string
    readonly kind: MutantKind.Encoded
    readonly file: PackageFile.Encoded
    readonly anchors: A.NonEmptyReadonlyArray<string>
    readonly until?: string
    readonly old: string
    readonly new: string
    readonly proof?: PackageFile.Encoded
    readonly expect: Holder.Encoded
    readonly trialRules: ReadonlyArray<string>
    readonly trialStories: ReadonlyArray<string>
    readonly seconds?: Seconds.Encoded
  }
}

/**
 * One mutant `--sample` runs, with its reason
 *
 * **Details**
 *
 * A mutant of the sample, and why it is there.
 *
 * @see {@link SampleEntry.Encoded} for the `key` and `why` fields
 * @see {@link Mutant} for the mutation identified by the key
 * @category models
 */
export class SampleEntry extends S.Class<SampleEntry, { readonly brand: unique symbol }>($I.id("SampleEntry"))(
  {
    key: S.NonEmptyString.pipe(S.annotateKey({ description: "The mutant's key" })),
    why: S.NonEmptyString.pipe(S.annotateKey({ description: "What it stands for in the sample" }))
  },
  { description: "One mutant `--sample` runs, with its reason" }
) {}

export declare namespace SampleEntry {
  /**
   * `SampleEntry` as it is written.
   *
   * @see {@link SampleEntry} for the schema that checks the `key` and `why` fields
   * @category models
   */
  export interface Encoded {
    readonly key: string
    readonly why: string
  }
}

/**
 * A domain package's mutants, its story files and its sample
 *
 * **Details**
 *
 * A package's `mutants.json`: the story files every mutant runs beside its proof, the sample `--sample`
 * runs, and the mutants.
 *
 * @see {@link MutantsFile.Encoded} for fields such as `stories` and `sample`
 * @category models
 */
export class MutantsFile extends S.Class<MutantsFile, { readonly brand: unique symbol }>($I.id("MutantsFile"))(
  {
    stories: S.Array(PackageFile).pipe(
      S.annotateKey({ description: "The test files of examples run beside each mutant's proof, from the package" })
    ),
    sample: S.Array(SampleEntry).pipe(S.annotateKey({ description: "The fast mutants `--sample` runs" })),
    mutants: S.Array(Mutant).pipe(S.annotateKey({ description: "Every mutant of the package" }))
  },
  { description: "A domain package's mutants, its story files and its sample" }
) {
  static readonly FromJson = S.fromJsonString(MutantsFile).pipe(
    withStatics((codec) => ({
      encodeResult: S.encodeResult(codec)
    }))
  )
}

export declare namespace MutantsFile {
  /**
   * `MutantsFile` as it is written.
   *
   * @see {@link MutantsFile} for the schema that checks fields such as `stories` and `sample`
   * @category models
   */
  export interface Encoded {
    readonly stories: ReadonlyArray<PackageFile.Encoded>
    readonly sample: ReadonlyArray<SampleEntry.Encoded>
    readonly mutants: ReadonlyArray<Mutant.Encoded>
  }
}

/**
 * What a mutant is judged on: every file, its recorded evidence first, or both compared
 *
 * **Details**
 *
 * `every-file` runs a mutant's proof and every story file. `evidence-first` runs the proof or the story file on record
 * as holding it, and every file only for a mutant that evidence no longer holds. `compare` runs both over every mutant
 * and fails where their verdicts differ.
 *
 * @see {@link JudgeMode.Encoded} for the input alternatives including `"every-file"` and `"evidence-first"`
 * @category models
 */
// literal-case: typed on the command line (`beep mutants <package> --all --judge evidence-first`)
export const JudgeMode = LiteralKit(["every-file", "evidence-first", "compare"]).pipe(
  $I.annotate("JudgeMode", {
    description: "What a mutant is judged on: every file, its recorded evidence first, or both compared"
  })
)
export type JudgeMode = typeof JudgeMode.Type

export declare namespace JudgeMode {
  /**
   * `JudgeMode` as it is written.
   *
   * @see {@link JudgeMode} for the schema that distinguishes the cases including `"every-file"` and `"evidence-first"`
   * @category models
   */
  export type Encoded = "every-file" | "evidence-first" | "compare"
}

/**
 * What a comparing run saw of one mutant
 *
 * **Details**
 *
 * `rules` and `stories` are what noticed the change when every file ran. `seconds` is what the recorded evidence took
 * on its own, and is there only where it held the mutant.
 *
 * @see {@link Observation.Encoded} for fields such as `key` and `rules`
 * @category models
 */
export class Observation extends S.Class<Observation, { readonly brand: unique symbol }>($I.id("Observation"))(
  {
    key: MutantKey.pipe(S.annotateKey({ description: "The mutant's key" })),
    rules: S.Array(S.String).pipe(S.annotateKey({ description: "The rules violated with every file run" })),
    stories: S.Array(S.String).pipe(
      S.annotateKey({ description: "The stories that failed with every file run, each after its file's name" })
    ),
    seconds: Seconds.pipe(
      S.annotateKey({ description: "What its recorded evidence alone took, where that held it" }),
      S.OptionFromOptionalKey
    )
  },
  { description: "What a comparing run saw of one mutant" }
) {}

export declare namespace Observation {
  /**
   * `Observation` as it is written.
   *
   * @see {@link Observation} for the schema that checks fields such as `key` and `rules`
   * @category models
   */
  export interface Encoded {
    readonly key: MutantKey.Encoded
    readonly rules: ReadonlyArray<string>
    readonly stories: ReadonlyArray<string>
    readonly seconds?: Seconds.Encoded
  }
}

/**
 * What one comparing run saw of a package's mutants
 *
 * **Details**
 *
 * A run with `--judge compare` leaves one beside its results, and `mutants record` writes them into the package's
 * mutants file.
 *
 * @see {@link ObservedFile.Encoded} for the `folder` and `mutants` fields
 * @see {@link Observation} for what is kept of each mutant
 * @category models
 */
export class ObservedFile extends S.Class<ObservedFile, { readonly brand: unique symbol }>($I.id("ObservedFile"))(
  {
    folder: PackageFile.pipe(S.annotateKey({ description: "The package's folder, from the repository's root" })),
    mutants: S.Array(Observation).pipe(S.annotateKey({ description: "The mutants the run took" }))
  },
  { description: "What one comparing run saw of a package's mutants" }
) {
  static readonly FromJson = S.fromJsonString(ObservedFile).pipe(
    withStatics((codec) => ({
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace ObservedFile {
  /**
   * `ObservedFile` as it is written.
   *
   * @see {@link ObservedFile} for the schema that checks the `folder` and `mutants` fields
   * @category models
   */
  export interface Encoded {
    readonly folder: PackageFile.Encoded
    readonly mutants: ReadonlyArray<Observation.Encoded>
  }
}

const text = (description: string) =>
  S.String.pipe(
    S.annotateKey({ description }),
    S.withConstructorDefault(Effect.succeed("")),
    S.withDecodingDefaultTypeKey(Effect.succeed(""))
  )

/**
 * How one test of a vitest run ended
 *
 * **Details**
 *
 * How one test of vitest's JSON report ended, as its reporter writes it (`JsonAssertionResult["status"]`).
 *
 * @see {@link TestStatus.Encoded} for the input alternatives including `"passed"` and `"failed"`
 * @category models
 */
// literal-case: vitest's JSON reporter writes these test statuses
export const TestStatus = LiteralKit(["passed", "failed", "skipped", "pending", "todo", "disabled"]).pipe(
  $I.annotate("TestStatus", { description: "How one test of a vitest run ended" })
)
export type TestStatus = typeof TestStatus.Type

export declare namespace TestStatus {
  /**
   * The encoded form accepted by the `TestStatus` schema.
   *
   * @see {@link TestStatus} for the schema that distinguishes the cases including `"passed"` and `"failed"`
   * @category models
   */
  export type Encoded = "passed" | "failed" | "skipped" | "pending" | "todo" | "disabled"
}

/**
 * How one test file of a vitest run ended
 *
 * **Details**
 *
 * How one test file of vitest's JSON report ended (`JsonTestResult["status"]`).
 *
 * @see {@link FileStatus.Encoded} for the input alternatives `"passed"` and `"failed"`
 * @category models
 */
export const FileStatus = TestStatus.pick(["passed", "failed"]).pipe(
  $I.annotate("FileStatus", { description: "How one test file of a vitest run ended" })
)
export type FileStatus = typeof FileStatus.Type

export declare namespace FileStatus {
  /**
   * `FileStatus` as it is written.
   *
   * @see {@link FileStatus} for the schema that distinguishes the cases `"passed"` and `"failed"`
   * @category models
   */
  export type Encoded = "passed" | "failed"
}

/**
 * One test of a vitest run
 *
 * **Details**
 *
 * One test of vitest's JSON report.
 *
 * @see {@link TestCase.Encoded} for fields such as `title` and `fullName`
 * @category models
 */
export class TestCase extends S.Class<TestCase, { readonly brand: unique symbol }>($I.id("TestCase"))(
  {
    title: text("The test's own title"),
    fullName: text("Its title under its describe blocks"),
    ancestorTitles: S.Array(S.String).pipe(
      S.annotateKey({ description: "The titles of its describe blocks, the outermost first" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    status: TestStatus.pipe(S.annotateKey({ description: "How it ended" })),
    failureMessages: S.OptionFromNullOr(S.String).pipe(
      S.Array,
      S.annotateKey({
        description: "What it failed with, when it failed; null where the value it failed with had no message"
      }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    )
  },
  { description: "One test of a vitest run" }
) {}

export declare namespace TestCase {
  /**
   * `TestCase` as it is written: a title, a describe block or a failure left out reads as none.
   *
   * @see {@link TestCase} for the schema that checks fields such as `title` and `fullName`
   * @category models
   */
  export interface Encoded {
    readonly title?: string
    readonly fullName?: string
    readonly ancestorTitles?: ReadonlyArray<string>
    readonly status: TestStatus.Encoded
    readonly failureMessages?: ReadonlyArray<string | null>
  }
}

/**
 * One test file of a vitest run
 *
 * **Details**
 *
 * One test file of vitest's JSON report.
 *
 * @see {@link TestFile.Encoded} for fields such as `name` and `status`
 * @category models
 */
export class TestFile extends S.Class<TestFile, { readonly brand: unique symbol }>($I.id("MutantTestFile"))(
  {
    name: S.String.pipe(S.annotateKey({ description: "The file's absolute path" })),
    status: FileStatus.pipe(S.annotateKey({ description: "How it ended" })),
    message: text("The file's own error: it did not load, or a hook outside every describe block failed"),
    assertionResults: S.Array(TestCase).pipe(
      S.annotateKey({ description: "Its tests" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    )
  },
  { description: "One test file of a vitest run" }
) {}

export declare namespace TestFile {
  /**
   * `TestFile` as it is written: a message or tests left out read as none.
   *
   * @see {@link TestFile} for the schema that checks fields such as `name` and `status`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly status: FileStatus.Encoded
    readonly message?: string
    readonly assertionResults?: ReadonlyArray<TestCase.Encoded>
  }
}

/**
 * An error of a test file, or of one describe block of it, outside its tests
 *
 * **Details**
 *
 * A `beforeAll` or an `afterAll` that failed. Vitest's JSON report names no describe block that failed this way: its
 * tests are only skipped there. The JUnit report keeps the error.
 *
 * @see {@link SuiteFailure.Encoded} for fields such as `file` and `said`
 * @category models
 */
export class SuiteFailure extends S.Class<SuiteFailure, { readonly brand: unique symbol }>($I.id("SuiteFailure"))(
  {
    file: S.String.pipe(S.annotateKey({ description: "The test file's path, as the report names it" })),
    suite: S.Option(S.String).pipe(
      S.annotateKey({ description: "The describe block's own title; none where the hook is the file's" })
    ),
    said: S.String.pipe(S.annotateKey({ description: "The error's name and message" }))
  },
  { description: "An error of a test file, or of one describe block of it, outside its tests" }
) {}

export declare namespace SuiteFailure {
  /**
   * The encoded form accepted by the `SuiteFailure` schema.
   *
   * @see {@link SuiteFailure} for the schema that checks fields such as `file` and `said`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly suite: O.Option<string>
    readonly said: string
  }
}

/**
 * What vitest's JSON reporter writes, the files and their tests
 *
 * **Details**
 *
 * Vitest's JSON report (`--reporter=json`), the parts the runner reads.
 *
 * @see {@link VitestReport.Encoded} for the `testResults` field
 * @category models
 */
export class VitestReport extends S.Class<VitestReport, { readonly brand: unique symbol }>($I.id("VitestReport"))(
  {
    testResults: S.Array(TestFile).pipe(
      S.annotateKey({ description: "Every file the run took" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    )
  },
  { description: "What vitest's JSON reporter writes, the files and their tests" }
) {
  static readonly decodeEffect = S.decodeEffect(VitestReport)
}

export declare namespace VitestReport {
  /**
   * `VitestReport` as it is written: files left out read as none.
   *
   * @see {@link VitestReport} for the schema that checks the `testResults` field
   * @category models
   */
  export interface Encoded {
    readonly testResults?: ReadonlyArray<TestFile.Encoded>
  }
}

const key = S.NonEmptyString.pipe(S.annotateKey({ description: "The mutant's key, or the baseline's name" }))
const took = S.Duration.pipe(S.annotateKey({ description: "How long the run took" }))
const why = S.Array(S.String).pipe(
  S.annotateKey({ description: "What the proof said broke: the rules first, then what is no rule" })
)
const stories = S.Array(S.String).pipe(S.annotateKey({ description: "The stories that failed, each with its file" }))
const failedStories = S.NonEmptyArray(S.String).pipe(
  S.annotateKey({ description: "The stories that failed, each with its file: one at least" })
)
const notes = S.Array(S.String).pipe(
  S.annotateKey({ description: "What else is known: tests out of time, a run stopped from outside" })
)

/**
 * What one run of a mutant, or of the unchanged copy, found
 *
 * **Details**
 *
 * What one run of a copy found, by the strongest thing that noticed the change. A test that ran out of time noticed
 * nothing: it is a note, and makes the class only when nothing else is known.
 *
 * @see {@link Trial.Encoded} for the input alternatives including `Rule.Encoded` and `Proof.Encoded`
 * @category models
 */
export const Trial = S.TaggedUnion({
  Rule: {
    key,
    took,
    why,
    rules: S.Array(S.String).pipe(S.annotateKey({ description: "The names of the rules given as violated" })),
    stories,
    notes
  },
  Proof: { key, took, why, stories, notes },
  Story: { key, took, stories: failedStories, notes },
  Neither: { key, took, notes },
  TimedOut: { key, took, notes },
  NotApplied: { key, reason: S.String.pipe(S.annotateKey({ description: "Why its change cannot be made" })) },
  NoResult: { key, took, notes }
}).pipe(
  $I.annotate("Trial", { description: "What one run of a mutant, or of the unchanged copy, found" }),
  withStatics((schema) => ({
    whyOf: schema.match({
      Rule: (r) => r.why,
      Proof: (r) => r.why,
      Story: () => [],
      Neither: () => [],
      TimedOut: () => [],
      NotApplied: () => [],
      NoResult: () => []
    }),
    storiesOf: schema.match({
      Rule: (r) => r.stories,
      Proof: (r) => r.stories,
      Story: (r) => r.stories,
      Neither: () => [],
      TimedOut: () => [],
      NotApplied: () => [],
      NoResult: () => []
    }),
    rulesOf: schema.match({
      Rule: (r) => r.rules,
      Proof: () => [],
      Story: () => [],
      Neither: () => [],
      TimedOut: () => [],
      NotApplied: () => [],
      NoResult: () => []
    })
  }))
)

export type Trial = typeof Trial.Type

export declare namespace Trial {
  /**
   * Narrows `Trial` to records whose `_tag` is `"Rule"`.
   *
   * @category models
   */
  export type Rule = Extract<Trial, { readonly _tag: "Rule" }>
  /**
   * The wire representation of the `Rule` case of `Trial` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Rule {
    /**
     * The `Rule` case of `Trial` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Rule"
      readonly key: string
      readonly took: Duration.Duration
      readonly why: ReadonlyArray<string>
      readonly rules: ReadonlyArray<string>
      readonly stories: ReadonlyArray<string>
      readonly notes: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `Trial` to records whose `_tag` is `"Proof"`.
   *
   * @category models
   */
  export type Proof = Extract<Trial, { readonly _tag: "Proof" }>
  /**
   * The wire representation of the `Proof` case of `Trial` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Proof {
    /**
     * The `Proof` case of `Trial` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Proof"
      readonly key: string
      readonly took: Duration.Duration
      readonly why: ReadonlyArray<string>
      readonly stories: ReadonlyArray<string>
      readonly notes: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `Trial` to records whose `_tag` is `"Story"`.
   *
   * @category models
   */
  export type Story = Extract<Trial, { readonly _tag: "Story" }>
  /**
   * The wire representation of the `Story` case of `Trial` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Story {
    /**
     * The `Story` case of `Trial` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Story"
      readonly key: string
      readonly took: Duration.Duration
      readonly stories: A.NonEmptyReadonlyArray<string>
      readonly notes: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `Trial` to records whose `_tag` is `"Neither"`.
   *
   * @category models
   */
  export type Neither = Extract<Trial, { readonly _tag: "Neither" }>
  /**
   * The wire representation of the `Neither` case of `Trial` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Neither {
    /**
     * The `Neither` case of `Trial` in its serialized form, with `key`, `took`, `notes`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Neither"
      readonly key: string
      readonly took: Duration.Duration
      readonly notes: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `Trial` to records whose `_tag` is `"TimedOut"`.
   *
   * @category models
   */
  export type TimedOut = Extract<Trial, { readonly _tag: "TimedOut" }>
  /**
   * The wire representation of the `TimedOut` case of `Trial` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TimedOut {
    /**
     * The `TimedOut` case of `Trial` in its serialized form, with `key`, `took`, `notes`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TimedOut"
      readonly key: string
      readonly took: Duration.Duration
      readonly notes: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `Trial` to records whose `_tag` is `"NotApplied"`.
   *
   * @category models
   */
  export type NotApplied = Extract<Trial, { readonly _tag: "NotApplied" }>
  /**
   * The wire representation of the `NotApplied` case of `Trial` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotApplied {
    /**
     * The `NotApplied` case of `Trial` in its serialized form, with `key`, `reason`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotApplied"
      readonly key: string
      readonly reason: string
    }
  }
  /**
   * Narrows `Trial` to records whose `_tag` is `"NoResult"`.
   *
   * @category models
   */
  export type NoResult = Extract<Trial, { readonly _tag: "NoResult" }>
  /**
   * The wire representation of the `NoResult` case of `Trial` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoResult {
    /**
     * The `NoResult` case of `Trial` in its serialized form, with `key`, `took`, `notes`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoResult"
      readonly key: string
      readonly took: Duration.Duration
      readonly notes: ReadonlyArray<string>
    }
  }
  /**
   * The encoded form accepted by the `Trial` schema.
   *
   * @see {@link Trial} for the schema that distinguishes the cases including `Rule.Encoded` and `Proof.Encoded`
   * @category models
   */
  export type Encoded =
    | Rule.Encoded
    | Proof.Encoded
    | Story.Encoded
    | Neither.Encoded
    | TimedOut.Encoded
    | NotApplied.Encoded
    | NoResult.Encoded
}

const PassThrough = LiteralKit(["Neither", "TimedOut", "NotApplied", "NoResult"]).pipe(
  $I.annotate("PassThrough", { description: "A trial classification that also serves as its verdict" })
)

/**
 * The trial cases whose verdict is the same as their classification.
 *
 * @category constants
 */
export const passThroughTrial = {
  Neither: () => PassThrough.Enum.Neither,
  TimedOut: () => PassThrough.Enum.TimedOut,
  NotApplied: () => PassThrough.Enum.NotApplied,
  NoResult: () => PassThrough.Enum.NoResult
}

/**
 * A mutant's run compared with what its first run found
 *
 * **Details**
 *
 * How a run compares with the mutant's first run: as it was, held by less, not known because the prover gave no answer
 * for a rule that held it (`Undecided`), held by a rule where a story held it, or not held at all.
 *
 * @see {@link Verdict.Encoded} for the input alternatives including `"Same"` and `"Weaker"`
 * @category models
 */
export const Verdict = LiteralKit(["Same", "Weaker", "Undecided", "Improvement", ...PassThrough.literals]).pipe(
  $I.annotate("MutantVerdict", { description: "A mutant's run compared with what its first run found" })
)
export type Verdict = typeof Verdict.Type

export declare namespace Verdict {
  /**
   * `Verdict` as it is written.
   *
   * @see {@link Verdict} for the schema that distinguishes the cases including `"Same"` and `"Weaker"`
   * @category models
   */
  export type Encoded =
    | "Same"
    | "Weaker"
    | "Undecided"
    | "Improvement"
    | "Neither"
    | "TimedOut"
    | "NotApplied"
    | "NoResult"
}

/** The words a run prints for the trial cases whose verdict is their class. */
const passThroughWords = {
  Neither: () => "neither",
  TimedOut: () => "timeout",
  NotApplied: () => "notapplied",
  NoResult: () => "error"
}

/**
 * What a run prints for a verdict.
 *
 * @category formatting
 */
export const verdictWords: (verdict: Verdict) => string = Verdict.match({
  Same: () => "same",
  Weaker: () => "weaker",
  Undecided: () => "undecided",
  Improvement: () => "improvement",
  ...passThroughWords
})

/**
 * A mutant's run that fails the whole run
 *
 * **Details**
 *
 * The verdicts that fail a run: every one but held as the first run found, or by more. A verdict added to `Verdict`
 * fails a run until it is named here.
 *
 * @see {@link FailingVerdict.Encoded} for the input alternatives including `"Weaker"` and `"Undecided"`
 * @see {@link Verdict} for the complete set of verdicts
 * @category models
 */
export const FailingVerdict = Verdict.omit(["Same", "Improvement"]).pipe(
  $I.annotate("FailingVerdict", { description: "A mutant's run that fails the whole run" })
)
export type FailingVerdict = typeof FailingVerdict.Type

export declare namespace FailingVerdict {
  /**
   * `FailingVerdict` as it is written.
   *
   * @see {@link FailingVerdict} for the schema that distinguishes the cases including `"Weaker"` and `"Undecided"`
   * @category models
   */
  export type Encoded = "Weaker" | "Undecided" | "Neither" | "TimedOut" | "NotApplied" | "NoResult"
}

/**
 * What one run of a mutant found, as a run prints it
 *
 * **Details**
 *
 * The class a trial prints as, one for each case of `Trial`.
 *
 * @see {@link TrialClass.Encoded} for the input alternatives including `"Rule"` and `"Proof"`
 * @see {@link Trial} for the trial that carries this classification
 * @category models
 */
export const TrialClass = LiteralKit(["Rule", "Proof", "Story", ...PassThrough.literals]).pipe(
  $I.annotate("TrialClass", { description: "What one run of a mutant found, as a run prints it" })
)
export type TrialClass = typeof TrialClass.Type

export declare namespace TrialClass {
  /**
   * `TrialClass` as it is written.
   *
   * @see {@link TrialClass} for the schema that distinguishes the cases including `"Rule"` and `"Proof"`
   * @category models
   */
  export type Encoded = "Rule" | "Proof" | "Story" | "Neither" | "TimedOut" | "NotApplied" | "NoResult"
}

/**
 * What a run prints for a trial's class.
 *
 * @category formatting
 */
export const trialClassWords: (name: TrialClass) => string = TrialClass.match({
  Rule: () => "rule",
  Proof: () => "proof",
  Story: () => "story",
  ...passThroughWords
})

/**
 * The class a trial prints as.
 *
 * @category getters
 */
export const classOf: (trial: Trial) => TrialClass = Trial.match({
  Rule: () => TrialClass.Enum.Rule,
  Proof: () => TrialClass.Enum.Proof,
  Story: () => TrialClass.Enum.Story,
  ...passThroughTrial
})

/**
 * The notes printed beside a trial.
 *
 * @category formatting
 */
export const noteOf = (trial: Trial): string =>
  Trial.guards.NotApplied(trial) ? trial.reason : A.join(trial.notes, "; ")

/**
 * The duration of a trial, zero when the mutation could not be applied.
 *
 * @category getters
 */
export const tookOf = (trial: Trial): Duration.Duration => (Trial.guards.NotApplied(trial) ? Duration.zero : trial.took)

/**
 * Mutant keys as a flag writes them, comma-separated, each part trimmed and an empty one dropped.
 *
 * **Example** (Splitting a comma-separated list and dropping empty keys)
 *
 * ```ts
 * import { keysIn } from "./Mutants.schema.ts"
 *
 * keysIn(" a, b,,") // => ["a", "b"]
 * ```
 *
 * @category converting
 */
export const keysIn = (text: string): ReadonlyArray<string> =>
  A.filter(A.map(Str.split(",")(text), Str.trim), Str.isNonEmpty)

/**
 * Mutant keys as a flag writes them, comma-separated
 *
 * **Details**
 *
 * The keys a flag names (`--only`, `--except`), read once: comma-separated, trimmed, none empty. Written back
 * comma-separated.
 *
 * **Example** (Trimming the keys named by a mutant filter)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { MutantKeys } from "./Mutants.schema.ts"
 *
 * Result.getOrThrow(S.decodeResult(MutantKeys)("a, b")) // => ["a", "b"]
 * ```
 *
 * @see {@link MutantKeys.Encoded} for the mutant keys supplied as a string
 * @category models
 */
export const MutantKeys = S.String.pipe(
  S.decodeTo(S.Array(S.NonEmptyString), {
    decode: SchemaGetter.transform(keysIn),
    encode: SchemaGetter.transform((keys: ReadonlyArray<string>) => A.join(keys, ","))
  }),
  $I.annotate("MutantKeys", { description: "Mutant keys as a flag writes them, comma-separated" })
)

export type MutantKeys = typeof MutantKeys.Type

export declare namespace MutantKeys {
  /**
   * The encoded value of `MutantKeys`, written out.
   *
   * @see {@link MutantKeys} for the schema that checks the mutant keys supplied as a string
   * @category models
   */
  export type Encoded = string
}
