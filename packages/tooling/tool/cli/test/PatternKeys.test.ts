/**
 * The pattern-keys law: a UI package's export key is the registry's pattern key of a kind its layer opens, a named
 * exception, a key into the kit's vendored folders, or an exact key its ledger lists, which only goes; the pilot's
 * `.tsx` key passes, and packages that are no UI package are not read.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { patternKeys, patternKeysLedger, PatternKeysFinding } from "../src/commands/Laws/PatternKeys.check.ts"
import {
  KeyReading,
  PatternReading,
  exactAdvice,
  keyLine,
  readKey,
  readPatternKey
} from "../src/commands/Laws/internal/patternKeysCode.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

const root = json({ name: "root", workspaces: ["packages/*", "packages/*/*", "packages/*/*/*", "apps/*"] })

/** A package.json as a person writes it, one key a line, so the law's line numbers are the file's. */
const manifest = (fields: Record<string, unknown>): string =>
  `${S.encodeUnknownResult(S.fromJsonString(S.Unknown, { space: 2 }))(fields).pipe(Result.getOrThrow)}\n`

const web = "packages/shop/web"
const webManifest = `${web}/package.json`
const webLedger = `${web}/${patternKeysLedger}`
const kit = "packages/foundation/ui-system/ui"

/** A slice's web package exporting `exports`. */
const webPackage = (exports: Record<string, unknown>): Tree => ({
  [webManifest]: manifest({
    name: "@x/shop-web",
    beep: { family: "context", context: "shop", layer: "web" },
    exports: { "./package.json": "./package.json", ...exports }
  })
})

/** The law, in a repository whose main holds what `inTree` wrote, then `after` on the branch. */
const inRepository = Effect.fn("inRepository")(function* (
  after: Tree = {}
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  yield* onMain()
  yield* Effect.forEach(R.toEntries(after), ([file, text]) => repo.write(repo.join(repo.root, file), text), {
    concurrency: 1,
    discard: true
  })
  const found = yield* patternKeys()
  return printed(render(PatternKeysFinding.patternKeysSentence)(found))
})

const run = Effect.gen(function* () {
  const found = yield* patternKeys()
  return printed(render(PatternKeysFinding.patternKeysSentence)(found))
})

const clean = ({ listed, packages }: { readonly packages: number; readonly listed: number }) =>
  `out: pattern-keys:check OK  every export key of the ${packages} UI packages is a pattern key of a kind its layer opens or a named exception, but the files the ${listed} lines of ${patternKeysLedger} list`

const broken =
  "err: pattern-keys:check FAIL  a UI package exports a key that is not the pattern key of a kind its layer opens. Write what each line says:"
const ledgerOnly = `err: pattern-keys:check FAIL  its ledger (${patternKeysLedger} in each package) does not hold:`

const oneFile = ({
  advice,
  key,
  place,
  target
}: {
  readonly place: string
  readonly key: string
  readonly target: string
  readonly advice: string
}) =>
  `err: ${place}  "${key}": "${target}" names one file: a UI package exports one pattern key for each kind it opens. Instead, ${advice}`

const webOpens = "value, state, rules, screen, atoms, runtime, data, component, browser"

