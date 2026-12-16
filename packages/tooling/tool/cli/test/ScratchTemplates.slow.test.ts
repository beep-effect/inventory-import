/**
 * Every template runs as written. `scratch new` makes each experiment before its tests, formatter, linter, compiler,
 * and Effect diagnostics run.
 *
 * The experiments are made in a temporary repository, not in this one's scratchpad: its scratchpad is built from the
 * configuration the CLI keeps (ScratchFiles.data.ts), so nothing of this repository's scratchpad is read, and its
 * `node_modules` is a link to this repository's root install, so `effect` and every workspace package resolve as they
 * do for a real experiment.
 *
 * What the test runner found is read from its JSON report, never from what it prints: its summary line is coloured
 * on CI (`CI` is set there) and not in a terminal, and a test that read it passed here and failed on GitHub.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { slowLimits } from "../../../../../vitest.shared.ts"
import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import {
  ScratchFinding,
  bunFiles,
  ignore,
  noCheck,
  scratchCheck,
  scratchNew
} from "../src/commands/Scratch/Scratch.task.ts"
import { scratchpadFiles } from "../src/commands/Scratch/ScratchFiles.data.ts"
import { diagnosticDirective } from "../src/commands/Scratch/ScratchTemplates.data.ts"
import { inTree, printed } from "./support/tree.ts"

/** The parts of vitest's JSON report the test reads. */
class Report extends S.Opaque<Report, { readonly brand: unique symbol }>()(
  S.Struct({
    success: S.Boolean,
    numTotalTests: S.Int,
    numPassedTests: S.Int,
    testResults: S.Array(
      S.Struct({
        name: S.String,
        status: S.String,
        message: S.String,
        // A failure vitest has no message for is given as null.
        assertionResults: S.Array(
          S.Struct({ title: S.String, status: S.String, failureMessages: S.String.pipe(S.NullOr, S.Array) })
        )
      })
    )
  })
) {}

const here = new URL("../../../../../", import.meta.url).pathname
// The Verify template needs the prover, which this package lists among its devDependencies. On a checkout whose
// install does not have it, this test says plainly that it did not run that template, and it is checked by hand.
// Resolved as an import is: the resolver answers where it is, or refuses when nothing is installed.
const proverInstalled = Result.isSuccess(Result.try(() => import.meta.resolve("@alchemy.run/domain/package.json")))
const templates = proverInstalled
  ? (["probe", "service", "screen", "verify", "served"] as const)
  : (["probe", "service", "screen"] as const)

const copied = [
  ".oxfmtrc.json",
  ".oxlintrc.atoms.jsonc",
  ".oxlintrc.web.jsonc",
  "tsconfig.base.json",
  "packages/foundation/ui-system/ui/src/theme.css"
]

/**
 * The scratchpad of the temporary repository, as the CLI keeps it: the root's compiler profile, its package.json and
 * its three configuration files, and a link to this repository's root install.
 */
const aScratchpad = Effect.fnUntraced(function* (): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  yield* Effect.forEach(
    copied,
    Effect.fnUntraced(function* (file): Effect.fn.Return<void, RepoError> {
      const source = yield* repo.text(repo.join(here, file))
      // This temporary repository has no CLI sources. Load the same plugin as the real checkout.
      const text = file === ".oxlintrc.atoms.jsonc" ? Str.replace(source, '"./packages/', `"${here}packages/`) : source
      yield* repo.write(repo.join(repo.root, file), text)
    }),
    { concurrency: 1, discard: true }
  )
  yield* Effect.forEach(
    scratchpadFiles,
    (file) => repo.write(repo.join(repo.root, "scratchpad", file.name), file.text),
    { concurrency: 1, discard: true }
  )
  yield* repo.run("ln", ["-s", repo.join(here, "node_modules"), repo.join(repo.root, "node_modules")])
  return repo.join(repo.root, "scratchpad")
})

/** The experiments' tests, run in the scratchpad by the real test runner, and its JSON report. */
const testsIn = Effect.fnUntraced(function* (
  scratch: string
): Effect.fn.Return<{ readonly code: number; readonly report: Report }, RepoError, Repo> {
  const repo = yield* Repo
  const ran = yield* repo.run(
    "node",
    // Its own module cache: through the linked `node_modules` vitest would use this repository's, see another
    // lockfile, and clear it under the other packages' tests running beside this one.
    [
      repo.join(here, "node_modules/vitest/vitest.mjs"),
      "run",
      "--reporter=json",
      "--outputFile=report.json",
      `--fsModuleCachePath=${repo.join(repo.root, ".vitest-cache")}`
    ],
    { cwd: scratch }
  )
  const report = yield* repo.json(Report)(repo.join(scratch, "report.json"))
  return { code: ran.code, report }
})

