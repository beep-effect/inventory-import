/**
 * The identity law's refusal and repair modes in temporary repositories.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { identityLaw } from "../src/commands/Laws/Identity.check.ts"
import { inTree, json, onMain } from "./support/tree.ts"

const manifest = json({ name: "@t/sample" })
const root = 'import * as Identity from "@beep/identity-next/Identity"\nexport const $I = Identity.make("@t/sample")'
const head = [
  'import * as S from "effect/Schema"',
  'import * as Middleware from "effect/rpc/RpcMiddleware"',
  'import { $I } from "./internal/identity.ts"'
]
const cases = [
  { rule: "R1", code: "const alias = $I", sentence: "the composer is used as $I.id" },
  {
    rule: "R2",
    code: 'class Word extends S.Class<Word>($I.id(name))({}, { description: "word" }) {}',
    sentence: "a name is a string literal in its place"
  },
  {
    rule: "R3",
    code: 'class Word extends S.Class<Word>($I.id("Other"))({}, { description: "word" }) {}',
    sentence: 'the name "Other" is not the name of what it names, Word'
  },
  {
    rule: "R4",
    code: 'const first = () => {class Word extends S.Class<Word>($I.id("Word"))({}, { description: "word" }) {}}\nconst second = () => {class Word extends S.Class<Word>($I.id("Word"))({}, { description: "word" }) {}}',
    sentence: 'the name "Word" is given already'
  },
  { rule: "R5", code: "export const Word = S.String", sentence: "schema-export Word is not named" },
  {
    rule: "R6",
    code: 'class Word extends S.Class<Word>($I.id("Word"))({}) {}',
    sentence: "class Word has no description"
  },
  {
    rule: "R7",
    code: 'export const Word = S.String.pipe($I.annotate("Word", {description:"word"}), S.check(S.isMinLength(1)))',
    sentence: "check after the composer's annotation drops the identifier"
  },
  {
    rule: "R8",
    code: 'class Gate extends Middleware.Service<Other>()($I.id("Gate")) {}',
    sentence: "a middleware Service takes its own class as its first type argument"
  }
]

const check = { write: false, tests: false, census: false }

describe("identity", () => {
  for (const probe of cases)
    it.effect(
      probe.rule,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const lines = yield* inTree(
          {
            "packages/sample/package.json": manifest,
            "packages/sample/src/internal/identity.ts": root,
            "packages/sample/src/Word.ts": A.join([...head, probe.code], "\n")
          },
          onMain().pipe(Effect.andThen(identityLaw(check)))
        )
        expect(A.map(lines, (line) => line.text)).toContainEqual(
          expect.stringContaining(probe.rule + " " + probe.sentence)
        )
      })
    )

  it.effect(
    "counts an unswept workspace and its nested CLI without checking or fixing either",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* inTree(
        {
          "apps/sample/package.json": manifest,
          "apps/sample/src/Word.ts": 'import * as S from "effect/Schema"\nexport const Word = S.String',
          "apps/sample/cli/src/Gate.ts":
            'import * as Context from "effect/Context"\nclass Gate extends Context.Service<Gate, {}>()("Gate") {}',
          "apps/sample/test/Fixture.ts": 'import * as S from "effect/Schema"\nexport const Fixture = S.String'
        },
        onMain().pipe(
          Effect.andThen(
            Effect.all([identityLaw({ ...check, census: true }), identityLaw({ ...check, write: true })], {
              concurrency: 1
            })
          )
        )
      )
      expect(A.map(result[0], (line) => line.text)).toContain("apps/sample\t1\t1\t0\t0\t1")
      expect(A.map(result[1], (line) => line.text)).toEqual(["identity:check  0 covered packages, 0 files changed"])
    })
  )
})

describe("writing identities", () => {
  it.effect(
    "formats changed source, leaves tests for test mode, and changes nothing on a second run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* inTree(
        {
          "package.json": json({ name: "root", workspaces: ["packages/*"], scripts: { format: "oxfmt" } }),
          "packages/sample/package.json": manifest,
          "packages/sample/src/internal/identity.ts": root,
          "packages/sample/src/Clock.ts":
            'import * as Context from "effect/Context"\nclass Clock extends Context.Service<Clock,{}>()("Clock") {}',
          "packages/sample/test/Row.ts":
            'import { $SampleId } from "../src/internal/identity.ts"\nconst $I = $SampleId.create("Row")\nexport const code = $I.make("Row")\n'
        },
        Effect.gen(function* () {
          yield* onMain()
          const repo = yield* Repo
          const write = { ...check, write: true }
          const summary = yield* identityLaw(write)
          const unchanged = yield* identityLaw(write)
          const testPath = repo.join(repo.root, "packages/sample/test/Row.ts")
          const before = yield* repo.text(testPath)
          const testSummary = yield* identityLaw({ ...write, tests: true })
          const after = yield* repo.text(testPath)
          const again = yield* identityLaw({ ...write, tests: true })
          return { summary, unchanged, before, testSummary, after, again }
        })
      )
      expect(A.map(result.summary, (line) => line.text)).toEqual([
        "identity:check  1 covered packages, 1 files changed"
      ])
      expect(A.map(result.unchanged, (line) => line.text)).toEqual([
        "identity:check  1 covered packages, 0 files changed"
      ])
      expect(result.before).toContain('$I.make("Row")')
      expect(A.map(result.testSummary, (line) => line.text)).toEqual([
        "identity:check  1 covered packages, 1 files changed"
      ])
      expect(result.after).toContain('$I.id("Row")')
      expect(A.map(result.again, (line) => line.text)).toEqual(["identity:check  1 covered packages, 0 files changed"])
    })
  )
})
