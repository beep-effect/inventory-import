/**
 * What is vendored from beep-effect's kit, as data: the three packages, the modules the format packages import (the
 * subset is their import closure, computed, never hand-listed), the tests copied with each package, the import
 * rewrites applied to those tests, and the deliberate patches to source files.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { SourcePatch } from "./Vendor.schema.ts"
import identityEdits from "./identity-edits.json" with { type: "json" }

/** One kit package: its name, and its folder, the same upstream and here. */
class KitPackage extends S.Opaque<KitPackage, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The workspace package name" })),
    lead: S.String.pipe(S.annotateKey({ description: "When to use the vendored subset" })),
    example: S.String.pipe(S.annotateKey({ description: "A public import from the subset" })),
    dir: S.String.pipe(S.annotateKey({ description: "The package folder in both repositories" }))
  }).pipe($I.annotate("KitPackage", { description: "A package in the vendored kit" }))
) {}

/**
 * A package in the vendored kit
 *
 * @category models
 */
export type { KitPackage }

/**
 * The three packages, where they live upstream and here (the same path).
 *
 * @category constants
 */
export const packages: ReadonlyArray<KitPackage> = [
  KitPackage.make({
    name: "@beep/types",
    dir: "packages/foundation/primitive/types",
    lead: "Share array and string types across packages without adding runtime dependencies.",
    example: 'import type { TArray } from "@beep/types"\n\ntype Column = TArray.Elem<readonly ["id", "name"]>'
  }),
  KitPackage.make({
    name: "@beep/schema",
    dir: "packages/foundation/modeling/schema",
    lead: "Define reusable Effect schemas with the vendored helpers used by the format packages.",
    example: 'import { LiteralKit } from "@beep/schema/LiteralKit"\n\nconst Status = LiteralKit(["open", "closed"])'
  }),
  KitPackage.make({
    name: "@beep/utils",
    dir: "packages/foundation/modeling/utils",
    lead: "Reuse runtime helpers from the vendored beep-effect subset.",
    example: 'import * as Arrays from "@beep/utils/Array"'
  })
]

/**
 * What the format packages import. Everything these reach is vendored, nothing else.
 *
 * @category constants
 */
export const entries: ReadonlyArray<string> = [
  "@beep/schema/CanonicalHashSet",
  "@beep/schema/Conformance",
  "@beep/schema/ContentHash",
  "@beep/schema/CredentialPatternBank",
  "@beep/schema/Email",
  "@beep/schema/FileExtension",
  "@beep/schema/FileName",
  "@beep/schema/Fn",
  "@beep/schema/IeeeNumber",
  "@beep/schema/LiteralKit",
  "@beep/schema/LocalDate",
  "@beep/schema/MimeType",
  "@beep/schema/PatternOntology",
  "@beep/schema/PosixPath",
  "@beep/schema/SafeRemoteHost",
  "@beep/schema/SchemaUtils/index",
  "@beep/schema/SchemaUtils/defectDiagnostics",
  "@beep/schema/SchemaUtils/optionalDefect",
  "@beep/schema/Sha256",
  "@beep/schema/Signal",
  "@beep/schema/UnitInterval",
  "@beep/schema/URL",
  "@beep/schema/WellFormedText",
  "@beep/utils/Array",
  "@beep/utils/Number",
  "@beep/utils/Option",
  "@beep/utils/Record",
  "@beep/utils/Schema",
  "@beep/utils/Str",
  "@beep/utils/Text",
  "@beep/utils/thunk"
]

/**
 * Upstream tests copied with their package, per package, by file name under `test/`.
 *
 * @category constants
 */
export const tests: R.ReadonlyRecord<string, ReadonlyArray<string>> = {
  "@beep/types": ["TString.test.ts"],
  "@beep/schema": [
    "CredentialPatternBank.test.ts",
    "Email.test.ts",
    "FileName.test.ts",
    "FilePath.test.ts",
    "Fn.test.ts",
    "LiteralKit.test.ts",
    "LocalDate.calendarDay.test.ts",
    "MimeType.test.ts",
    "SafeRemoteHost.test.ts",
    "collectAnnotationsAt.test.ts",
    "withKeyDefaults.test.ts",
    "SchemaUtils/defectDiagnostics.test.ts",
    "SchemaUtils/optionalDefect.test.ts",
    "Signal.test.ts"
  ],
  "@beep/utils": [
    "Array.test.ts",
    "DrainableWorker.test.ts",
    "Errors.test.ts",
    "FileSystem.test.ts",
    "FormatHelpers.test.ts",
    "HostProcess.test.ts",
    "Number.test.ts",
    "Option.test.ts",
    "Path.test.ts",
    "Predicate.test.ts",
    "SchemaParity.test.ts",
    "Str.test.ts",
    "Struct.test.ts",
    "TaggedError.equivalence.test.ts"
  ]
}

export type RewriteTarget = Data.TaggedEnum<{
  readonly Specifier: { readonly specifier: string }
  readonly File: { readonly file: string }
}>
/**
 * What a test's import is rewritten to: a fixed specifier, or a file of the package the test reaches by relative path.
 *
 * @category constructors
 */
export const RewriteTarget = Data.taggedEnum<RewriteTarget>()

/**
 * Import rewrites applied to copied tests only. beep-effect's instrumented runner (`@beep/test-runner`) and run-count
 * helper (`@beep/fc-runs`) are not vendored: the runner's `it` is a drop-in for `@effect/vitest`'s, and the run count
 * comes from `fcRuns`. Internal modules are imported by relative path, never through an export.
 * Each entry: the specifier, and what replaces it: a fixed specifier, or a file of the package the test reaches by
 * relative path.
 *
 * @category constants
 */
export const testRewrites: ReadonlyArray<{ readonly specifier: string; readonly to: RewriteTarget }> = [
  { specifier: "@beep/test-runner", to: RewriteTarget.Specifier({ specifier: "@effect/vitest" }) },
  { specifier: "@beep/fc-runs/FastCheckRuns", to: RewriteTarget.File({ file: "test/support/fcRuns.ts" }) },
  { specifier: "@beep/fc-runs", to: RewriteTarget.File({ file: "test/support/fcRuns.ts" }) },
  {
    specifier: "@beep/schema/SchemaUtils/internal/staticDescriptors",
    to: RewriteTarget.File({ file: "src/SchemaUtils/internal/staticDescriptors.ts" })
  }
]

// The patches hold import statements as text. The keyword is kept apart so that the rules which read this
// repository's own imports (laws boundaries, laws imports) do not take the text for an import of this file.
const statement = "import"
// And `try` statements, which this repository bans: kept apart for the same reason, so the text is not taken for one.
const keyword = "try"

// The reason every patch that brands the calendar day gives.
const calendarDayBrandReason =
  "CalendarDay carries a brand, so a plain string is refused where a day is asked and the repository has one branded day (Benjamin, 2026-12-05: explorations/data-table/decisions/2026-12-05-the-day-brand-moves-into-beep-schema). Unnecessary once beep-effect's CalendarDay is branded itself."

// The reason every patch gives that reads the MIME tables from mime-db.
const mimeDbReason =
  "beep-effect's MIME tables live in @beep/data, which is not vendored: here they are read from the npm mime-db package the root catalog pins, by @beep/schema's own src/internal/mimeTypes.ts, grouped as upstream groups them and merged with a local supplement (src/internal/mimeTypes.supplement.ts) of what upstream accepted that mime-db lacks, so nothing upstream accepted is refused (Benjamin, 2026-12-14: explorations/ideal-architecture/decisions/2026-12-14-file-processing-mime-sets-come-from-mime-db). Unnecessary once beep-effect builds these schemas from mime-db itself."

