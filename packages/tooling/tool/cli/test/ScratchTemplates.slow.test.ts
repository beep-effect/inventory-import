// Every template runs as written: `scratch new` makes an experiment from each, and then the real test runner and
// the real type-checker, with the Effect diagnostics, pass over all of them. Slow, because it starts both.
//
// The experiments are made in a temporary repository, not in this one's scratchpad: its scratchpad is built from the
// configuration the CLI keeps (ScratchFiles.data.ts), so nothing of this repository's scratchpad is read, and its
// `node_modules` is a link to this repository's root install, so `effect` and every workspace package resolve as they
// do for a real experiment.
//
// What the test runner found is read from its JSON report, never from what it prints: its summary line is coloured
// on CI (`CI` is set there) and not in a terminal, and a test that read it passed here and failed on GitHub.
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import { scratchpadFiles } from "../src/commands/Scratch/ScratchFiles.data.ts"
import {
  bunFiles,
  ignore,
  noCheck,
  scratchCheck,
  scratchNew,
  scratchSentence
} from "../src/commands/Scratch/Scratch.rules.ts"
import { diagnosticDirective } from "../src/commands/Scratch/ScratchTemplates.data.ts"
import { render } from "../src/Report.schema.ts"
import { Repo } from "../src/Repo.service.ts"
import { slowLimits } from "../../../../../vitest.shared.ts"
import { inTree, printed } from "./support/tree.ts"

/** The parts of vitest's JSON report the test reads. */
const Report = S.Struct({
  success: S.Boolean,
  numTotalTests: S.Int,
  numPassedTests: S.Int,
  testResults: S.Array(S.Struct({ name: S.String, status: S.String, message: S.String }))
})

const here = new URL("../../../../../", import.meta.url).pathname
// The Verify template needs the prover, which is installed at the root only once a package asks for it. Until then
// this test says plainly that it did not run it, and the template is checked by hand.
// Resolved as an import is: the resolver answers where it is, or refuses when nothing is installed.
const proverInstalled = Result.isSuccess(Result.try(() => import.meta.resolve("@alchemy.run/domain/package.json")))
const templates = proverInstalled
  ? (["probe", "service", "screen", "verify"] as const)
  : (["probe", "service", "screen"] as const)

const copied = ["tsconfig.base.json"]

describe("what scratch:check reads", () => {
  it.effect(
    "a file the compiler reaches by an import or through a linked folder is read, in any folder; one it never loads is not",
    () =>
      Effect.gen(function* () {
        const result = yield* inTree(
          {},
          Effect.gen(function* () {
            const repo = yield* Repo
            yield* Effect.forEach(
              copied,
              Effect.fnUntraced(function* (file) {
                const text = yield* repo.text(repo.join(here, file))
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
                A.filter(printed(render(scratchSentence)(found)), (line) => /^err: {3}/.test(line)),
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
      ? "a probe, a service, a screen and a Verify model pass their tests and the type-checker as `scratch new` writes them"
      : "a probe, a service and a screen pass their tests and the type-checker as `scratch new` writes them (the Verify template is not run: @alchemy.run/domain is not installed at the root)",
    () =>
      Effect.gen(function* () {
        const result = yield* inTree(
          {},
          Effect.gen(function* () {
            const repo = yield* Repo
            yield* Effect.forEach(
              copied,
              Effect.fnUntraced(function* (file) {
                const text = yield* repo.text(repo.join(here, file))
                yield* repo.write(repo.join(repo.root, file), text)
              }),
              { concurrency: 1, discard: true }
            )
            // The scratchpad, as the CLI keeps it: its package.json and its three configuration files.
            yield* Effect.forEach(
              scratchpadFiles,
              (file) => repo.write(repo.join(repo.root, "scratchpad", file.name), file.text),
              { concurrency: 1, discard: true }
            )
            yield* repo.run("ln", ["-s", repo.join(here, "node_modules"), repo.join(repo.root, "node_modules")])
            yield* Effect.forEach(
              templates,
              (template) => scratchNew({ name: `try-${template}`, template, question: "" }),
              { concurrency: 1, discard: true }
            )
            const scratch = repo.join(repo.root, "scratchpad")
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
            const tests = { code: ran.code, report }
            const types = yield* repo.run(repo.join(here, "node_modules/.bin/tsrs"), ["-p", "tsconfig.json"], {
              cwd: scratch
            })
            return { tests, types }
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
          files: proverInstalled ? "4 of 4" : "3 of 3",
          tests: proverInstalled ? "6 of 6" : "4 of 4",
          failed: []
        })
        expect({ code: result.types.code, said: `${result.types.stdout}${result.types.stderr}` }).toEqual({
          code: 0,
          said: ""
        })
      }),
    slowLimits.testTimeout
  )
})
