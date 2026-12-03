/**
 * `docs/`, `explorations/` and `goals/` are each an Open Knowledge Format (v0.2) bundle, by the validator the OKF
 * skill ships (`.agents/skills/okf-open-knowledge-format/scripts/validate.sh`, vendored unchanged).
 *
 * The validator is someone else's bash and stays bash: this rule runs it. What is this repository's own is here: the
 * three bundles, the guard that the tools the validator needs are installed, and the refusal to pass when it looked
 * at nothing. It can pass without looking: it reads the file list through `find | sort -z`, and if that fails it
 * scans nothing and still says "conformant".
 *
 * A `status` is this repository's own too. The validator knows the format's three (`draft`, `stable`, `deprecated`)
 * and warns of any other, which was once for every goal and exploration, so a real warning was hard to see. A goal
 * and an exploration have their own statuses, and the README of each folder names them (`goals/README.md`,
 * `explorations/README.md`: the words in backticks after `status`). In those two bundles the rule reads them from
 * there: a status the README names is not warned about, and one it does not name is refused. `docs/` keeps the
 * format's three and the validator's warning. A file of a `decisions/` folder is not warned about for having no
 * `description`: its title is the decision in one line.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"

const tools = ["find", "sort", "grep", "sed", "awk", "xargs", "date"] as const

const $I = $RepoCliId.create("commands/Docs/Okf.rules")

/** The three bundles, in the order they are checked. */
const Bundle = LiteralKit(["docs", "explorations", "goals"]).pipe(
  $I.annoteSchema("Bundle", { description: "A folder the validator checks as one OKF bundle" })
)
type Bundle = typeof Bundle.Type

/** Whether a bundle's README names the statuses a file in it may have: the format's own statuses are the docs'. */
const ownStatuses: (bundle: Bundle) => boolean = Bundle.match({
  docs: () => false,
  explorations: () => true,
  goals: () => true
})

const scannedSays = "Files scanned: "

/** A line of the validator's report that says how many files it scanned: `Files scanned: <count>`. */
const ScannedLine = S.String.check(S.isPattern(/^Files scanned: [0-9]+$/)).pipe(
  S.decodeTo(
    S.Int,
    SchemaTransformation.transform({
      decode: (line: string) => Number(Str.slice(scannedSays.length)(line)),
      encode: (count: number) => `${scannedSays}${count}`
    })
  )
)
const bundleKey = S.String.pipe(S.annotateKey({ description: "The bundle's folder" }))

/**
 * What `docs check` finds: per bundle, the validator's warnings and that it conforms; or the one refusal it stops at.
 *
 * @category schemas
 */
export const OkfFinding = S.TaggedUnion({
  ValidatorMissing: {
    validator: S.String.pipe(S.annotateKey({ description: "Where the validator should be, absolute" }))
  },
  ToolMissing: { tool: S.String.pipe(S.annotateKey({ description: "The tool the validator needs and did not find" })) },
  SortWithoutZ: {},
  NoMarkdown: { bundle: bundleKey },
  Printed: { text: S.String.pipe(S.annotateKey({ description: "The validator's report, or one warning line of it" })) },
  NotConformant: { bundle: bundleKey },
  ScannedWrong: {
    bundle: bundleKey,
    scanned: S.Array(S.Int).pipe(
      S.annotateKey({ description: "Each count of files the validator said it scanned; empty when it said none" })
    ),
    expected: S.Int.pipe(S.annotateKey({ description: "How many markdown files the bundle has" }))
  },
  StatusesUnnamed: { bundle: bundleKey },
  UnknownStatus: {
    bundle: bundleKey,
    file: S.String.pipe(S.annotateKey({ description: "The file, from the bundle's folder" })),
    status: S.String.pipe(S.annotateKey({ description: "The status it has" })),
    named: S.Array(S.String).pipe(S.annotateKey({ description: "The statuses the bundle's README names" }))
  },
  Conformant: {
    bundle: bundleKey,
    files: S.Int.pipe(S.annotateKey({ description: "How many markdown files it has" }))
  }
}).pipe(
  $I.annoteSchema("OkfFinding", { description: "A conformant bundle with its warnings, or the refusal it stops at" })
)

/**
 * The decoded value of `OkfFinding`.
 *
 * @category models
 */