// The reason every patch gives that imports a module of @beep/utils by its subpath.
const utilsSubpathReason = (file: string): string =>
  `As LiteralKit.schema.ts: the @beep/utils root brings Node types into a Worker's type-check, and the closure would reach the root's every module. The subpath holds the same module. Unnecessary once beep-effect's ${file} imports the subpath itself.`

// The reason the patch gives that moves CredentialPatternBank.test.ts off the package's root.
const credentialBankImportReason =
  "The test imports the bank from @beep/schema's root, which is not vendored here; the CredentialPatternBank subpath holds the same module, the namespace the root re-exports. Unnecessary once beep-effect's test imports the subpath itself."

// The reason the patch gives that moves SafeRemoteHost.test.ts off the package's root.
const safeRemoteHostImportReason =
  "The test imports the host guards from @beep/schema's root, which is not vendored here; the SafeRemoteHost subpath holds the same module, the one the root re-exports. Unnecessary once beep-effect's test imports the subpath itself."

// The reason the patches give that type FileName without a cast.
const fileNameCodecReason =
  "FileName was its String schema cast through unknown to a codec of file-name template strings, which the assertions law refuses. A guard that the name holds a dot types the schema, and toType gives its encoded side the same type, so no cast is needed. Every name the checks accept holds a dot, so the names accepted are unchanged. Unnecessary once beep-effect types FileName without the cast."

// The reason every patch gives that takes MimeType.test.ts off @beep/data.
const mimeTestReason =
  "The test compares the kinds with @beep/data's generated IANA tables, which are not vendored. Here the kinds are mime-db's IANA entries merged with the local supplement of what upstream accepted (Benjamin, 2026-12-14: explorations/ideal-architecture/decisions/2026-12-14-file-processing-mime-sets-come-from-mime-db), so the test checks that each of those is accepted, and in its kind, instead of an equality with tables that are not here. Its other imports move off the package roots, which are not vendored. Unnecessary once beep-effect builds these schemas from mime-db itself."

// The reason every patch gives that renames a Windows profile folder in FilePath.test.ts.
const profileFolderReason =
  "The private-paths law refuses a Windows profile folder in any file, a test's too. A folder of no one's profile shows the same decode. Unnecessary once beep-effect's test names no profile folder."

// A patch that renames the profile folder of one path FilePath.test.ts names.
const profileFolderPatch: SourcePatch.Encoded = {
  pkg: "@beep/schema",
  file: "test/FilePath.test.ts",
  from: 'Users/test/file.txt"',
  to: 'Data/test/file.txt"',
  reason: profileFolderReason
}

// The reasons Fn.schema.ts's three casts give as unsafeAssert calls, and the reason the patches give for spelling them
// so. Each claim is upstream's own; the assertions law admits one only as an unsafeAssert whose reason an answered
// decision quotes.
const fnNeverEquivalenceReason =
  "S.overrideToEquivalence gives back a schema of a wider type; it is the same schema, whose values of Never are all equal."
const fnNoArgEffectReason =
  "implementEffect is one of two no-argument handler signatures, picked by whether the error schema is Never; FnSchemaNoArg names the two as one member."
const fnUnaryEffectReason =
  "implementEffect is one of two unary handler signatures, picked by whether the error schema is Never; FnSchemaUnary names the two as one member."
const fnCastReason =
  "Fn.schema.ts writes three casts, which the assertions law refuses; each is spelled as an unsafeAssert call with its reason (Benjamin, 2026-12-15: explorations/ideal-architecture/decisions/2026-12-15-fn-keeps-three-unsafe-asserts). Unnecessary once beep-effect's Fn.schema.ts types these without a cast."

/** The patches as written, each file's in the order they apply. */
// The reason the patches give that name renderAssignmentUnion's mask call once.
const maskedReason =
  "renderAssignmentUnion masked a selected match in two places with the same call; one local function masks it, so the clones law finds no copy. Unnecessary once beep-effect names the call itself."

// The reason the patches give that write Fn.test.ts's increment with effect/Number.
const fnIncrementReason =
  "The Effect language service refuses a callback that adds 1 where effect/Number's increment says the same (preferEffectNumber), in tests too. Unnecessary once beep-effect's Fn.test.ts calls increment itself."

// The reason the patch gives that names Fn's schema by the identity it has here.
const fnIdentityReason =
  "Here every vendored module annotates with @beep/schema's one identity composer, so Fn's schema is named @beep/schema/Fn where beep-effect's per-module composer names it @beep/schema/Fn/Fn. The test reads the name this package gives. Unnecessary once beep-effect names its schemas without the module folder."

