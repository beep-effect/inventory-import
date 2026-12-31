/**
 * `mutants <package>`: runs a domain package's mutants, each one change to its source made in a copy of the package,
 * against the mutant's proof and the package's story files, and says whether each is still noticed as its first run
 * found (the README of the package's mutants folder says what each class means).
 *
 * **Details**
 *
 * Nothing about a package is written here. Each domain package keeps its own `mutants.json`, in its mutants folder: its story files,
 * its sample with the reason for each, and its mutants, each naming its own proof.
 *
 * For each mutant chosen, the package's `src`, `test`, `package.json`, `tsconfig*.json` and `vitest.config.ts` are
 * copied under the repository's `.scratch` (git ignores it), in a folder exactly as deep as the package, so every
 * relative path that leaves the package (the root's shared vitest config) reaches the same file from the copy.
 * The copy links its own package name to itself under `node_modules` so the prover reads the same source as vitest.
 * Other packages still resolve from the root's `node_modules`. The change is made in the copy, vitest runs
 * the proof and the stories in that copy, and the copy is removed when its run ends, however it ends (`--keep` keeps
 * it). No file of the package is ever written.
 *
 * A mutant can be judged on its recorded evidence first (`--judge evidence-first`): the proof that names the rule
 * holding it, or the story file on record as failing. Only when that still holds the mutant as its first run found is
 * the verdict read from it. Every other mutant, one with no file on record included, is then judged on every file, in
 * the same run. An unchanged copy passes each file, in either step, before a verdict reads it.
 *
 * A run fails (exit 1) when a mutant is held by neither, when all that is known of one is a test out of time, when
 * one is held by less than its first run found (`weaker`), when the prover gave no answer for a rule that held one
 * (`undecided`: whether that rule still notices the change is unknown, so it is not said to be weaker), when one does not apply (its old text
 * is not found exactly once after its anchors and before its end; every mutant of the file is applied, the ones the
 * run does not take too, so a sample run fails on one that moved code left behind), when a run gives no result, or
 * when the unchanged copy does not pass (`baseline`), since every mutant would then look held.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import type { Entry, RepoShape } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { stopwatch } from "../../internal/time.ts"
import type { GivenFiles, Part, Turn } from "./MutantPlan.rules.ts"
import { evidenceOf, fileOf, labelOf, nightIn, nightOf, partIn, partOf, partOn, turnIn } from "./MutantPlan.rules.ts"
import type { Mutant, SuiteFailure, TestCase, TestFile, VitestReport } from "./Mutants.schema.ts"
import { classOf, keysIn, noteOf, passThroughTrial, tookOf, trialClassWords, verdictWords } from "./Mutants.schema.ts"
import {
  FailingVerdict,
  FileStatus,
  Holder,
  JudgeMode,
  MutantKind,
  MutantsFile,
  Observation,
  ObservedFile,
  PackageFile,
  TestStatus,
  Trial,
  TrialClass,
  Verdict,
  mutantsFile,
  observedFile
} from "./Mutants.schema.ts"
import type { VitestAnswer } from "./Vitest.service.ts"
import { Vitest } from "./Vitest.service.ts"

const keys = S.Array(S.String).pipe(S.annotateKey({ description: "Mutants' keys" }))
const key = S.String.pipe(S.annotateKey({ description: "A mutant's key" }))
const took = S.Duration.pipe(S.annotateKey({ description: "How long it took" }))
const proofRan = S.Option(S.String).pipe(
  S.annotateKey({ description: "The proof file run beside the stories; none where only the stories run" })
)
const count = S.Int.pipe(S.annotateKey({ description: "How many" }))
const files = S.Array(S.String).pipe(S.annotateKey({ description: "The test files run, and no other" }))

/**
 * How many mutants are of one class
 *
 * **Details**
 *
 * One count of a summary line: a class or a trial's holder, and how many.
 *
 * @see {@link Count.Encoded} for the `name` and `count` fields
 * @category models
 */
export class Count extends S.Class<Count, { readonly brand: unique symbol }>($I.id("Count"))(
  { name: TrialClass.pipe(S.annotateKey({ description: "The class, or what held it in its first run" })), count },
  { description: "How many mutants are of one class" }
) {}

export declare namespace Count {
  /**
   * `Count` as it is written.
   *
   * @see {@link Count} for the schema that checks the `name` and `count` fields
   * @category models
   */
  export interface Encoded {
    readonly name: TrialClass.Encoded
    readonly count: number
  }
}

/**
 * One line of a run of a package's mutants
 *
 * **Details**
 *
 * `mutantsSentence` prints the failing cases (`BaselineFails`, `EvidenceFails`, `Differs`, `Failed`, `Unknown`, `Duplicated`, `NothingLeft`, `NoVitest`, `Usage`) as errors and every other case as ordinary output.
 *
 * @see {@link MutantsFinding.Encoded} for the input alternatives including `Listed.Encoded` and `LeftOut.Encoded`
 * @category models
 */
export const MutantsFinding = S.TaggedUnion({
  Listed: {
    key,
    target: S.String.pipe(S.annotateKey({ description: "Its target" })),
    kind: MutantKind.pipe(S.annotateKey({ description: "Its kind" })),
    expect: Holder.pipe(S.annotateKey({ description: "What held it in its first run" })),
    file: S.String.pipe(S.annotateKey({ description: "The file it changes" }))
  },
  LeftOut: { keys },
  NotRun: { key, reason: S.String.pipe(S.annotateKey({ description: "Why it is not run" })) },
  Starting: {
    mutants: count,
    jobs: count,
    load: S.String.pipe(S.annotateKey({ description: "The machine's load average" }))
  },
  BaselinePasses: { proof: proofRan, took },
  BaselineFails: {
    proof: proofRan,
    took,
    said: S.String.pipe(S.annotateKey({ description: "What the unchanged copy's run found" }))
  },
  Unrecorded: { keys },
  EvidencePasses: { files, took },
  EvidenceFails: {
    files,
    took,
    said: S.String.pipe(S.annotateKey({ description: "What the unchanged copy's run found" }))
  },
  NotHeld: { key, files },
  PartTaken: {
    turn: S.Boolean.pipe(S.annotateKey({ description: "Whether it is a turn of a rotation, or a part of one run" })),
    index: count,
    total: count,
    keys
  },
  Ran: {
    key,
    found: TrialClass.pipe(S.annotateKey({ description: "The run's class" })),
    took,
    verdict: Verdict.pipe(S.annotateKey({ description: "How it compares with the first run" })),
    said: S.String.pipe(S.annotateKey({ description: "What noticed the change, or the note" }))
  },
  Counted: {
    label: S.String.pipe(S.annotateKey({ description: "class or trial" })),
    counts: S.Array(Count).pipe(S.annotateKey({ description: "The counts, in their order" }))
  },
  TargetCounted: {
    target: S.String.pipe(S.annotateKey({ description: "The target" })),
    mutants: count,
    rule: count,
    proof: count,
    story: count,
    neither: count,
    timeout: count,
    testTime: S.Duration.pipe(S.annotateKey({ description: "The time its runs took, added up" })),
    longest: S.Duration.pipe(S.annotateKey({ description: "The time its longest run took" }))
  },
  Wall: {
    took,
    before: S.String.pipe(S.annotateKey({ description: "The load average before" })),
    after: S.String.pipe(S.annotateKey({ description: "The load average after" }))
  },
  Improved: { keys },
  Agreed: { mutants: count },
  Differs: {
    key,
    files,
    verdict: Verdict.pipe(S.annotateKey({ description: "The verdict with every file run" }))
  },
  Failed: {
    key,
    what: S.String.pipe(S.annotateKey({ description: "How it failed" })),
    file: S.String.pipe(S.annotateKey({ description: "The file it changes" })),
    old: S.String.pipe(S.annotateKey({ description: "Its old text" })),
    new: S.String.pipe(S.annotateKey({ description: "Its new text" })),
    proof: proofRan,
    said: S.String.pipe(S.annotateKey({ description: "What the run found" }))
  },
  Unknown: {
    what: S.String.pipe(S.annotateKey({ description: "Which list named them" })),
    keys
  },
  Duplicated: { keys, file: S.String.pipe(S.annotateKey({ description: "The mutants file" })) },
  NothingLeft: {},
  NoVitest: { path: S.String.pipe(S.annotateKey({ description: "Where vitest was looked for" })) },
  Usage: { said: S.String.pipe(S.annotateKey({ description: "What is wrong with the flags" })) }
}).pipe(
  $I.annotate("MutantsFinding", { description: "One line of a run of a package's mutants" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    mutantsSentence: schema.match({
      Listed: (m) =>
        out(
          `${Str.padEnd(36)(m.key)} ${Str.padEnd(12)(m.target)} ${Str.padEnd(8)(MutantKind.mutantKindWords(m.kind))} ${Str.padEnd(6)(Holder.holderWords(m.expect))} ${m.file}`
        ),
      LeftOut: ({ keys: left }) => out(`left out, to be run apart: ${A.join(left, ", ")}`),
      NotRun: ({ key: name, reason }) => out(`NOT RUN ${name}: ${reason}`),
      Starting: ({ mutants: n, jobs, load }) => out(`${n} mutants, ${jobs} at a time; load ${load}`),
      BaselinePasses: ({ proof, took: t }) => out(`baseline ${ranOf(proof)} pass, ${inSeconds(t, 1)} s`),
      BaselineFails: ({ proof, took: t, said }) =>
        err(
          `BASELINE FAILS for ${proofOrStories(proof)} (${inSeconds(t, 1)} s): ${said}\nevery mutant would look held; nothing more is run`
        ),
      Unrecorded: ({ keys: unnamed }) =>
        out(`no file on record as holding them, so every file runs: ${A.join(unnamed, ", ")}`),
      EvidencePasses: ({ files: ran, took: t }) =>
        out(`baseline ${A.join(ran, ", ")} pass alone, ${inSeconds(t, 1)} s`),
      EvidenceFails: ({ files: ran, took: t, said }) =>
        err(
          `BASELINE FAILS for ${A.join(ran, ", ")} alone (${inSeconds(t, 1)} s): ${said}\nevery mutant would look held; nothing more is run`
        ),
      NotHeld: ({ key: name, files: ran }) =>
        out(`${name}: not held by ${A.join(ran, ", ")} alone, so every file runs`),
      PartTaken: ({ turn, index, total, keys: taken }) =>
        out(
          `${turn ? "turn" : "part"} ${index}/${total}${turn ? " of the rotation" : ""}, ${taken.length} mutants: ${A.isReadonlyArrayEmpty(taken) ? "none to run" : A.join(taken, ", ")}`
        ),
      Ran: ({ key: name, found, took: t, verdict, said }) =>
        out(
          `${Str.padEnd(36)(name)} ${Str.padEnd(8)(trialClassWords(found))} ${t.pipe(inSeconds(1), Str.padStart(7))}s  ${Str.padEnd(11)(verdictWords(verdict))} ${short(said, 120)}`
        ),
      Counted: ({ label, counts }) =>
        out(
          `${Str.padEnd(9)(`${label}:`)}${A.join(
            A.map(counts, (c) => `${trialClassWords(c.name)} ${c.count}`),
            ", "
          )}`
        ),
      TargetCounted: (t) =>
        out(
          `  ${Str.padEnd(12)(t.target)} ${Str.padStart(3)(`${t.mutants}`)} mutants  rule ${Str.padStart(3)(`${t.rule}`)}  proof ${Str.padStart(3)(`${t.proof}`)}  story ${Str.padStart(3)(`${t.story}`)}  neither ${t.neither}  timeout ${t.timeout}  test time ${t.testTime.pipe(inSeconds(1), Str.padStart(8))} s  longest ${t.longest.pipe(inSeconds(1), Str.padStart(7))} s`
        ),
      Wall: ({ took: t, before, after }) => out(`wall ${inSeconds(t, 0)} s; load before ${before}, after ${after}`),
      Improved: ({ keys: better }) =>
        out(`held by a rule where the trial had a story only (improvement): ${A.join(better, ", ")}`),
      Agreed: ({ mutants: n }) =>
        out(`recorded evidence first and every file give the same verdict for all ${n} mutants`),
      Differs: ({ key: name, files: ran, verdict }) =>
        err(`DIFFERS ${name}: same by ${A.join(ran, ", ")} alone, ${verdictWords(verdict)} with every file run`),
      Failed: (f) =>
        err(
          `FAIL ${f.key}: ${f.what}. Change in ${f.file}: ${quoted(f.old)} -> ${quoted(f.new)}. Ran ${ranOf(f.proof)}: ${short(f.said, 200)}`
        ),
      Unknown: ({ what, keys: unknown }) => err(`unknown ${what}: ${A.join(unknown, ", ")}`),
      Duplicated: ({ keys: twice, file }) =>
        err(`${file}: each key names one mutant, and these name more than one: ${A.join(twice, ", ")}`),
      NothingLeft: () => err("nothing is left to run"),
      NoVitest: ({ path }) => err(`vitest not found at ${path}: run bun install first`),
      Usage: ({ said }) => err(said)
    })
  }))
)