describe("what scratch:check reads", () => {
  it.effect(
    "a file the compiler reaches by an import or through a linked folder is read, in any folder; one it never loads is not",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* aScratchpad()
          yield* scratchNew({ name: "shelf", template: "probe", question: "" })
          const shelf = repo.join(repo.root, "scratchpad/experiments/shelf")
          const off = `// ${diagnosticDirective} floatingEffect:off\nexport const count = 1\n`
          // Reached only by an import, in a folder an `include` never matches.
          yield* repo.write(repo.join(shelf, ".lib/Imported.ts"), off)
          yield* repo.write(repo.join(shelf, "Reaches.ts"), 'export * from "./.lib/Imported.ts"\n')
          // In the same kind of folder and imported by nothing: the compiler never loads it.
          yield* repo.write(repo.join(shelf, ".lib/Alone.ts"), off)
          // A folder linked into the experiment: the compiler's `include` follows the link.
          yield* repo.write(repo.join(repo.root, "elsewhere/Linked.ts"), "// @TS-NoCheck\nexport const size = 1\n")
          yield* repo.run("ln", ["-s", repo.join(repo.root, "elsewhere"), repo.join(shelf, "linked")])
          // JavaScript is not in the program (`allowJs` is off), so its header changes nothing.
          yield* repo.write(repo.join(shelf, "gen/api.js"), `// ${noCheck}\nexport const api = 1\n`)
          // A screen whose two wrong lines each stand under a comment the compiler honours: after a tag that closes
          // itself, after JSX text with an apostrophe, and on the last line of a block comment. The compiler passes
          // the file, so it read all three as directives; the scan has to find the same three.
          yield* repo.write(
            repo.join(shelf, "Hidden.tsx"),
            A.join(
              [
                "export const Row = (props: { readonly item: string }) => <b>{props.item}</b>",
                'const item = "shelf"',
                `export const row = <Row item={item} /> // ${ignore}`,
                'export const one: number = "one"',
                `export const text = <p>Don't</p> // ${ignore}`,
                'export const two: number = "two"',
                "/* why this one is wrong,",
                ` * ${ignore} */`,
                'export const three: number = "three"',
                ""
              ],
              "\n"
            )
          )
          const compiled = yield* repo.run(repo.join(here, "node_modules/.bin/tsrs"), ["-p", "tsconfig.json"], {
            cwd: repo.join(repo.root, "scratchpad")
          })
          // The comments the compiler does not honour, each over a wrong line: a line of a doc comment that starts
          // with the name and is not its last, and the whole file's switch in a block comment. The compiler reports
          // both lines, so nothing is hidden, and the scan leaves the file alone.
          yield* repo.write(
            repo.join(shelf, "Loud.ts"),
            A.join(
              [
                `/* ${noCheck} */`,
                "/**",
                ` * ${ignore} is what this wrapper replaces.`,
                " */",
                'export const four: number = "four"',
                "/*",
                ` * ${ignore}`,
                " * and more */",
                'export const five: number = "five"',
                ""
              ],
              "\n"
            )
          )
          const loud = yield* repo.run(repo.join(here, "node_modules/.bin/tsrs"), ["-p", "tsconfig.json"], {
            cwd: repo.join(repo.root, "scratchpad")
          })
          // The list is asked for as `scratch:check` asks: `bun run types --listFilesOnly` in the scratchpad.
          const types = Effect.succeed({ code: 0, output: "" })
          const errors = (found: Effect.Success<ReturnType<typeof scratchCheck>>) =>
            A.map(
              A.filter(printed(render(ScratchFinding.scratchSentence)(found)), (line) => /^err: {3}/.test(line)),
              (line) => Str.replace(/: (turns|names) .*$/, ": $1")(line)
            )
          const whole = yield* scratchCheck(types, bunFiles)
          // With a syntax error the compiler ends in failure and still prints its list: the scan goes on, and the
          // error is the type-check's to report.
          yield* repo.write(repo.join(shelf, "Broken.ts"), "export const broken = {\n")
          const broken = yield* scratchCheck(types, bunFiles)
          return {
            compiled: { code: compiled.code, said: `${compiled.stdout}${compiled.stderr}` },
            loud: A.flatMap(Str.split("\n")(`${loud.stdout}${loud.stderr}`), (line) =>
              A.fromNullishOr(/Loud\.ts\(\d+/.exec(line)?.[0])
            ),
            whole: errors(whole),
            broken: errors(broken)
          }
        })
      )
      const refused = [
        "err:   scratchpad/experiments/shelf/.lib/Imported.ts:1: turns",
        "err:   scratchpad/experiments/shelf/Hidden.tsx:3: names",
        "err:   scratchpad/experiments/shelf/Hidden.tsx:5: names",
        "err:   scratchpad/experiments/shelf/Hidden.tsx:8: names",
        "err:   scratchpad/experiments/shelf/linked/Linked.ts:1: names"
      ]
      expect(result).toEqual({
        compiled: { code: 0, said: "" },
        loud: ["Loud.ts(5", "Loud.ts(9"],
        whole: refused,
        broken: refused
      })
    }),
    slowLimits.testTimeout
  )
})