const listed: ReadonlyArray<SourcePatch.Encoded> = [
  {
    pkg: "@beep/schema",
    file: "test/Fn.test.ts",
    from: 'toContain("Expected @beep/schema/Fn/Fn")',
    to: 'toContain("Expected @beep/schema/Fn")',
    reason: fnIdentityReason
  },
  {
    pkg: "@beep/schema",
    file: "test/Fn.test.ts",
    from: `${statement} * as Exit from "effect/Exit";\n`,
    to: `${statement} * as Exit from "effect/Exit";\n${statement} * as N from "effect/Number";\n`,
    reason: fnIncrementReason
  },
  {
    pkg: "@beep/schema",
    file: "test/Fn.test.ts",
    from: "schema.implementSync((count) => count + 1)",
    to: "schema.implementSync(N.increment)",
    reason: fnIncrementReason
  },
  {
    pkg: "@beep/schema",
    file: "src/Fn/Fn.schema.ts",
    from: `${statement} * as SchemaParser from "effect/SchemaParser";\n`,
    to: `${statement} * as SchemaParser from "effect/SchemaParser";\n${statement} { unsafeAssert } from "@beep/unsafe-assert";\n`,
    reason: fnCastReason
  },
  {
    pkg: "@beep/schema",
    file: "src/Fn/Fn.schema.ts",
    from: "(schema.pipe(S.overrideToEquivalence(alwaysEquivalent)) as Schema)",
    to: `unsafeAssert<Schema>(\n        schema.pipe(S.overrideToEquivalence(alwaysEquivalent)),\n        "${fnNeverEquivalenceReason}"\n      )`,
    reason: fnCastReason
  },
  {
    pkg: "@beep/schema",
    file: "src/Fn/Fn.schema.ts",
    from: 'implementEffect: implementEffect as FnSchemaNoArg<Input, Output, Error>["implementEffect"],',
    to: `implementEffect: unsafeAssert<FnSchemaNoArg<Input, Output, Error>["implementEffect"]>(\n      implementEffect,\n      "${fnNoArgEffectReason}"\n    ),`,
    reason: fnCastReason
  },
  {
    pkg: "@beep/schema",
    file: "src/Fn/Fn.schema.ts",
    from: 'implementEffect: implementEffect as FnSchemaUnary<Input, Output, Error>["implementEffect"],',
    to: `implementEffect: unsafeAssert<FnSchemaUnary<Input, Output, Error>["implementEffect"]>(\n      implementEffect,\n      "${fnUnaryEffectReason}"\n    ),`,
    reason: fnCastReason
  },
  {
    pkg: "@beep/schema",
    file: "src/CredentialPatternBank/CredentialPatternBank.policy.ts",
    from: '  let output = "";\n  for (const match of rawMatches(text, grammar)) {',
    to: '  let output = "";\n  const masked = (match: RegExpMatchArray): string =>\n    Str.replace(new RegExp(grammar.pattern, "iu"), replacement)(capture(match, 0));\n  for (const match of rawMatches(text, grammar)) {',
    reason: maskedReason
  },
  {
    pkg: "@beep/schema",
    file: "src/CredentialPatternBank/CredentialPatternBank.policy.ts",
    from: '      output += Str.replace(new RegExp(grammar.pattern, "iu"), replacement)(capture(selected.value, 0));\n',
    to: "      output += masked(selected.value);\n",
    reason: maskedReason
  },
  {
    pkg: "@beep/schema",
    file: "src/CredentialPatternBank/CredentialPatternBank.policy.ts",
    from: '    output += Str.replace(new RegExp(grammar.pattern, "iu"), replacement)(capture(selected.value, 0));\n',
    to: "    output += masked(selected.value);\n",
    reason: maskedReason
  },
  ...A.flatMap(identityEdits, ({ pkg, file, reason, edits }) =>
    A.map(edits, ({ from, to }) => ({ pkg, file, reason, from, to }))
  ),
  {
    pkg: "@beep/schema",
    file: "src/FileName.ts",
    from: "const FileNameSchema = S.String.check(FileNameChecks).pipe(\n",
    to: 'const FileNameSchema = S.String.pipe(\n  S.refine((value: string): value is `${string}.${string}` => Str.includes(".")(value))\n).check(FileNameChecks).pipe(\n',
    reason: fileNameCodecReason
  },
  {
    pkg: "@beep/schema",
    file: "src/FileName.ts",
    from: "export const FileName: S.Codec<`${string}.${string}`, `${string}.${string}`> = FileNameSchema as unknown as S.Codec<\n  `${string}.${string}`,\n  `${string}.${string}`\n>;\n",
    to: "export const FileName: S.Codec<`${string}.${string}`, `${string}.${string}`> = S.toType(FileNameSchema);\n",
    reason: fileNameCodecReason
  },
  {
    pkg: "@beep/schema",
    file: "src/internal/email.ts",
    from: 'S.isPattern(emailRegex, { message: "Invalid email format" })',
    to: 'S.isPattern(emailRegex, { message: "Invalid email format", arbitraryConstraint: { patterns: [{ source: "^[a-z]{1,32}@[a-z]{1,16}[.][a-z]{2,8}$", flags: "" }] } })',
    reason:
      "The email must be lowercase. Generating mixed-case addresses and filtering them exhausts Effect property tests. Generate lowercase addresses with bounded labels and apply the full email checks to each."
  },
  {
    pkg: "@beep/schema",
    file: "src/LiteralKit/LiteralKit.schema.ts",
    from: `${statement} { A } from "@beep/utils";`,
    to: `${statement} * as A from "@beep/utils/Array";`,
    reason:
      "The @beep/utils root re-exports modules that name Node types (FileSystem, Path, NodeUrl), and Node's URL type clashes with the Workers one, so a Worker that imports LiteralKit failed to type-check. The subpath holds the same module. Unnecessary once beep-effect's LiteralKit imports @beep/utils/Array itself."
  },
  {
    pkg: "@beep/schema",
    file: "src/LiteralKit/internal/builders.ts",
    from: `${statement} { A, R } from "@beep/utils";`,
    to: `${statement} * as A from "@beep/utils/Array";\n${statement} * as R from "@beep/utils/Record";`,
    reason:
      "As LiteralKit.schema.ts: the @beep/utils root brings Node types into a Worker's type-check. Unnecessary once beep-effect's builders.ts imports @beep/utils/Array and @beep/utils/Record itself."
  },
  {
    pkg: "@beep/schema",
    file: "src/CanonicalHashSet.ts",
    from: "A.sort(A.fromIterable(members), Order.String)",
    to: "members.pipe(A.fromIterable, A.sort(Order.String))",
    reason:
      "This repository's Effect diagnostics hold the vendored kit to every rule, and missedPipeableOpportunity refuses the nested call. The pipe is the same two steps. Unnecessary once beep-effect's CanonicalHashSet.ts writes the pipe itself."
  },
  {
    pkg: "@beep/schema",
    file: "src/URL.ts",
    from: `${statement} { O } from "@beep/utils";`,
    to: `${statement} * as O from "@beep/utils/Option";`,
    reason:
      "As LiteralKit.schema.ts: the @beep/utils root brings Node types into a Worker's type-check, and the closure would reach the root's every module. The subpath holds the same module. Unnecessary once beep-effect's URL.ts imports @beep/utils/Option itself."
  },
  {
    pkg: "@beep/schema",
    file: "src/PosixPath.ts",
    from: `${statement} { Str } from "@beep/utils";`,
    to: `${statement} * as Str from "@beep/utils/Str";`,
    reason:
      "As LiteralKit.schema.ts: the @beep/utils root brings Node types into a Worker's type-check, and the closure would reach the root's every module. The subpath holds the same module. Unnecessary once beep-effect's PosixPath.ts imports @beep/utils/Str itself."
  },
  {
    pkg: "@beep/schema",
    file: "src/PosixPath.ts",
    from: 'home/user"',
    to: 'srv/inventory"',
    reason:
      "The private-paths law refuses a home folder in any file, an example's too. A path of no one's home shows the same decode. Unnecessary once beep-effect's example names no home folder."
  },
  {
    pkg: "@beep/schema",
    file: "src/PosixPath.ts",
    from: 'home/user"',
    to: 'srv/inventory"',
    reason:
      "The private-paths law refuses a home folder in any file, an example's too. A path of no one's home shows the same decode. Unnecessary once beep-effect's example names no home folder."
  },
  {
    pkg: "@beep/schema",
    file: "src/PosixPath.ts",
    from: 'Users\\\\docs")',
    to: 'Data\\\\docs")',
    reason:
      "The private-paths law refuses a Windows profile folder in any file, an example's too. A folder of no one's profile shows the same separators. Unnecessary once beep-effect's example names no profile folder."
  },
  {
    pkg: "@beep/schema",
    file: "src/PosixPath.ts",
    from: 'Users/docs"',
    to: 'Data/docs"',
    reason:
      "The private-paths law refuses a Windows profile folder in any file, an example's too. A folder of no one's profile shows the same separators. Unnecessary once beep-effect's example names no profile folder."
  },
  {
    pkg: "@beep/schema",
    file: "src/LocalDate/LocalDate.schema.ts",
    from: `${statement} { Str } from "@beep/utils";`,
    to: `${statement} * as Str from "@beep/utils/Str";`,
    reason:
      "As LiteralKit.schema.ts: the @beep/utils root brings Node types into the type-check of the screens and the Worker, which reach LocalDate through catalog-contract's IsoDate. Unnecessary once beep-effect's LocalDate.schema.ts imports @beep/utils/Str itself."
  },
  {
    pkg: "@beep/schema",
    file: "src/LocalDate/LocalDate.calendarDay.ts",
    from: ` * A day on the calendar, written year-month-day, as one pattern and as a plain
 * string schema drawn from it.`,
    to: ` * A day on the calendar, written year-month-day, as one pattern and as a
 * branded string schema drawn from it.`,
    reason: calendarDayBrandReason
  },
  {
    pkg: "@beep/schema",
    file: "src/LocalDate/LocalDate.calendarDay.ts",
    from: ` * The value stays a plain string, the form a database column or a wire
 * payload holds. Its arbitrary is drawn from {@link calendarDayPattern}, so
 * every drawn value is a real day.`,
    to: ` * The decoded value is a string branded \`CalendarDay\`, so a plain string is
 * refused where a day is asked: decode it, or build it from its parts with
 * {@link calendarDayFromParts}. The encoded value stays a plain string, the
 * form a database column or a wire payload holds. Its arbitrary is drawn from
 * {@link calendarDayPattern}, so every drawn value is a real day.`,
    reason: calendarDayBrandReason
  },
  {
    pkg: "@beep/schema",
    file: "src/LocalDate/LocalDate.calendarDay.ts",
    from: ` * isCalendarDay("2024-2-3") // => false
 * \`\`\`
`,
    to: ` * isCalendarDay("2024-2-3") // => false
 * \`\`\`
 *
 * **Example** (Decode a written day to the branded day)
 *
 * \`\`\`ts import.meta.vitest name="Decode a written day to the branded day"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { CalendarDay } from "@beep/schema/LocalDate"
 *
 * const day: O.Option<CalendarDay> = S.decodeOption(CalendarDay)("2024-02-29")
 *
 * day // => O.some("2024-02-29")
 * O.isNone(S.decodeOption(CalendarDay)("2024-02-30")) // => true
 * \`\`\`
`,
    reason: calendarDayBrandReason
  },
  {
    pkg: "@beep/schema",
    file: "src/LocalDate/LocalDate.calendarDay.ts",
    from: `  )
).pipe(
`,
    to: `  )
).pipe(
  S.brand("CalendarDay"),
`,
    reason: calendarDayBrandReason
  },
  {
    pkg: "@beep/schema",
    file: "src/LocalDate/LocalDate.schema.ts",
    from: `    encode: SchemaGetter.transform(encodeLocalDateFromString),`,
    to: `    encode: SchemaGetter.transformEffect((localDate) => CalendarDay.makeEffect(encodeLocalDateFromString(localDate))),`,
    reason: `${calendarDayBrandReason} LocalDateFromString's encoded side is CalendarDay, so the written day is made through it; a LocalDate is always on the calendar, so the string written is the same.`
  },
  {
    pkg: "@beep/schema",
    file: "test/LocalDate.calendarDay.test.ts",
    from: `    assertSome(calendarDayFromParts({ year: 4, month: 2, day: 29 }), "0004-02-29");
    assertSome(calendarDayFromParts({ year: 2024, month: 3, day: 4 }), "2024-03-04");`,
    to: `    assertSome(calendarDayFromParts({ year: 4, month: 2, day: 29 }), CalendarDay.make("0004-02-29"));
    assertSome(calendarDayFromParts({ year: 2024, month: 3, day: 4 }), CalendarDay.make("2024-03-04"));`,
    reason: `${calendarDayBrandReason} The expected days are made through the schema, since a plain string is no longer a CalendarDay.`
  },
  {
    pkg: "@beep/schema",
    file: "src/SchemaUtils/withLiteralKitStatics.ts",
    from: `${statement} type { A } from "@beep/utils";`,
    to: `${statement} type * as A from "@beep/utils/Array";`,
    reason:
      "As LocalDate.schema.ts, which reaches this file through SchemaUtils/index.ts: a type import of the @beep/utils root still brings its Node types into the screens' type-check. Unnecessary once beep-effect's withLiteralKitStatics.ts imports @beep/utils/Array itself."
  },
  {
    pkg: "@beep/schema",
    file: "test/LiteralKit.test.ts",
    from:
      "" +
      statement +
      ' * as A from "effect/Array";\n' +
      statement +
      ' * as Effect from "effect/Effect";\n' +
      statement +
      ' * as Result from "effect/Result";\n' +
      statement +
      ' * as S from "effect/Schema";\n',
    to:
      "" +
      statement +
      ' * as A from "effect/Array";\n' +
      statement +
      ' * as Effect from "effect/Effect";\n' +
      statement +
      ' * as R from "effect/Record";\n' +
      statement +
      ' * as Result from "effect/Result";\n' +
      statement +
      ' * as S from "effect/Schema";\n',
    reason:
      "Schema-owned operations use a callable whole-schema guard while preserving LiteralKit’s existing per-literal guard keys. Retire this patch when the pinned upstream kit supports both."
  },
  {
    pkg: "@beep/schema",
    file: "test/LiteralKit.test.ts",
    from: "    expect(derived).not.toBe(Direction);\n    expect(derived.Enum).toBe(Direction.Enum);\n    expect(derived.is).toBe(Direction.is);\n    expect(derived.anyOf).toBe(Direction.anyOf);\n    expect(derived.match).toBe(Direction.match);\n",
    to: "    expect(derived).not.toBe(Direction);\n    expect(derived.Enum).toBe(Direction.Enum);\n    expect(R.toEntries(derived.is)).toEqual(R.toEntries(Direction.is));\n    expect(derived.anyOf).toBe(Direction.anyOf);\n    expect(derived.match).toBe(Direction.match);\n",
    reason:
      "Schema-owned operations use a callable whole-schema guard while preserving LiteralKit’s existing per-literal guard keys. Retire this patch when the pinned upstream kit supports both."
  },
  {
    pkg: "@beep/schema",
    file: "src/LiteralKit/LiteralKit.schema.ts",
    from:
      "" +
      statement +
      ' * as P from "effect/Predicate";\n' +
      statement +
      ' * as S from "effect/Schema";\n' +
      statement +
      ' { deriveKeys, literalKey, literalKitBuilders, makeMatch, makeMatchOrElse } from "./internal/builders.ts";\n' +
      statement +
      ' { LiteralKitEmptySubsetError, LiteralKitTaggedUnionLiteralError } from "./LiteralKit.errors.ts";\n' +
      statement +
      ' type * as SchemaAST from "effect/SchemaAST";\n',
    to:
      "" +
      statement +
      ' * as P from "effect/Predicate";\n' +
      statement +
      ' * as S from "effect/Schema";\n' +
      statement +
      ' { deriveKeys, literalKey, literalKitBuilders, makeMatch, makeMatchOrElse, withKeyedGuards } from "./internal/builders.ts";\n' +
      statement +
      ' { LiteralKitEmptySubsetError, LiteralKitTaggedUnionLiteralError } from "./LiteralKit.errors.ts";\n' +
      statement +
      ' type * as SchemaAST from "effect/SchemaAST";\n',
    reason:
      "Schema-owned operations use a callable whole-schema guard while preserving LiteralKit’s existing per-literal guard keys. Retire this patch when the pinned upstream kit supports both."
  },
  {
    pkg: "@beep/schema",
    file: "src/LiteralKit/LiteralKit.schema.ts",
    from: "  readonly anyOf: AnyOfFn<L[number]>;\n  readonly Enum: EnumType<L>;\n  readonly is: IsGuards<L>;\n  readonly match: MatchFn<L>;\n  readonly matchOrElse: MatchOrElseFn<L>;\n",
    to: "  readonly anyOf: AnyOfFn<L[number]>;\n  readonly Enum: EnumType<L>;\n  readonly is: (<I>(input: I) => input is I & L[number]) & IsGuards<L>;\n  readonly match: MatchFn<L>;\n  readonly matchOrElse: MatchOrElseFn<L>;\n",
    reason:
      "Schema-owned operations use a callable whole-schema guard while preserving LiteralKit’s existing per-literal guard keys. Retire this patch when the pinned upstream kit supports both."
  },
  {
    pkg: "@beep/schema",
    file: "src/LiteralKit/LiteralKit.schema.ts",
    from: " * The kit is `Schema.Literals(literals)` with keyed helpers attached:\n *\n * - `Kit.Enum.key` is the member itself; `Kit.is.key` is its type guard.\n * - `Kit.anyOf([a, b])` snapshots the selection. A readonly tuple of individual\n *   literals narrows a kit value in either branch. Dynamic selections return\n",
    to: " * The kit is `Schema.Literals(literals)` with keyed helpers attached:\n *\n * - `Kit.Enum.key` is the member itself and `Kit.is.key` is its type guard.\n *   Call `Kit.is(input)` to check against the whole schema.\n * - `Kit.anyOf([a, b])` snapshots the selection. A readonly tuple of individual\n *   literals narrows a kit value in either branch. Dynamic selections return\n",
    reason:
      "Schema-owned operations use a callable whole-schema guard while preserving LiteralKit’s existing per-literal guard keys. Retire this patch when the pinned upstream kit supports both."
  },
  {
    pkg: "@beep/schema",
    file: "src/LiteralKit/LiteralKit.schema.ts",
    from: "  };\n\n  const helpers: LiteralKitHelpers<L> = {\n    Enum: literalKitBuilders.enum(literals, keys) as EnumType<L>,\n    is: literalKitBuilders.guards(literals, keys) as IsGuards<L>,\n    anyOf: <const Members extends ReadonlyArray<L[number]>>(members: Members) => {\n      const selected = A.copy(members);\n",
    to: '  };\n\n  const guards = literalKitBuilders.guards(literals, keys) as IsGuards<L>;\n  const helpers: Omit<LiteralKitHelpers<L>, "is"> = {\n    Enum: literalKitBuilders.enum(literals, keys) as EnumType<L>,\n    anyOf: <const Members extends ReadonlyArray<L[number]>>(members: Members) => {\n      const selected = A.copy(members);\n',
    reason:
      "Schema-owned operations use a callable whole-schema guard while preserving LiteralKit’s existing per-literal guard keys. Retire this patch when the pinned upstream kit supports both."
  },
  {
    pkg: "@beep/schema",
    file: "src/LiteralKit/LiteralKit.schema.ts",
    from: "  };\n\n  return literalKitBuilders.attachStatics(base, () => helpers) as LiteralKit<L>;\n}\n",
    to: "  };\n\n  return literalKitBuilders.attachStatics(base, (schema) => ({\n    ...helpers,\n    is: withKeyedGuards({ schema, guards }),\n  })) as LiteralKit<L>;\n}\n",
    reason:
      "Schema-owned operations use a callable whole-schema guard while preserving LiteralKit’s existing per-literal guard keys. Retire this patch when the pinned upstream kit supports both."
  },
  {
    pkg: "@beep/schema",
    file: "src/LiteralKit/internal/builders.ts",
    from:
      "" +
      statement +
      ' * as HashMap from "effect/HashMap";\n' +
      statement +
      ' * as O from "effect/Option";\n' +
      statement +
      ' { LiteralKitKeyCollisionError, LiteralKitUnhandledCaseError } from "../LiteralKit.errors.ts";\n' +
      statement +
      ' type * as S from "effect/Schema";\n' +
      statement +
      ' type * as SchemaAST from "effect/SchemaAST";\n\n',
    to:
      "" +
      statement +
      ' * as HashMap from "effect/HashMap";\n' +
      statement +
      ' * as O from "effect/Option";\n' +
      statement +
      ' * as S from "effect/Schema";\n' +
      statement +
      ' { LiteralKitKeyCollisionError, LiteralKitUnhandledCaseError } from "../LiteralKit.errors.ts";\n' +
      statement +
      ' type * as SchemaAST from "effect/SchemaAST";\n\n',
    reason:
      "Schema-owned operations use a callable whole-schema guard while preserving LiteralKit’s existing per-literal guard keys. Retire this patch when the pinned upstream kit supports both."
  },
  {
    pkg: "@beep/schema",
    file: "src/LiteralKit/internal/builders.ts",
    from: "  };\n\n/**\n * Multi-argument builders, grouped as methods so each has one call shape.\n",
    to: '  };\n\n/**\n * Attach the per-literal guards to a fresh function which tests the schema.\n *\n * Function names such as `name` and `length` are legal literals. Removing\n * the arrow\'s own properties leaves only the keyed guards visible to\n * enumeration and spreading.\n *\n * @internal\n * @category constructors\n * @since 0.0.0\n */\nexport const withKeyedGuards = <Schema extends S.Constraint, Guards extends object>({\n  schema,\n  guards,\n}: {\n  readonly schema: Schema;\n  readonly guards: Guards;\n}): (<I>(input: I) => input is I & Schema["Type"]) & Guards => {\n  const accepts = S.is(schema);\n  const guard = <I>(input: I): input is I & Schema["Type"] => accepts(input);\n  Reflect.deleteProperty(guard, "length");\n  Reflect.deleteProperty(guard, "name");\n  // The kit\'s own keys may be named like inherited function accessors.\n  Object.setPrototypeOf(guard, null);\n  const keyed = Object.assign(guard, guards);\n  Object.setPrototypeOf(keyed, Function.prototype);\n  return keyed;\n};\n\n/**\n * Multi-argument builders, grouped as methods so each has one call shape.\n',
    reason:
      "Schema-owned operations use a callable whole-schema guard while preserving LiteralKit’s existing per-literal guard keys. Retire this patch when the pinned upstream kit supports both."
  },
  {
    pkg: "@beep/schema",
    file: "src/SchemaUtils/withLiteralKitStatics.ts",
    from:
      " */\n\n" +
      statement +
      ' { withStatics } from "./withStatics.ts";\n' +
      statement +
      ' type * as A from "@beep/utils/Array";\n' +
      statement +
      ' type * as SchemaAST from "effect/SchemaAST";\n' +
      statement +
      ' type { LiteralKit as LiteralKitSchema } from "../LiteralKit/index.ts";\n',
    to:
      " */\n\n" +
      statement +
      ' { withKeyedGuards } from "../LiteralKit/internal/builders.ts";\n' +
      statement +
      ' { withStatics } from "./withStatics.ts";\n' +
      statement +
      ' type * as A from "@beep/utils/Array";\n' +
      statement +
      ' type * as S from "effect/Schema";\n' +
      statement +
      ' type * as SchemaAST from "effect/SchemaAST";\n' +
      statement +
      ' type { LiteralKit as LiteralKitSchema } from "../LiteralKit/index.ts";\n',
    reason:
      "Schema-owned operations use a callable whole-schema guard while preserving LiteralKit’s existing per-literal guard keys. Retire this patch when the pinned upstream kit supports both."
  },
  {
    pkg: "@beep/schema",
    file: "src/SchemaUtils/withLiteralKitStatics.ts",
    from: ' * @since 0.0.0\n */\nexport interface LiteralKitStatics<L extends A.NonEmptyReadonlyArray<SchemaAST.LiteralValue>>\n  extends LiteralKitStaticsRecord<L> {}\n\n// `withStatics` takes a record type, and an interface has no implicit index\n// signature, so the implementation builds the alias and the signature names\n// the interface.\ntype LiteralKitStaticsRecord<L extends A.NonEmptyReadonlyArray<SchemaAST.LiteralValue>> = Pick<\n  LiteralKitSchema<L>,\n  "is" | "anyOf" | "Enum" | "match" | "matchOrElse" | "toTaggedUnion"\n>;\n\n/**\n',
    to: ' * @since 0.0.0\n */\nexport interface LiteralKitStatics<\n  L extends A.NonEmptyReadonlyArray<SchemaAST.LiteralValue>,\n  Schema extends S.Constraint = LiteralKitSchema<L>,\n> extends LiteralKitStaticsRecord<L, Schema> {}\n\n// `withStatics` takes a record type, and an interface has no implicit index\n// signature, so the implementation builds the alias and the signature names\n// the interface.\ntype LiteralKitStaticsRecord<\n  L extends A.NonEmptyReadonlyArray<SchemaAST.LiteralValue>,\n  Schema extends S.Constraint,\n> = Pick<LiteralKitSchema<L>, "anyOf" | "Enum" | "match" | "matchOrElse" | "toTaggedUnion"> & {\n  readonly is: (<I>(input: I) => input is I & Schema["Type"]) &\n    Pick<LiteralKitSchema<L>["is"], keyof LiteralKitSchema<L>["is"]>;\n};\n\n/**\n',
    reason:
      "Schema-owned operations use a callable whole-schema guard while preserving LiteralKit’s existing per-literal guard keys. Retire this patch when the pinned upstream kit supports both."
  },
  {
    pkg: "@beep/schema",
    file: "src/SchemaUtils/withLiteralKitStatics.ts",
    from: "export const withLiteralKitStatics = <const L extends A.NonEmptyReadonlyArray<SchemaAST.LiteralValue>>(\n  literalKit: LiteralKitSchema<L>\n): (<S extends object>(schema: S) => S & LiteralKitStatics<L>) =>\n  withStatics(\n    (): LiteralKitStaticsRecord<L> => ({\n      is: literalKit.is,\n      anyOf: literalKit.anyOf,\n      Enum: literalKit.Enum,\n",
    to: 'export const withLiteralKitStatics = <const L extends A.NonEmptyReadonlyArray<SchemaAST.LiteralValue>>(\n  literalKit: LiteralKitSchema<L>\n): (<Schema extends S.Constraint>(schema: Schema) => Schema & LiteralKitStatics<L, Schema>) =>\n  <Schema extends S.Constraint>(schema: Schema) =>\n    withStatics(schema, (target): LiteralKitStaticsRecord<L, Schema> => ({\n      is: withKeyedGuards<Schema, Pick<LiteralKitSchema<L>["is"], keyof LiteralKitSchema<L>["is"]>>({\n        schema: target,\n        guards: literalKit.is,\n      }),\n      anyOf: literalKit.anyOf,\n      Enum: literalKit.Enum,\n',
    reason:
      "Schema-owned operations use a callable whole-schema guard while preserving LiteralKit’s existing per-literal guard keys. Retire this patch when the pinned upstream kit supports both."
  },
  {
    pkg: "@beep/schema",
    file: "src/SchemaUtils/withLiteralKitStatics.ts",
    from: "      matchOrElse: literalKit.matchOrElse,\n      toTaggedUnion: literalKit.toTaggedUnion,\n    })\n  );\n",
    to: "      matchOrElse: literalKit.matchOrElse,\n      toTaggedUnion: literalKit.toTaggedUnion,\n    }));\n",
    reason:
      "Schema-owned operations use a callable whole-schema guard while preserving LiteralKit’s existing per-literal guard keys. Retire this patch when the pinned upstream kit supports both."
  },
  {
    pkg: "@beep/utils",
    file: "src/Utils.ts",
    from: `${statement} * as GlobalValue from "./GlobalValue.ts";`,
    to: `${statement} * as Result from "effect/Result";
${statement} * as GlobalValue from "./GlobalValue.ts";`,
    reason:
      "This repository bans the `try` statement (Benjamin, 2026-11-22: failures are Effects or effect/Result), the vendored kit included. Result, for structuralRegion's patch below. Unnecessary once beep-effect's Utils.ts imports it itself."
  },
  {
    pkg: "@beep/utils",
    file: "src/Utils.ts",
    from: `  ${keyword} {
    return body();
  } finally {
    structuralRegionState.enabled = current;
    structuralRegionState.tester = currentTester;
  }
};`,
    to: `  // The region ends whether \`body\` returns or throws; what it threw is thrown on unchanged.
  const outcome = Result.try({ try: body, catch: (thrown) => ({ thrown }) });
  structuralRegionState.enabled = current;
  structuralRegionState.tester = currentTester;
  return Result.getOrThrowWith(outcome, ({ thrown }) => thrown);
};`,
    reason:
      "This repository bans the `try` statement (Benjamin, 2026-11-22: failures are Effects or effect/Result), the vendored kit included. structuralRegion restores the region with Result.try where upstream has try and finally; the body's answer, and what it throws, are the same. Unnecessary once beep-effect's structuralRegion does."
  },
  {
    pkg: "@beep/utils",
    file: "test/FileSystem.test.ts",
    from: `      ${keyword} {
        expect((yield* FileSystem.statSync("socket")).type).toBe("Socket");
      } finally {
        stat.mockRestore();
        socket.mockRestore();
        directory.mockRestore();
      }`,
    to: `      const found = yield* FileSystem.statSync("socket").pipe(
        Effect.ensuring(
          Effect.sync(() => {
            stat.mockRestore();
            socket.mockRestore();
            directory.mockRestore();
          })
        )
      );
      expect(found.type).toBe("Socket");`,
    reason:
      "This repository bans the `try` statement (Benjamin, 2026-11-22: failures are Effects or effect/Result), the vendored kit included. The spies are restored with Effect.ensuring where upstream has try and finally. Unnecessary once beep-effect's test does."
  },
  {
    pkg: "@beep/utils",
    file: "test/FileSystem.test.ts",
    from: `      ${keyword} {
        const error = yield* Effect.flip(FileSystem.statSync("unavailable.txt"));
        expect(error.reason._tag).toBe("Unknown");
        expect(error.reason.method).toBe("statSync");
        expect(error.reason.cause).toBe(cause);
      } finally {
        stat.mockRestore();
      }`,
    to: `      const error = yield* Effect.flip(FileSystem.statSync("unavailable.txt")).pipe(
        Effect.ensuring(Effect.sync(() => stat.mockRestore()))
      );
      expect(error.reason._tag).toBe("Unknown");
      expect(error.reason.method).toBe("statSync");
      expect(error.reason.cause).toBe(cause);`,
    reason:
      "This repository bans the `try` statement (Benjamin, 2026-11-22: failures are Effects or effect/Result), the vendored kit included. As the patch above. Unnecessary once beep-effect's test does."
  },
  {
    pkg: "@beep/utils",
    file: "test/TaggedError.equivalence.test.ts",
    from: `      ${keyword} {
        const fileSystemFirst = yield* FileSystem.existsSync("missing").pipe(
          captureEffectDefect,
          Effect.map(unwrapPlatformError)
        );
        const fileSystemSecond = yield* FileSystem.existsSync("missing").pipe(
          captureEffectDefect,
          Effect.map(unwrapPlatformError)
        );
        const pathFirst = capture(() => Path.join("one", "two"));
        const pathSecond = capture(() => Path.join("one", "two"));
        const urlFirst = capture(() => NodeUrl.fileURLToPath("file:///tmp/one"));
        const urlSecond = capture(() => NodeUrl.fileURLToPath("file:///tmp/one"));

        expectPrivateEquivalence(fileSystemFirst, fileSystemSecond, pathFirst);
        expectPrivateEquivalence(pathFirst, pathSecond, urlFirst);
        expectPrivateEquivalence(urlFirst, urlSecond, fileSystemFirst);
      } finally {
        if (P.isNotUndefined(descriptor)) {
          Reflect.defineProperty(globalThis.process, "getBuiltinModule", descriptor);
        }
      }`,
    to: `      yield* Effect.gen(function* () {
        const fileSystemFirst = yield* FileSystem.existsSync("missing").pipe(
          captureEffectDefect,
          Effect.map(unwrapPlatformError)
        );
        const fileSystemSecond = yield* FileSystem.existsSync("missing").pipe(
          captureEffectDefect,
          Effect.map(unwrapPlatformError)
        );
        const pathFirst = capture(() => Path.join("one", "two"));
        const pathSecond = capture(() => Path.join("one", "two"));
        const urlFirst = capture(() => NodeUrl.fileURLToPath("file:///tmp/one"));
        const urlSecond = capture(() => NodeUrl.fileURLToPath("file:///tmp/one"));

        expectPrivateEquivalence(fileSystemFirst, fileSystemSecond, pathFirst);
        expectPrivateEquivalence(pathFirst, pathSecond, urlFirst);
        expectPrivateEquivalence(urlFirst, urlSecond, fileSystemFirst);
      }).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            if (P.isNotUndefined(descriptor)) {
              Reflect.defineProperty(globalThis.process, "getBuiltinModule", descriptor);
            }
          })
        )
      );`,
    reason:
      "This repository bans the `try` statement (Benjamin, 2026-11-22: failures are Effects or effect/Result), the vendored kit included. The process is restored with Effect.ensuring where upstream has try and finally. Unnecessary once beep-effect's test does."
  },
  {
    pkg: "@beep/schema",
    file: "test/SchemaUtils/defectDiagnostics.test.ts",
    from: `${statement} * as S from "effect/Schema";`,
    to: `${statement} * as S from "effect/Schema";\n${statement} * as Struct from "effect/Struct";`,
    reason:
      "This repository's misused-spread law reads every committed code file, the vendored kit included: a value is copied with Struct.assign from effect/Struct, never a spread. Unnecessary once beep-effect's test does."
  },
  {
    pkg: "@beep/schema",
    file: "test/SchemaUtils/defectDiagnostics.test.ts",
    from: 'Failure.make({ operation: "write", ...defectDiagnostics(new Error("boom")) })',
    to: 'Failure.make(Struct.assign({ operation: "write" }, defectDiagnostics(new Error("boom"))))',
    reason: "As the patch above."
  },
  {
    pkg: "@beep/utils",
    file: "test/Struct.test.ts",
    from: `${statement} { identity, pipe } from "effect/Function";`,
    to: `${statement} * as Formatter from "effect/Formatter";\n${statement} { identity, pipe } from "effect/Function";`,
    reason:
      "This repository's typed-lint law reads every committed code file, the vendored kit included: a value that is not text is never written as its default string, which for an object is [object Object]. Unnecessary once beep-effect's test does."
  },
  {
    pkg: "@beep/utils",
    file: "test/Struct.test.ts",
    from: '(value === undefined ? "anonymous" : String(value))',
    to: '(value === undefined ? "anonymous" : P.isString(value) ? value : Formatter.format(value))',
    reason: "As the patch above."
  },
  {
    pkg: "@beep/utils",
    file: "src/internal/StructPath.ts",
    from: `  return O.match(pathLookupToOption(lookup), {
    onNone: () => undefined,
    onSome: (value) => value,
  });`,
    to: "  return O.getOrUndefined(pathLookupToOption(lookup));",
    reason:
      "The Effect language service refuses an Option.match whose handlers only unwrap the value where Option.getOrUndefined says the same (optionMatchToCombinator, @effect/tsgo 0.79.0). Unnecessary once beep-effect's StructPath.ts calls getOrUndefined itself."
  },
  {
    pkg: "@beep/schema",
    file: "src/FileExtension.ts",
    from: `${statement} { application, audio, image, misc, text, video } from "@beep/data/MimeTypes";`,
    to: `${statement} { application, audio, image, misc, text, video } from "./internal/mimeTypes.ts";`,
    reason: mimeDbReason
  },
  {
    pkg: "@beep/schema",
    file: "src/FileExtension.ts",
    from: `${statement} { A, Struct } from "@beep/utils";`,
    to: `${statement} * as A from "@beep/utils/Array";\n${statement} * as Struct from "@beep/utils/Struct";`,
    reason: utilsSubpathReason("FileExtension.ts")
  },
  {
    pkg: "@beep/schema",
    file: "src/MimeType.ts",
    from: '} from "@beep/data/MimeTypes";',
    to: '} from "./internal/mimeTypes.ts";',
    reason: mimeDbReason
  },
  {
    pkg: "@beep/schema",
    file: "src/MimeType.ts",
    from: `${statement} { A, Struct } from "@beep/utils";`,
    to: `${statement} * as A from "@beep/utils/Array";\n${statement} * as Struct from "@beep/utils/Struct";`,
    reason: utilsSubpathReason("MimeType.ts")
  },
  {
    pkg: "@beep/schema",
    file: "src/FilePath/FilePath.guards.ts",
    from: `${statement} { Str } from "@beep/utils";`,
    to: `${statement} * as Str from "@beep/utils/Str";`,
    reason: utilsSubpathReason("FilePath.guards.ts")
  },
  {
    pkg: "@beep/schema",
    file: "src/FilePath/FilePath.schema.ts",
    from: `${statement} { Str, thunkTrue } from "@beep/utils";`,
    to: `${statement} * as Str from "@beep/utils/Str";\n${statement} { thunkTrue } from "@beep/utils/thunk";`,
    reason: utilsSubpathReason("FilePath.schema.ts")
  },
  {
    pkg: "@beep/schema",
    file: "src/FilePath/FilePath.shared.ts",
    from: `${statement} { A, Str, thunkFalse, thunkTrue } from "@beep/utils";`,
    to: `${statement} * as A from "@beep/utils/Array";\n${statement} * as Str from "@beep/utils/Str";\n${statement} { thunkFalse, thunkTrue } from "@beep/utils/thunk";`,
    reason: utilsSubpathReason("FilePath.shared.ts")
  },
  {
    pkg: "@beep/schema",
    file: "src/FilePath/FilePath.windows.ts",
    from: `${statement} { Str } from "@beep/utils";`,
    to: `${statement} * as Str from "@beep/utils/Str";`,
    reason: utilsSubpathReason("FilePath.windows.ts")
  },
  // The test names this path four times; each patch renames the first one left.
  profileFolderPatch,
  profileFolderPatch,
  profileFolderPatch,
  profileFolderPatch,
  {
    pkg: "@beep/schema",
    file: "test/FilePath.test.ts",
    from: 'Users/Test/Mixed-Case.txt"',
    to: 'Data/Test/Mixed-Case.txt"',
    reason: profileFolderReason
  },
  {
    pkg: "@beep/schema",
    file: "test/CredentialPatternBank.test.ts",
    from: `${statement} { CredentialPatternBank as Bank } from "@beep/schema";`,
    to: `${statement} * as Bank from "@beep/schema/CredentialPatternBank";`,
    reason: credentialBankImportReason
  },
  {
    pkg: "@beep/schema",
    file: "test/SafeRemoteHost.test.ts",
    from: `${statement} { assertAllowedRemoteHost, assertAllowedRemoteUrl, isBlockedRemoteHost } from "@beep/schema";`,
    to: `${statement} { assertAllowedRemoteHost, assertAllowedRemoteUrl, isBlockedRemoteHost } from "@beep/schema/SafeRemoteHost";`,
    reason: safeRemoteHostImportReason
  },
  {
    pkg: "@beep/schema",
    file: "test/MimeType.test.ts",
    from: `${statement} { MimeTypesData } from "@beep/data";
${statement} {
  AudioMimeType,
  extractMimeExtensions,
  extractMimeTypes,
  ImageMimeType,
  MimeType,
  TextMimeType,
} from "@beep/schema";`,
    to: `${statement} { extractMimeExtensions } from "@beep/schema/FileExtension";
${statement} {
  AudioMimeType,
  extractMimeTypes,
  ImageMimeType,
  MimeType,
  TextMimeType,
} from "@beep/schema/MimeType";`,
    reason: mimeTestReason
  },
  {
    pkg: "@beep/schema",
    file: "test/MimeType.test.ts",
    from: `${statement} { Struct } from "@beep/utils";`,
    to: `${statement} catalog from "mime-db/db.json" with { type: "json" };
${statement} * as A from "effect/Array";
${statement} * as HashSet from "effect/HashSet";
${statement} * as R from "effect/Record";
${statement} * as Str from "effect/String";
${statement} { registeredSupplement } from "../src/internal/mimeTypes.supplement.ts";`,
    reason: mimeTestReason
  },
  {
    pkg: "@beep/schema",
    file: "test/MimeType.test.ts",
    from: `  it("keeps the category kits aligned with the generated IANA media type data", () => {
    expect(MimeType.literals).toEqual(MimeTypesData.OfficialMimeTypeDataTypeValues);
    expect(MimeType.kinds.Application.literals).toEqual(
      Struct.keys(MimeTypesData.OfficialMimeTypeDataByTopLevel.application)
    );
    expect(MimeType.kinds.Video.literals).toEqual(Struct.keys(MimeTypesData.OfficialMimeTypeDataByTopLevel.video));
    expect(MimeType.kinds.Text.literals).toEqual(Struct.keys(MimeTypesData.OfficialMimeTypeDataByTopLevel.text));
    expect(MimeType.kinds.Image.literals).toEqual(Struct.keys(MimeTypesData.OfficialMimeTypeDataByTopLevel.image));
    expect(MimeType.kinds.Audio.literals).toEqual(Struct.keys(MimeTypesData.OfficialMimeTypeDataByTopLevel.audio));
    expect(MimeType.kinds.Misc.literals).toEqual(Struct.keys(MimeTypesData.OfficialMimeTypeDataByTopLevel.misc));
  });`,
    to: `  it("accepts every media type upstream registered, each in its kind: mime-db's IANA entries and the supplement", () => {
    const entries: Readonly<
      Record<
        string,
        {
          readonly source?: string;
          readonly charset?: string;
          readonly compressible?: boolean;
          readonly extensions?: ReadonlyArray<string>;
        }
      >
    > = catalog;
    const registered = R.filter(entries, ({ source }) => source === "iana");
    const fromCatalog = R.keys(registered);
    const supplemented = R.values(registeredSupplement);
    const fromSupplement = A.flatten(supplemented);
    const upstream = A.appendAll(fromCatalog, fromSupplement);
    const accepted = HashSet.fromIterable<string>(MimeType.literals);
    const refused = A.filter(upstream, (type) => !HashSet.has(accepted, type));
    expect(refused).toEqual([]);
    expect(MimeType.literals).toContain("application/ecmascript (obsoleted in favor of text/javascript)");
    const kinds = [
      ["application/", MimeType.kinds.Application.literals],
      ["audio/", MimeType.kinds.Audio.literals],
      ["image/", MimeType.kinds.Image.literals],
      ["text/", MimeType.kinds.Text.literals],
      ["video/", MimeType.kinds.Video.literals],
    ] as const;
    const misplaced = A.flatMap(kinds, ([prefix, literals]) => {
      const held = HashSet.fromIterable<string>(literals);
      return A.filter(upstream, (type) => Str.startsWith(prefix)(type) && !HashSet.has(held, type));
    });
    expect(misplaced).toEqual([]);
  });`,
    reason: mimeTestReason
  }
]