export type MutantsFinding = typeof MutantsFinding.Type

export declare namespace MutantsFinding {
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"Listed"`.
   *
   * @category models
   */
  export type Listed = Extract<MutantsFinding, { readonly _tag: "Listed" }>
  /**
   * The wire representation of the `Listed` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Listed {
    /**
     * The `Listed` case of `MutantsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Listed"
      readonly key: string
      readonly target: string
      readonly kind: MutantKind.Encoded
      readonly expect: Holder.Encoded
      readonly file: string
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"LeftOut"`. Read the decoded payload from `keys`.
   *
   * @category models
   */
  export type LeftOut = Extract<MutantsFinding, { readonly _tag: "LeftOut" }>
  /**
   * The wire representation of the `LeftOut` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace LeftOut {
    /**
     * The `LeftOut` case of `MutantsFinding` in its serialized form, with `keys`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LeftOut"
      readonly keys: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"NotRun"`.
   *
   * @category models
   */
  export type NotRun = Extract<MutantsFinding, { readonly _tag: "NotRun" }>
  /**
   * The wire representation of the `NotRun` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotRun {
    /**
     * The `NotRun` case of `MutantsFinding` in its serialized form, with `key`, `reason`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotRun"
      readonly key: string
      readonly reason: string
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"Starting"`.
   *
   * @category models
   */
  export type Starting = Extract<MutantsFinding, { readonly _tag: "Starting" }>
  /**
   * The wire representation of the `Starting` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Starting {
    /**
     * The `Starting` case of `MutantsFinding` in its serialized form, with `mutants`, `jobs`, `load`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Starting"
      readonly mutants: number
      readonly jobs: number
      readonly load: string
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"BaselinePasses"`.
   *
   * @category models
   */
  export type BaselinePasses = Extract<MutantsFinding, { readonly _tag: "BaselinePasses" }>
  /**
   * The wire representation of the `BaselinePasses` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace BaselinePasses {
    /**
     * The `BaselinePasses` case of `MutantsFinding` in its serialized form, with `proof`, `took`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "BaselinePasses"
      readonly proof: O.Option<string>
      readonly took: Duration.Duration
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"BaselineFails"`.
   *
   * @category models
   */
  export type BaselineFails = Extract<MutantsFinding, { readonly _tag: "BaselineFails" }>
  /**
   * The wire representation of the `BaselineFails` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace BaselineFails {
    /**
     * The `BaselineFails` case of `MutantsFinding` in its serialized form, with `proof`, `took`, `said`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "BaselineFails"
      readonly proof: O.Option<string>
      readonly took: Duration.Duration
      readonly said: string
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"Unrecorded"`. Read the decoded payload from `keys`.
   *
   * @category models
   */
  export type Unrecorded = Extract<MutantsFinding, { readonly _tag: "Unrecorded" }>
  /**
   * The wire representation of the `Unrecorded` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unrecorded {
    /**
     * The `Unrecorded` case of `MutantsFinding` in its serialized form, with `keys`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unrecorded"
      readonly keys: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"EvidencePasses"`.
   *
   * @category models
   */
  export type EvidencePasses = Extract<MutantsFinding, { readonly _tag: "EvidencePasses" }>
  /**
   * The wire representation of the `EvidencePasses` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace EvidencePasses {
    /**
     * The `EvidencePasses` case of `MutantsFinding` in its serialized form, with `files`, `took`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "EvidencePasses"
      readonly files: ReadonlyArray<string>
      readonly took: Duration.Duration
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"EvidenceFails"`.
   *
   * @category models
   */
  export type EvidenceFails = Extract<MutantsFinding, { readonly _tag: "EvidenceFails" }>
  /**
   * The wire representation of the `EvidenceFails` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace EvidenceFails {
    /**
     * The `EvidenceFails` case of `MutantsFinding` in its serialized form, with `files`, `took`, `said`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "EvidenceFails"
      readonly files: ReadonlyArray<string>
      readonly took: Duration.Duration
      readonly said: string
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"NotHeld"`.
   *
   * @category models
   */
  export type NotHeld = Extract<MutantsFinding, { readonly _tag: "NotHeld" }>
  /**
   * The wire representation of the `NotHeld` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotHeld {
    /**
     * The `NotHeld` case of `MutantsFinding` in its serialized form, with `key`, `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotHeld"
      readonly key: string
      readonly files: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"PartTaken"`.
   *
   * @category models
   */
  export type PartTaken = Extract<MutantsFinding, { readonly _tag: "PartTaken" }>
  /**
   * The wire representation of the `PartTaken` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace PartTaken {
    /**
     * The `PartTaken` case of `MutantsFinding` in its serialized form, with `turn`, `index`, `total`, `keys`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PartTaken"
      readonly turn: boolean
      readonly index: number
      readonly total: number
      readonly keys: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"Ran"`.
   *
   * @category models
   */
  export type Ran = Extract<MutantsFinding, { readonly _tag: "Ran" }>
  /**
   * The wire representation of the `Ran` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Ran {
    /**
     * The `Ran` case of `MutantsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Ran"
      readonly key: string
      readonly found: TrialClass.Encoded
      readonly took: Duration.Duration
      readonly verdict: Verdict.Encoded
      readonly said: string
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"Counted"`.
   *
   * @category models
   */
  export type Counted = Extract<MutantsFinding, { readonly _tag: "Counted" }>
  /**
   * The wire representation of the `Counted` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Counted {
    /**
     * The `Counted` case of `MutantsFinding` in its serialized form, with `label`, `counts`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Counted"
      readonly label: string
      readonly counts: ReadonlyArray<Count.Encoded>
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"TargetCounted"`.
   *
   * @category models
   */
  export type TargetCounted = Extract<MutantsFinding, { readonly _tag: "TargetCounted" }>
  /**
   * The wire representation of the `TargetCounted` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TargetCounted {
    /**
     * The `TargetCounted` case of `MutantsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TargetCounted"
      readonly target: string
      readonly mutants: number
      readonly rule: number
      readonly proof: number
      readonly story: number
      readonly neither: number
      readonly timeout: number
      readonly testTime: Duration.Duration
      readonly longest: Duration.Duration
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"Wall"`.
   *
   * @category models
   */
  export type Wall = Extract<MutantsFinding, { readonly _tag: "Wall" }>
  /**
   * The wire representation of the `Wall` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Wall {
    /**
     * The `Wall` case of `MutantsFinding` in its serialized form, with `took`, `before`, `after`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Wall"
      readonly took: Duration.Duration
      readonly before: string
      readonly after: string
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"Improved"`. Read the decoded payload from `keys`.
   *
   * @category models
   */
  export type Improved = Extract<MutantsFinding, { readonly _tag: "Improved" }>
  /**
   * The wire representation of the `Improved` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Improved {
    /**
     * The `Improved` case of `MutantsFinding` in its serialized form, with `keys`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Improved"
      readonly keys: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"Agreed"`. Read the decoded payload from `mutants`.
   *
   * @category models
   */
  export type Agreed = Extract<MutantsFinding, { readonly _tag: "Agreed" }>
  /**
   * The wire representation of the `Agreed` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Agreed {
    /**
     * The `Agreed` case of `MutantsFinding` in its serialized form, with `mutants`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Agreed"
      readonly mutants: number
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"Differs"`.
   *
   * @category models
   */
  export type Differs = Extract<MutantsFinding, { readonly _tag: "Differs" }>
  /**
   * The wire representation of the `Differs` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Differs {
    /**
     * The `Differs` case of `MutantsFinding` in its serialized form, with `key`, `files`, `verdict`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Differs"
      readonly key: string
      readonly files: ReadonlyArray<string>
      readonly verdict: Verdict.Encoded
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"Failed"`.
   *
   * @category models
   */
  export type Failed = Extract<MutantsFinding, { readonly _tag: "Failed" }>
  /**
   * The wire representation of the `Failed` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Failed {
    /**
     * The `Failed` case of `MutantsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Failed"
      readonly key: string
      readonly what: string
      readonly file: string
      readonly old: string
      readonly new: string
      readonly proof: O.Option<string>
      readonly said: string
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"Unknown"`.
   *
   * @category models
   */
  export type Unknown = Extract<MutantsFinding, { readonly _tag: "Unknown" }>
  /**
   * The wire representation of the `Unknown` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unknown {
    /**
     * The `Unknown` case of `MutantsFinding` in its serialized form, with `what`, `keys`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unknown"
      readonly what: string
      readonly keys: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"Duplicated"`.
   *
   * @category models
   */
  export type Duplicated = Extract<MutantsFinding, { readonly _tag: "Duplicated" }>
  /**
   * The wire representation of the `Duplicated` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Duplicated {
    /**
     * The `Duplicated` case of `MutantsFinding` in its serialized form, with `keys`, `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Duplicated"
      readonly keys: ReadonlyArray<string>
      readonly file: string
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"NothingLeft"`.
   *
   * @category models
   */
  export type NothingLeft = Extract<MutantsFinding, { readonly _tag: "NothingLeft" }>
  /**
   * The wire representation of the `NothingLeft` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NothingLeft {
    /**
     * The `NothingLeft` case of `MutantsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NothingLeft"
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"NoVitest"`. Read the decoded payload from `path`.
   *
   * @category models
   */
  export type NoVitest = Extract<MutantsFinding, { readonly _tag: "NoVitest" }>
  /**
   * The wire representation of the `NoVitest` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoVitest {
    /**
     * The `NoVitest` case of `MutantsFinding` in its serialized form, with `path`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoVitest"
      readonly path: string
    }
  }
  /**
   * Narrows `MutantsFinding` to records whose `_tag` is `"Usage"`. Read the decoded payload from `said`.
   *
   * @category models
   */
  export type Usage = Extract<MutantsFinding, { readonly _tag: "Usage" }>
  /**
   * The wire representation of the `Usage` case of `MutantsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Usage {
    /**
     * The `Usage` case of `MutantsFinding` in its serialized form, with `said`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Usage"
      readonly said: string
    }
  }
  /**
   * The encoded form accepted by the `MutantsFinding` schema.
   *
   * @see {@link MutantsFinding} for the schema that distinguishes the cases including `Listed.Encoded` and `LeftOut.Encoded`
   * @category models
   */
  export type Encoded =
    | Listed.Encoded
    | LeftOut.Encoded
    | NotRun.Encoded
    | Starting.Encoded
    | BaselinePasses.Encoded
    | BaselineFails.Encoded
    | Unrecorded.Encoded
    | EvidencePasses.Encoded
    | EvidenceFails.Encoded
    | NotHeld.Encoded
    | PartTaken.Encoded
    | Ran.Encoded
    | Counted.Encoded
    | TargetCounted.Encoded
    | Wall.Encoded
    | Improved.Encoded
    | Agreed.Encoded
    | Differs.Encoded
    | Failed.Encoded
    | Unknown.Encoded
    | Duplicated.Encoded
    | NothingLeft.Encoded
    | NoVitest.Encoded
    | Usage.Encoded
}

const { cases } = MutantsFinding

/** A run that ends on one line. */
const alone = (finding: MutantsFinding): ReadonlyArray<MutantsFinding> => A.of(finding)

/**
 * Text made one line, cut to `n` characters with an ellipsis.
 *
 * @category formatting
 */
export const short: {
  /**
   * Data-last. Reserving the last character for an ellipsis.
   *
   * **Example** (Reserving the last character for an ellipsis)
   *
   * ```ts
   * import { short } from "./Mutants.task.ts"
   *
   * short(4)("abcdef") // => "abc…"
   * ```
   */
  (n: number): (text: string) => string
  /**
   * Data-first. Collapsing line breaks in a mutation report.
   *
   * **Example** (Collapsing line breaks in a mutation report)
   *
   * ```ts
   * import { short } from "./Mutants.task.ts"
   *
   * short("old\n  value", 12) // => "old value"
   * ```
   */
  (text: string, n: number): string
} = dual(2, (text: string, n: number): string => {
  const line = A.join(A.filter(Str.split(/\s+/)(text), Str.isNonEmpty), " ")
  return line.length <= n ? line : `${Str.slice(0, n - 1)(line)}…`
})

/** A text as a quoted literal, its line ends and quotes shown. */
const quoted = (text: string): string =>
  `"${Str.replaceAll('"', '\\"')(Str.replaceAll("\n", "\\n")(Str.replaceAll("\\", "\\\\")(text)))}"`

/** What a run was given: its proof and the stories, or the stories alone. */
const ranOf = (proof: O.Option<string>): string =>
  O.match(proof, { onNone: () => "the stories alone", onSome: (file) => `${file} and the stories` })

/** The proof a baseline ran, or the stories where there is none. */
const proofOrStories = (proof: O.Option<string>): string => O.getOrElse(proof, () => "the stories")

