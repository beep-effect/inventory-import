/**
 * The identity law's refusal and repair modes in temporary repositories.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { identityLaw } from "../src/commands/Laws/Identity.check.ts"
import { inTree, json, onMain } from "./support/tree.ts"

const manifest = json({ name: "@t/sample" })
const root = 'import * as Identity from "@beep/identity/Identity"\nexport const $I = Identity.make("@t/sample")'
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
    "rejects a raw persisted key through the normal workspace check",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* inTree(
        {
          "packages/sample/package.json": manifest,
          "packages/sample/src/internal/identity.ts": root,
          "packages/sample/src/Actor.ts": A.join(
            [
              ...head,
              'import * as Domain from "@alchemy.run/domain"',
              'class Actor extends Domain.RequestContext<Actor>()("@t/sample/User/Actor", S.String) {}'
            ],
            "\n"
          )
        },
        onMain().pipe(Effect.andThen(identityLaw(check)))
      )
      expect(A.map(lines, (line) => line.text)).toContainEqual(expect.stringContaining("Actor.ts:5 R5"))
    })
  )

  it.effect(
    "checks and counts source in a workspace and its nested CLI without a composer",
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
      const text = A.map(result[1], (line) => line.text)
      expect(text).toContainEqual(expect.stringContaining("apps/sample declares what takes a name"))
      expect(text).toContainEqual(expect.stringContaining("apps/sample/src/Word.ts:2 R5"))
      expect(text).toContainEqual(expect.stringContaining("apps/sample/cli/src/Gate.ts:2 R5"))
      expect(text).not.toContainEqual(expect.stringContaining("apps/sample/test/Fixture.ts"))
      expect(text).toContain("identity:check  0 files changed")
    })
  )
})

it.effect(
  "recognizes the identifier generated by the maker and checks declarations in its workspace",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
    const generated = "const apply = (self: S.Top, name: string) => self.annotate({ identifier: id(name) })"
    const schema = 'import * as S from "effect/Schema"'
    const lines = yield* inTree(
      {
        "packages/identity/package.json": json({
          name: "@beep/identity",
          exports: { "./Identity": "./src/Identity.ts" }
        }),
        "packages/identity/src/Identity.ts": A.join(
          [
            schema,
            generated,
            'const other = S.String.annotate({ identifier: "Other" })',
            "export const Word = S.String"
          ],
          "\n"
        ),
        "packages/sample/package.json": manifest,
        "packages/sample/src/Other.ts": A.join([schema, generated], "\n")
      },
      onMain().pipe(Effect.andThen(identityLaw(check)))
    )
    const text = A.map(lines, (line) => line.text)
    expect(text).not.toContainEqual(expect.stringContaining("identity/src/Identity.ts:2 R5"))
    expect(text).toContainEqual(expect.stringContaining("identity/src/Identity.ts:3 R5 a hand-written identifier"))
    expect(text).toContainEqual(
      expect.stringContaining("identity/src/Identity.ts:4 R5 schema-export Word is not named")
    )
    expect(text).toContainEqual(expect.stringContaining("sample/src/Other.ts:2 R5 a hand-written identifier"))
  })
)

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
            'import * as Context from "effect/Context"\nclass Clock extends Context.Service<Clock,{}>()("@t/sample/Clock") {}',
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
      expect(A.map(result.summary, (line) => line.text)).toEqual(["identity:check  1 files changed"])
      expect(A.map(result.unchanged, (line) => line.text)).toEqual(["identity:check  0 files changed"])
      expect(result.before).toContain('$I.make("Row")')
      expect(A.map(result.testSummary, (line) => line.text)).toEqual(["identity:check  1 files changed"])
      expect(result.after).toContain('$I.id("Row")')
      expect(A.map(result.again, (line) => line.text)).toEqual(["identity:check  0 files changed"])
    })
  )
})

it.effect(
  "both write modes report remaining source findings and respect package roots",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
    const state = 'import * as S from "effect/Schema"\nexport const State=S.String.annotate({description:"state"})'
    const test =
      'import { $SampleId } from "../src/internal/identity.ts"\nconst $I=$SampleId.create("Test")\nexport const code=$I.make("Row")'
    yield* inTree(
      {
        "package.json": json({ name: "root", workspaces: ["packages/*"], scripts: { format: "oxfmt" } }),
        "packages/sample/package.json": manifest,
        "packages/sample/src/internal/identity.ts": root,
        "packages/sample/src/A.ts": state,
        "packages/sample/src/B.ts": state,
        "packages/sample/src/C.ts":
          Str.replace("State", "Clock")(state) + '\nexport const Fresh=S.Number.annotate({description:"fresh"})',
        "packages/sample/src/D.ts": A.join(
          [...head, 'export const Clock=S.String.pipe($I.annotate("Clock",{description:"clock"}))'],
          "\n"
        ),
        "packages/sample/docs/src/Guide.ts": state,
        "packages/sample/src/test/Nested.ts": test
      },
      onMain().pipe(
        Effect.andThen(
          Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
            const repo = yield* Repo
            const written = yield* identityLaw({ ...check, write: true })
            const tests = yield* identityLaw({ ...check, write: true, tests: true })
            const guide = yield* repo.text(repo.join(repo.root, "packages/sample/docs/src/Guide.ts"))
            expect(guide).toBe(state)
            const nested = yield* repo.text(repo.join(repo.root, "packages/sample/src/test/Nested.ts"))
            expect(nested).toBe(test)
            for (const file of ["A", "B"]) {
              const unchanged = yield* repo.text(repo.join(repo.root, `packages/sample/src/${file}.ts`))
              expect(unchanged).toBe(state)
              expect(written).toContainEqual(
                expect.objectContaining({ text: expect.stringMatching(new RegExp(file + "\\.ts:.*R4.*State")) })
              )
            }
            const mixed = yield* repo.text(repo.join(repo.root, "packages/sample/src/C.ts"))
            expect(mixed).toContain('$I.annotate("Fresh"')
            expect(mixed).not.toContain('$I.annotate("Clock"')
            expect(written).toContainEqual(
              expect.objectContaining({ text: expect.stringMatching(/C\.ts:.*R4.*Clock.*D\.ts/) })
            )
            expect(tests).toContainEqual(expect.objectContaining({ text: expect.stringMatching(/B\.ts:.*R5/) }))
          })
        )
      )
    )
  })
)

it.effect(
  "counts an old composer call while preserving the request context key",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
    const lines = yield* inTree(
      {
        "packages/sample/package.json": manifest,
        "packages/sample/src/internal/identity.ts": root,
        "packages/sample/src/A.ts": A.join(
          [
            ...head,
            'import * as D from "@alchemy.run/domain"',
            'export const ShelfCode=S.String.pipe($I.annoteSchema("ShelfCode",{description:"A shelf code"}))',
            'class Gate extends D.RequestContext<Gate>()("@t/sample/A/Gate",S.String) {}',
            'const record={description:"event"}',
            'class E extends D.Event("E",{},record) {}',
            "export const bag={...{Word:S.String}}"
          ],
          "\n"
        )
      },
      onMain().pipe(Effect.andThen(identityLaw({ ...check, census: true })))
    )
    expect(A.map(lines, (line) => line.text)).toContain("packages/sample\t1\t1\t1\t1\t0")
  })
)

it.effect(
  "reports misplaced makers and checks declarations even without a valid composer file",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
    const schema = 'import * as S from "effect/Schema"\nexport const Word=S.String'
    const lines = yield* inTree(
      {
        "packages/foundation/modeling/identity/package.json": json({
          name: "@beep/identity",
          exports: { "./Identity": "./src/Identity.ts" }
        }),
        "packages/sample/package.json": json({
          name: "@t/sample",
          imports: { "#maker": "@beep/identity/Identity" }
        }),
        "packages/sample/src/Other.ts":
          'import * as I from "#maker"\nconst {make: build}=I\nexport const x=build("@t/sample")',
        "packages/sample/src/Another.ts":
          'import * as I from "../../foundation/modeling/identity/src/Identity.ts"\nconst build=I.make\nexport const x=build("@t/sample")',
        "packages/sample/src/Word.ts": schema,
        "packages/bound/package.json": json({ name: "@t/bound" }),
        "packages/bound/src/internal/identity.ts":
          'import * as I from "@beep/identity/Identity"\nconst build=I.make\nexport const $I=build("@t/bound")',
        "packages/bound/src/Word.ts": schema
      },
      onMain().pipe(Effect.andThen(identityLaw(check)))
    )
    const text = A.map(lines, (line) => line.text)
    expect(text).toContainEqual(expect.stringMatching(/sample\/src\/Other.ts:\d+ R1/))
    expect(text).toContainEqual(expect.stringMatching(/sample\/src\/Another.ts:\d+ R1/))
    expect(text).toContainEqual(expect.stringMatching(/bound\/src\/internal\/identity.ts:\d+ R1/))
    expect(text).toContainEqual(expect.stringMatching(/bound\/src\/Word.ts:\d+ R5/))
    expect(text).toContainEqual(expect.stringMatching(/sample\/src\/Word.ts:\d+ R5/))
    expect(text).toContain("identity:check  0 files changed")
  })
)
