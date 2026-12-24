import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import { ThrowFinding, throwStatements } from "../src/commands/Laws/Throw.check.ts"
import { inTree, json, printed } from "./support/tree.ts"

// git answers "every file git would commit", so the folder is made a repository first.
const inRepository = Effect.gen(function* () {
  const repo = yield* Repo
  yield* repo.run("git", ["init", "-q"])
  const found = yield* throwStatements()
  return render(ThrowFinding.throwSentence)(found)
})

const notRead =
  ".agents/, packages/foundation/ui-system/ui/src/components/, packages/foundation/ui-system/ui/src/hooks/, packages/foundation/modeling/utils/src/Defect.ts and packages/foundation/testing/test-throw/src/throwInTest.ts are not read"
const clean = `out: throw:check OK  no throw statement is written (${notRead})`
const refused = `err: throw:check FAIL  a throw statement is written. Write what each line says instead (${notRead}):`
const instead =
  "Effect.fail or Effect.die with a tagged error inside an Effect, a Result or an Option outside one; a test double that must fail as the platform does calls throwInTest from @beep/test-throw"
const thrown = `a throw statement: write ${instead}`
const inExample = `a throw statement in a doc comment's example: show ${instead}`
const helperOutside = "@beep/test-throw is named outside a test: only a test double may throw, and only through it"

type OffOptions = { readonly rules?: string }

/** A comment that turns rules off, put together here so this file holds none itself: the laws read it too. */
const off: {
  (
    scope: "" | "-next-line" | "-line",
    options: OffOptions
  ): (
    tool: "oxlint" | "eslint"
  ) =>
    | `oxlint-disable ${string}`
    | `oxlint-disable-next-line ${string}`
    | `oxlint-disable-line ${string}`
    | `eslint-disable ${string}`
    | `eslint-disable-next-line ${string}`
    | `eslint-disable-line ${string}`
  (
    tool: "oxlint" | "eslint",
    scope: "" | "-next-line" | "-line",
    options: OffOptions
  ):
    | `oxlint-disable ${string}`
    | `oxlint-disable-next-line ${string}`
    | `oxlint-disable-line ${string}`
    | `eslint-disable ${string}`
    | `eslint-disable-next-line ${string}`
    | `eslint-disable-line ${string}`
} = dual(
  3,
  (
    tool: "oxlint" | "eslint",
    scope: "" | "-next-line" | "-line",
    { rules = "" }: OffOptions
  ):
    | `oxlint-disable ${string}`
    | `oxlint-disable-next-line ${string}`
    | `oxlint-disable-line ${string}`
    | `eslint-disable ${string}`
    | `eslint-disable-next-line ${string}`
    | `eslint-disable-line ${string}` => Str.trim(`${tool}-disable${scope} ${rules}`)
)

// What replaces a throw statement, and the word where it is no statement: an Error built and not thrown, a
// generator's `.throw`, a key, a string, a comment, a name, and `Effect.die` in a doc comment's example.
const given = `import * as Effect from "effect/Effect"

/**
 * Ends the program.
 *
 * @example
 * const ended = Effect.die(new Error("boom"))
 *
 * @throws nothing: a doc tag is no statement
 */
export const ended = Effect.die(new Error("boom"))
export const cause = { cause: new TypeError("Failed to fetch") }
export const stop = (gen: Generator<number>) => gen.throw(new Error("stop"))
export const options = { throw: 1, words: "throw new Error('no')" }
// throw new Error("a comment")
export const throwLater = () => \`throw \${options.throw}\`
`

// Every place a throw statement stands, each at its line: a function, an arrow, a method, a callback, the top of a
// module, and a tagged error thrown, which hides the failure as well as a global Error does.
const forms = `export function root() {
  throw new Error("no root")
}
export const arrow = (): never => {
  throw new TypeError("no")
}
export class Store {
  read(): number {
    throw Unreadable.make({})
  }
}
export const later = (p: Promise<Response>) =>
  p.then((response) => {
    if (!response.ok) throw new Error(String(response.status))
    return response
  })
throw new Error("at the top")
`

const examples = `/**
 * Reads the root.
 *
 * @example
 * if (root === null) throw new Error("no root")
 */
export const a = 1

/**
 * In a fence:
 *
 * \`\`\`ts
 * const read = () => {
 *   throw new Error("unreadable")
 * }
 * \`\`\`
 */
export const b = 2

/**
 * @example
 * const c = () => { ...; throw new Error("fragment") }
 */
export const c = 3
`

const script = `export const go = () => {
  throw new Error("no")
}
`

const commonScript = `module.exports = () => {
  throw new Error("no")
}
`