/** A duration as seconds, with `digits` after the point. */
const inSeconds: {
  (digits: number): (duration: Duration.Duration) => string
  (duration: Duration.Duration, digits: number): string
} = dual(2, (duration: Duration.Duration, digits: number): string => Duration.toSeconds(duration).toFixed(digits))

// ---------------------------------------------------------------------------------------------------------------
// Making a mutant's change.

/** Where `sought` is first found in `text` at `from` or after it. */
const findFrom: {
  (sought: string, from: number): (text: string) => O.Option<number>
  (text: string, sought: string, from: number): O.Option<number>
} = dual(3, (text: string, sought: string, from: number): O.Option<number> =>
  O.map(Str.indexOf(sought)(Str.slice(from)(text)), (at) => at + from)
)

/**
 * The text of a file with a mutant's change made, or why it cannot be made: an anchor or the end not found, the old
 * text found other than once between them, or a change that changes nothing.
 *
 * @category combinators
 */
export const applyMutant: {
  /**
   * Data-last. Rejecting an ambiguous change.
   *
   * **Example** (Rejecting an ambiguous change)
   *
   * ```ts
   * import { applyMutant } from "./Mutants.task.ts"
   * import * as Result from "effect/Result"
   * import * as O from "effect/Option"
   * import { Mutant } from "./Mutants.schema.ts"
   *
   * const mutant = Mutant.make({ key: "quantity", target: "Stock", kind: "Check", file: "src/Stock.ts",
   *   anchors: ["const quantity"], until: O.none(), old: "1", new: "0", proof: O.some("test/Stock.prove.test.ts"),
   *   expect: "Rule", trialRules: ["NonNegative"], trialStories: [] })
   *
   * Result.isFailure(applyMutant(mutant)("const quantity = 1 + 1")) // => true
   * ```
   */
  (mutant: Mutant): (text: string) => Result.Result<string, string>
  /**
   * Data-first. Changing the unique match after the anchor.
   *
   * **Example** (Changing the unique match after the anchor)
   *
   * ```ts
   * import { applyMutant } from "./Mutants.task.ts"
   * import * as Result from "effect/Result"
   * import * as O from "effect/Option"
   * import { Mutant } from "./Mutants.schema.ts"
   *
   * const mutant = Mutant.make({ key: "quantity", target: "Stock", kind: "Check", file: "src/Stock.ts",
   *   anchors: ["const quantity"], until: O.none(), old: "1", new: "0", proof: O.some("test/Stock.prove.test.ts"),
   *   expect: "Rule", trialRules: ["NonNegative"], trialStories: [] })
   *
   * Result.getOrThrow(applyMutant("const price = 1; const quantity = 1", mutant)) // => "const price = 1; const quantity = 0"
   * ```
   */
  (text: string, mutant: Mutant): Result.Result<string, string>
} = dual(2, (text: string, mutant: Mutant): Result.Result<string, string> => {
  const origin: Result.Result<number, string> = Result.succeed(0)
  const anchored = A.reduce(mutant.anchors, origin, (at, anchor) =>
    Result.flatMap(at, (from) =>
      O.match(findFrom(text, anchor, from), {
        onNone: () => Result.fail(`anchor not found: ${quoted(anchor)}`),
        onSome: (found) => Result.succeed(found)
      })
    )
  )
  const last = A.lastNonEmpty(mutant.anchors)
  return Result.flatMap(anchored, (start) => {
    const whole: Result.Result<number, string> = Result.succeed(text.length)
    const ended = O.match(mutant.until, {
      onNone: () => whole,
      onSome: (until) =>
        O.match(findFrom(text, until, start + last.length), {
          onNone: () => Result.fail(`end not found: ${quoted(until)}`),
          onSome: (end) => Result.succeed(end)
        })
    })
    return Result.flatMap(ended, (end) => {
      const region = Str.slice(start, end)(text)
      const times = Str.split(mutant.old)(region).length - 1
      if (times !== 1) {
        return Result.fail(
          `old text found ${times} times after the anchors, where it must be once: ${quoted(mutant.old)}`
        )
      }
      return O.match(Str.indexOf(mutant.old)(region), {
        onNone: () => Result.fail(`old text not found: ${quoted(mutant.old)}`),
        onSome: (at) => {
          const i = start + at
          const changed = `${Str.slice(0, i)(text)}${mutant.new}${Str.slice(i + mutant.old.length)(text)}`
          return changed === text ? Result.fail("the change changes nothing") : Result.succeed(changed)
        }
      })
    })
  })
})

// ---------------------------------------------------------------------------------------------------------------
// Reading a run.

const ruleLine = /'(violated|not proved|proved for short lists only|read wrongly|not read|not decided) {2}([^']+)'/g
const expected = /expected (.{1,60}?) to (?:be|deeply equal) (.{1,60}?)(?:\s*\/\/|$)/m
// A rule's name as a report prints it: `OutcomesAddUpToTheRows`, or `Row.TheSizeOfByIsTrue` in a decision's report.
const ruleNamePattern = /^((?:[A-Z][A-Za-z0-9]*\.)?[A-Z][A-Za-z0-9]*)(?=$|:| \()/
const standing =
  /^(?:Violated|Unconfirmed|violated|not proved|proved for short lists only|read wrongly|not read|not decided)\s+/
const broken = /\bviolated\b/
const topLine = /^✗ (.+?)(?:: expected .*)?$/
// Every way a rule can fail for a command, and an invariant the starting state breaks ("does not hold on the initial
// state"): one left out would let a line read as only "not decided" where more is known.
const subLine =
  /^\s+✗ (\S+?):? (violated|not proved|proved for short lists only|unconfirmed|read wrongly|not read|not supported|not decided|not hold on the initial state)\b/
/** The commands a failed rule is still proved for, on one line under it. */
const provedLine = /^\s+✓ proved for (.+)$/
/**
 * A rule's line on which every failing standing is "not decided": alone before or after its name, or one for each
 * command, after the commands the rule is proved for.
 */
const undecidedLine =
  /^(?:not decided \S+|\S+: not decided|\S+ \((?:proved for \S+(?: and \S+)*, )?\S+ not decided(?:, \S+ not decided)*\))$/
const timedOut = "timed out"
/** How a proof test ends: its time limit in milliseconds, alone on a line, then the call closed. */
const proofLimit = /\n {4}[0-9_]+\n {2}\)\n/g

/**
 * The rule a line names, without how it stands and without its commands; none when the line names no rule.
 *
 * @category getters
 */
export const ruleName = (text: string): O.Option<string> =>
  O.flatMap(Str.match(ruleNamePattern)(Str.replace(standing, "")(Str.trim(text))), (m) => A.get(m, 1))

const lines = (text: string) => Str.split(/\r?\n/)(text)

/** The name of a baseline's copy: its proof's, or `stories` where the stories run alone. */
const baselineName = (proof: O.Option<string>): string =>
  O.match(proof, { onNone: () => "stories", onSome: (file) => Str.replace(".prove", "")(fileOf(file)) })

// The report printed beside a failure (`whatBroke` in a model's `proving.ts`): a line "✗ <rule>" for each rule
// not proved, and under it "    ✗ <command>: <how it stands>" for the import's rules. A "✗" line that names no rule
// ("✗ DecideGroup is never accepted") is the report's own, and no rule.
interface Walk {
  readonly current: O.Option<string>
  readonly under: Chunk.Chunk<string>
  readonly proved: O.Option<string>
}
const nothingUnder = { under: Chunk.empty<string>(), proved: O.none<string>() }

/**
 * The rule a walk is at, with how it stands. A rule that is violated says enough by that. One only left undecided says
 * what it is proved for, since the command that broke it before may be among those.
 */
const closed = (walk: Walk): O.Option<string> =>
  O.map(walk.current, (rule) => {
    const under = A.fromIterable(walk.under)
    const said = A.every(under, Str.endsWith(" not decided")) ? A.appendAll(A.fromOption(walk.proved), under) : under
    return A.isReadonlyArrayNonEmpty(under) ? `${rule} (${A.join(said, ", ")})` : rule
  })

/** A walk one line further, with the rule that line closes. */
const walkedLine = ({
  walk,
  line
}: {
  readonly walk: Walk
  readonly line: string
}): readonly [Walk, O.Option<string>] => {
  const top = Str.match(topLine)(line)
  if (O.isSome(top)) return [{ current: A.get(top.value, 1), ...nothingUnder }, closed(walk)]
  if (O.isNone(walk.current)) return [walk, O.none()]
  const sub = Str.match(subLine)(line)
  if (O.isSome(sub)) {
    return [{ ...walk, under: Chunk.append(walk.under, `${sub.value[1]} ${sub.value[2]}`) }, O.none()]
  }
  const proved = O.flatMap(Str.match(provedLine)(line), (match) => A.get(match, 1))
  if (O.isSome(proved)) {
    return [{ ...walk, proved: O.some(`proved for ${Str.replaceAll(", ", " and ")(proved.value)}`) }, O.none()]
  }
  return Str.startsWith(" ")(line) ? [walk, O.none()] : [{ current: O.none(), ...nothingUnder }, closed(walk)]
}

/** What the printed report says failed, a line for each rule. */
const reportedLines = (text: string): ReadonlyArray<string> => {
  const start: Walk = { current: O.none(), ...nothingUnder }
  const [last, before] = A.mapAccum(lines(text), start, (walk, line) => walkedLine({ walk, line }))
  return A.filter(A.dedupe(A.getSomes(A.append(before, closed(last)))), (r) => !Str.startsWith("Import folds")(r))
}

/**
 * What a compared list of rules says that the report does not: each rule with its standing, but for one the report
 * gives with that standing. A proof can fail with both, each with its own rules.
 */
const comparedLines = ({
  text,
  reported
}: {
  readonly text: string
  readonly reported: ReadonlyArray<string>
}): ReadonlyArray<string> => {
  const named = A.map(A.fromIterable(Str.matchAll(ruleLine)(text)), (m) => ({
    stands: `${m[1]}`,
    line: `${m[1]} ${Str.trim(`${m[2]}`)}`
  }))
  const isReported = (item: { readonly stands: string; readonly line: string }) =>
    A.some(
      reported,
      (r) => Str.includes(item.stands)(r) && O.exists(ruleName(item.line), (name) => O.contains(ruleName(r), name))
    )
  return A.dedupe(
    A.map(
      A.filter(named, (item) => !isReported(item)),
      (item) => item.line
    )
  )
}

/** What the proof said broke, in two lists: the rules violated, and what failed that is no rule. */
const whyProof = (messages: ReadonlyArray<string>) => {
  const text = A.join(messages, "\n")
  const reported = reportedLines(text)
  const compared = comparedLines({ text, reported })
  // Only "violated" is a rule noticing the change: the solver found a state and a command, and the real code broke
  // the rule on them. Every other standing is the prover not finishing, not reading the changed code, or not
  // confirming what it found, and none of those shows that a rule forbids the change.
  const isRule = (r: string) => O.isSome(ruleName(r)) && broken.test(r)
  // A compared list names a command whose schema failed as it names a rule. Where the report is there to name the
  // rules, a line only the list has is never taken for a rule noticing the change.
  const naming = A.isReadonlyArrayEmpty(reported) ? compared : reported
  const rules = A.filter(naming, isRule)
  const other = A.filter(A.appendAll(reported, compared), (r) => !A.contains(rules, r))
  if (A.isReadonlyArrayNonEmpty(rules) || A.isReadonlyArrayNonEmpty(other)) return { rules, other }
  return O.match(Str.match(expected)(text), {
    onSome: (m) => ({
      rules: A.empty<string>(),
      other: [`expected ${Str.trim(`${m[2]}`)}, got ${Str.trim(`${m[1]}`)}`]
    }),
    onNone: () => ({
      rules: A.empty<string>(),
      other: [
        O.match(
          A.findFirst(lines(text), (line) => Str.isNonEmpty(Str.trim(line))),
          { onNone: () => "no message", onSome: (line) => short(line, 140) }
        )
      ]
    })
  })
}

/** What one report says: what failed and how, a test that ran out of time kept apart from one that failed. */
class Read extends S.Opaque<Read, { readonly brand: unique symbol }>()(
  S.Struct({
    rules: S.Array(S.String).pipe(S.annotateKey({ description: "Rules that noticed the mutation" })),
    other: S.Array(S.String).pipe(S.annotateKey({ description: "Other failures in the proof" })),
    stories: S.Array(S.String).pipe(S.annotateKey({ description: "Failing story tests" })),
    timeouts: S.Array(S.String).pipe(S.annotateKey({ description: "Tests that ran out of time" })),
    unloaded: S.Array(S.String).pipe(
      S.annotateKey({ description: "Files that could not load, or failed outside their tests" })
    ),
    missing: S.Array(S.String).pipe(S.annotateKey({ description: "Requested files absent from the report" })),
    nonePassed: S.Array(S.String).pipe(S.annotateKey({ description: "Requested files with no passing test" }))
  }).pipe($I.annotate("MutantRead", { description: "Evidence from a mutant proof and its stories" }))
) {}