describe("laws pattern-keys", () => {
  it.effect(
    "passes the pilot's .tsx key, and reads no package that is not UI nor the app",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        {
          "package.json": root,
          ...webPackage({ "./*.component": "./src/*.component.tsx", "./*.screen": "./src/*.screen.tsx" }),
          // A host, a driver, a foundation package that is no ui-system one and a domain keep their own keys.
          "packages/shop/host/package.json": manifest({
            name: "@x/shop-host",
            beep: { family: "context", context: "shop", layer: "host" },
            exports: { "./Shop": "./src/Shop.host.ts" }
          }),
          "packages/drivers/d1/package.json": manifest({
            name: "@x/d1",
            beep: { family: "drivers" },
            exports: { "./D1": "./src/D1.service.ts" }
          }),
          "packages/foundation/modeling/utils/package.json": manifest({
            name: "@x/utils",
            beep: { family: "foundation", layer: "library" },
            exports: { "./Strings": "./src/Strings.ts" }
          }),
          "packages/shop/domain/package.json": manifest({
            name: "@x/shop-domain",
            beep: { family: "context", context: "shop", layer: "domain" },
            exports: { "./*.port": "./src/*.port.ts" }
          }),
          // The app exports nothing, and is not read even when it has a key.
          "apps/till/package.json": manifest({ name: "@x/till", exports: { "./Main": "./src/web/Main.screen.tsx" } }),
          "apps/till/src/web/Main.screen.tsx": "export const Main = () => null\n"
        },
        inRepository()
      )
      expect(said).toEqual([clean({ packages: 1, listed: 0 })])
    })
  )

  it.effect(
    "refuses a new exact key at its line, with what to write instead",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        {
          "package.json": root,
          ...webPackage({ "./*.component": "./src/*.component.tsx", "./Foo": "./src/Foo.atoms.ts" })
        },
        inRepository()
      )
      expect(said).toEqual([
        broken,
        oneFile({
          place: `${webManifest}:11`,
          key: "./Foo",
          target: "./src/Foo.atoms.ts",
          advice: `write the kind's one key, "./*.atoms": "./src/*.atoms.ts", and import the file by its path under src`
        })
      ])
    })
  )

  it.effect(
    "refuses a pattern of a kind the layer does not open, an opened kind's key with another target, and a target that is not one path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        {
          "package.json": root,
          ...webPackage({
            // A hook stays closed in a slice's web package (2026-11-30; value and browser opened at step 11).
            "./*.hook": "./src/*.hook.ts",
            // The pilot's key with the maker's old `.ts` target.
            "./*.component": "./src/*.component.ts",
            "./*.atoms": { import: "./src/*.atoms.ts" }
          }),
          // The client opens the five kinds other packages read of it (step 9), and no other.
          "packages/client/package.json": manifest({
            name: "@x/client",
            beep: { family: "web-kit" },
            exports: { "./*.atoms": "./src/*.atoms.ts", "./*.value": "./src/*.value.ts" }
          })
        },
        inRepository()
      )
      expect(said).toEqual([
        broken,
        `err: packages/client/package.json:8  "./*.value" is not the pattern key of a kind a client package opens (schema, rules, atoms, runtime, browser; Kinds.schema.ts, exportedBy): write "./*.<kind>" for one of them, or take the key out`,
        `err: ${webManifest}:10  "./*.hook" is not the pattern key of a kind a web package opens (${webOpens}; Kinds.schema.ts, exportedBy): write "./*.<kind>" for one of them, or take the key out`,
        `err: ${webManifest}:11  "./*.component": "./src/*.component.ts" is not the target the registry writes for that kind: write "./*.component": "./src/*.component.tsx" (patternKey, Kinds.schema.ts)`,
        `err: ${webManifest}:12  "./*.atoms" has a target that is not one path (a conditional export): a UI package's key names its kind's files, as "./*.component": "./src/*.component.tsx"`
      ])
    })
  )

  it.effect(
    "keeps the named exceptions and the kit's vendored keys, and refuses an exception re-pointed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const tree: Tree = {
        "package.json": root,
        [`${kit}/package.json`]: manifest({
          name: "@x/ui",
          beep: { family: "ui-system", layer: "library" },
          exports: {
            "./package.json": "./package.json",
            "./components/button": "./src/components/button.tsx",
            "./hooks/use-mobile": "./src/hooks/use-mobile.ts",
            // A wildcard into the vendored folders is `laws exports`' to refuse, not this law's.
            "./components/*": "./src/components/*.tsx",
            "./theme.css": "./src/theme.css",
            "./utilities.css": "./src/utilities.css",
            "./StorageTwin": "./test/support/Storage.twin.ts"
          }
        }),
        "packages/catalog/web/package.json": manifest({
          name: "@x/catalog-web",
          beep: { family: "context", context: "catalog", layer: "web" },
          exports: {
            "./CsvCorpus": "./test/csvCorpus.ts",
            "./XlsxParityCases": "./test/xlsxParityCases.ts",
            "./*.component": "./src/*.component.tsx"
          }
        }),
        "packages/review/package.json": manifest({
          name: "@x/review",
          beep: { family: "ui-system", layer: "review" },
          exports: { "./fixtures/*": "./test/fixtures/*.ts" }
        })
      }
      const kept = yield* inTree(tree, inRepository())
      expect(kept).toEqual([clean({ packages: 3, listed: 0 })])
      const repointed = yield* inTree(
        {
          ...tree,
          "packages/review/package.json": manifest({
            name: "@x/review",
            beep: { family: "ui-system", layer: "review" },
            exports: { "./fixtures/*": "./test/fixtures/*.tsx" }
          })
        },
        inRepository()
      )
      expect(repointed).toEqual([
        broken,
        `err: packages/review/package.json:8  "./fixtures/*" is not the pattern key of a kind a review package opens (value, rules, atoms, data, component, hook, browser; Kinds.schema.ts, exportedBy): write "./*.<kind>" for one of them, or take the key out`
      ])
    })
  )

  // goals/ui-grammar, step 8: each of the kit and the form package opens the kinds others read of it, its own row.
  it.effect(
    "passes the kit's and the form package's pattern keys, and refuses a kind the package's own row does not open",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const kitKeys = {
        "./package.json": "./package.json",
        "./*.component": "./src/*.component.tsx",
        "./*.atoms": "./src/*.atoms.ts",
        "./*.rules": "./src/*.rules.ts",
        "./*.browser": "./src/*.browser.ts",
        "./*.data": "./src/*.data.ts",
        "./*.hook": "./src/*.hook.ts"
      }
      const formKeys = {
        "./package.json": "./package.json",
        "./*.rules": "./src/*.rules.ts",
        "./*.value": "./src/*.value.ts",
        "./*.runtime": "./src/*.runtime.ts",
        "./*.atoms": "./src/*.atoms.ts",
        "./*.browser": "./src/*.browser.ts"
      }
      const tree = (exports: {
        readonly kit: Readonly<Record<string, string>>
        readonly form: Readonly<Record<string, string>>
      }): Tree => ({
        "package.json": root,
        [`${kit}/package.json`]: manifest({
          name: "@x/ui",
          beep: { family: "ui-system", layer: "library" },
          exports: exports.kit
        }),
        "packages/foundation/ui-system/form/package.json": manifest({
          name: "@x/form",
          beep: { family: "ui-system", layer: "library" },
          exports: exports.form
        })
      })
      const kept = yield* inTree(tree({ kit: kitKeys, form: formKeys }), inRepository())
      expect(kept).toEqual([clean({ packages: 2, listed: 0 })])
      const screen = yield* inTree(
        tree({ kit: { ...kitKeys, "./*.screen": "./src/*.screen.tsx" }, form: formKeys }),
        inRepository()
      )
      expect(screen).toEqual([
        broken,
        `err: ${kit}/package.json:15  "./*.screen" is not the pattern key of a kind this package opens (rules, atoms, data, component, hook, browser; its row of libraryOpens, uiPackages.ts): write "./*.<kind>" for one of them, or take the key out`
      ])
      // A kind the layer opens for the other library is still refused: each package opens its own row.
      const form = "packages/foundation/ui-system/form"
      const component = yield* inTree(
        tree({ kit: kitKeys, form: { ...formKeys, "./*.component": "./src/*.component.tsx" } }),
        inRepository()
      )
      expect(component).toEqual([
        broken,
        `err: ${form}/package.json:14  "./*.component" is not the pattern key of a kind this package opens (value, rules, atoms, runtime, browser; its row of libraryOpens, uiPackages.ts): write "./*.<kind>" for one of them, or take the key out`
      ])
      const value = yield* inTree(
        tree({ kit: { ...kitKeys, "./*.value": "./src/*.value.ts" }, form: formKeys }),
        inRepository()
      )
      expect(value).toEqual([
        broken,
        `err: ${kit}/package.json:15  "./*.value" is not the pattern key of a kind this package opens (rules, atoms, data, component, hook, browser; its row of libraryOpens, uiPackages.ts): write "./*.<kind>" for one of them, or take the key out`
      ])
    })
  )

  describe("its ledger", () => {
    const listed = `${web}/src/Upload.state.ts`
    const held: Tree = {
      "package.json": root,
      ...webPackage({ "./UploadMachine": "./src/Upload.state.ts" }),
      [listed]: "export const State = 1\n",
      [webLedger]: json({ [listed]: 1 })
    }

    it.effect(
      "holds a listed key, and refuses a second key for its file and an unlisted one",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const holds = yield* inTree(held, inRepository())
        expect(holds).toEqual([clean({ packages: 1, listed: 1 })])
        const second = yield* inTree(
          held,
          inRepository(
            webPackage({
              "./UploadMachine": "./src/Upload.state.ts",
              "./Machine": "./src/Upload.state.ts",
              "./Other": "./src/Other.state.ts"
            })
          )
        )
        expect(second).toEqual([
          broken,
          `err: ${listed}  breaks the rule in 2 places, more than the 1 ${webLedger} holds it to: a listed file may only lose places. Fix the new ones`,
          // Each key that names the grown file, at its package.json line, so the new one is found among them.
          oneFile({
            place: `${webManifest}:10`,
            key: "./UploadMachine",
            target: "./src/Upload.state.ts",
            advice: `write the kind's one key, "./*.state": "./src/*.state.ts", and import the file by its path under src`
          }),
          oneFile({
            place: `${webManifest}:11`,
            key: "./Machine",
            target: "./src/Upload.state.ts",
            advice: `write the kind's one key, "./*.state": "./src/*.state.ts", and import the file by its path under src`
          }),
          oneFile({
            place: `${webManifest}:12`,
            key: "./Other",
            target: "./src/Other.state.ts",
            advice: `write the kind's one key, "./*.state": "./src/*.state.ts", and import the file by its path under src`
          })
        ])
      })
    )

    it.effect(
      "asks for a line off when its key goes, and refuses a line added or raised against main",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const gone = yield* inTree(held, inRepository(webPackage({ "./*.state": "./src/*.state.ts" })))
        expect(gone).toEqual([
          ledgerOnly,
          `err: ${listed}  is listed in ${webLedger} but breaks the rule no more: take its line off`
        ])
        const added = `${web}/src/Other.state.ts`
        const grown = yield* inTree(
          held,
          inRepository({
            ...webPackage({
              "./UploadMachine": "./src/Upload.state.ts",
              "./Machine": "./src/Upload.state.ts",
              "./Other": "./src/Other.state.ts"
            }),
            [added]: "export const State = 2\n",
            [webLedger]: json({ [listed]: 2, [added]: 1 })
          })
        )
        expect(grown).toEqual([
          ledgerOnly,
          `err: ${added}  is in ${webLedger} but not on main: a ledger only loses files. Fix the file instead, or, if its places came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }`,
          `err: ${listed}  is held at 2 in ${webLedger}, above the 1 main holds it to: a number only falls`
        ])
      })
    )

    it.effect(
      "carries a line with its file through git mv",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const moved = `${web}/src/Uploads.state.ts`
        const after = webPackage({ "./UploadMachine": "./src/Uploads.state.ts" })
        const write = Effect.fn("write")(function* (tree: Tree): Effect.fn.Return<void, RepoError, Repo> {
          const repo = yield* Repo
          yield* Effect.forEach(R.toEntries(tree), ([file, text]) => repo.write(repo.join(repo.root, file), text), {
            concurrency: 1,
            discard: true
          })
        })
        const lineLeft = yield* inTree(
          held,
          Effect.gen(function* () {
            const repo = yield* Repo
            yield* onMain()
            yield* repo.run("git", ["mv", listed, moved])
            yield* write(after)
            return yield* run
          })
        )
        expect(lineLeft).toContain(
          `err: ${listed}  is in ${webLedger} but was moved to ${moved}: move its line to ${moved}, or take it off if ${moved} breaks the rule no more`
        )
        const carried = yield* inTree(
          held,
          Effect.gen(function* () {
            const repo = yield* Repo
            yield* onMain()
            yield* repo.run("git", ["mv", listed, moved])
            yield* write({ ...after, [webLedger]: json({ [moved]: 1 }) })
            return yield* run
          })
        )
        expect(carried).toEqual([clean({ packages: 1, listed: 1 })])
      })
    )
  })

  describe("its pure reading", () => {
    it("reads a key by the registry, the maker's .tsx target included", () => {
      expect(readPatternKey({ key: "./*.component", target: "./src/*.component.tsx", layer: "web" })).toEqual(
        PatternReading.cases.Opened.make({ kind: "component" })
      )
      expect(readPatternKey({ key: "./*.screen", target: "./src/*.screen.ts", layer: "web" })).toEqual(
        PatternReading.cases.WrongTarget.make({ kind: "screen", wanted: "./src/*.screen.tsx" })
      )
      expect(readPatternKey({ key: "./*.hook", target: "./src/*.hook.ts", layer: "web" })).toEqual(
        PatternReading.cases.NotOpened.make({})
      )
      expect(readPatternKey({ key: "./Items/*", target: "./src/Items/*.ts", layer: "web" })).toEqual(
        PatternReading.cases.NotOpened.make({})
      )
      expect(readKey({ dir: web, layer: "web", key: "./Keys", target: "./src/Catalog.data.ts" })).toEqual(
        KeyReading.cases.Exact.make({ target: "./src/Catalog.data.ts", file: `${web}/src/Catalog.data.ts` })
      )
      expect(
        readKey({ dir: `${kit}/`, layer: "library", key: "./components/x", target: "./src/components/x.tsx" })
      ).toEqual(KeyReading.cases.Kept.make({ as: "Vendored" }))
      // A null that closes an internal/ folder, at any depth, is kept (Benjamin, 2026-12-03, A1); any other null is not.
      expect(
        readKey({ dir: "packages/foundation/ui-system/form", layer: "library", key: "./internal/*", target: null })
      ).toEqual(KeyReading.cases.Kept.make({ as: "Denied" }))
      expect(readKey({ dir: web, layer: "web", key: "./Review/internal/*", target: null })).toEqual(
        KeyReading.cases.Kept.make({ as: "Denied" })
      )
      expect(readKey({ dir: web, layer: "web", key: "./internal/*", target: "./src/internal/*.ts" })).toEqual(
        KeyReading.cases.NotOpened.make({})
      )
      expect(readKey({ dir: web, layer: "web", key: "./Items/*", target: null })).toEqual(
        KeyReading.cases.NotAPath.make({})
      )
      expect(readKey({ dir: web, layer: "web", key: "./../internal/*", target: null })).toEqual(
        KeyReading.cases.NotAPath.make({})
      )
      // A path through a vendored folder back out to a house file is an exact key, not a vendored one.
      expect(
        readKey({ dir: `${kit}/`, layer: "library", key: "./Sneak", target: "./src/components/../Theme.tsx" })
      ).toEqual(
        KeyReading.cases.Exact.make({
          target: "./src/components/../Theme.tsx",
          file: `${kit}/src/components/../Theme.tsx`
        })
      )
      // The client's test fixture is a named exception (Benjamin, 2026-11-30), by its key and its target.
      expect(
        readKey({ dir: "packages/client", layer: "client", key: "./TestWorld", target: "./test/TestWorld.fixture.ts" })
      ).toEqual(
        readKey({ dir: "packages/catalog/web", layer: "web", key: "./CsvCorpus", target: "./test/csvCorpus.ts" })
      )
      // A named exception holds in its own package only: catalog-web's fixture key copied elsewhere is an exact key.
      expect(
        readKey({ dir: "packages/access/web", layer: "web", key: "./CsvCorpus", target: "./test/csvCorpus.ts" })
      ).toEqual(
        KeyReading.cases.Exact.make({ target: "./test/csvCorpus.ts", file: "packages/access/web/test/csvCorpus.ts" })
      )
    })

    it("says what to write for an exact key by its target's kind", () => {
      expect(exactAdvice({ target: "./src/Session.atoms.ts", dir: web, layer: "web" })).toBe(
        `write the kind's one key, "./*.atoms": "./src/*.atoms.ts", and import the file by its path under src`
      )
      expect(exactAdvice({ target: "./src/SignIn.form.ts", dir: web, layer: "web" })).toBe(
        `a web package does not open a .form file (Kinds.schema.ts, exportedBy): move what other packages read into a kind it opens (${webOpens}), or keep it inside the package`
      )
      expect(exactAdvice({ target: "./src/internal/route.ts", dir: web, layer: "web" })).toBe(
        `the file has no kind's ending: give it the ending of a kind a web package opens (${webOpens}), and that kind's pattern key reaches it`
      )
      expect(exactAdvice({ target: "./src/Api.atoms.ts", dir: "packages/client", layer: "client" })).toBe(
        `write the kind's one key, "./*.atoms": "./src/*.atoms.ts", and import the file by its path under src`
      )
      // The review region opens the seven kinds others read of it (step 10), but not its runtime files.
      expect(exactAdvice({ target: "./src/Rows.rules.ts", dir: "packages/review", layer: "review" })).toBe(
        `write the kind's one key, "./*.rules": "./src/*.rules.ts", and import the file by its path under src`
      )
      expect(exactAdvice({ target: "./src/Region/Region.runtime.ts", dir: "packages/review", layer: "review" })).toBe(
        "a review package does not open a .runtime file (Kinds.schema.ts, exportedBy): move what other packages read into a kind it opens (value, rules, atoms, data, component, hook, browser), or keep it inside the package"
      )
      // The app opens no kind, and never will: it is told so, with no step to wait for.
      expect(exactAdvice({ target: "./src/Main.rules.ts", dir: "apps/inventory", layer: "app" })).toBe(
        "the app layer opens no kind (Kinds.schema.ts, exportedBy): add no key, and import the file inside the package"
      )
    })

    it("finds the line a key is written on", () => {
      expect(keyLine('{\n  "exports": {\n    "./A": "./src/A.ts"\n  }\n}', "./A")).toBe(3)
      expect(keyLine("{}", "./A")).toBe(0)
    })
  })
})