describe("the scratchpad's templates", () => {
  it.effect(
    proverInstalled
      ? "a probe, a service, a screen, a Verify model and a served model pass their tests and the type-checker as `scratch new` writes them"
      : "a probe, a service and a screen pass their tests and the type-checker as `scratch new` writes them (the Verify and served templates are not run: @alchemy.run/domain is not installed at the root)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          const scratch = yield* aScratchpad()
          yield* Effect.forEach(
            templates,
            (template) =>
              scratchNew({
                name:
                  template === "probe"
                    ? "z"
                    : template === "service"
                      ? "formatter-at-maximum-experiment-length12"
                      : `try-${template}`,
                template,
                question: ""
              }),
            { concurrency: 1, discard: true }
          )
          const tests = yield* testsIn(scratch)
          const types = yield* repo.run(repo.join(here, "node_modules/.bin/tsrs"), ["-p", "tsconfig.json"], {
            cwd: scratch
          })
          const format = yield* repo.run(repo.join(here, "node_modules/.bin/oxfmt"), [
            "--check",
            "scratchpad/experiments"
          ])
          const lint = yield* repo.run(repo.join(here, "node_modules/.bin/oxlint"), [
            "--quiet",
            "-c",
            "scratchpad/.oxlintrc.json",
            "scratchpad/experiments"
          ])
          return { tests, types, format, lint }
        })
      )
      const { code, report } = result.tests
      expect({
        code,
        success: report.success,
        // One entry for each test file: the report's "suites" count each `describe` too.
        files: `${A.filter(report.testResults, (file) => file.status === "passed").length} of ${report.testResults.length}`,
        tests: `${report.numPassedTests} of ${report.numTotalTests}`,
        failed: A.flatMap(report.testResults, (file) =>
          file.status === "passed" ? [] : [`${file.name}: ${file.message}`]
        )
      }).toEqual({
        code: 0,
        success: true,
        files: proverInstalled ? "5 of 5" : "3 of 3",
        tests: proverInstalled ? "10 of 10" : "4 of 4",
        failed: []
      })
      expect(result.format.code, `${result.format.stdout}${result.format.stderr}`).toBe(0)
      expect(result.lint.code, `${result.lint.stdout}${result.lint.stderr}`).toBe(0)
      expect({ code: result.types.code, said: `${result.types.stdout}${result.types.stderr}` }).toEqual({
        code: 0,
        said: ""
      })
    }),
    slowLimits.testTimeout
  )

  // `Verify.aggregate` passes a rule that is only checked, so a test that asked only for its report would go on
  // passing. Here the shelf's lower bound moves from its invariant into `TheCountRisesByOne`: every sequence the
  // search runs still keeps the rule, and the prover, which starts from any state the invariants allow (a count of
  // -1), no longer proves it. The template's own test has to fail, on that rule, by its name.
  it.effect.skipIf(!proverInstalled)(
    "the Verify template's test fails on a rule that every sequence keeps and the prover no longer proves, and names it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          const scratch = yield* aScratchpad()
          yield* scratchNew({ name: "weakened", template: "verify", question: "" })
          const file = repo.join(scratch, "experiments/weakened/Weakened.aggregate.ts")
          const text = yield* repo.text(file)
          const invariant =
            "NeverMoreThanTheLimit: (state) => Num.between(state.counted, { minimum: 0, maximum: LIMIT })"
          const transition = "TheCountRisesByOne: ({ before, after }) => after.counted === before.counted + 1"
          yield* repo.write(
            file,
            Str.replace(
              transition,
              `${transition} && after.counted > 0`
            )(Str.replace(invariant, "NeverMoreThanTheLimit: (state) => state.counted <= LIMIT")(text))
          )
          const tests = yield* testsIn(scratch)
          return { found: [Str.includes(invariant)(text), Str.includes(transition)(text)], tests }
        })
      )
      const { code, report } = result.tests
      const cases = A.flatMap(report.testResults, (file) => file.assertionResults)
      expect(result.found).toEqual([true, true])
      expect({
        code,
        success: report.success,
        cases: A.map(cases, (test) => `${test.status}: ${test.title}`)
      }).toEqual({
        code: 1,
        success: false,
        cases: [
          "passed: three are counted, and the fourth is refused",
          "failed: every rule of the shelf is proved, for every state and every input",
          "passed: the model through its Api: every rule holds, and every command can be taken"
        ]
      })
      // The failure says it in Verify's own words: the rule stands under "Checked", with why it is not proved.
      expect(
        A.join(
          A.flatMap(cases, (test) => A.filter(test.failureMessages, P.isNotNull)),
          "\n"
        )
      ).toContain(
        "Checked: in every sequence of up to 3 commands on a new instance\n  ✓ TheCountRisesByOne\n      not proved:"
      )
    }),
    slowLimits.testTimeout
  )
})