/**
 * Evidence from a mutant proof and its stories
 *
 * @category models
 */
export type { Read }

/** A test file a run was given: its path in the copy, absolute and normalized, and as the mutants file names it. */
interface Asked {
  readonly path: string
  readonly name: string
}

/**
 * The set-ups of a file that failed: an error of the file, or of a describe block, with every test under it skipped. A
 * test that ran shows the set-up passed, so the error is a tear-down's; and a file with a test still pending never
 * ended (its worker died), so nothing is read from it.
 */
const failedSetUps = ({
  result,
  failures
}: {
  readonly result: TestFile
  readonly failures: ReadonlyArray<SuiteFailure>
}): ReadonlyArray<SuiteFailure> => {
  const tests = result.assertionResults
  if (A.some(tests, (test) => TestStatus.is.pending(test.status))) return []
  return A.filter(failures, ({ suite }) => {
    const under = A.filter(tests, (test) =>
      O.match(suite, {
        onNone: () => true,
        onSome: (title) => A.contains(test.ancestorTitles, title)
      })
    )
    return A.isReadonlyArrayNonEmpty(under) && A.every(under, (test) => TestStatus.is.skipped(test.status))
  })
}

/** What one test file of a report says of the change: its failed tests, and its failed set-ups beside them. */
const fileEvidence = ({
  result,
  setUps,
  isProof
}: {
  readonly result: TestFile
  readonly setUps: ReadonlyArray<SuiteFailure>
  readonly isProof: boolean
}): Pick<Read, "rules" | "other" | "stories" | "timeouts" | "unloaded"> => {
  const failed = A.filter(result.assertionResults, (test) => TestStatus.is.failed(test.status))
  const label = labelOf(result.name)
  const nothing = { unloaded: [], timeouts: [], rules: [], other: [], stories: [] }
  if (FileStatus.is.failed(result.status) && A.isReadonlyArrayEmpty(failed) && A.isReadonlyArrayEmpty(setUps)) {
    // Tests were found, so the file loaded: its worker died, or a tear-down failed. Neither is a test noticing.
    const how = A.isReadonlyArrayEmpty(result.assertionResults) ? "did not load" : "failed outside its tests"
    return { ...nothing, unloaded: [`${label}: ${how}: ${short(result.message, 80)}`] }
  }
  const title = (test: TestCase) => `${label}: ${Str.isNonEmpty(test.title) ? test.title : test.fullName}`
  const setUpOf = ({ suite }: SuiteFailure) =>
    O.match(suite, { onNone: () => "the set-up of the file", onSome: (name) => `the set-up of "${name}"` })
  const setUpTitle = (setUp: SuiteFailure) => `${label}: ${setUpOf(setUp)} failed`
  const said = (test: TestCase) => A.getSomes(test.failureMessages)
  const [late, real] = A.partition(
    failed,
    Filter.fromPredicate((test) => Str.includes(timedOut)(A.join(said(test), " ")))
  )
  const [slow, broke] = A.partition(
    setUps,
    Filter.fromPredicate((setUp) => Str.includes(timedOut)(setUp.said))
  )
  const timeouts = [...A.map(late, title), ...A.map(slow, setUpTitle)]
  if (!isProof) return { ...nothing, timeouts, stories: [...A.map(real, title), ...A.map(broke, setUpTitle)] }
  const why = A.isReadonlyArrayNonEmpty(real) ? whyProof(A.flatMap(real, said)) : nothing
  const unready = A.map(broke, (setUp) => `${setUpOf(setUp)} failed: ${short(setUp.said, 140)}`)
  return { ...nothing, timeouts, rules: why.rules, other: [...why.other, ...unready] }
}

/**
 * Reads vitest's report of a mutant's proof and story files. A file is matched by its whole path in the copy: vitest
 * runs every file whose path holds a filter it is given, so a filter for one proof also runs a file of the same name in
 * a deeper folder whose path ends the same way, and such a file is no file asked for, read for nothing.
 *
 * @category rules
 */
const readReport: {
  (
    failures: ReadonlyArray<SuiteFailure>,
    proof: O.Option<Asked>,
    stories: ReadonlyArray<Asked>,
    normalize: (path: string) => string
  ): (report: VitestReport) => Read
  (
    report: VitestReport,
    failures: ReadonlyArray<SuiteFailure>,
    proof: O.Option<Asked>,
    stories: ReadonlyArray<Asked>,
    normalize: (path: string) => string
  ): Read
} = dual(
  5,
  (
    report: VitestReport,
    failures: ReadonlyArray<SuiteFailure>,
    proof: O.Option<Asked>,
    stories: ReadonlyArray<Asked>,
    normalize: (path: string) => string
  ): Read => {
    const asked = A.dedupeWith([...O.toArray(proof), ...stories], (a, b) => a.path === b.path)
    const askedPaths = HashSet.fromIterable(A.map(asked, (file) => file.path))
    const results = A.filter(report.testResults, (result) => HashSet.has(askedPaths, normalize(result.name)))
    const perFile = A.map(results, (result) => {
      const path = normalize(result.name)
      return fileEvidence({
        result,
        setUps: failedSetUps({ result, failures: A.filter(failures, (each) => each.file === path) }),
        isProof: O.exists(proof, (file) => path === file.path)
      })
    })
    const passedIn = HashSet.fromIterable(
      A.map(
        A.filter(results, (result) => A.some(result.assertionResults, (test) => TestStatus.is.passed(test.status))),
        (result) => normalize(result.name)
      )
    )
    const ran = HashSet.fromIterable(A.map(results, (result) => normalize(result.name)))
    const names = (files: ReadonlyArray<Asked>) =>
      A.sort(
        A.map(files, (file) => file.name),
        Order.String
      )
    return Read.make({
      rules: A.flatMap(perFile, (f) => f.rules),
      other: A.flatMap(perFile, (f) => f.other),
      stories: A.flatMap(perFile, (f) => f.stories),
      timeouts: A.flatMap(perFile, (f) => f.timeouts),
      unloaded: A.flatMap(perFile, (f) => f.unloaded),
      missing: names(A.filter(asked, (file) => !HashSet.has(ran, file.path))),
      nonePassed: names(A.filter(asked, (file) => HashSet.has(ran, file.path) && !HashSet.has(passedIn, file.path)))
    })
  }
)

/**
 * A run's trial from what its report says: the strongest thing that noticed the change. A timeout notices nothing.
 *
 * @category rules
 */
const trialOf: {
  (took: Duration.Duration, read: Read, notes: ReadonlyArray<string>): (name: string) => Trial
  (name: string, took: Duration.Duration, read: Read, notes: ReadonlyArray<string>): Trial
} = dual(4, (name: string, took: Duration.Duration, read: Read, notes: ReadonlyArray<string>): Trial => {
  const t = Trial.cases
  if (A.isReadonlyArrayNonEmpty(read.missing)) {
    return t.NoResult.make({
      key: name,
      took,
      notes: [...notes, `files that did not run: ${A.join(read.missing, ", ")}`]
    })
  }
  if (A.isReadonlyArrayNonEmpty(read.unloaded))
    return t.NoResult.make({ key: name, took, notes: [...notes, A.join(read.unloaded, "; ")] })
  const noted = A.isReadonlyArrayNonEmpty(read.timeouts)
    ? [...notes, `ran out of time, and counted as nothing: ${A.join(read.timeouts, " | ")}`]
    : notes
  return noticedTrial({ name, took, read, noted })
})

/** A run that gave a result: a rule over a proof over a story over a timeout, which notices nothing, over neither. */
const noticedTrial = (run: {
  readonly name: string
  readonly took: Duration.Duration
  readonly read: Read
  readonly noted: ReadonlyArray<string>
}): Trial => {
  const { name, took, read, noted } = run
  const t = Trial.cases
  const why = [...read.rules, ...read.other]
  if (A.isReadonlyArrayNonEmpty(read.rules)) {
    const names = A.sort(A.dedupe(A.filterMap(read.rules, Filter.fromPredicateOption(ruleName))), Order.String)
    return t.Rule.make({ key: name, took, why, rules: names, stories: read.stories, notes: noted })
  }
  if (A.isReadonlyArrayNonEmpty(read.other))
    return t.Proof.make({ key: name, took, why, stories: read.stories, notes: noted })
  if (A.isReadonlyArrayNonEmpty(read.stories))
    return t.Story.make({ key: name, took, stories: read.stories, notes: noted })
  if (A.isReadonlyArrayNonEmpty(read.timeouts)) return t.TimedOut.make({ key: name, took, notes: noted })
  return t.Neither.make({ key: name, took, notes: noted })
}

/**
 * The rules the first run saw this mutant break that the proof no longer names.
 *
 * @category getters
 */
export const weakerRules: {
  /**
   * Data-last. Naming a rule absent from the later trial.
   *
   * **Example** (Naming a rule absent from the later trial)
   *
   * ```ts
   * import { weakerRules } from "./Mutants.task.ts"
   * import * as Duration from "effect/Duration"
   * import { Trial } from "./Mutants.schema.ts"
   * import * as O from "effect/Option"
   * import { Mutant } from "./Mutants.schema.ts"
   *
   * const mutant = Mutant.make({ key: "quantity", target: "Stock", kind: "Check", file: "src/Stock.ts",
   *   anchors: ["const quantity"], until: O.none(), old: "1", new: "0", proof: O.some("test/Stock.prove.test.ts"),
   *   expect: "Rule", trialRules: ["NonNegative"], trialStories: [] })
   * const trial = Trial.cases.Rule.make({ key: mutant.key, took: Duration.zero, why: ["NonNegative"], rules: ["NonNegative"], stories: [], notes: [] })
   *
   * const fewer = Trial.cases.Rule.make({ ...trial, rules: ["OtherRule"] })
   * weakerRules(fewer)(mutant) // => ["NonNegative"]
   * ```
   */
  (trial: Trial): (mutant: Mutant) => ReadonlyArray<string>
  /**
   * Data-first. Keeping a rule still named in the current trial.
   *
   * **Example** (Keeping a rule still named in the current trial)
   *
   * ```ts
   * import { weakerRules } from "./Mutants.task.ts"
   * import * as Duration from "effect/Duration"
   * import { Trial } from "./Mutants.schema.ts"
   * import * as O from "effect/Option"
   * import { Mutant } from "./Mutants.schema.ts"
   *
   * const mutant = Mutant.make({ key: "quantity", target: "Stock", kind: "Check", file: "src/Stock.ts",
   *   anchors: ["const quantity"], until: O.none(), old: "1", new: "0", proof: O.some("test/Stock.prove.test.ts"),
   *   expect: "Rule", trialRules: ["NonNegative"], trialStories: [] })
   * const trial = Trial.cases.Rule.make({ key: mutant.key, took: Duration.zero, why: ["NonNegative"], rules: ["NonNegative"], stories: [], notes: [] })
   *
   * weakerRules(mutant, trial) // => []
   * ```
   */
  (mutant: Mutant, trial: Trial): ReadonlyArray<string>
} = dual(2, (mutant: Mutant, trial: Trial): ReadonlyArray<string> => {
  const first = A.sort(A.dedupe(A.filterMap(mutant.trialRules, Filter.fromPredicateOption(ruleName))), Order.String)
  return A.filter(first, (name) => !A.contains(Trial.rulesOf(trial), name))
})

/**
 * Whether all that a trial lacks of the mutant's first run is the prover's answer: at least one rule is no longer
 * violated, and every line the proof gives of each such rule says "not decided" and nothing else. A rule the proof
 * does not name, or gives with any other standing beside it, is one something is known of.
 */
const leftUndecided: {
  (trial: Trial): (mutant: Mutant) => boolean
  (mutant: Mutant, trial: Trial): boolean
} = dual(2, (mutant: Mutant, trial: Trial): boolean => {
  const missing = weakerRules(mutant, trial)
  return (
    A.isReadonlyArrayNonEmpty(missing) &&
    A.every(missing, (rule) => {
      const said = A.filter(Trial.whyOf(trial), (line) => O.contains(ruleName(line), rule))
      return A.isReadonlyArrayNonEmpty(said) && A.every(said, (line) => undecidedLine.test(line))
    })
  )
})

/**
 * How a mutant's run compares with its first run.
 *
 * **Details**
 *
 * A mutant its first run found held by rules is `Weaker` when one of them is no longer violated, but `Undecided` when
 * the prover gave no answer for every one of those: nothing is then known of them. Both fail the run.
 *
 * @category getters
 */