export type OkfFinding = typeof OkfFinding.Type
/** `OkfFinding` on the wire. */
export declare namespace OkfFinding {
  export type ValidatorMissing = Extract<OkfFinding, { readonly _tag: "ValidatorMissing" }>
  export namespace ValidatorMissing {
    export interface Encoded {
      readonly _tag: "ValidatorMissing"
      readonly validator: string
    }
  }
  export type ToolMissing = Extract<OkfFinding, { readonly _tag: "ToolMissing" }>
  export namespace ToolMissing {
    export interface Encoded {
      readonly _tag: "ToolMissing"
      readonly tool: string
    }
  }
  export type SortWithoutZ = Extract<OkfFinding, { readonly _tag: "SortWithoutZ" }>
  export namespace SortWithoutZ {
    export interface Encoded {
      readonly _tag: "SortWithoutZ"
    }
  }
  export type NoMarkdown = Extract<OkfFinding, { readonly _tag: "NoMarkdown" }>
  export namespace NoMarkdown {
    export interface Encoded {
      readonly _tag: "NoMarkdown"
      readonly bundle: string
    }
  }
  export type Printed = Extract<OkfFinding, { readonly _tag: "Printed" }>
  export namespace Printed {
    export interface Encoded {
      readonly _tag: "Printed"
      readonly text: string
    }
  }
  export type NotConformant = Extract<OkfFinding, { readonly _tag: "NotConformant" }>
  export namespace NotConformant {
    export interface Encoded {
      readonly _tag: "NotConformant"
      readonly bundle: string
    }
  }
  export type ScannedWrong = Extract<OkfFinding, { readonly _tag: "ScannedWrong" }>
  export namespace ScannedWrong {
    export interface Encoded {
      readonly _tag: "ScannedWrong"
      readonly bundle: string
      readonly scanned: ReadonlyArray<number>
      readonly expected: number
    }
  }
  export type StatusesUnnamed = Extract<OkfFinding, { readonly _tag: "StatusesUnnamed" }>
  export namespace StatusesUnnamed {
    export interface Encoded {
      readonly _tag: "StatusesUnnamed"
      readonly bundle: string
    }
  }
  export type UnknownStatus = Extract<OkfFinding, { readonly _tag: "UnknownStatus" }>
  export namespace UnknownStatus {
    export interface Encoded {
      readonly _tag: "UnknownStatus"
      readonly bundle: string
      readonly file: string
      readonly status: string
      readonly named: ReadonlyArray<string>
    }
  }
  export type Conformant = Extract<OkfFinding, { readonly _tag: "Conformant" }>
  export namespace Conformant {
    export interface Encoded {
      readonly _tag: "Conformant"
      readonly bundle: string
      readonly files: number
    }
  }
  export type Encoded =
    | ValidatorMissing.Encoded
    | ToolMissing.Encoded
    | SortWithoutZ.Encoded
    | NoMarkdown.Encoded
    | Printed.Encoded
    | NotConformant.Encoded
    | ScannedWrong.Encoded
    | StatusesUnnamed.Encoded
    | UnknownStatus.Encoded
    | Conformant.Encoded
}

/** The sentence every refusal starts with. */
const fail = (text: string): Line => err(`docs:check FAIL  ${text}`)

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const okfSentence: (finding: OkfFinding) => Line = OkfFinding.match({
  ValidatorMissing: ({ validator }) =>
    fail(`the OKF validator is missing (${validator}): the okf-open-knowledge-format skill is not installed.`),
  ToolMissing: ({ tool }) => fail(`'${tool}' is not installed. The OKF validator needs it.`),
  SortWithoutZ: () => fail("this 'sort' has no -z option. The OKF validator needs GNU or BSD sort."),
  NoMarkdown: ({ bundle }) => fail(`there are no markdown files under ${bundle}/.`),
  Printed: ({ text }) => out(text),
  NotConformant: ({ bundle }) =>
    fail(
      `${bundle}/ is not a conformant OKF bundle. Fix each E line above: a file outside index.md and log.md starts on\n` +
        "    line 1 with a --- frontmatter block that has type:, and only docs/index.md may have frontmatter among the\n" +
        "    index.md files. The okf-open-knowledge-format skill has the rules; any file in docs/standards/ shows the fields."
    ),
  ScannedWrong: ({ bundle, scanned, expected }) =>
    fail(
      `the validator scanned ${A.isReadonlyArrayEmpty(scanned) ? "no" : A.join(A.map(scanned, String), "\n")} files of the ${expected} in ${bundle}/, so it did not run properly.`
    ),
  StatusesUnnamed: ({ bundle }) =>
    fail(
      `${bundle}/README.md does not say which statuses a file here may have: write them in backticks after \`status\`, as "\`status\` (\`active\`, \`done\` or \`dropped\`)".`
    ),
  UnknownStatus: ({ bundle, file, status, named }) =>
    fail(
      `${bundle}/${file} has the status '${status}', which ${bundle}/README.md does not name: it is one of ${A.join(named, ", ")}.`
    ),
  Conformant: ({ bundle, files }) =>
    out(`docs:check OK  all ${files} markdown files in ${bundle}/ conform to OKF v0.2 (--verbose for the full report)`)
})

