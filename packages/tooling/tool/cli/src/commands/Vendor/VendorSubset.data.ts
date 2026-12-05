/**
 * What is vendored from beep-effect's kit, as data: the three packages, the modules the format packages import (the
 * subset is their import closure, computed, never hand-listed), the tests copied with each package, the import
 * rewrites applied to those tests, and the deliberate patches to source files.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import identityEdits from "./identity-edits.json" with { type: "json" }

/** One kit package: its name, and its folder, the same upstream and here. */
class KitPackage extends S.Opaque<KitPackage, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The workspace package name" })),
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
  KitPackage.make({ name: "@beep/types", dir: "packages/foundation/primitive/types" }),
  KitPackage.make({ name: "@beep/schema", dir: "packages/foundation/modeling/schema" }),
  KitPackage.make({ name: "@beep/utils", dir: "packages/foundation/modeling/utils" })
]

/**
 * What the format packages import. Everything these reach is vendored, nothing else.
 *
 * @category constants
 */
export const entries: ReadonlyArray<string> = [
  "@beep/schema/Email",
  "@beep/schema/LiteralKit",
  "@beep/schema/LocalDate",
  "@beep/schema/SchemaUtils/index",
  "@beep/schema/SchemaUtils/defectDiagnostics",
  "@beep/schema/SchemaUtils/optionalDefect",
  "@beep/utils/Schema"
]

/**
 * Upstream tests copied with their package, per package, by file name under `test/`.
 *
 * @category constants
 */
export const tests: Readonly<Record<string, ReadonlyArray<string>>> = {
  "@beep/types": ["TString.test.ts"],
  "@beep/schema": [
    "Email.test.ts",
    "LiteralKit.test.ts",
    "LocalDate.calendarDay.test.ts",
    "collectAnnotationsAt.test.ts",
    "withKeyDefaults.test.ts",
    "SchemaUtils/defectDiagnostics.test.ts",
    "SchemaUtils/optionalDefect.test.ts"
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
 * @category constants
 */
export const RewriteTarget = Data.taggedEnum<RewriteTarget>()

/**
 * Import rewrites applied to copied tests only. beep-effect's instrumented runner (`@beep/test-runner`) and run-count
 * helper (`@beep/fc-runs`) are not vendored: the runner's `it` is a drop-in for `@effect/vitest`'s, and the run count
 * comes from `test/support/fcRuns.ts`. Internal modules are imported by relative path, never through an export.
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

/**
 * Deliberate, minimal patches to vendored source and test files (a test's after its import rewrites), each with the
 * reason it exists and what would make it unnecessary upstream. A patch replaces exact text; a refresh fails when the text is gone, so a patch that upstream
 * has made unnecessary is noticed and removed. The import closure (which files are vendored) is computed from the
 * upstream files, omitting relative imports replaced by package-local modules. Additional imports are checked before copying.
 *
 * @category constants
 */
export const sourcePatches: ReadonlyArray<{
  readonly pkg: string
  readonly file: string
  readonly from: string
  readonly to: string
  readonly reason: string
}> = [
  ...A.flatMap(identityEdits, ({ pkg, file, reason, edits }) =>
    A.map(edits, ({ from, to }) => ({ pkg, file, reason, from, to }))
  ),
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
  }
]

/**
 * Exact specifiers supplied outside the upstream kit copy.
 *
 * @category constants
 */
export const allowedOutside: Readonly<Record<string, "External" | "Workspace">> = {
  "type-fest": "External",
  "@beep/identity/Identity": "Workspace",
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