export const verdictOf: {
  /**
   * Data-last. Reporting weaker detection when only another rule holds.
   *
   * **Example** (Reporting weaker detection when only another rule holds)
   *
   * ```ts
   * import { verdictOf } from "./Mutants.task.ts"
   * import * as Duration from "effect/Duration"
   * import { Trial } from "./Mutants.schema.ts"
   * import * as O from "effect/Option"
   * import { Mutant } from "./Mutants.schema.ts"
   *
   * const mutant = Mutant.make({ key: "quantity", target: "Stock", kind: "Check", file: "src/Stock.ts",
   *   anchors: ["const quantity"], until: O.none(), old: "1", new: "0", proof: O.some("test/Stock.prove.test.ts"),
   *   expect: "Rule", trialRules: ["NonNegative"], trialStories: [] })
   * const trial = Trial.cases.Rule.make({ key: mutant.key, took: Duration.zero, why: ["NonNegative"], rules: ["NonNegative"], stories: [], notes: [] })
   *
   * const other = Trial.cases.Rule.make({ ...trial, rules: ["OtherRule"] })
   * verdictOf(other)(mutant) // => "Weaker"
   * ```
   */
  (trial: Trial): (mutant: Mutant) => Verdict
  /**
   * Data-first. Confirming that the original rule still detects the change.
   *
   * **Example** (Confirming that the original rule still detects the change)
   *
   * ```ts
   * import { verdictOf } from "./Mutants.task.ts"
   * import * as Duration from "effect/Duration"
   * import { Trial } from "./Mutants.schema.ts"
   * import * as O from "effect/Option"
   * import { Mutant } from "./Mutants.schema.ts"
   *
   * const mutant = Mutant.make({ key: "quantity", target: "Stock", kind: "Check", file: "src/Stock.ts",
   *   anchors: ["const quantity"], until: O.none(), old: "1", new: "0", proof: O.some("test/Stock.prove.test.ts"),
   *   expect: "Rule", trialRules: ["NonNegative"], trialStories: [] })
   * const trial = Trial.cases.Rule.make({ key: mutant.key, took: Duration.zero, why: ["NonNegative"], rules: ["NonNegative"], stories: [], notes: [] })
   *
   * verdictOf(mutant, trial) // => "Same"
   * ```
   */
  (mutant: Mutant, trial: Trial): Verdict
} = dual(2, (mutant: Mutant, trial: Trial): Verdict =>
  Trial.match(trial, {
    ...passThroughTrial,
    Rule: (): Verdict =>
      Holder.match(mutant.expect, {
        Rule: (): Verdict =>
          A.isReadonlyArrayEmpty(weakerRules(mutant, trial))
            ? "Same"
            : leftUndecided(mutant, trial)
              ? "Undecided"
              : "Weaker",
        Story: (): Verdict => "Improvement"
      }),
    // The first run had a story only: a story must still fail. The proof's own numbers moving is not the story
    // noticing.
    Proof: (r): Verdict =>
      Holder.match(mutant.expect, {
        Rule: (): Verdict => (leftUndecided(mutant, trial) ? "Undecided" : "Weaker"),
        Story: (): Verdict => (A.isReadonlyArrayNonEmpty(r.stories) ? "Same" : "Weaker")
      }),
    // A story trial has a story failing (its schema holds one at least), and that is what a story kept asks.
    Story: (): Verdict => Holder.match(mutant.expect, { Rule: (): Verdict => "Weaker", Story: (): Verdict => "Same" })
  })
)

// ---------------------------------------------------------------------------------------------------------------
// The run.

/**
 * The flags of `mutants`, as given.
 *
 * @category models
 */
export interface MutantsFlags {
  /** The package's folder, from where the command was started. */
  readonly folder: string
  readonly all: boolean
  readonly sample: boolean
  readonly list: boolean
  /** Keys, comma-separated. */
  readonly only: O.Option<string>
  /** Keys to leave out, comma-separated. */
  readonly except: string
  /** One slice of the chosen mutants, as `<index>/<total>`: every nth of them, or one dealt by weight. */
  readonly shard: O.Option<string>
  /** One turn of a rotation over the chosen mutants, as `<total>` for the day's own or `<index>/<total>`. */
  readonly turn: O.Option<string>
  /** The number a turn is counted from in place of tonight's; an empty text is tonight's own. */
  readonly night: O.Option<string>
  /** What each mutant is judged on. */
  readonly judge: JudgeMode
  /** Copies run at once: the unchanged ones first, then the mutants. */
  readonly jobs: number
  readonly keep: boolean
  readonly baseline: boolean
  readonly nice: number
  readonly timeout: Duration.Duration
  /** Seconds a proof test may take, set in each copy; the test file's own limit when none. */
  readonly proofLimit: O.Option<Duration.Duration>
}

/**
 * Says one line as the run goes, before its summary.
 *
 * @category models
 */
export type Say = (finding: MutantsFinding) => Effect.Effect<void>

/**
 * Which mutants a run takes, read once from its flags: every one (`--all`), the sample (`--sample`), the keys named
 * (`--only <keys>`), or every one listed and none run (`--list`).
 */
type MutantSelection = Data.TaggedEnum<{
  readonly All: {}
  readonly Sample: {}
  readonly Only: { readonly keys: ReadonlyArray<string> }
  readonly List: {}
}>
const MutantSelection = Data.taggedEnum<MutantSelection>()

/** The selection flags, each with the flag a person types for it. */
const selectionFlags = (flags: MutantsFlags): ReadonlyArray<readonly [string, MutantSelection]> =>
  A.flatten([
    flags.all ? [["--all", MutantSelection.All()] as const] : [],
    flags.sample ? [["--sample", MutantSelection.Sample()] as const] : [],
    flags.only.pipe(
      O.toArray,
      A.map((only) => ["--only", MutantSelection.Only({ keys: keysIn(only) })] as const)
    ),
    flags.list ? [["--list", MutantSelection.List()] as const] : []
  ])

/** The one selection the flags make; none, or two at once, is a usage line that says so. */
const selectionOf = (flags: MutantsFlags): Result.Result<MutantSelection, MutantsFinding> => {
  const choose = "choose one of --all, --sample, --only <keys> or --list"
  return A.match(selectionFlags(flags), {
    onEmpty: () => Result.fail(cases.Usage.make({ said: choose })),
    onNonEmpty: (given) => {
      if (given.length === 1) return Result.succeed(A.headNonEmpty(given)[1])
      const named = A.map(given, ([flag]) => flag)
      const listed = `${A.join(A.initNonEmpty(named), ", ")} and ${A.lastNonEmpty(named)}`
      return Result.fail(cases.Usage.make({ said: `${listed} each choose the mutants: ${choose}` }))
    }
  })
}

/** The load average, from Linux's own file; `unknown` where there is none. */
const loadAverage = Effect.fnUntraced(function* (): Effect.fn.Return<string, never, Repo> {
  const repo = yield* Repo
  return yield* repo.text("/proc/loadavg").pipe(
    Effect.map((text) => A.join(A.take(A.filter(Str.split(/\s+/)(text), Str.isNonEmpty), 3), " ")),
    Effect.orElseSucceed(() => "unknown")
  )
})

/**
 * Where a package's copies are made: under the root's `.scratch`, exactly as deep as the package, so every relative
 * path that leaves the package reaches the same file from a copy.
 *
 * @category programs
 */
export const copiesFolder = Effect.fn("Mutants.copiesFolder")(function* (
  packageFolder: string
): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const fromRoot = repo.relative(packageFolder, repo.root)
  const parts = Str.split("/")(fromRoot)
  if (Str.startsWith("..")(fromRoot) || parts.length < 2) {
    return yield* RepoError.make({
      path: packageFolder,
      message: `${packageFolder}: a package with mutants sits two folders or more below the repository's root (packages/review, packages/<context>/domain), and its copies are made as deep as it is`
    })
  }
  const slug = A.join(parts, "-")
  // Two deep (as the review package is): each copy is made in `.scratch` itself, one folder below the root as the package is.
  if (parts.length === 2) return repo.join(repo.root, ".scratch")
  return parts.length === 3
    ? repo.join(repo.root, ".scratch", `mutants-${slug}`)
    : repo.join(repo.root, ".scratch", "mutants", slug, ...A.map(A.drop(parts, 4), () => "deeper"))
})

/** The package's files a copy holds: what vitest needs to run its tests as the package does. */
const copiedFiles = Effect.fn("Mutants.copiedFiles")(function* (
  packageFolder: string
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const entries = yield* repo.entries(packageFolder)
  const configs = A.filter(
    entries,
    (entry) =>
      !entry.directory &&
      (entry.name === "package.json" ||
        entry.name === "vitest.config.ts" ||
        (Str.startsWith("tsconfig")(entry.name) && Str.endsWith(".json")(entry.name)))
  )
  const folders = A.filter(entries, (entry) => entry.directory && (entry.name === "src" || entry.name === "test"))
  return A.map(
    A.sort(
      A.appendAll(folders, configs),
      Order.mapInput(Order.String, (entry: Entry) => entry.name)
    ),
    (entry) => entry.path
  )
})

const dash = (text: string) => (Str.isNonEmpty(text) ? text : "-")

const trialTable: {
  (trialFor: (mutant: Mutant) => Trial): (chosen: ReadonlyArray<Mutant>) => string
  (chosen: ReadonlyArray<Mutant>, trialFor: (mutant: Mutant) => Trial): string
} = dual(2, (chosen: ReadonlyArray<Mutant>, trialFor: (mutant: Mutant) => Trial): string => {
  const rows = A.map(chosen, (m) => {
    const trial = trialFor(m)
    return A.join(
      [
        m.key,
        m.target,
        MutantKind.mutantKindWords(m.kind),
        Holder.holderWords(m.expect),
        trialClassWords(classOf(trial)),
        verdictWords(verdictOf(m, trial)),
        inSeconds(tookOf(trial), 1),
        dash(A.join(Trial.whyOf(trial), "; ")),
        dash(A.join(Trial.storiesOf(trial), " | ")),
        dash(noteOf(trial))
      ],
      "\t"
    )
  })
  return `${A.join(["key\ttarget\tkind\ttrial\tclass\tverdict\tseconds\tproof said\tstories failed\tnote", ...rows], "\n")}\n`
})

/** The night's number as it was typed: a workflow passes the flag with no text when its input was left empty. */
const nightGiven = (flags: MutantsFlags): O.Option<string> => O.filter(flags.night, Str.isNonEmpty)

const mutantUsageProblem = (flags: MutantsFlags): O.Option<MutantsFinding> => {
  if (O.isSome(flags.proofLimit) && Duration.isGreaterThanOrEqualTo(flags.proofLimit.value, flags.timeout)) {
    return O.some(
      cases.Usage.make({ said: "--proof-limit must be below --timeout: a run stopped from outside leaves no result" })
    )
  }
  if (O.isSome(nightGiven(flags)) && O.isNone(flags.turn)) {
    return O.some(cases.Usage.make({ said: "--night picks a turn's part: give --turn <total> with it" }))
  }
  return flags.sample && !JudgeMode.is["every-file"](flags.judge)
    ? O.some(cases.Usage.make({ said: "--sample runs every file of each mutant: leave --judge out" }))
    : O.none()
}

const pickMutants = ({
  file,
  fileName,
  flags,
  selection
}: {
  readonly file: MutantsFile
  readonly fileName: string
  readonly flags: MutantsFlags
  readonly selection: MutantSelection
}): Result.Result<
  { readonly chosen: ReadonlyArray<Mutant>; readonly leftOut: ReadonlyArray<string> },
  MutantsFinding
> => {
  const allKeys = A.map(file.mutants, (m) => m.key)
  const twice = A.dedupe(A.filter(allKeys, (k, i) => A.contains(A.take(allKeys, i), k)))
  if (A.isReadonlyArrayNonEmpty(twice)) return Result.fail(cases.Duplicated.make({ keys: twice, file: fileName }))
  const byKey = HashMap.fromIterable(A.map(file.mutants, (m): readonly [string, Mutant] => [m.key, m]))

  const wanted = MutantSelection.$match(selection, {
    All: () => allKeys,
    List: () => allKeys,
    Sample: () => A.map(file.sample, (s) => s.key),
    Only: ({ keys }) => keys
  })
  const unknown = A.filter(wanted, (k) => !HashMap.has(byKey, k))
  if (A.isReadonlyArrayNonEmpty(unknown)) return Result.fail(cases.Unknown.make({ what: "keys", keys: unknown }))
  const leftOut = keysIn(flags.except)
  const unknownLeft = A.filter(leftOut, (k) => !HashMap.has(byKey, k))
  if (A.isReadonlyArrayNonEmpty(unknownLeft))
    return Result.fail(cases.Unknown.make({ what: "keys to leave out", keys: unknownLeft }))
  const chosen = A.filterMap(
    A.filter(wanted, (k) => !A.contains(leftOut, k)),
    Filter.fromPredicateOption((k) => HashMap.get(byKey, k))
  )
  return Result.succeed({ chosen, leftOut })
}

/** A flag's text read as `read` says, or the usage line that names what it must be. */
const flagRead = <Named>(input: {
  readonly raw: O.Option<string>
  readonly read: (raw: string) => O.Option<Named>
  readonly must: string
}): Result.Result<O.Option<Named>, MutantsFinding> =>
  O.match(input.raw, {
    onNone: () => Result.succeed(O.none()),
    onSome: (raw) =>
      input.read(raw).pipe(
        Result.fromOption(() => cases.Usage.make({ said: `${input.must} (got ${quoted(raw)})` })),
        Result.map(O.some)
      )
  })