/** The statuses a folder's README names: the words in backticks between `status` and the bracket that closes them. */
const statusesNamed = (readme: string): ReadonlyArray<string> =>
  A.flatMap(A.fromNullishOr(/`status` \(([^)]*)\)/.exec(readme)?.[1]), (words) =>
    A.map(A.fromIterable(Str.matchAll(/`([^`]+)`/g)(words)), (match) => match[1] ?? "")
  )

/**
 * What one line of the validator's report says: how many files it scanned, a status it does not know (and in which
 * file), a decision file without the description the format recommends, another warning, or anything else. Each
 * keeps its text, so the line can be printed as it was.
 */
const ReportLine = S.TaggedUnion({
  Scanned: { text: S.String, count: S.Int },
  UnknownStatus: { text: S.String, file: S.String, status: S.String },
  UndescribedDecision: { text: S.String },
  Warning: { text: S.String },
  Other: { text: S.String }
})
type ReportLine = typeof ReportLine.Type

/** The kind of one line of the report: a status warning before a decision's, either before another warning. */
const reportLineOf = (text: string): ReportLine => {
  const readings: ReadonlyArray<O.Option<ReportLine>> = [
    O.map(S.decodeOption(ScannedLine)(text), (count) => ReportLine.cases.Scanned.make({ text, count })),
    O.flatMap(Str.match(/W: (.+?) — unknown status value '([^']*)'/)(text), (match) =>
      O.map(O.all([A.get(match, 1), A.get(match, 2)]), ([file, status]) =>
        ReportLine.cases.UnknownStatus.make({ text, file, status })
      )
    ),
    O.map(Str.match(/W\d*: \S*(^|\/)decisions\/\S+ — missing recommended 'description' field/)(text), () =>
      ReportLine.cases.UndescribedDecision.make({ text })
    ),
    O.map(Str.match(/W[0-9]*: /)(text), () => ReportLine.cases.Warning.make({ text }))
  ]
  return A.headNonEmpty(A.append(A.flatMap(readings, O.toArray), ReportLine.cases.Other.make({ text })))
}

/** A line of the validator's report, read into what it says. */
const ReportLineText = S.String.pipe(
  S.decodeTo(S.toType(ReportLine), {
    decode: SchemaGetter.transform(reportLineOf),
    encode: SchemaGetter.transform(({ text }: ReportLine) => text)
  })
)

/** What one bundle found: stop there with it, or go on to the next bundle. */
type Step = Data.TaggedEnum<{
  readonly Stop: { readonly found: ReadonlyArray<OkfFinding> }
  readonly Continue: { readonly found: ReadonlyArray<OkfFinding> }
}>
const Step = Data.taggedEnum<Step>()
const stops = Step.$is("Stop")

/**
 * Validates the three bundles in order and stops at the first that fails; `verbose` prints the validator's full
 * report for each.
 *
 * @category rules
 */
export const okf = Effect.fn("Okf.okf")(function* (
  verbose: boolean
): Effect.fn.Return<ReadonlyArray<OkfFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const validator = repo.join(repo.root, ".agents/skills/okf-open-knowledge-format/scripts/validate.sh")
  if (!(yield* repo.exists(validator))) {
    return A.of<OkfFinding>(OkfFinding.cases.ValidatorMissing.make({ validator }))
  }
  const present = yield* Effect.forEach(
    tools,
    (tool) => repo.run("bash", ["-c", 'command -v "$1"', "_", tool]).pipe(Effect.map((answer) => answer.code === 0)),
    { concurrency: 1 }
  )
  const missing = A.findFirst(A.zip(tools, present), ([, found]) => !found)
  if (O.isSome(missing)) {
    return A.of<OkfFinding>(OkfFinding.cases.ToolMissing.make({ tool: missing.value[0] }))
  }
  const sortZ = yield* repo.run("bash", ["-c", "printf 'a\\0' | sort -z"])
  if (sortZ.code !== 0) {
    return A.of<OkfFinding>(OkfFinding.cases.SortWithoutZ.make({}))
  }

  const checkBundle = Effect.fn("Okf.checkBundle")(function* (bundle: Bundle): Effect.fn.Return<Step, RepoError> {
    const files = yield* repo.files(repo.join(repo.root, bundle))
    const expected = A.filter(files, Str.endsWith(".md")).length
    if (expected === 0) return Step.Stop({ found: [OkfFinding.cases.NoMarkdown.make({ bundle })] })
    // Both of the validator's streams as one, in the order it wrote them.
    const answer = yield* repo.run("bash", ["-c", 'bash "$0" "$1" 2>&1', validator, bundle])
    const report = Str.replace(/\n+$/, "")(answer.stdout)
    const reportLines = A.flatMap(Str.split("\n")(report), (line) => O.toArray(S.decodeOption(ReportLineText)(line)))
    const scanned = A.map(A.filter(reportLines, ReportLine.guards.Scanned), ({ count }) => count)
    if (answer.code !== 0 || !Str.includes("Bundle is OKF v0.2 conformant")(report)) {
      return Step.Stop({
        found: [OkfFinding.cases.Printed.make({ text: report }), OkfFinding.cases.NotConformant.make({ bundle })]
      })
    }
    if (!(scanned.length === 1 && A.contains(scanned, expected))) {
      return Step.Stop({
        found: [
          OkfFinding.cases.Printed.make({ text: report }),
          OkfFinding.cases.ScannedWrong.make({ bundle, scanned, expected })
        ]
      })
    }
    // A status the bundle's README names is the bundle's own: its warning is dropped. One it does not name is refused.
    const statuses = A.filter(reportLines, ReportLine.guards.UnknownStatus)
    const asked = ownStatuses(bundle) && A.isReadonlyArrayNonEmpty(statuses)
    const readme = asked
      ? yield* repo.text(repo.join(repo.root, bundle, "README.md")).pipe(Effect.orElseSucceed(() => ""))
      : ""
    const named = statusesNamed(readme)
    if (asked) {
      if (A.isReadonlyArrayEmpty(named))
        return Step.Stop({ found: [OkfFinding.cases.StatusesUnnamed.make({ bundle })] })
      const refused = A.filter(statuses, ({ status }) => !A.contains(named, status))
      if (A.isReadonlyArrayNonEmpty(refused)) {
        return Step.Stop({
          found: A.map(refused, ({ file, status }) =>
            OkfFinding.cases.UnknownStatus.make({ bundle, file, status, named })
          )
        })
      }
    }
    // A decision file's title is its one line: the description the format recommends would say it twice. A status
    // warning is the bundle's own when its README names its statuses.
    const warns: (line: ReportLine) => boolean = ReportLine.match({
      Scanned: () => false,
      UnknownStatus: () => !ownStatuses(bundle),
      UndescribedDecision: () => false,
      Warning: () => true,
      Other: () => false
    })
    const shown: ReadonlyArray<OkfFinding> = verbose
      ? [OkfFinding.cases.Printed.make({ text: report })]
      : A.map(A.filter(reportLines, warns), ({ text }) => OkfFinding.cases.Printed.make({ text }))
    return Step.Continue({ found: A.append(shown, OkfFinding.cases.Conformant.make({ bundle, files: expected })) })
  })

  const first = yield* checkBundle("docs")
  if (stops(first)) return first.found
  const second = yield* checkBundle("explorations")
  if (stops(second)) return A.appendAll(first.found, second.found)
  const third = yield* checkBundle("goals")
  return A.flatten([first.found, second.found, third.found])
})