const usesHelper = `import { throwInTest } from "@beep/test-throw"
export const refused = (): never => throwInTest(new DOMException("The operation is insecure.", "SecurityError"))
`

describe("laws throw", () => {
  it.effect(
    "passes an Error built and not thrown, a generator's throw and the word where it is no statement",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree({ "packages/catalog/web/src/Ended.ts": given }, inRepository)
      expect(printed(report)).toEqual([clean])
      expect(report.failed).toBe(false)
    })
  )

  it.effect(
    "refuses every throw statement, a tagged error's too, in every place it can stand, each at its line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/catalog/model/src/Forms.ts"
      const report = yield* inTree(R.singleton(file, forms), inRepository)
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        refused,
        ...A.map([2, 5, 9, 14, 17], (line) => `err: ${file}:${line}  ${thrown}`)
      ])
    })
  )

  it.effect(
    "refuses a throw statement in a doc comment's example: under a tag, fenced, and in one that is no module",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/kernel/src/Root.ts"
      const report = yield* inTree(R.singleton(file, examples), inRepository)
      expect(printed(report)).toEqual([
        refused,
        `err: ${file}:5  ${inExample}`,
        `err: ${file}:14  ${inExample}`,
        `err: ${file}:22  ${inExample}`
      ])
    })
  )

  it.effect(
    "reads every code file: tests, a script, a .mjs, a .cjs, a .jsx and a configuration file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "apps/inventory/scripts/start.mjs": script,
          "apps/inventory/scripts/old.cjs": commonScript,
          "apps/inventory/vite.config.ts": script,
          "packages/client/test/Tab.test.ts": script,
          "packages/foundation/ui-system/ui/src/View.jsx": script,
          "tools/notes.md": script
        },
        inRepository
      )
      expect(printed(report)).toEqual([
        refused,
        `err: apps/inventory/scripts/old.cjs:2  ${thrown}`,
        `err: apps/inventory/scripts/start.mjs:2  ${thrown}`,
        `err: apps/inventory/vite.config.ts:2  ${thrown}`,
        `err: packages/client/test/Tab.test.ts:2  ${thrown}`,
        `err: packages/foundation/ui-system/ui/src/View.jsx:2  ${thrown}`
      ])
    })
  )

  it.effect(
    "lets a test call the helper, and refuses the helper named by a file that is no test",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const reexport = `export { throwInTest } from "@beep/test-throw"\n`
      const dynamic = `export const later = () => import("@beep/test-throw")\n`
      const report = yield* inTree(
        {
          "packages/client/test/Storage.browser.test.ts": usesHelper,
          "packages/client/test/support/refusing.ts": usesHelper,
          "apps/inventory/src/web/Refused.test.ts": usesHelper,
          "packages/client/src/Storage.ts": usesHelper,
          "packages/client/src/Again.ts": reexport,
          "packages/client/src/Later.ts": dynamic
        },
        inRepository
      )
      expect(printed(report)).toEqual([
        refused,
        `err: packages/client/src/Again.ts:1  ${helperOutside}`,
        `err: packages/client/src/Later.ts:1  ${helperOutside}`,
        `err: packages/client/src/Storage.ts:1  ${helperOutside}`
      ])
    })
  )

  // Each file is on its own: none writes the word plainly, so nothing else in it has the file walked.
  it.effect(
    "refuses the helper's name written with an escape, or broken over two lines in code or an example, outside a test",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/client/src/Broken.ts": 'export * from "@beep/test-thr\\\now"\n',
          "packages/client/src/Example.ts":
            '/**\n * @example\n * export * from "@beep/test-thr\\\n * ow"\n */\nexport const a = 1\n',
          "packages/client/src/Hex.ts": 'export * from "@beep/test-\\x74hrow"\n',
          "packages/client/src/Plain.ts": 'export * from "@beep/test-t\\hrow"\n',
          "packages/client/src/Unicode.ts": 'export const later = () => import("@beep/test-thro\\u0077")\n',
          "packages/client/src/Windows.ts": 'export * from "@beep/test-thr\\\r\now"\r\n'
        },
        inRepository
      )
      expect(printed(report)).toEqual([
        refused,
        `err: packages/client/src/Broken.ts:1  ${helperOutside}`,
        `err: packages/client/src/Example.ts:3  ${helperOutside}`,
        `err: packages/client/src/Hex.ts:1  ${helperOutside}`,
        `err: packages/client/src/Plain.ts:1  ${helperOutside}`,
        `err: packages/client/src/Unicode.ts:1  ${helperOutside}`,
        `err: packages/client/src/Windows.ts:1  ${helperOutside}`
      ])
    })
  )

  it.effect(
    "refuses a throw with no blank around it, in the code and in an example that is no module",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/a/src/Code.ts": 'export const a = (b: boolean) => {if(b)throw"no"}\n',
          "packages/a/src/Example.ts": '/**\n * @example\n *{ ...;throw"no" }\n */\nexport const a = 1\n'
        },
        inRepository
      )
      expect(printed(report)).toEqual([
        refused,
        `err: packages/a/src/Code.ts:1  ${thrown}`,
        `err: packages/a/src/Example.ts:3  ${inExample}`
      ])
    })
  )

  it.effect(
    "does not read what Benjamin left out, and says so; a file beside them is read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ".agents/skills/probe/scripts/probe.mjs": script,
          "packages/foundation/ui-system/ui/src/components/tour.tsx": script,
          "packages/foundation/ui-system/ui/src/hooks/use-store.ts": script,
          "packages/foundation/modeling/utils/src/Defect.ts": script,
          "packages/foundation/testing/test-throw/src/throwInTest.ts": script
        },
        inRepository
      )
      expect(printed(report)).toEqual([clean])
      // Each is named from the root, and the helper's and the kit's folders only by their one file each.
      const beside = yield* inTree(
        {
          "packages/foundation/modeling/identity/src/Id.ts": script,
          "packages/foundation/primitive/types/src/TString.types.ts": script,
          "packages/foundation/ui-system/ui/src/Theme.ts": script,
          "packages/foundation/testing/test-throw/src/other.ts": script,
          "scratchpad/src/idea.ts": script,
          "packages/notes/scratchpad/Idea.ts": script
        },
        inRepository
      )
      expect(printed(beside)).toEqual([
        refused,
        `err: packages/foundation/modeling/identity/src/Id.ts:2  ${thrown}`,
        `err: packages/foundation/primitive/types/src/TString.types.ts:2  ${thrown}`,
        `err: packages/foundation/testing/test-throw/src/other.ts:2  ${thrown}`,
        `err: packages/foundation/ui-system/ui/src/Theme.ts:2  ${thrown}`,
        `err: packages/notes/scratchpad/Idea.ts:2  ${thrown}`,
        `err: scratchpad/src/idea.ts:2  ${thrown}`
      ])
    })
  )

  it.effect(
    "refuses a comment that turns a rule against throw off, and is not turned off by it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/client/src/Tab.ts"
      const silenced = `// ${off("eslint", "-next-line", { rules: "no-throw-literal" })}
throw "no"
/* ${off("oxlint", "", {})} */
// ${off("oxlint", "-line", { rules: "typescript/only-throw-error -- legacy" })}
// ${off("eslint", "-next-line", { rules: "no-console" })}
throw new Error("no")
`
      const report = yield* inTree(R.singleton(file, silenced), inRepository)
      expect(printed(report)).toEqual([
        refused,
        `err: ${file}:1  a comment that turns a rule against throw off (eslint-disable-next-line): no comment does. Remove it`,
        `err: ${file}:3  a comment that turns a rule against throw off (oxlint-disable): no comment does. Remove it`,
        `err: ${file}:4  a comment that turns a rule against throw off (oxlint-disable-line): no comment does. Remove it`,
        `err: ${file}:2  ${thrown}`,
        `err: ${file}:6  ${thrown}`
      ])
    })
  )

  it.effect(
    "excepts no file: a ledger, a linter's ignore list or a setting at the root changes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/review/src/internal/keptStore.ts"
      const report = yield* inTree(
        {
          [file]: script,
          "throw-ledger.json": json({ files: R.singleton(file, 1) }),
          ".oxlintrc.json": json({ ignorePatterns: [file] }),
          "beep.json": json({ laws: { throw: false } })
        },
        inRepository
      )
      expect(printed(report)).toEqual([refused, `err: ${file}:2  ${thrown}`])
    })
  )

  it.effect(
    "refuses a file it cannot parse, in words",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree({ "packages/a/src/Broken.ts": "export const x = {\n  throw {\n" }, inRepository)
      const lines = printed(report)
      expect(report.failed).toBe(true)
      expect(lines[0]).toBe(refused)
      expect(A.length(lines)).toBe(2)
      expect(lines[1]).toMatch(/^err: packages\/a\/src\/Broken\.ts:\d+ {2}the file could not be parsed \(/)
    })
  )

  it.effect(
    "fails when git cannot list the files: nothing checked is not nothing found",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<Report, RepoError, Repo> {
        const found = yield* throwStatements()
        return render(ThrowFinding.throwSentence)(found)
      },
      (rule) => inTree({ "packages/catalog/web/src/Step.ts": script }, rule),
      Effect.map((report) => {
        expect(report.failed).toBe(true)
        expect(printed(report)[0]).toBe(refused)
        expect(printed(report)[1]).toContain("git could not list the files")
      })
    )
  )
})