/** The part, the turn and the night the flags name, or the usage line for one that names none. */
const partsRead = (
  flags: MutantsFlags
): Result.Result<
  { readonly shard: O.Option<Part>; readonly turn: O.Option<Turn>; readonly night: O.Option<number> },
  MutantsFinding
> =>
  Result.all({
    shard: flagRead({
      raw: flags.shard,
      read: partIn,
      must: "--shard must be <index>/<total> with 1 <= index <= total"
    }),
    turn: flagRead({
      raw: flags.turn,
      read: turnIn,
      must: "--turn must be <total>, or <index>/<total> with 1 <= index <= total"
    }),
    night: flagRead({
      raw: nightGiven(flags),
      read: nightIn,
      must: "--night must be a whole number in digits, such as 12, or left empty for tonight's own"
    })
  })

const shardOf = ({
  chosen,
  shard
}: {
  readonly chosen: ReadonlyArray<Mutant>
  readonly shard: Part
}): ReadonlyArray<Mutant> => A.filter(chosen, (_, at) => at % shard.total === shard.index - 1)

/** The chosen mutants a job takes, and the line for each part dealt by weight. */
interface Dealt {
  readonly taken: ReadonlyArray<Mutant>
  readonly parts: ReadonlyArray<MutantsFinding>
}

const dealtTo = (input: {
  readonly from: Dealt
  readonly stories: ReadonlyArray<string>
  readonly judge: JudgeMode
  readonly part: Part
  readonly turn: boolean
}): Dealt => {
  const { from, stories, judge, part, turn } = input
  const taken = partOf({ mutants: from.taken, stories, judge, part })
  const line = cases.PartTaken.make({
    turn,
    index: part.index,
    total: part.total,
    keys: A.map(taken, (m) => m.key)
  })
  return { taken, parts: A.append(from.parts, line) }
}

/**
 * The mutants of the turn and of the part the flags name, both dealt by weight; every nth of them where every file
 * runs, as a part was always cut there.
 */
const dealt = (input: {
  readonly chosen: ReadonlyArray<Mutant>
  readonly stories: ReadonlyArray<string>
  readonly judge: JudgeMode
  readonly shard: O.Option<Part>
  readonly turn: O.Option<Turn>
  readonly day: number
}): Dealt => {
  const { chosen, stories, judge, shard, turn, day } = input
  const whole: Dealt = { taken: chosen, parts: [] }
  // No part line for a choice that was empty before it was cut: the run then ends on having nothing to do.
  if (A.isReadonlyArrayEmpty(chosen)) return whole
  const turned = O.match(turn, {
    onNone: () => whole,
    onSome: (named) => dealtTo({ from: whole, stories, judge, part: partOn({ turn: named, day }), turn: true })
  })
  return O.match(shard, {
    onNone: () => turned,
    onSome: (part) =>
      JudgeMode.is["every-file"](judge)
        ? { ...turned, taken: shardOf({ chosen: turned.taken, shard: part }) }
        : dealtTo({ from: turned, stories, judge, part, turn: false })
  })
}

/** The mutants a run takes and those it leaves out, by its flags, or the finding that refuses the flags. */
const pickedRun = (input: {
  readonly file: MutantsFile
  readonly fileName: string
  readonly flags: MutantsFlags
  /** Tonight, in whole days, which a turn is counted from when the flags give no night. */
  readonly day: number
}): Result.Result<
  {
    readonly selection: MutantSelection
    readonly chosen: ReadonlyArray<Mutant>
    readonly leftOut: ReadonlyArray<string>
    readonly parts: ReadonlyArray<MutantsFinding>
  },
  MutantsFinding
> => {
  const { file, fileName, flags, day } = input
  const selected = selectionOf(flags)
  if (Result.isFailure(selected)) return Result.fail(selected.failure)
  const selection = selected.success
  const usage = mutantUsageProblem(flags)
  if (O.isSome(usage)) return Result.fail(usage.value)
  return Result.flatMap(partsRead(flags), ({ shard, turn, night }) =>
    Result.map(pickMutants({ file, fileName, flags, selection }), ({ chosen, leftOut }) => {
      const { taken, parts } = dealt({
        chosen,
        stories: file.stories,
        judge: flags.judge,
        shard,
        turn,
        day: O.getOrElse(night, () => day)
      })
      return { selection, chosen: taken, leftOut, parts }
    })
  )
}

/** Read the package name once and refuse a path that could leave a trial's node_modules. */
const copyPackageName = Effect.fn("Mutants.copyPackageName")(function* (
  packageFolder: string
): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const manifestPath = repo.join(packageFolder, "package.json")
  const manifest = yield* repo.json(Manifest)(manifestPath)
  const packageName = O.filter(manifest.name, PackageFile.is)
  if (O.isNone(packageName)) {
    return yield* RepoError.make({ path: manifestPath, message: "Expected a package name inside node_modules" })
  }
  return packageName.value
})

/**
 * Prove reads the nearest installed manifest even for a package's own exports. Link the name to this
 * trial's copy and return the first failure so the trial never runs against the unchanged workspace.
 */
const linkPackageCopy = Effect.fnUntraced(function* (input: {
  readonly repo: RepoShape
  readonly copy: string
  readonly packageName: string
}): Effect.fn.Return<O.Option<string>, RepoError> {
  const { repo, copy, packageName } = input
  const self = repo.join(copy, "node_modules", packageName)
  const parent = yield* repo.run("mkdir", ["-p", repo.dirname(self)])
  if (parent.code !== 0) return O.some(`could not create the package folder: ${short(parent.stderr, 200)}`)
  const linked = yield* repo.run("ln", ["-s", copy, self])
  if (linked.code !== 0) return O.some(`could not link the package copy: ${short(linked.stderr, 200)}`)
  return O.none()
})

/**
 * Makes the proof test's own time limit longer in the copy only: the package's file keeps the limit that the proofs'
 * jobs are sized for. The limit is the number that closes the test, written once; why not, when it is not.
 */
const lengthenProofLimit = Effect.fnUntraced(function* (input: {
  readonly repo: RepoShape
  readonly copy: string
  readonly proof: O.Option<string>
  readonly limit: O.Option<Duration.Duration>
}): Effect.fn.Return<O.Option<string>, RepoError> {
  const { repo, copy, proof, limit } = input
  if (O.isNone(limit) || O.isNone(proof)) return O.none()
  const target = repo.join(copy, proof.value)
  const text = yield* repo.text(target)
  const found = A.fromIterable(Str.matchAll(proofLimit)(text)).length
  if (found !== 1) {
    return O.some(`the proof's time limit is found ${found} times in ${proof.value}, where it must be once`)
  }
  yield* repo.write(target, Str.replace(proofLimit, `\n    ${Duration.toMillis(limit.value)}\n  )\n`)(text))
  return O.none()
})

/** Makes a mutant's change in the copy; the trial that it does not apply, when it does not. */
const mutateCopy = Effect.fnUntraced(function* (input: {
  readonly repo: RepoShape
  readonly copy: string
  readonly name: string
  readonly mutant: O.Option<Mutant>
}): Effect.fn.Return<O.Option<Trial>, RepoError> {
  const { repo, copy, name, mutant } = input
  if (O.isNone(mutant)) return O.none()
  const target = repo.join(copy, mutant.value.file)
  const source = yield* repo.text(target)
  const changed = applyMutant(source, mutant.value)
  if (Result.isFailure(changed)) return O.some(Trial.cases.NotApplied.make({ key: name, reason: changed.failure }))
  yield* repo.write(target, changed.success)
  return O.none()
})

/**
 * Why an unchanged copy's run proves nothing: it passes only when each file it was given passed a test and vitest
 * ended with 0. A file of skipped tests fails nothing and proves nothing, and an error thrown outside every test is
 * in the code vitest ends with, not in its report.
 */
const unprovenOf = ({
  read,
  answer
}: {
  readonly read: Read
  readonly answer: VitestAnswer
}): ReadonlyArray<string> => [
  ...(A.isReadonlyArrayNonEmpty(read.nonePassed) ? [`no test passed in ${A.join(read.nonePassed, ", ")}`] : []),
  ...(Vitest.Answer.guards.Completed(answer) && answer.exit === 0
    ? []
    : [Vitest.Answer.guards.Completed(answer) ? `vitest ended with code ${answer.exit}` : "vitest ended with no code"])
]

/** One copy to run: its folder's name, the change made in it, and the test files it is given. */
interface CopyRun {
  readonly name: string
  readonly mutant: O.Option<Mutant>
  readonly given: GivenFiles
}

/** Runs one copy of the package. */
type RunCopy = (run: CopyRun) => Effect.Effect<Trial, RepoError>

/** What judging a run's mutants takes, whichever files they are judged on. */
interface Judging {
  readonly baseline: boolean
  readonly jobs: number
  readonly stories: ReadonlyArray<string>
  readonly mutants: ReadonlyArray<Mutant>
  readonly runCopy: RunCopy
  readonly say: Say
}

/** An unchanged copy that must pass before any verdict reads its files, and how its end is said. */
interface Unchanged {
  readonly given: GivenFiles
  readonly passes: (took: Duration.Duration) => MutantsFinding
  readonly fails: (found: { readonly took: Duration.Duration; readonly said: string }) => MutantsFinding
}

/** The copies behind verdicts read from every file: each proof with every story file. */
const unchangedInFull = ({ mutants: judged, stories }: Judging): ReadonlyArray<Unchanged> =>
  A.map(A.sort(A.dedupe(A.map(judged, (m) => m.proof)), O.makeOrder(Order.String)), (proof): Unchanged => ({
    given: { proof, stories },
    passes: (took) => cases.BaselinePasses.make({ proof, took }),
    fails: ({ took, said }) => cases.BaselineFails.make({ proof, took, said })
  }))

const filesOf = (given: GivenFiles): ReadonlyArray<string> => [...O.toArray(given.proof), ...given.stories]

/** The copies behind verdicts read from recorded evidence: each proof alone, and the story files on record together. */
const unchangedOnEvidence = (evidence: ReadonlyArray<GivenFiles>): ReadonlyArray<Unchanged> => {
  const proofs = A.sort(A.dedupe(A.getSomes(A.map(evidence, (given) => given.proof))), Order.String)
  const stories = A.sort(A.dedupe(A.flatMap(evidence, (given) => given.stories)), Order.String)
  const copies: ReadonlyArray<GivenFiles> = [
    ...A.map(proofs, (proof) => ({ proof: O.some(proof), stories: [] })),
    ...(A.isReadonlyArrayNonEmpty(stories) ? [{ proof: O.none(), stories }] : [])
  ]
  return A.map(copies, (given): Unchanged => ({
    given,
    passes: (took) => cases.EvidencePasses.make({ files: filesOf(given), took }),
    fails: ({ took, said }) => cases.EvidenceFails.make({ files: filesOf(given), took, said })
  }))
}

/**
 * Runs each unchanged copy once, `jobs` of them at once, when the run asks for it; the first in their order that does
 * not pass, as a finding, or as its error when it could not be run. The copies start in that order, none starts once
 * one has failed, and those already running end first, whichever way it failed. So every copy before a failed one has
 * ended too, and the answer is that of a run of one at a time, whichever ended first.
 */
const baselineFailure = Effect.fnUntraced(function* (input: {
  readonly judging: Judging
  readonly copies: ReadonlyArray<Unchanged>
}): Effect.fn.Return<O.Option<MutantsFinding>, RepoError> {
  const { baseline, jobs, runCopy, say } = input.judging
  if (!baseline) return O.none()
  const failed = yield* Ref.make(false)
  const ended = yield* Effect.forEach(
    input.copies,
    Effect.fnUntraced(function* ({
      given,
      passes,
      fails
    }: Unchanged): Effect.fn.Return<O.Option<Result.Result<MutantsFinding, RepoError>>> {
      if (yield* Ref.get(failed)) return O.none()
      // An error is kept as a value: failing here would interrupt a copy before this one, and lose what it finds.
      const ran = yield* Effect.result(
        runCopy({ name: `baseline-${baselineName(given.proof)}`, mutant: O.none(), given })
      )
      if (Result.isSuccess(ran) && Trial.guards.Neither(ran.success)) {
        yield* say(passes(ran.success.took))
        return O.none()
      }
      yield* Ref.set(failed, true)
      return ran.pipe(
        Result.map((base) =>
          fails({
            took: tookOf(base),
            said: A.join(
              A.filter(
                [trialClassWords(classOf(base)), ...Trial.whyOf(base), ...Trial.storiesOf(base), noteOf(base)],
                Str.isNonEmpty
              ),
              " "
            )
          })
        ),
        O.some
      )
    }),
    { concurrency: jobs }
  )
  return yield* O.firstSomeOf(ended).pipe(Result.transposeOption, Effect.fromResult)
})