/**
 * Deliberate, minimal patches to vendored source and test files (a test's after its import rewrites), each with the
 * reason it exists and what would make it unnecessary upstream. A patch replaces exact text; a refresh fails when the text is gone, so a patch that upstream
 * has made unnecessary is noticed and removed. The import closure (which files are vendored) is computed from the
 * upstream files, omitting relative imports replaced by package-local modules. A file's imports are checked against the subset after its patches, before copying.
 * A file's patches apply in the order listed, each to the text the one before it left (`SourcePatch.applyAll`).
 *
 * @category constants
 */
export const sourcePatches: ReadonlyArray<SourcePatch> = A.map(listed, (patch) => SourcePatch.make(patch))

/**
 * npm packages a vendored package may depend on, beside Effect and the kit's own: `type-fest`, which the copied types
 * import, and `mime-db`, which the kit's own `mimeTypes` module reads.
 *
 * @category constants
 */
export const npmDependencies: ReadonlyArray<string> = ["mime-db", "type-fest"]

/**
 * Exact specifiers supplied outside the upstream kit copy.
 *
 * @category constants
 */
export const allowedOutside: R.ReadonlyRecord<string, "External" | "Workspace"> = {
  "type-fest": "External",
  "@beep/identity/Identity": "Workspace",
  "@beep/unsafe-assert": "Workspace",
  "@beep/utils/Defect": "Workspace"
}

/**
 * Stands in for beep-effect's run-count helper in the vendored tests.
 *
 * @category constants
 */
export const fcRuns = `/**
 * Stands in for beep-effect's @beep/fc-runs in the vendored tests: a fixed property-test run count.
 *
 * @packageDocumentation
 */

import type * as Arbitrary from "effect/Arbitrary"

export const DEFAULT_FC_NUM_RUNS = 100

export const fcRuns = (inline?: number): Arbitrary.CheckOptions & { readonly runs: number } => ({
  runs: inline ?? DEFAULT_FC_NUM_RUNS
})
`

/**
 * This repository's own packages a copied test may import under upstream's name: each is the package of that name
 * here, with the same function, so the import is kept and the package becomes a dev dependency. `@beep/test-throw`
 * holds `throwInTest`, the one throw a test double makes, here as upstream.
 *
 * @category constants
 */
export const testWorkspaceImports: ReadonlyArray<string> = ["@beep/test-throw"]