/** The line of one mutant's run. */
const ranLine = ({ mutant: m, trial }: { readonly mutant: Mutant; readonly trial: Trial }): MutantsFinding => {
  const said = Trial.isAnyOf(["Rule", "Proof"])(trial)
    ? A.join(Trial.whyOf(trial), "; ")
    : A.join(Trial.storiesOf(trial), " | ")
  return cases.Ran.make({
    key: m.key,
    found: classOf(trial),
    took: tookOf(trial),
    verdict: verdictOf(m, trial),
    said: Str.isNonEmpty(said) ? said : noteOf(trial)
  })
}

/** Runs each mutant once on the files given for it, saying each as it ends; the trials in the mutants' order. */
const runEach = (input: {
  readonly judging: Judging
  readonly each: ReadonlyArray<{ readonly mutant: Mutant; readonly given: GivenFiles }>
}): Effect.Effect<ReadonlyArray<Trial>, RepoError> => {
  const { jobs, runCopy, say } = input.judging
  return Effect.forEach(
    input.each,
    ({ mutant, given }) =>
      Effect.tap(runCopy({ name: mutant.key, mutant: O.some(mutant), given }), (trial) =>
        say(ranLine({ mutant, trial }))
      ),
    { concurrency: jobs }
  )
}

/** The trials of the mutants with every file run, or the unchanged copy that failed first. */
const judgedInFull = Effect.fnUntraced(function* (
  judging: Judging
): Effect.fn.Return<Result.Result<ReadonlyArray<Trial>, MutantsFinding>, RepoError> {
  const failed = yield* baselineFailure({ judging, copies: unchangedInFull(judging) })
  if (O.isSome(failed)) return Result.fail(failed.value)
  const each = A.map(judging.mutants, (mutant) => ({
    mutant,
    given: { proof: mutant.proof, stories: judging.stories }
  }))
  const trials = yield* runEach({ judging, each })
  return Result.succeed(trials)
})

/** A mutant its recorded evidence was run against, and what that found. */
interface OnEvidence {
  readonly mutant: Mutant
  readonly given: GivenFiles
  readonly trial: Trial
}

/**
 * The mutants their recorded evidence alone still holds as their first run did, or the unchanged copy that failed
 * first. Any other end of that run, one out of time or with no result included, says nothing: the mutant is named and
 * left to a run of every file, as is one with no evidence on record.
 */
const heldByEvidence = Effect.fnUntraced(function* (
  judging: Judging
): Effect.fn.Return<Result.Result<ReadonlyArray<OnEvidence>, MutantsFinding>, RepoError> {
  const { mutants: judged, stories, say } = judging
  const read = A.map(judged, (mutant) => ({ mutant, evidence: evidenceOf({ mutant, stories }) }))
  const unrecorded = A.filter(read, ({ evidence }) => O.isNone(evidence))
  if (A.isReadonlyArrayNonEmpty(unrecorded)) {
    yield* say(cases.Unrecorded.make({ keys: A.map(unrecorded, ({ mutant }) => mutant.key) }))
  }
  const each = A.getSomes(A.map(read, ({ mutant, evidence }) => O.map(evidence, (given) => ({ mutant, given }))))
  const failed = yield* baselineFailure({
    judging,
    copies: unchangedOnEvidence(A.map(each, ({ given }) => given))
  })
  if (O.isSome(failed)) return Result.fail(failed.value)
  const trials = yield* runEach({ judging, each })
  const [held, lost] = A.partition(
    A.zipWith(each, trials, (asked, trial): OnEvidence => ({ ...asked, trial })),
    (ran) => (Verdict.is.Same(verdictOf(ran.mutant, ran.trial)) ? Result.succeed(ran) : Result.fail(ran))
  )
  yield* Effect.forEach(
    lost,
    ({ mutant, given }) => say(cases.NotHeld.make({ key: mutant.key, files: filesOf(given) })),
    {
      concurrency: 1,
      discard: true
    }
  )
  return Result.succeed(held)
})

/** What a run's mutants were judged on in the end, what comparing them found, and what it saw of each. */
interface Judged {
  readonly trials: ReadonlyArray<Trial>
  readonly compared: ReadonlyArray<MutantsFinding>
  readonly observed: O.Option<ReadonlyArray<Observation>>
}

const holdsAny = (held: ReadonlyArray<OnEvidence>) => {
  const keysHeld = HashSet.fromIterable(A.map(held, ({ mutant }) => mutant.key))
  return (m: Mutant): boolean => HashSet.has(keysHeld, m.key)
}

/** What is judged after a run on recorded evidence, with the mutants that evidence held. */
interface AfterEvidence {
  readonly judging: Judging
  readonly held: ReadonlyArray<OnEvidence>
}

/** Judges on recorded evidence, then as `next` says. An unchanged copy that failed ends both. */
const evidenceThen = Effect.fnUntraced(function* (input: {
  readonly judging: Judging
  readonly next: (after: AfterEvidence) => Effect.Effect<Result.Result<Judged, MutantsFinding>, RepoError>
}): Effect.fn.Return<Result.Result<Judged, MutantsFinding>, RepoError> {
  const { judging, next } = input
  const first = yield* heldByEvidence(judging)
  if (Result.isFailure(first)) return Result.fail(first.failure)
  return yield* next({ judging, held: first.success })
})

/** Runs every file against only those mutants their recorded evidence did not hold. */
const restInFull = ({
  held,
  judging
}: AfterEvidence): Effect.Effect<Result.Result<Judged, MutantsFinding>, RepoError> => {
  const isHeld = holdsAny(held)
  return Effect.map(
    judgedInFull({ ...judging, mutants: A.filter(judging.mutants, (m) => !isHeld(m)) }),
    Result.map((trials): Judged => ({
      trials: [...A.map(held, ({ trial }) => trial), ...trials],
      compared: [],
      observed: O.none()
    }))
  )
}

/** What one comparing run saw of a mutant: what noticed it with every file run, and what its evidence alone took. */
const observationOf = (input: {
  readonly trial: Trial
  readonly held: ReadonlyArray<OnEvidence>
  readonly stories: ReadonlyArray<string>
}): Observation => {
  const { trial, held, stories } = input
  const labels = A.map(stories, labelOf)
  const inOrder = Order.combine(
    Order.mapInput(Order.Number, (told: string) =>
      O.getOrElse(
        A.findFirstIndex(labels, (label) => Str.startsWith(`${label}: `)(told)),
        () => labels.length
      )
    ),
    Order.String
  )
  return Observation.make({
    key: trial.key,
    rules: Trial.rulesOf(trial),
    stories: A.sort(A.dedupe(Trial.storiesOf(trial)), inOrder),
    seconds: O.map(
      A.findFirst(held, ({ mutant }) => mutant.key === trial.key),
      (ran) => tookOf(ran.trial)
    )
  })
}

/**
 * Runs every file against every mutant, and compares. Judging on evidence first can only end apart from judging on every file where the
 * evidence held the mutant, since every other mutant is judged on every file there too: so those are the ones compared.
 */
const allInFull = Effect.fnUntraced(function* ({
  held,
  judging
}: AfterEvidence): Effect.fn.Return<Result.Result<Judged, MutantsFinding>, RepoError> {
  const everyFile = yield* judgedInFull(judging)
  return Result.map(everyFile, (trials) => {
    const byKey = HashMap.fromIterable(A.map(trials, (trial) => [trial.key, trial] as const))
    const differs = A.getSomes(
      A.map(held, ({ mutant, given }) =>
        HashMap.get(byKey, mutant.key).pipe(
          O.map((trial) => verdictOf(mutant, trial)),
          O.filter((verdict) => !Verdict.is.Same(verdict)),
          O.map((verdict): MutantsFinding => cases.Differs.make({ key: mutant.key, files: filesOf(given), verdict }))
        )
      )
    )
    return {
      trials,
      compared: A.isReadonlyArrayEmpty(differs) ? alone(cases.Agreed.make({ mutants: trials.length })) : differs,
      observed: O.some(A.map(trials, (trial) => observationOf({ trial, held, stories: judging.stories })))
    }
  })
})

/** Judges a run's mutants as its flags ask. */
const judgedBy = (input: {
  readonly judge: JudgeMode
  readonly judging: Judging
}): Effect.Effect<Result.Result<Judged, MutantsFinding>, RepoError> =>
  JudgeMode.match(input.judge, {
    "every-file": () =>
      Effect.map(
        judgedInFull(input.judging),
        Result.map((trials): Judged => ({ trials, compared: [], observed: O.none() }))
      ),
    "evidence-first": () => evidenceThen({ judging: input.judging, next: restInFull }),
    compare: () => evidenceThen({ judging: input.judging, next: allInFull })
  })

/**
 * What a run with no mutant ends on. A part dealt by weight may hold none, and its line says so: the other parts have
 * every mutant chosen. A choice that held none has no part line, and was asked for nothing.
 */
const nothingTaken = (parts: ReadonlyArray<MutantsFinding>): ReadonlyArray<MutantsFinding> =>
  A.isReadonlyArrayEmpty(parts) ? alone(cases.NothingLeft.make({})) : []

/** Leaves what a comparing run saw beside its results, for `mutants record`. */
const writeObserved = Effect.fnUntraced(function* (input: {
  readonly path: string
  readonly folder: string
  readonly observed: O.Option<ReadonlyArray<Observation>>
}): Effect.fn.Return<void, RepoError, Repo> {
  const { path, folder, observed } = input
  if (O.isNone(observed)) return
  const repo = yield* Repo
  const text = yield* ObservedFile.FromJson.encodeEffect(ObservedFile.make({ folder, mutants: observed.value })).pipe(
    Effect.mapError((cause) => RepoError.make({ path, message: cause.message }))
  )
  yield* repo.write(path, `${text}\n`)
})

/** The night a rotation is counted from, in whole days. */
const tonight = Effect.map(DateTime.now, (now) => now.pipe(DateTime.toEpochMillis, Duration.millis, nightOf))

/** The mutants that did better than their trial, as one finding, or none. */
const improvedFindings = (improved: ReadonlyArray<string>): ReadonlyArray<MutantsFinding> =>
  A.isReadonlyArrayNonEmpty(improved) ? [cases.Improved.make({ keys: improved })] : []

/**
 * Runs a package's mutants as `flags` say, saying each line as it goes, and gives the summary.
 *
 * @category programs
 */
export const mutants: {
  /**
   * Data-last. Reporting an unknown mutant key before starting tests.
   *
   * **Example** (Reporting an unknown mutant key before starting tests)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Duration from "effect/Duration"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { inTree, json } from "../../../test/support/tree.ts"
   * import { Vitest } from "./Vitest.service.ts"
   * import { mutants, type MutantsFlags } from "./Mutants.task.ts"
   *
   * const tree = { "mutants/mutants.json": json({ mutants: [], stories: [], sample: [] }) }
   * const flags: MutantsFlags = {
   *   folder: ".", except: "", shard: O.none(), turn: O.none(), night: O.none(), judge: "every-file", jobs: 1, keep: false,
   *   baseline: true, nice: 0, timeout: Duration.seconds(30), proofLimit: O.none(),
   *   all: false, list: false, sample: false, only: O.some("wrong-total")
   * }
   * const run = mutants(() => Effect.void)(flags).pipe(Effect.provideService(Vitest, { missing: Effect.succeedNone, run: () => Effect.die("No test should run") }))
   * const findings = await Effect.runPromise(inTree(tree, run))
   * A.flatMap(findings, (finding) => finding._tag === "Unknown" ? finding.keys : []) // => ["wrong-total"]
   * ```
   */
  (say: Say): (flags: MutantsFlags) => Effect.Effect<ReadonlyArray<MutantsFinding>, RepoError, Repo | Vitest>
  /**
   * Data-first. Refusing two conflicting mutant selections.
   *
   * **Example** (Refusing two conflicting mutant selections)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Duration from "effect/Duration"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { inTree, json } from "../../../test/support/tree.ts"
   * import { Vitest } from "./Vitest.service.ts"
   * import { mutants, type MutantsFlags } from "./Mutants.task.ts"
   *
   * const tree = { "mutants/mutants.json": json({ mutants: [], stories: [], sample: [] }) }
   * const flags: MutantsFlags = {
   *   folder: ".", except: "", shard: O.none(), turn: O.none(), night: O.none(), judge: "every-file", jobs: 1, keep: false,
   *   baseline: true, nice: 0, timeout: Duration.seconds(30), proofLimit: O.none(),
   *   all: true, list: false, sample: true, only: O.none()
   * }
   * const run = mutants(flags, () => Effect.void).pipe(Effect.provideService(Vitest, { missing: Effect.succeedNone, run: () => Effect.die("No test should run") }))
   * const findings = await Effect.runPromise(inTree(tree, run))
   * A.map(findings, (finding) => finding._tag) // => ["Usage"]
   * ```
   */
  (flags: MutantsFlags, say: Say): Effect.Effect<ReadonlyArray<MutantsFinding>, RepoError, Repo | Vitest>
} = dual(
  2,
  Effect.fn("Mutants.mutants")(function* (
    flags: MutantsFlags,
    say: Say
  ): Effect.fn.Return<ReadonlyArray<MutantsFinding>, RepoError, Repo | Vitest> {
    const repo = yield* Repo
    const vitest = yield* Vitest
    const packageFolder = repo.resolve(flags.folder)
    const fileName = repo.relative(repo.join(packageFolder, mutantsFile), repo.root)
    const file = yield* repo.json(MutantsFile)(repo.join(packageFolder, mutantsFile))

    const picked = pickedRun({ file, fileName, flags, day: yield* tonight })
    if (Result.isFailure(picked)) return alone(picked.failure)
    const { selection, chosen, leftOut, parts } = picked.success
    if (A.isReadonlyArrayNonEmpty(leftOut)) yield* say(cases.LeftOut.make({ keys: leftOut }))
    yield* Effect.forEach(parts, say, { concurrency: 1, discard: true })
    if (A.isReadonlyArrayEmpty(chosen)) return nothingTaken(parts)
    if (MutantSelection.$is("List")(selection)) {
      return A.map(chosen, (m): MutantsFinding =>
        cases.Listed.make({ key: m.key, target: m.target, kind: m.kind, expect: m.expect, file: m.file })
      )
    }
    const missingVitest = yield* vitest.missing
    if (O.isSome(missingVitest)) return alone(cases.NoVitest.make({ path: missingVitest.value }))

    // Every chosen mutant must apply to the package's own text before anything runs, and one kept as held by a rule
    // must record each of its rules as violated: any other standing is the prover giving up, which holds nothing.
    // Each mutant whose source, read from the package, `judge` refuses, with the reason it gives.
    const refusedOf = ({
      mutants,
      judge
    }: {
      readonly mutants: ReadonlyArray<Mutant>
      readonly judge: (read: { readonly m: Mutant; readonly source: string }) => O.Option<string>
    }): Effect.Effect<ReadonlyArray<{ readonly mutant: Mutant; readonly reason: string }>, RepoError> =>
      Effect.map(
        Effect.forEach(
          mutants,
          (m) =>
            Effect.map(repo.text(repo.join(packageFolder, m.file)), (source) =>
              O.map(judge({ m, source }), (reason) => ({ mutant: m, reason }))
            ),
          { concurrency: 1 }
        ),
        A.getSomes
      )
    const problems = yield* refusedOf({
      mutants: chosen,
      judge: ({ m, source }): O.Option<string> => {
        const applied = applyMutant(source, m)
        if (Result.isFailure(applied)) return O.some(applied.failure)
        const gaveUp = A.filter(
          m.trialRules,
          (t) => standing.test(t) && !Str.startsWith("violated ")(Str.toLowerCase(t))
        )
        if (Holder.is.Rule(m.expect) && O.isNone(m.proof)) {
          return O.some("kept as held by a rule with no proof: only a proof can show a rule broken")
        }
        return Holder.is.Rule(m.expect) && A.isReadonlyArrayNonEmpty(gaveUp)
          ? O.some(`kept as held by a rule on a standing that is not a rule violated: ${A.join(gaveUp, "; ")}`)
          : O.none()
      }
    })
    yield* Effect.forEach(problems, (p) => say(cases.NotRun.make({ key: p.mutant.key, reason: p.reason })), {
      concurrency: 1,
      discard: true
    })
    const ready = A.filter(chosen, (m) => !A.some(problems, (p) => p.mutant.key === m.key))
    // The mutants this run does not take must still apply, so a change that moves code a mutant names fails the pull
    // request's sample, not the night's run of every mutant (once, 26 of the catalog's no longer applied before a night's run found it).
    // One left out to be run apart is checked by its own run.
    const aside = A.filter(file.mutants, (m) => !A.some(chosen, (c) => c.key === m.key) && !A.contains(leftOut, m.key))
    const strays = yield* refusedOf({
      mutants: aside,
      judge: ({ m, source }) => Result.match(applyMutant(source, m), { onFailure: O.some, onSuccess: () => O.none() })
    })

    const home = yield* copiesFolder(packageFolder)
    const packageName = yield* copyPackageName(packageFolder)
    const sources = yield* copiedFiles(packageFolder)
    const jobs = Num.max(1, flags.jobs)
    const elapsed = yield* stopwatch
    const loadBefore = yield* loadAverage()
    yield* say(cases.Starting.make({ mutants: ready.length, jobs, load: loadBefore }))

    // The copy goes however its run ends; the folder of copies stays, as the run's `results.tsv` is written there.
    // Removing it once it held nothing raced the next job: between that job's `mkdir -p` and its `mktemp`, a copy
    // just removed left the folder empty, the `rmdir` took it, and `mktemp` failed with no folder to make the copy in
    // (it happened on main's CI, in usage-domain's sample).
    const removed = (copy: string) =>
      repo.remove(copy).pipe(Effect.ignore({ log: "Debug", message: "A mutant's copy could not be removed" }))

    /** Copies the package, makes the change (none for the baseline), runs vitest, and removes the copy. */
    const runCopy: RunCopy = Effect.fnUntraced(function* ({
      name,
      mutant,
      given
    }: CopyRun): Effect.fn.Return<Trial, RepoError, Scope.Scope> {
      const { proof, stories } = given
      const took = yield* stopwatch
      const noResult = (note: string) =>
        Effect.map(took, (t) => Trial.cases.NoResult.make({ key: name, took: t, notes: [note] }))
      // A folder of this trial's own, made at once by mktemp, beside the others as deep as the package: another
      // run's copy, even of the same mutant in the same millisecond, is never this one, and only this one is removed.
      yield* repo.run("mkdir", ["-p", home])
      const claimed = yield* Effect.acquireRelease(repo.run("mktemp", ["-d", "-p", home, `${name}.XXXXXX`]), (answer) =>
        flags.keep || answer.code !== 0 ? Effect.void : removed(Str.trim(answer.stdout))
      )
      if (claimed.code !== 0) {
        return yield* noResult(`no folder for the copy could be made: ${short(claimed.stderr, 200)}`)
      }
      const copy = Str.trim(claimed.stdout)
      const copied = yield* repo.run("cp", ["-R", ...sources, copy])
      if (copied.code !== 0) return yield* noResult(`the package could not be copied: ${short(copied.stderr, 200)}`)
      const linkFailure = yield* linkPackageCopy({ repo, copy, packageName })
      if (O.isSome(linkFailure)) return yield* noResult(linkFailure.value)
      const unlimited = yield* lengthenProofLimit({ repo, copy, proof, limit: flags.proofLimit })
      if (O.isSome(unlimited)) return yield* noResult(unlimited.value)
      const notApplied = yield* mutateCopy({ repo, copy, name, mutant })
      if (O.isSome(notApplied)) return notApplied.value
      const answer = yield* vitest.run(
        Vitest.Request.make({
          copy,
          files: filesOf(given),
          nice: flags.nice,
          limit: flags.timeout
        })
      )
      const notes = Vitest.Answer.guards.Stopped(answer) ? [`stopped after ${Duration.toSeconds(flags.timeout)} s`] : []
      const ran = yield* took
      const asked = (path: string): Asked => ({ path: repo.normalize(repo.join(copy, path)), name: path })
      return O.match(answer.report, {
        onNone: () =>
          Trial.cases.NoResult.make({
            key: name,
            took: ran,
            notes: [...notes, `no result: ${short(answer.tail, 200)}`]
          }),
        onSome: (report) => {
          const read = readReport(report, answer.failures, O.map(proof, asked), A.map(stories, asked), repo.normalize)
          const trial = trialOf(name, ran, read, notes)
          if (O.isSome(mutant) || !Trial.guards.Neither(trial)) return trial
          // The unchanged copy passes only when each file it was given passed a test and vitest ended with 0.
          const unproven = unprovenOf({ read, answer })
          return A.isReadonlyArrayEmpty(unproven)
            ? trial
            : Trial.cases.NoResult.make({ key: name, took: ran, notes: [...notes, ...unproven] })
        }
      })
    }, Effect.scoped)

    const judged = yield* judgedBy({
      judge: flags.judge,
      judging: { baseline: flags.baseline, jobs, stories: file.stories, mutants: ready, runCopy, say }
    })
    if (Result.isFailure(judged)) return alone(judged.failure)
    const trials = HashMap.fromIterable([
      ...A.map(judged.success.trials, (trial) => [trial.key, trial] as const),
      ...A.map(
        problems,
        (p) => [p.mutant.key, Trial.cases.NotApplied.make({ key: p.mutant.key, reason: p.reason })] as const
      )
    ])
    const trialFor = (m: Mutant): Trial =>
      trials.pipe(
        HashMap.get(m.key),
        O.getOrElse(() => Trial.cases.NoResult.make({ key: m.key, took: Duration.zero, notes: ["not run"] }))
      )

    yield* repo.write(repo.join(home, "results.tsv"), trialTable(chosen, trialFor))
    yield* writeObserved({
      path: repo.join(home, observedFile),
      folder: repo.relative(packageFolder, repo.root),
      observed: judged.success.observed
    })

    const countOf: {
      (name: TrialClass): (ms: ReadonlyArray<Mutant>) => number
      (ms: ReadonlyArray<Mutant>, name: TrialClass): number
    } = dual(
      2,
      (ms: ReadonlyArray<Mutant>, name: TrialClass) => A.filter(ms, (m) => classOf(trialFor(m)) === name).length
    )
    const classCounts = A.filter(
      A.map(TrialClass.literals, (name) => Count.make({ name, count: countOf(chosen, name) })),
      (c) => c.count > 0
    )
    const trialCounts = A.map(Holder.literals, (name) =>
      Count.make({ name, count: A.filter(chosen, (m) => m.expect === name).length })
    )
    const targets = A.sort(A.dedupe(A.map(chosen, (m) => m.target)), Order.String)
    const perTarget = A.map(targets, (target) => {
      const ms = A.filter(chosen, (m) => m.target === target)
      const times = A.map(ms, (m) => tookOf(trialFor(m)))
      return cases.TargetCounted.make({
        target,
        mutants: ms.length,
        rule: countOf(ms, "Rule"),
        proof: countOf(ms, "Proof"),
        story: countOf(ms, "Story"),
        neither: countOf(ms, "Neither"),
        timeout: countOf(ms, "TimedOut"),
        testTime: A.reduce(times, Duration.zero, Duration.sum),
        longest: A.reduce(times, Duration.zero, Duration.max)
      })
    })
    const wall = yield* elapsed
    const loadAfter = yield* loadAverage()
    const improved = A.map(
      A.filter(chosen, (m) => verdictOf(m, trialFor(m)) === "Improvement"),
      (m) => m.key
    )
    const failing = A.filterMap(chosen, (m) => {
      const trial = trialFor(m)
      const verdict = verdictOf(m, trial)
      return FailingVerdict.is(verdict) ? Result.succeed({ m, trial, verdict }) : Result.failVoid
    })
    const failed = A.map(failing, ({ m, trial, verdict }) => {
      const gone = weakerRules(m, trial)
      const weaker = Holder.is.Story(m.expect)
        ? "the trial saw a story fail, and none does now"
        : !Trial.guards.Rule(trial)
          ? `a rule got weaker: no rule is named now, where the trial saw ${dash(A.join(m.trialRules, "; "))}`
          : `a rule got weaker: no longer named, ${A.join(gone, ", ")}`
      const what = FailingVerdict.match(verdict, {
        Neither: () => "held by neither",
        Weaker: () => weaker,
        Undecided: () =>
          `not decided, so whether the rule still notices it is unknown: no full answer for ${A.join(gone, ", ")}`,
        TimedOut: () => "only ran out of time: nothing held it",
        NotApplied: () => "does not apply",
        NoResult: () => "no result"
      })
      return cases.Failed.make({
        key: m.key,
        what,
        file: m.file,
        old: m.old,
        new: m.new,
        proof: m.proof,
        said: `${A.join(Trial.whyOf(trial), "; ")} ${A.join(Trial.storiesOf(trial), " | ")} ${noteOf(trial)}`
      })
    })
    return [
      cases.Counted.make({ label: "class", counts: classCounts }),
      cases.Counted.make({ label: "trial", counts: trialCounts }),
      ...perTarget,
      cases.Wall.make({ took: wall, before: loadBefore, after: loadAfter }),
      ...improvedFindings(improved),
      ...judged.success.compared,
      ...failed,
      ...A.map(strays, ({ mutant: m, reason }) =>
        cases.Failed.make({
          key: m.key,
          what: "does not apply, and this run does not take it",
          file: m.file,
          old: m.old,
          new: m.new,
          proof: m.proof,
          said: reason
        })
      )
    ] satisfies ReadonlyArray<MutantsFinding>
  })
)
