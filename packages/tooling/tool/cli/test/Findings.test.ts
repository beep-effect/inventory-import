import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

/**
 * One test per member of every rule's finding union: the member, made with its own constructor, is a value of its schema
 * and prints its sentence.
 * Each table is keyed by the union's own tags, so a new member without a row here does not compile.
 *
 * @packageDocumentation
 */
import { expectTypeOf } from "vitest"

import type { Line } from "../src/Report.schema.ts"
import { TypeFinding, TypeHeld } from "../src/commands/Docs/DocumentTypes.check.ts"
import { FolderCount, OkfFinding } from "../src/commands/Docs/Okf.check.ts"
import { RetypeFinding } from "../src/commands/Docs/Retype.task.ts"
import { AtomBuildsFinding } from "../src/commands/Laws/AtomBuilds.check.ts"
import { AtomNamesFinding } from "../src/commands/Laws/AtomNames.check.ts"
import { BlockFilesFinding } from "../src/commands/Laws/BlockFiles.check.ts"
import { BoundariesFinding } from "../src/commands/Laws/Boundaries.check.ts"
import { ComponentNamesFinding } from "../src/commands/Laws/ComponentNames.check.ts"
import { DeprecatedApisFinding } from "../src/commands/Laws/DeprecatedApis.check.ts"
import { EffectImportsFinding, ImportFault, RepairLeft } from "../src/commands/Laws/EffectImports.schema.ts"
import { EventPropsFinding } from "../src/commands/Laws/EventProps.check.ts"
import { ExportsFinding } from "../src/commands/Laws/Exports.check.ts"
import { KeysFinding } from "../src/commands/Laws/Keys.check.ts"
import { MisusedSpreadFinding } from "../src/commands/Laws/MisusedSpread.check.ts"
import { ModuleFoldersFinding } from "../src/commands/Laws/ModuleFolders.check.ts"
import { PatternKeysFinding } from "../src/commands/Laws/PatternKeys.check.ts"
import type { PromiseFinding } from "../src/commands/Laws/Promises.check.ts"
import { PropsTypesFinding } from "../src/commands/Laws/PropsTypes.check.ts"
import { ScreensFinding } from "../src/commands/Laws/Screens.check.ts"
import type { TryFinding } from "../src/commands/Laws/Try.check.ts"
import { TypedLintFinding } from "../src/commands/Laws/TypedLint.check.ts"
import { WordsFinding } from "../src/commands/Laws/Words.check.ts"
import { Standing } from "../src/commands/Laws/internal/ledger.ts"
import type { PromiseUse } from "../src/commands/Laws/internal/promiseCode.ts"
import type { TryForm } from "../src/commands/Laws/internal/tryCode.ts"
import { CeilingsFinding } from "../src/commands/Quality/Ceilings.check.ts"
import { StrictFinding } from "../src/commands/Quality/Strict.check.ts"
import { VendorCheckFinding } from "../src/commands/Vendor/VendorCheck.check.ts"
import { VendorSyncFinding } from "../src/commands/Vendor/VendorSync.task.ts"
import { streamWord } from "./support/tree.ts"

type Tagged = { readonly _tag: string }
type FindingCodec<F> = S.Codec<F, unknown> & { readonly guards: R.ReadonlyRecord<string, (input: unknown) => boolean> }

type Rows<F extends Tagged> = {
  readonly [K in F["_tag"]]: readonly [finding: Extract<F, { readonly _tag: K }>, printed: string]
}

const members: {
  <F extends Tagged>(
    schema: FindingCodec<F>,
    sentence: (finding: F) => Line | string,
    rows: Rows<F>
  ): (name: string) => ReturnType<typeof describe>
  <F extends Tagged>(
    name: string,
    schema: FindingCodec<F>,
    sentence: (finding: F) => Line | string,
    rows: Rows<F>
  ): ReturnType<typeof describe>
} = dual(
  4,
  <F extends Tagged>(
    name: string,
    schema: FindingCodec<F>,
    sentence: (finding: F) => Line | string,
    rows: Rows<F>
  ): ReturnType<typeof describe> =>
    describe(name, () => {
      for (const [tag, row] of R.toEntries<string, readonly [F, string]>(rows)) {
        it(tag, () => {
          const [finding, printed] = row
          // The row's key is the member's own case, told by the union's guard for it.
          expect(O.exists(R.get(schema.guards, tag), (is) => is(finding))).toBe(true)
          assertTrue(S.is(schema)(finding))
          const said = sentence(finding)
          expect(P.isString(said) ? said : `${streamWord(said.to)}: ${said.text}`).toBe(printed)
        })
      }
    })
)

/** The atom-builds law's words: where an atom may be built, where Atom.family may be called, and what it cannot see. */
const atomBuildsRead =
  "UI package source (a package's src/, an app's src/web/) and scratchpad experiment source are read, with tests and the kit's vendored folders left out; a builder reached through another file (a re-export, a helper such as perKey, a kit's query or write, a runtime known only by its type) is not seen; the files in ledgers/atom-builds.json are listed"

members<AtomBuildsFinding>("laws atom-builds", AtomBuildsFinding, AtomBuildsFinding.atomBuildsSentence, {
  Clean: [
    AtomBuildsFinding.cases.Clean.make({ listed: 2, home: "packages/client/" }),
    `out: atom-builds:check OK  no new atom built outside a .atoms.ts or a .runtime.ts, nor Atom.family outside packages/client/, which declares perKey: ledgers/atom-builds.json still lists 2 files that hold one, each at its number (${atomBuildsRead})`
  ],
  Broken: [
    AtomBuildsFinding.cases.Broken.make({}),
    `err: atom-builds:check FAIL  an atom is built outside a .atoms.ts or a .runtime.ts, or keyed with Atom.family. Do what each line says (${atomBuildsRead}):`
  ],
  Unheld: [
    AtomBuildsFinding.cases.Unheld.make({}),
    `err: atom-builds:check FAIL  its ledger, or what it reads, does not hold (${atomBuildsRead}):`
  ],
  Unlisted: [
    AtomBuildsFinding.cases.Unlisted.make({ why: "not a git repository" }),
    "err: git could not list the files, so none was checked: not a git repository"
  ],
  Ledger: [
    AtomBuildsFinding.cases.Ledger.make({ said: "a.screen.tsx  is in ledgers/atom-builds.json but not on main" }),
    "err: a.screen.tsx  is in ledgers/atom-builds.json but not on main"
  ],
  At: [
    AtomBuildsFinding.cases.At.make({
      place: "packages/catalog/web/src/Rows.screen.tsx:12",
      built: "Atom.make",
      fault: "Outside",
      home: "packages/client/"
    }),
    "err: packages/catalog/web/src/Rows.screen.tsx:12  `Atom.make` builds an atom in a file that is not a .atoms.ts or a .runtime.ts, and a screen, a component or a hook reads atoms and builds none: move it to the module's .atoms.ts and import it here (a factory that makes a kit of atoms goes to the module's .runtime.ts); see docs/ui.md, \"State is atoms\""
  ],
  Standing: [
    AtomBuildsFinding.cases.Standing.make({
      file: "a.screen.tsx",
      standing: Standing.cases.Fell.make({ now: 1, held: 2 }),
      words: "lower its number to 1"
    }),
    "err: a.screen.tsx  lower its number to 1"
  ],
  Unread: [
    AtomBuildsFinding.cases.Unread.make({ place: "a.screen.tsx:1", why: "the file could not be parsed" }),
    "err: a.screen.tsx:1  the file could not be parsed"
  ],
  Home: [
    AtomBuildsFinding.cases.Home.make({ said: "no package's source exports perKey" }),
    "err: no package's source exports perKey"
  ]
})

describe("laws atom-builds, each fault in words", () => {
  it("says to key an atom with perKey, and to move it as well when it sits outside an atoms file", () => {
    const said = (fault: "Family" | "FamilyOutside") =>
      AtomBuildsFinding.atomBuildsSentence(
        AtomBuildsFinding.cases.At.make({ place: "a.ts:3", built: "Atom.family", fault, home: "packages/client/" })
      ).text
    expect(said("Family")).toBe(
      'a.ts:3  `Atom.family` keys an atom outside packages/client/, the package that declares perKey: key it with perKey, which keeps every entry while the page is open; see docs/ui.md, "State is atoms"'
    )
    expect(said("FamilyOutside")).toBe(
      'a.ts:3  `Atom.family` keys an atom outside packages/client/, the package that declares perKey, in a file that is not a .atoms.ts or a .runtime.ts: key it with perKey in the module\'s .atoms.ts and import it here; see docs/ui.md, "State is atoms"'
    )
  })
})

/** The atom-names law's words: every name of a misnamed export, the name to write, and what the law does not read. */
const atomNamesRead =
  "the exported names of .atoms.ts files in UI packages and scratchpad experiment source are read, not their tests or the kit's vendored folders, and not noun against verb nor a name ending in Of or Scope made otherwise, which review holds; the files in ledgers/atom-names.json are listed"

members<AtomNamesFinding>("laws atom-names", AtomNamesFinding, AtomNamesFinding.atomNamesSentence, {
  Clean: [
    AtomNamesFinding.cases.Clean.make({ listed: 7 }),
    `out: atom-names:check OK  no new misnamed export in an atoms file: ledgers/atom-names.json still lists 7 files that hold one, each at its number (${atomNamesRead})`
  ],
  Broken: [
    AtomNamesFinding.cases.Broken.make({}),
    `err: atom-names:check FAIL  an atoms file exports a misnamed atom. Name each as its line says (${atomNamesRead}):`
  ],
  Unheld: [
    AtomNamesFinding.cases.Unheld.make({}),
    `err: atom-names:check FAIL  its ledger, or what it reads, does not hold (${atomNamesRead}):`
  ],
  Unlisted: [
    AtomNamesFinding.cases.Unlisted.make({ why: "not a git repository" }),
    "err: git could not list the files, so none was checked: not a git repository"
  ],
  Ledger: [
    AtomNamesFinding.cases.Ledger.make({ said: "a.atoms.ts  is in ledgers/atom-names.json but not on main" }),
    "err: a.atoms.ts  is in ledgers/atom-names.json but not on main"
  ],
  At: [
    AtomNamesFinding.cases.At.make({
      place: "packages/review/src/ReviewRegion.atoms.ts:637",
      name: "regionAtom",
      fault: "Suffix",
      instead: "region"
    }),
    'err: packages/review/src/ReviewRegion.atoms.ts:637  `regionAtom` ends in Atom, which the file\'s ending already says: name it `region`, a noun for what it reads or a verb for what it writes; see docs/ui.md, "State is atoms"'
  ],
  Standing: [
    AtomNamesFinding.cases.Standing.make({
      file: "a.atoms.ts",
      standing: Standing.cases.Fell.make({ now: 1, held: 2 }),
      words: "lower its number to 1"
    }),
    "err: a.atoms.ts  lower its number to 1"
  ],
  Unread: [
    AtomNamesFinding.cases.Unread.make({ place: "a.atoms.ts:1", why: "the file could not be parsed" }),
    "err: a.atoms.ts:1  the file could not be parsed"
  ]
})

describe("laws atom-names, each fault in words", () => {
  it("says what is wrong with a keyed and a scoped name, and the name to write", () => {
    const said = (at: { readonly fault: "Keyed" | "Scoped"; readonly name: string; readonly instead: string }) =>
      AtomNamesFinding.atomNamesSentence(AtomNamesFinding.cases.At.make({ place: "a.atoms.ts:3", ...at })).text
    expect(said({ fault: "Keyed", name: "importView", instead: "importViewOf" })).toBe(
      'a.atoms.ts:3  `importView` is a keyed atom (made by perKey or Atom.family) and does not end in Of: name it `importViewOf`, so a reader sees it takes a key; see docs/ui.md, "State is atoms"'
    )
    expect(said({ fault: "Scoped", name: "Region", instead: "RegionScope" })).toBe(
      'a.atoms.ts:3  `Region` is a scoped atom (made by ScopedAtom.make) and does not end in Scope: name it `RegionScope`; see docs/ui.md, "State is atoms"'
    )
  })
})

members<BlockFilesFinding>("laws block-files", BlockFilesFinding, BlockFilesFinding.blockFilesSentence, {
  Held: [
    BlockFilesFinding.cases.Held.make({ files: 1306, packages: 34, listed: 88 }),
    "out: block-files:check OK  1306 files in 34 packages, each ending a kind its layer holds and each block in the file its ending names, but the 88 files ledgers/block-files.json lists, each at its number"
  ],
  Refused: [
    BlockFilesFinding.cases.Refused.make({}),
    "err: block-files:check FAIL  a file's ending is not a kind its layer holds, a file of a UI package sits in internal/, a web state file is not one machine read whole, a UI file exports what its kind does not hold, a block of a model is not in the file its ending names, an ending is taken by something else, or the ledger does not hold. Write what each line says:"
  ],
  Misplaced: [
    BlockFilesFinding.cases.Misplaced.make({
      file: "packages/shop/domain/src/Shop.rules.ts",
      line: 2,
      name: "Shop",
      block: "Domain.Aggregate",
      write: "rename the file to Shop.aggregate.ts"
    }),
    "err:   packages/shop/domain/src/Shop.rules.ts:2 declares Shop with Domain.Aggregate: rename the file to Shop.aggregate.ts"
  ],
  Unfilled: [
    BlockFilesFinding.cases.Unfilled.make({
      file: "packages/shop/domain/src/Watch.policy.ts",
      ending: ".policy.ts",
      block: "Domain.Policy",
      write: "declare its Domain.Policy here, or give the file the ending of what it holds"
    }),
    "err:   packages/shop/domain/src/Watch.policy.ts ends .policy.ts, which is kept for Domain.Policy, and declares none: declare its Domain.Policy here, or give the file the ending of what it holds"
  ],
  Unread: [
    BlockFilesFinding.cases.Unread.make({ file: "packages/shop/domain/src/Odd.view.ts", why: "Unexpected token" }),
    "err:   packages/shop/domain/src/Odd.view.ts could not be read, so its blocks were not checked: Unexpected token"
  ],
  Unshaped: [
    BlockFilesFinding.cases.Unshaped.make({
      file: "packages/shop/web/src/Items.rules.ts",
      line: 1,
      says: "imports Event by name from ./Opened.event.ts",
      write: "import the file whole"
    }),
    "err:   packages/shop/web/src/Items.rules.ts:1 imports Event by name from ./Opened.event.ts: import the file whole"
  ],
  Unkind: [
    BlockFilesFinding.cases.Unkind.make({
      file: "packages/review/src/internal/parts.tsx",
      says: "sits in an internal/ folder, and in a UI package internal/ holds identity.ts and nothing else",
      write: "move it to the folder of its module and give it the ending of its kind"
    }),
    "err:   packages/review/src/internal/parts.tsx sits in an internal/ folder, and in a UI package internal/ holds identity.ts and nothing else: move it to the folder of its module and give it the ending of its kind"
  ],
  Unexported: [
    BlockFilesFinding.cases.Unexported.make({
      file: "packages/shop/web/src/Cart.state.ts",
      name: "update",
      write: "a web state file is one machine, read whole as CartState"
    }),
    "err:   packages/shop/web/src/Cart.state.ts exports no update: a web state file is one machine, read whole as CartState"
  ],
  Unheld: [
    BlockFilesFinding.cases.Unheld.make({
      file: "packages/shop/web/src/Cart.atoms.ts",
      line: 3,
      name: "taxRate",
      is: "a literal constant",
      holds: "atoms",
      write: "move it to Cart.data.ts, beside this file"
    }),
    "err:   packages/shop/web/src/Cart.atoms.ts:3 exports taxRate, a literal constant, which its kind's file does not hold (it holds atoms): move it to Cart.data.ts, beside this file"
  ],
  Standing: [
    BlockFilesFinding.cases.Standing.make({
      file: "packages/review/src/internal/parts.tsx",
      standing: Standing.cases.Fell.make({ now: 1, held: 2 }),
      words: "is listed in ledgers/block-files.json but breaks the rule no more: take its line off"
    }),
    "err:   packages/review/src/internal/parts.tsx  is listed in ledgers/block-files.json but breaks the rule no more: take its line off"
  ],
  Ledger: [
    BlockFilesFinding.cases.Ledger.make({
      said: "packages/review/src/internal/sizing.ts  is in packages/review/ledgers/block-files.json but not on main: a ledger only loses files. Fix the file instead"
    }),
    "err:   packages/review/src/internal/sizing.ts  is in packages/review/ledgers/block-files.json but not on main: a ledger only loses files. Fix the file instead"
  ]
})

const componentNamesRead =
  ".screen.tsx and .component.tsx files in UI package source and scratchpad experiment source are read but tests and the kit's vendored folders; the files in ledgers/component-names.json are listed"

members<ComponentNamesFinding>(
  "laws component-names",
  ComponentNamesFinding,
  ComponentNamesFinding.componentNamesSentence,
  {
    Clean: [
      ComponentNamesFinding.cases.Clean.make({ listed: 3 }),
      `out: component-names:check OK  no new component is named against its file: ledgers/component-names.json still lists 3 files that hold one, each at its number (${componentNamesRead})`
    ],
    Broken: [
      ComponentNamesFinding.cases.Broken.make({}),
      `err: component-names:check FAIL  a screen declares a second component or one not named for its file, or a component file exports a component that does not start with its stem. Write what each line says (${componentNamesRead}):`
    ],
    Unheld: [
      ComponentNamesFinding.cases.Unheld.make({}),
      `err: component-names:check FAIL  its ledger, or what it reads, does not hold (${componentNamesRead}):`
    ],
    Unlisted: [
      ComponentNamesFinding.cases.Unlisted.make({ why: "not a git repository" }),
      "err: git could not list the files, so none was checked: not a git repository"
    ],
    Ledger: [
      ComponentNamesFinding.cases.Ledger.make({ said: "ledgers/component-names.json is not a ledger" }),
      "err: ledgers/component-names.json is not a ledger"
    ],
    At: [
      ComponentNamesFinding.cases.At.make({
        place: "packages/catalog/web/src/ItemsPage.screen.tsx:86",
        stem: "ItemsPage",
        component: "TableMenus",
        fault: "Second"
      }),
      "err: packages/catalog/web/src/ItemsPage.screen.tsx:86  TableMenus is a second component in the screen: a .screen.tsx declares one component, ItemsPage, so move TableMenus to a .component.tsx of its module and name it for that file's stem (a helper that is no component is named in lower case); see docs/standards/building-screens.md"
    ],
    Standing: [
      ComponentNamesFinding.cases.Standing.make({
        file: "packages/catalog/web/src/ItemsPage.screen.tsx",
        standing: Standing.cases.Fell.make({ now: 1, held: 2 }),
        words: "breaks the rule no more: take its line off"
      }),
      "err: packages/catalog/web/src/ItemsPage.screen.tsx  breaks the rule no more: take its line off"
    ],
    Unread: [
      ComponentNamesFinding.cases.Unread.make({
        place: "packages/catalog/web/src/a.screen.tsx:3",
        why: "the file could not be parsed"
      }),
      "err: packages/catalog/web/src/a.screen.tsx:3  the file could not be parsed"
    ]
  }
)

describe("laws component-names, each fault in words", () => {
  it("says a component file's exported component that does not start with its stem, and what to write", () => {
    expect(
      ComponentNamesFinding.componentNamesSentence(
        ComponentNamesFinding.cases.At.make({
          place: "packages/foundation/ui-system/ui/src/ProposedValue.component.tsx:26",
          stem: "ProposedValue",
          component: "SourceMark",
          fault: "Prefix"
        })
      ).text
    ).toBe(
      "packages/foundation/ui-system/ui/src/ProposedValue.component.tsx:26  SourceMark is exported from ProposedValue.component.tsx, whose exported components are a compound spelled flat, each ProposedValue or starting with it: name it ProposedValue<Part>, or move it to a .component.tsx named for it; see docs/standards/building-screens.md"
    )
  })
})

members<DeprecatedApisFinding>(
  "laws deprecated-apis",
  DeprecatedApisFinding,
  DeprecatedApisFinding.deprecatedApisSentence,
  {
    Clean: [
      DeprecatedApisFinding.cases.Clean.make({}),
      "out: deprecated:check OK  no deprecated API is used (.agents/ is not read)"
    ],
    Refused: [
      DeprecatedApisFinding.cases.Refused.make({}),
      "err: deprecated:check FAIL  a deprecated API is used. Move to what its note names:"
    ],
    At: [
      DeprecatedApisFinding.cases.At.make({ place: "a.ts:1:2", note: "`old` is deprecated. use next" }),
      "err: a.ts:1:2  `old` is deprecated. use next"
    ],
    Unlisted: [
      DeprecatedApisFinding.cases.Unlisted.make({ why: "not a git repository" }),
      "err: deprecated:check FAIL  git could not list the files, so none was checked: not a git repository"
    ],
    Unread: [
      DeprecatedApisFinding.cases.Unread.make({ listed: 2, read: 1 }),
      "err: deprecated:check FAIL  oxlint read 1 of the 2 files it was handed: none may be passed over"
    ],
    Unowned: [
      DeprecatedApisFinding.cases.Unowned.make({ file: "packages/a/test/a.test.ts" }),
      "err: deprecated:check FAIL  packages/a/test/a.test.ts is in no tsconfig, so it is read without its package's types: include it in one the nearest tsconfig.json above it references, or the root's"
    ],
    Loosened: [
      DeprecatedApisFinding.cases.Loosened.make({ why: 'Unexpected key with value [] at ["overrides"]' }),
      'err: deprecated:check FAIL  .oxlintrc.deprecated-apis.jsonc must be the one rule as an error and nothing else (no overrides, ignorePatterns or extends), so nothing was checked: Unexpected key with value [] at ["overrides"]'
    ],
    Silenced: [
      DeprecatedApisFinding.cases.Silenced.make({ place: "a.ts:3", directive: "oxlint-disable-next-line" }),
      "err: deprecated:check FAIL  a.ts:3 turns the rule off (oxlint-disable-next-line): no comment does. Move to what the note names"
    ]
  }
)

members<MisusedSpreadFinding>("laws misused-spread", MisusedSpreadFinding, MisusedSpreadFinding.misusedSpreadSentence, {
  Clean: [
    MisusedSpreadFinding.cases.Clean.make({}),
    "out: misused-spread:check OK  no spread loses what it copies (.agents/ is not read)"
  ],
  Refused: [
    MisusedSpreadFinding.cases.Refused.make({}),
    "err: misused-spread:check FAIL  a spread loses what it copies. Copy a class instance with Struct.assign from effect/Struct, never a spread (docs/standards/misused-spread.md):"
  ],
  At: [
    MisusedSpreadFinding.cases.At.make({
      place: "a.ts:1:2",
      note: "Using the spread operator on class instances will lose their class prototype."
    }),
    "err: a.ts:1:2  Using the spread operator on class instances will lose their class prototype."
  ],
  Unlisted: [
    MisusedSpreadFinding.cases.Unlisted.make({ why: "not a git repository" }),
    "err: misused-spread:check FAIL  git could not list the files, so none was checked: not a git repository"
  ],
  Unread: [
    MisusedSpreadFinding.cases.Unread.make({ listed: 2, read: 1 }),
    "err: misused-spread:check FAIL  oxlint read 1 of the 2 files it was handed: none may be passed over"
  ],
  Loosened: [
    MisusedSpreadFinding.cases.Loosened.make({ why: 'Unexpected key with value [] at ["overrides"]' }),
    'err: misused-spread:check FAIL  .oxlintrc.misused-spread.jsonc must be the one rule as an error and nothing else (no allow list, overrides, ignorePatterns or extends), so nothing was checked: Unexpected key with value [] at ["overrides"]'
  ],
  Silenced: [
    MisusedSpreadFinding.cases.Silenced.make({ place: "a.ts:3", directive: "oxlint-disable-next-line" }),
    "err: misused-spread:check FAIL  a.ts:3 turns the rule off (oxlint-disable-next-line): no comment does. Copy with Struct.assign instead"
  ]
})

members<TypedLintFinding>("laws typed-lint", TypedLintFinding, TypedLintFinding.typedLintSentence, {
  Clean: [
    TypedLintFinding.cases.Clean.make({}),
    "out: typed-lint:check OK  typescript/no-base-to-string, typescript/no-useless-default-assignment, typescript/no-implied-eval found nothing (.agents/ is not read; packages/tooling/tool/app-map/test/Shapes.test.ts is not read for typescript/no-implied-eval)"
  ],
  Refused: [
    TypedLintFinding.cases.Refused.make({}),
    "err: typed-lint:check FAIL  a typed lint rule found a site. Fix the code, never turn the rule off: a value is written by its own text, a field of it or JSON.stringify, never as [object Object]; a default is given only where a value can be missing; no code is run from text:"
  ],
  At: [
    TypedLintFinding.cases.At.make({
      rule: "typescript/no-base-to-string",
      place: "a.ts:1:2",
      note: "'point' will use Object's default stringification format ('[object Object]') when stringified."
    }),
    "err: a.ts:1:2  typescript/no-base-to-string  'point' will use Object's default stringification format ('[object Object]') when stringified."
  ],
  Unlisted: [
    TypedLintFinding.cases.Unlisted.make({ why: "not a git repository" }),
    "err: typed-lint:check FAIL  git could not list the files, so none was checked: not a git repository"
  ],
  Unread: [
    TypedLintFinding.cases.Unread.make({ listed: 2, read: 1 }),
    "err: typed-lint:check FAIL  oxlint read 1 of the 2 files it was handed: none may be passed over"
  ],
  Loosened: [
    TypedLintFinding.cases.Loosened.make({ why: 'Unexpected key with value [] at ["overrides"]' }),
    'err: typed-lint:check FAIL  .oxlintrc.typed-lint.jsonc must be its rules as errors and nothing else (no allow list, overrides, ignorePatterns or extends), so nothing was checked: Unexpected key with value [] at ["overrides"]'
  ],
  Silenced: [
    TypedLintFinding.cases.Silenced.make({ place: "a.ts:3", directive: "oxlint-disable-next-line" }),
    "err: typed-lint:check FAIL  a.ts:3 turns a typed lint rule off (oxlint-disable-next-line): no comment does. Fix the code instead"
  ]
})

members<CeilingsFinding>("quality ceilings", CeilingsFinding, CeilingsFinding.ceilingsSentence, {
  Ceiling: [
    CeilingsFinding.cases.Ceiling.make({ where: "packages/foundation/ui-system/ui", ceiling: 52 }),
    "out:   packages/foundation/ui-system/ui: 52"
  ],
  Sum: [CeilingsFinding.cases.Sum.make({ sum: 666, cap: 678 }), "out: ceilings:check  sum 666, cap 678"],
  AboveCap: [
    CeilingsFinding.cases.AboveCap.make({ sum: 679, cap: 678 }),
    "err: ceilings:check FAIL  the stage C ceilings add up to 679, above 678"
  ]
})

members<StrictFinding>("quality strict", StrictFinding, StrictFinding.strictSentence, {
  NoPlugin: [
    StrictFinding.cases.NoPlugin.make({}),
    "err: check:strict FAIL  no @effect/language-service plugin in tsconfig.base.json"
  ],
  Drift: [
    StrictFinding.cases.Drift.make({}),
    "err: check:strict FAIL  the package's plugin options differ from the root's outside `overrides`: copy the root's block again"
  ],
  NoCeilingFile: [
    StrictFinding.cases.NoCeilingFile.make({}),
    "err: check:strict FAIL  name the ceiling file: beep-cli quality strict strict-ceiling.json"
  ],
  Ledger: [
    StrictFinding.cases.Ledger.make({
      rules: ["preferEffectArray", "preferEffectString"],
      own: ["src/", "test/fixtures/"]
    }),
    "out: Stage C ledger: preferEffectArray, preferEffectString in own code (src/, test/fixtures/)."
  ],
  RuleCount: [
    StrictFinding.cases.RuleCount.make({ rule: "preferEffectArray", count: 216 }),
    "out:   preferEffectArray: 216"
  ],
  At: [
    StrictFinding.cases.At.make({ file: "src/Review.rules.ts", line: 76, column: 75 }),
    "out:     src/Review.rules.ts:76:75"
  ],
  More: [StrictFinding.cases.More.make({ count: 213 }), "out:     and 213 more (--all lists them)"],
  Total: [
    StrictFinding.cases.Total.make({ total: 283, ceiling: 283, seconds: Duration.seconds(1.6) }),
    "out: Total: 283, ceiling 283 (1.6 s)."
  ],
  Above: [
    StrictFinding.cases.Above.make({ by: 17 }),
    "err: check:strict FAIL  17 new finding(s) above the ceiling: write them the Effect way"
  ],
  Below: [
    StrictFinding.cases.Below.make({ total: 22, ceilingFile: "strict-ceiling.json" }),
    'err: check:strict FAIL  the count fell to 22: set "ceiling" to 22 in strict-ceiling.json'
  ]
})

/** The event-props law's words: what it reads, and what each refused prop is. */
const eventPropsRead =
  "UI package source (a package's src/, an app's src/web/) and scratchpad experiment source are read, with tests and the kit's vendored folders left out; the files in ledgers/event-props.json are listed"

members<EventPropsFinding>("laws event-props", EventPropsFinding, EventPropsFinding.eventPropsSentence, {
  Clean: [
    EventPropsFinding.cases.Clean.make({ listed: 0 }),
    `out: event-props:check OK  every prop named on<X> is a function (${eventPropsRead})`
  ],
  Broken: [
    EventPropsFinding.cases.Broken.make({}),
    `err: event-props:check FAIL  a prop named on<X> is not a function. Write what each line says instead (${eventPropsRead}):`
  ],
  Unheld: [
    EventPropsFinding.cases.Unheld.make({}),
    `err: event-props:check FAIL  its ledger, or what it reads, does not hold (${eventPropsRead}):`
  ],
  Unlisted: [
    EventPropsFinding.cases.Unlisted.make({ why: "not a git repository" }),
    "err: git could not list the files, so none was checked: not a git repository"
  ],
  At: [
    EventPropsFinding.cases.At.make({
      place: "packages/review/src/internal/schema/props.ts:54",
      prop: "onState",
      kind: "Atom",
      written: "Atom.Writable<unknown, ReviewState>"
    }),
    "err: packages/review/src/internal/schema/props.ts:54  the prop onState takes an atom (Atom.Writable<unknown, ReviewState>), and a prop named on<X> is a function the component calls when something happens: name the prop for the atom it takes, or give it a function type; see docs/standards/building-screens.md"
  ],
  Standing: [
    EventPropsFinding.cases.Standing.make({
      file: "a.ts",
      standing: Standing.cases.Grew.make({ now: 3, held: 2 }),
      words: "breaks the rule in 3 places"
    }),
    "err: a.ts  breaks the rule in 3 places"
  ],
  Ledger: [
    EventPropsFinding.cases.Ledger.make({ said: "a ledger only loses files" }),
    "err: a ledger only loses files"
  ],
  Unread: [
    EventPropsFinding.cases.Unread.make({ place: "a.ts:2", why: "the file could not be parsed" }),
    "err: a.ts:2  the file could not be parsed"
  ]
})

members<ExportsFinding>("laws exports", ExportsFinding, ExportsFinding.exportsSentence, {
  Exact: [
    ExportsFinding.cases.Exact.make({ name: "@inventory/ui", entries: 135 }),
    "out: check-exports OK  @inventory/ui: 135 exact entries"
  ],
  Refused: [ExportsFinding.cases.Refused.make({ name: "@inventory/ui" }), "err: check-exports FAIL  @inventory/ui"],
  Wildcard: [ExportsFinding.cases.Wildcard.make({ key: "./wild/*" }), "err:   ./wild/*: a wildcard export"],
  NamesNoFile: [ExportsFinding.cases.NamesNoFile.make({ key: "./Gone" }), "err:   ./Gone: names no file"],
  Unlisted: [
    ExportsFinding.cases.Unlisted.make({ file: "src/components/new.tsx" }),
    "err:   src/components/new.tsx: no export entry"
  ]
})

members<KeysFinding>("laws keys", KeysFinding, KeysFinding.keysSentence, {
  Clean: [KeysFinding.cases.Clean.make({}), "out: keys:check OK  no key-shaped string in any file git would commit"],
  Refused: [KeysFinding.cases.Refused.make({}), "err: keys:check FAIL  a key-shaped string is in:"],
  At: [KeysFinding.cases.At.make({ place: "src/a.ts:2" }), "err: src/a.ts:2"]
})

members<BoundariesFinding>("laws boundaries", BoundariesFinding, BoundariesFinding.boundariesSentence, {
  Held: [BoundariesFinding.cases.Held.make({ workspaces: 23 }), "out: check-boundaries OK  23 workspaces"],
  UnknownFamily: [
    BoundariesFinding.cases.UnknownFamily.make({
      name: "@inventory/schema",
      word: O.some("fundation"),
      accepted: ["foundation", "kernel"]
    }),
    'err:   @inventory/schema names the family "fundation", which the boundaries law does not know (beep.family in its package.json): name one of foundation, kernel'
  ],
  UnknownLayer: [
    BoundariesFinding.cases.UnknownLayer.make({
      name: "@inventory/catalog-db",
      family: "context",
      word: O.some("database"),
      accepted: ["contract", "domain", "host", "web"]
    }),
    'err:   @inventory/catalog-db names the layer "database" (beep.layer in its package.json), and a context package names one of contract, domain, host, web'
  ],
  Refused: [BoundariesFinding.cases.Refused.make({}), "err: check-boundaries FAIL"],
  DeclaredAgainstRow: [
    BoundariesFinding.cases.DeclaredAgainstRow.make({ name: "@inventory/kernel", dependency: "@inventory/ui" }),
    "err:   @inventory/kernel declares @inventory/ui, which its layer may not use"
  ],
  DeclaresScratchpad: [
    BoundariesFinding.cases.DeclaresScratchpad.make({ name: "@inventory/app", dependency: "@inventory/scratchpad" }),
    "err:   @inventory/app declares @inventory/scratchpad: nothing depends on the scratchpad. Move what it needs into a package"
  ],
  IntoScratchpad: [
    BoundariesFinding.cases.IntoScratchpad.make({
      where: "apps/inventory/src/web/Shell/App.component.tsx",
      specifier: "../../../../../scratchpad/experiments/stock-count/StockCount.ts"
    }),
    'err:   apps/inventory/src/web/Shell/App.component.tsx imports "../../../../../scratchpad/experiments/stock-count/StockCount.ts": nothing imports from the scratchpad. An experiment\'s code graduates into a package first'
  ],
  IntoApps: [
    BoundariesFinding.cases.IntoApps.make({
      where: "packages/kernel/src/a.ts",
      specifier: "../../../apps/inventory/src/x"
    }),
    'err:   packages/kernel/src/a.ts imports "../../../apps/inventory/src/x": a package never reaches into apps/'
  ],
  OutOfPackage: [
    BoundariesFinding.cases.OutOfPackage.make({
      where: "apps/inventory/src/web/pages/Gallery.screen.tsx",
      specifier: "../../../../../packages/review/test/fixtures/jobs.ts"
    }),
    'err:   apps/inventory/src/web/pages/Gallery.screen.tsx imports "../../../../../packages/review/test/fixtures/jobs.ts": a relative path never reaches into another package. Import it by that package\'s name, from what that package exports (imports.md, IM-6)'
  ],
  Undeclared: [
    BoundariesFinding.cases.Undeclared.make({
      where: "packages/kernel/src/a.ts",
      imported: "@inventory/ui",
      name: "@inventory/kernel"
    }),
    "err:   packages/kernel/src/a.ts imports @inventory/ui, which @inventory/kernel does not declare"
  ],
  UndeclaredThirdParty: [
    BoundariesFinding.cases.UndeclaredThirdParty.make({
      where: "packages/foundation/ui-system/ui/src/a.tsx",
      imported: "use-callback-ref",
      name: "@inventory/ui"
    }),
    "err:   packages/foundation/ui-system/ui/src/a.tsx imports use-callback-ref, which @inventory/ui does not declare (add it where it is used)"
  ],
  TestOnly: [
    BoundariesFinding.cases.TestOnly.make({
      where: "packages/review/src/a.ts",
      imported: "@tanstack/store",
      name: "@inventory/review"
    }),
    "err:   packages/review/src/a.ts imports @tanstack/store, which @inventory/review declares only for its tests (devDependencies): declare it in dependencies, or keep it in test"
  ],
  ImportedAgainstRow: [
    BoundariesFinding.cases.ImportedAgainstRow.make({ where: "packages/kernel/src/a.ts", imported: "@inventory/ui" }),
    "err:   packages/kernel/src/a.ts imports @inventory/ui, which its layer may not use"
  ],
  ClosedKind: [
    BoundariesFinding.cases.ClosedKind.make({
      where: "packages/catalog/web/src/Items.screen.tsx",
      specifier: "@inventory/catalog-domain/Item/ItemStore.port",
      ending: "port",
      from: "web",
      importedBy: ["domain", "host", "app"]
    }),
    "err:   packages/catalog/web/src/Items.screen.tsx imports @inventory/catalog-domain/Item/ItemStore.port, a .port.ts file: a web package never loads one (domain, host, app may; Kinds.schema.ts). Write `import type` if only its types are read"
  ],
  ForeignHostFile: [
    BoundariesFinding.cases.ForeignHostFile.make({
      where: "packages/catalog/host/src/ItemStore.adapter.ts",
      specifier: "@inventory/access-host/MemberDirectoryD1"
    }),
    "err:   packages/catalog/host/src/ItemStore.adapter.ts imports @inventory/access-host/MemberDirectoryD1, which is not a .table.ts file: a host imports another context's host for its tables alone, so a foreign key across contexts is typed (docs/standards/tables.md, TB-3). Reach the rest through that context's contract"
  ],
  DrizzleOutside: [
    BoundariesFinding.cases.DrizzleOutside.make({
      where: "packages/catalog/contract/src/Item.read.ts",
      imported: "drizzle-orm"
    }),
    "err:   packages/catalog/contract/src/Item.read.ts imports drizzle-orm: Drizzle is imported only in @beep/d1, @beep/better-auth, @beep/postgres, a host, an app's src/server/ and cli/, its drizzle.config.ts, apps/inventory/test/server/ and apps/model/src/ (docs/standards/tables.md, TB-4). Here a stored row is its row schema, an Effect Schema; its table goes in its context's host, as <Name>.table.ts"
  ],
  DeclaresDrizzle: [
    BoundariesFinding.cases.DeclaresDrizzle.make({ name: "@inventory/catalog-contract", dependency: "drizzle-orm" }),
    "err:   @inventory/catalog-contract declares drizzle-orm: only @beep/d1, @beep/better-auth, @beep/postgres, a host and an app declare Drizzle (docs/standards/tables.md, TB-4). Take it out, and name a stored row by its row schema, an Effect Schema"
  ],
  TableOutside: [
    BoundariesFinding.cases.TableOutside.make({
      where: "apps/model/test/support/signIn.ts",
      specifier: "@inventory/access-host/Member.table",
      ending: "table"
    }),
    "err:   apps/model/test/support/signIn.ts imports @inventory/access-host/Member.table, a .table.ts file, which loads Drizzle: the app reads a host's tables only in its src/server/ and cli/, its drizzle.config.ts, apps/inventory/test/server/ and apps/model/src/ (docs/standards/tables.md, TB-4)"
  ],
  TableReexport: [
    BoundariesFinding.cases.TableReexport.make({
      where: "packages/access/host/src/Member.table.ts",
      specifier: "./PeopleStore.adapter.ts"
    }),
    "err:   packages/access/host/src/Member.table.ts re-exports ./PeopleStore.adapter.ts, which is not a .table.ts file: a table file hands on tables alone, since another context's host may import it (docs/standards/tables.md, TB-2 and TB-3)"
  ],
  DriverServerHalf: [
    BoundariesFinding.cases.DriverServerHalf.make({
      where: "packages/access/web/src/Access/Auth.browser.ts",
      specifier: "@beep/better-auth/BetterAuth"
    }),
    "err:   packages/access/web/src/Access/Auth.browser.ts imports @beep/better-auth/BetterAuth: a web package imports only a driver's browser half (@beep/better-auth/Client, @beep/better-auth/ClientSchema), since the rest of @beep/d1, @beep/better-auth and @beep/postgres runs on Drizzle (docs/standards/tables.md, TB-4)"
  ],
  HostOutside: [
    BoundariesFinding.cases.HostOutside.make({
      where: "apps/inventory/src/web/Shell/Preload.browser.ts",
      specifier: "@inventory/catalog-host/ItemStore.adapter"
    }),
    "err:   apps/inventory/src/web/Shell/Preload.browser.ts imports @inventory/catalog-host/ItemStore.adapter, an entry of a host, which loads Drizzle: the app imports a host, a type included, only on its server side, its src/server/ and cli/, its drizzle.config.ts, apps/inventory/test/server/ and anywhere in apps/model/ (docs/standards/tables.md, TB-4). Move this file there, or reach the context through its contract, its domain or its web package"
  ],
  BrowserServerHalf: [
    BoundariesFinding.cases.BrowserServerHalf.make({
      where: "apps/inventory/src/web/Shell/Preload.browser.ts",
      specifier: "@beep/d1/Drizzle"
    }),
    "err:   apps/inventory/src/web/Shell/Preload.browser.ts imports @beep/d1/Drizzle: the app's browser code, outside its server side (its src/server/ and cli/, its drizzle.config.ts, apps/inventory/test/server/ and anywhere in apps/model/), imports only a driver's browser half (@beep/better-auth/Client, @beep/better-auth/ClientSchema), since the rest of @beep/d1, @beep/better-auth and @beep/postgres runs on Drizzle (docs/standards/tables.md, TB-4). Move this file to the server side, or in the browser write one of the browser half's entries"
  ],
  OneFileKey: [
    BoundariesFinding.cases.OneFileKey.make({
      where: "packages/catalog/domain/package.json",
      key: "./ItemStore",
      layer: "domain"
    }),
    'err:   packages/catalog/domain/package.json exports ./ItemStore, a key that names one file: a domain exports one pattern key for each kind it opens, as "./*.port": "./src/*.port.ts" (decision 25b)'
  ],
  NotAKindPattern: [
    BoundariesFinding.cases.NotAKindPattern.make({
      where: "packages/catalog/domain/package.json",
      key: "./*.decision",
      layer: "domain"
    }),
    'err:   packages/catalog/domain/package.json exports ./*.decision: a domain\'s pattern key is "./*.<kind>": "./src/*.<kind>.ts", for a kind whose exportedBy names a domain (Kinds.schema.ts)'
  ],
  IntoTests: [
    BoundariesFinding.cases.IntoTests.make({ where: "packages/kernel/src/a.ts", specifier: "../test/support/b.ts" }),
    "err:   packages/kernel/src/a.ts reaches \"../test/support/b.ts\", in its package's test folder: a package's source never leans on its tests, since one program type-checks the two together (explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-src-only-type-check.md)"
  ],
  TestGlobal: [
    BoundariesFinding.cases.TestGlobal.make({ where: "packages/kernel/test/globals.d.ts" }),
    "err:   packages/kernel/test/globals.d.ts declares a global (a declare global block, or a file with no import or export, whose declarations are all global): the source is type-checked in one program with its tests and would see it too (explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-src-only-type-check.md). Declare it in src if the source may use it, or give the tests a module that exports it"
  ],
  TestAugments: [
    BoundariesFinding.cases.TestAugments.make({ where: "packages/kernel/test/augment.ts", module: "effect/Schema" }),
    'err:   packages/kernel/test/augment.ts declares the module "effect/Schema": the source is type-checked in one program with its tests and would see the declaration too (explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-src-only-type-check.md). Declare it in src if the source may use it'
  ],
  TestPatternOnly: [
    BoundariesFinding.cases.TestPatternOnly.make({
      where: "packages/kernel/src/a.ts",
      specifier: "./a.txt?raw",
      pattern: "*?raw",
      declaredIn: "packages/kernel/test/raw.d.ts"
    }),
    'err:   packages/kernel/src/a.ts imports "./a.txt?raw", which only packages/kernel/test/raw.d.ts\'s declare module "*?raw" types: the source is type-checked in one program with its tests (explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-src-only-type-check.md). Declare "*?raw" in src as well'
  ]
})

/** The module-folders law's words: what it reads, and each misplaced file with where it goes. */
const moduleFoldersRead =
  "the packages with module folders are read (a slice's web package, the review region, the app's src/web/ and test/web/), from their paths and package.json alone; internal/ folders are block-files', a file under test/ that is no *.test.ts(x) is no test, nor is the drift test encoded:write writes, and a flat package (the client, the kit, the form package) is not read; the files in ledgers/module-folders.json are listed"

const moduleFoldersStandard = 'docs/architecture.md, "Folders, and one to a file"'

members<ModuleFoldersFinding>("laws module-folders", ModuleFoldersFinding, ModuleFoldersFinding.moduleFoldersSentence, {
  Clean: [
    ModuleFoldersFinding.cases.Clean.make({ listed: 1 }),
    `out: module-folders:check OK  no new file out of its module: ledgers/module-folders.json still lists 1 file out of place (${moduleFoldersRead})`
  ],
  Broken: [
    ModuleFoldersFinding.cases.Broken.make({}),
    `err: module-folders:check FAIL  a file of a package with module folders is out of its module, or a list of modules does not hold. Do what each line says (${moduleFoldersRead}):`
  ],
  Unheld: [
    ModuleFoldersFinding.cases.Unheld.make({}),
    `err: module-folders:check FAIL  its ledger, or what it reads, does not hold (${moduleFoldersRead}):`
  ],
  Unlisted: [
    ModuleFoldersFinding.cases.Unlisted.make({ why: "not a git repository" }),
    "err: git could not list the files, so none was checked: not a git repository"
  ],
  At: [
    ModuleFoldersFinding.cases.At.make({
      file: "packages/catalog/web/src/Notices/Notice.value.ts",
      fault: "LooseValue",
      goes: "to packages/catalog/web/src/Notices/values/Notice.value.ts",
      manifest: "packages/catalog/web/package.json",
      listsNone: false
    }),
    `err: packages/catalog/web/src/Notices/Notice.value.ts  is a value outside values/: move it to packages/catalog/web/src/Notices/values/Notice.value.ts; see ${moduleFoldersStandard}`
  ],
  List: [
    ModuleFoldersFinding.cases.List.make({
      manifest: "packages/catalog/web/package.json",
      says: 'lists the module "Upload" twice: write it once'
    }),
    `err: packages/catalog/web/package.json  lists the module "Upload" twice: write it once; see ${moduleFoldersStandard}`
  ],
  Standing: [
    ModuleFoldersFinding.cases.Standing.make({
      file: "a.ts",
      standing: Standing.cases.Fell.make({ now: 1, held: 2 }),
      words: "take its line off"
    }),
    "err: a.ts  take its line off"
  ],
  Ledger: [
    ModuleFoldersFinding.cases.Ledger.make({ said: "a ledger only loses files" }),
    "err: a ledger only loses files"
  ]
})

describe("laws module-folders, each fault in words", () => {
  const manifest = "packages/catalog/web/package.json"
  const listed = `the modules listed in beep.modules of ${manifest}`
  it.each([
    [
      "Root",
      "into the folder of the module that shows it",
      `sits at the root of its package's source, where only the context's own files sit (a stem that is the package's context, as Catalog.runtime.ts, and the app's entry): move it into the folder of the module that shows it, one of ${listed}; see ${moduleFoldersStandard}`
    ],
    [
      "Stray",
      "into the folder of the module that shows it",
      `sits in a folder that is not one of ${listed}: move it into the folder of the module that shows it, or list its module there; see ${moduleFoldersStandard}`
    ],
    [
      "Deep",
      "to src/Notices/Part.component.tsx",
      `sits below its module's folder, where only values/ sits: move it to src/Notices/Part.component.tsx; see ${moduleFoldersStandard}`
    ],
    [
      "NotAValue",
      "to src/Notices/Notices.rules.ts",
      `sits in values/, which holds .value.ts files only: move it to src/Notices/Notices.rules.ts; see ${moduleFoldersStandard}`
    ],
    [
      "Test",
      "into packages/catalog/web/test/<Module>/ of the module whose screen it drives",
      `is a test outside the test folder of a listed module: move it into packages/catalog/web/test/<Module>/ of the module whose screen it drives, one of ${listed}; see ${moduleFoldersStandard}`
    ]
  ] as const)("says what is wrong with a %s file and where it goes", (fault, goes, words) => {
    expect(
      ModuleFoldersFinding.moduleFoldersSentence(
        ModuleFoldersFinding.cases.At.make({ file: "a.ts", fault, goes, manifest, listsNone: false })
      ).text
    ).toBe(`a.ts  ${words}`)
  })

  it("says to make and list the module first where the package lists none", () => {
    const review = "packages/review/package.json"
    const listing = `once you make that module's folder and list it in beep.modules of ${review}, which lists none yet`
    const said: {
      (goes: string): (fault: "Root" | "Test") => string
      (fault: "Root" | "Test", goes: string): string
    } = dual(
      2,
      (fault: "Root" | "Test", goes: string) =>
        ModuleFoldersFinding.moduleFoldersSentence(
          ModuleFoldersFinding.cases.At.make({ file: "a.ts", fault, goes, manifest: review, listsNone: true })
        ).text
    )
    expect(said("Root", "into the folder of the module that shows it")).toBe(
      `a.ts  sits at the root of its package's source, where only the context's own files sit (a stem that is the package's context, as Catalog.runtime.ts, and the app's entry): move it into the folder of the module that shows it, ${listing}; see ${moduleFoldersStandard}`
    )
    expect(said("Test", "into packages/review/test/<Module>/ of the module whose screen it drives")).toBe(
      `a.ts  is a test outside the test folder of a listed module: move it into packages/review/test/<Module>/ of the module whose screen it drives, ${listing}; see ${moduleFoldersStandard}`
    )
  })
})

members<PatternKeysFinding>("laws pattern-keys", PatternKeysFinding, PatternKeysFinding.patternKeysSentence, {
  Clean: [
    PatternKeysFinding.cases.Clean.make({ packages: 6, listed: 83 }),
    "out: pattern-keys:check OK  every export key of the 6 UI packages is a pattern key of a kind its layer opens or a named exception, but the files the 83 lines of ledgers/pattern-keys.json list"
  ],
  Broken: [
    PatternKeysFinding.cases.Broken.make({}),
    "err: pattern-keys:check FAIL  a UI package exports a key that is not the pattern key of a kind its layer opens. Write what each line says:"
  ],
  Unheld: [
    PatternKeysFinding.cases.Unheld.make({}),
    "err: pattern-keys:check FAIL  its ledger (ledgers/pattern-keys.json in each package) does not hold:"
  ],
  OneFileKey: [
    PatternKeysFinding.cases.OneFileKey.make({
      place: "packages/catalog/web/package.json:38",
      key: "./UploadMachine",
      target: "./src/Upload.state.ts",
      advice: 'write the kind\'s one key, "./*.state": "./src/*.state.ts", and import the file by its path under src'
    }),
    'err: packages/catalog/web/package.json:38  "./UploadMachine": "./src/Upload.state.ts" names one file: a UI package exports one pattern key for each kind it opens. Instead, write the kind\'s one key, "./*.state": "./src/*.state.ts", and import the file by its path under src'
  ],
  WrongTarget: [
    PatternKeysFinding.cases.WrongTarget.make({
      place: "packages/catalog/web/package.json:40",
      key: "./*.component",
      target: "./src/*.component.ts",
      wanted: "./src/*.component.tsx"
    }),
    'err: packages/catalog/web/package.json:40  "./*.component": "./src/*.component.ts" is not the target the registry writes for that kind: write "./*.component": "./src/*.component.tsx" (patternKey, Kinds.schema.ts)'
  ],
  NotOpened: [
    PatternKeysFinding.cases.NotOpened.make({
      place: "packages/catalog/web/package.json:41",
      key: "./*.value",
      layer: "web",
      opened: ["screen", "component"],
      who: "a web package",
      source: "Kinds.schema.ts, exportedBy"
    }),
    'err: packages/catalog/web/package.json:41  "./*.value" is not the pattern key of a kind a web package opens (screen, component; Kinds.schema.ts, exportedBy): write "./*.<kind>" for one of them, or take the key out'
  ],
  NotAPath: [
    PatternKeysFinding.cases.NotAPath.make({ place: "packages/client/package.json:12", key: "./*.atoms" }),
    'err: packages/client/package.json:12  "./*.atoms" has a target that is not one path (a conditional export): a UI package\'s key names its kind\'s files, as "./*.component": "./src/*.component.tsx"'
  ],
  Standing: [
    PatternKeysFinding.cases.Standing.make({
      file: "packages/client/src/Api.atoms.ts",
      standing: Standing.cases.Fell.make({ now: 1, held: 2 }),
      words: "is listed in packages/client/ledgers/pattern-keys.json but breaks the rule no more: take its line off"
    }),
    "err: packages/client/src/Api.atoms.ts  is listed in packages/client/ledgers/pattern-keys.json but breaks the rule no more: take its line off"
  ],
  Ledger: [
    PatternKeysFinding.cases.Ledger.make({ said: "packages/client/ledgers/pattern-keys.json is not a ledger" }),
    "err: packages/client/ledgers/pattern-keys.json is not a ledger"
  ]
})

const propsTypesRead =
  ".tsx files in UI package source and scratchpad experiment source are read but tests and the kit's vendored folders; the files in ledgers/props-types.json are listed"

members<PropsTypesFinding>("laws props-types", PropsTypesFinding, PropsTypesFinding.propsTypesSentence, {
  Clean: [
    PropsTypesFinding.cases.Clean.make({ listed: 36 }),
    `out: props-types:check OK  no new exported component takes props of another type: ledgers/props-types.json still lists 36 files that hold one, each at its number (${propsTypesRead})`
  ],
  Broken: [
    PropsTypesFinding.cases.Broken.make({}),
    `err: props-types:check FAIL  an exported component takes props that are not <Component>Props declared in its file. Write what each line says (${propsTypesRead}):`
  ],
  Unheld: [
    PropsTypesFinding.cases.Unheld.make({}),
    `err: props-types:check FAIL  its ledger, or what it reads, does not hold (${propsTypesRead}):`
  ],
  Unlisted: [
    PropsTypesFinding.cases.Unlisted.make({ why: "not a git repository" }),
    "err: git could not list the files, so none was checked: not a git repository"
  ],
  Ledger: [
    PropsTypesFinding.cases.Ledger.make({ said: "ledgers/props-types.json is not a ledger" }),
    "err: ledgers/props-types.json is not a ledger"
  ],
  At: [
    PropsTypesFinding.cases.At.make({
      place: "packages/review/src/internal/ReviewGrid.tsx:40",
      component: "ReviewGrid",
      fault: "Misnamed",
      written: "GridProps"
    }),
    "err: packages/review/src/internal/ReviewGrid.tsx:40  ReviewGrid takes GridProps, a type of another name: its props type is named for it, ReviewGridProps, declared in this file (type ReviewGridProps = GridProps where a type is shared), and write ReviewGridProps on its first parameter; see docs/standards/building-screens.md"
  ],
  Standing: [
    PropsTypesFinding.cases.Standing.make({
      file: "packages/review/src/internal/parts.tsx",
      standing: Standing.cases.Fell.make({ now: 1, held: 2 }),
      words: "breaks the rule no more: take its line off"
    }),
    "err: packages/review/src/internal/parts.tsx  breaks the rule no more: take its line off"
  ],
  Unread: [
    PropsTypesFinding.cases.Unread.make({ place: "packages/review/src/a.tsx:3", why: "the file could not be parsed" }),
    "err: packages/review/src/a.tsx:3  the file could not be parsed"
  ]
})

members<ScreensFinding>("laws screens", ScreensFinding, ScreensFinding.screensSentence, {
  Listed: [
    ScreensFinding.cases.Listed.make({ names: ["@inventory/ui", "@inventory/review"] }),
    "out: check-screens OK  2 packages with screens, each in both lists: @inventory/ui, @inventory/review"
  ],
  Refused: [ScreensFinding.cases.Refused.make({}), "err: check-screens FAIL"],
  NoBlock: [
    ScreensFinding.cases.NoBlock.make({}),
    "err:   apps/inventory/vite.config.ts has no `const screenPackages = { ... }` to read"
  ],
  NoSource: [
    ScreensFinding.cases.NoSource.make({
      name: "@inventory/ui",
      where: "packages/foundation/ui-system/ui",
      add: "../../../../packages/foundation/ui-system/ui/src"
    }),
    'err:   @inventory/ui has screens (packages/foundation/ui-system/ui/src) and no `@source` line in apps/inventory/src/web/index.css: add @source "../../../../packages/foundation/ui-system/ui/src";'
  ],
  NotListed: [
    ScreensFinding.cases.NotListed.make({ name: "@inventory/ui", where: "packages/foundation/ui-system/ui" }),
    "err:   @inventory/ui has screens and is not in `screenPackages` in apps/inventory/vite.config.ts with its folder (packages/foundation/ui-system/ui): the production stylesheet would lack its classes"
  ],
  NoPackage: [
    ScreensFinding.cases.NoPackage.make({ name: "@inventory/ghost", where: "packages/ghost" }),
    "err:   screenPackages names @inventory/ghost at packages/ghost, which is no package"
  ],
  NoFolder: [
    ScreensFinding.cases.NoFolder.make({ where: "packages/nowhere/src" }),
    "err:   index.css names the source packages/nowhere/src, which does not exist"
  ]
})

const kitFile = "packages/foundation/modeling/utils/src/Array.ts"
members<VendorCheckFinding>("vendor check", VendorCheckFinding, VendorCheckFinding.vendorCheckSentence, {
  Matched: [
    VendorCheckFinding.cases.Matched.make({ files: 90, packages: 4, againstSource: true }),
    "out: vendor:check: 90 vendored files in 4 packages match their recorded hashes and beep-effect"
  ],
  Patched: [
    VendorCheckFinding.cases.Patched.make({ file: kitFile, patches: 2, commit: "c5cebd5c9de7" }),
    `out: vendor:check: patched on purpose: ${kitFile} (2 patches, against beep-effect c5cebd5c9de7)`
  ],
  Missing: [
    VendorCheckFinding.cases.Missing.make({ file: kitFile }),
    `err: ${kitFile}: listed in vendor.json but missing`
  ],
  NoProvenance: [
    VendorCheckFinding.cases.NoProvenance.make({
      file: kitFile,
      expected: "// Vendored from beep-effect c5cebd5c9de7:x/src/Array.ts"
    }),
    `err: ${kitFile}: the first line is not its provenance line (// Vendored from beep-effect c5cebd5c9de7:x/src/Array.ts …)`
  ],
  Changed: [
    VendorCheckFinding.cases.Changed.make({ file: kitFile, sha256: "abc" }),
    `err: ${kitFile}: changed since it was vendored (sha256 abc)`
  ],
  HashDiffers: [
    VendorCheckFinding.cases.HashDiffers.make({ file: kitFile }),
    `err: ${kitFile}: copied without rewrites, yet its hash differs from its source hash`
  ],
  PatchEqualsUpstream: [
    VendorCheckFinding.cases.PatchEqualsUpstream.make({ file: kitFile }),
    `err: ${kitFile}: lists a patch, yet equals upstream`
  ],
  PatchWithoutReason: [
    VendorCheckFinding.cases.PatchWithoutReason.make({ file: kitFile }),
    `err: ${kitFile}: a patch has no reason`
  ],
  PatchUnsaid: [
    VendorCheckFinding.cases.PatchUnsaid.make({ file: kitFile }),
    `err: ${kitFile}: patched, but its first line does not say so`
  ],
  SourceHashWrong: [
    VendorCheckFinding.cases.SourceHashWrong.make({ file: kitFile, commit: "c5cebd5c9de7" }),
    `err: ${kitFile}: the recorded source hash is not that of beep-effect c5cebd5c9de7`
  ],
  Stray: [VendorCheckFinding.cases.Stray.make({ file: kitFile }), `err: ${kitFile}: not vendored and not a local file`],
  ExportsDiffer: [
    VendorCheckFinding.cases.ExportsDiffer.make({ where: "packages/foundation/modeling/utils" }),
    "err: packages/foundation/modeling/utils/package.json: exports differ from those recorded in vendor.json"
  ],
  Failed: [VendorCheckFinding.cases.Failed.make({ problems: 1 }), "err: vendor:check failed: 1 problem"]
})

members<VendorSyncFinding>("vendor sync", VendorSyncFinding, VendorSyncFinding.vendorSyncSentence, {
  Vendored: [
    VendorSyncFinding.cases.Vendored.make({ name: "@beep/utils", sources: 27, tests: 15 }),
    "out: @beep/utils: 27 source files, 15 tests"
  ],
  From: [VendorSyncFinding.cases.From.make({ commit: "c5cebd5c9de7" }), "out: from beep-effect c5cebd5c9de7"]
})

members<OkfFinding>("docs check, OKF 0.3", OkfFinding, OkfFinding.okfSentence, {
  NoFrontmatter: [
    OkfFinding.cases.NoFrontmatter.make({ file: "docs/a.md" }),
    "err: docs:check FAIL  docs/a.md:1 has no frontmatter. Every document opens with a --- line, `type: <its kind>` and the rest of its\n    frontmatter, and a --- line; only an index.md or a log.md may go without (OKF 0.3, §3.2, §4.1; docs/laws.md)."
  ],
  NoType: [
    OkfFinding.cases.NoType.make({ file: "docs/a.md", line: 2, fault: "NotText" }),
    "err: docs:check FAIL  docs/a.md:2 has a `type` that is not text. Every document's frontmatter names its kind in words,\n    `type: Note` say, as its neighbours do (OKF 0.3, §4.1; docs/laws.md)."
  ],
  ReservedFrontmatter: [
    OkfFinding.cases.ReservedFrontmatter.make({ file: "docs/log.md", line: 1, reserved: "log.md" }),
    "err: docs:check FAIL  docs/log.md:1 is a log.md and has frontmatter, which a log.md never has: take the block out (OKF 0.3, §9; docs/laws.md)."
  ],
  ConceptKeyInIndex: [
    OkfFinding.cases.ConceptKeyInIndex.make({ file: "docs/index.md", line: 3, key: "type" }),
    "err: docs:check FAIL  docs/index.md:3 gives the bundle's root index.md the key `type`, which OKF defines for a concept. Its\n    frontmatter holds okf_version, title, description, license and keys of our own; take `type` out (OKF 0.3, §8.1; docs/laws.md)."
  ],
  WrongVersion: [
    OkfFinding.cases.WrongVersion.make({ file: "docs/index.md", line: 2, written: '"0.2"' }),
    'err: docs:check FAIL  docs/index.md:2 declares okf_version "0.2"; the bundles are held to OKF 0.3: write\n    okf_version: "0.3", in quotes (OKF 0.3, §8.1, §12; docs/laws.md).'
  ],
  NotText: [
    OkfFinding.cases.NotText.make({ file: "docs/index.md", line: 4, key: "title" }),
    "err: docs:check FAIL  docs/index.md:4 gives the bundle's `title` a value that is not text: write it as words (OKF 0.3, §8.1; docs/laws.md)."
  ],
  NoSection: [
    OkfFinding.cases.NoSection.make({ file: "docs/sub/index.md" }),
    "err: docs:check FAIL  docs/sub/index.md is an index.md with no heading: it lists what is beside it in sections, each under a heading\n    (# A group, then * [Title](file.md) - what it is) (OKF 0.3, §8; docs/laws.md)."
  ],
  LogDate: [
    OkfFinding.cases.LogDate.make({ file: "docs/log.md", line: 3, heading: "May" }),
    'err: docs:check FAIL  docs/log.md:3 heads a group of log.md with "May", which is no date: each level-two heading is a\n    day written YYYY-MM-DD (OKF 0.3, §9; docs/laws.md).'
  ],
  LogOrder: [
    OkfFinding.cases.LogOrder.make({
      file: "docs/log.md",
      line: 7,
      date: DateTime.makeUnsafe("2026-12-03"),
      previous: DateTime.makeUnsafe("2026-12-01")
    }),
    "err: docs:check FAIL  docs/log.md:7 dates a group 2026-12-03, after one dated 2026-12-01: a log.md has one group a day, the newest\n    first (OKF 0.3, §9; docs/laws.md)."
  ],
  NothingRead: [
    OkfFinding.cases.NothingRead.make({}),
    "err: docs:check FAIL  no document of docs/, goals/, explorations/ or decisions/ was read, so nothing was held to OKF 0.3: run it\n    in the repository, where git lists them."
  ],
  NoRootIndex: [
    OkfFinding.cases.NoRootIndex.make({ folders: ["goals", "explorations", "decisions"] }),
    'err: docs:check FAIL  goals/, explorations/ and decisions/ have no index.md at the root declaring okf_version: each folder of\n    the corpus is a bundle whose root index.md says `okf_version: "0.3"`, a heading and a link to what the\n    folder holds, and lists no packet (OKF 0.3, §8.1; docs/laws.md).'
  ],
  Held: [
    OkfFinding.cases.Held.make({
      folders: [
        FolderCount.make({ folder: "docs", documents: 2 }),
        FolderCount.make({ folder: "decisions", documents: 1 })
      ],
      reserved: 1
    }),
    "out: docs:check OK  3 documents held to OKF 0.3: 2 in docs/, 1 in decisions/; 1 of them an index.md or a log.md, held to the format's rule for one"
  ]
})

members<TypeFinding>("docs check, the schemas of the document types", TypeFinding, TypeFinding.typeSentence, {
  TermDefinition: [
    TypeFinding.cases.TermDefinition.make({ file: "docs/terms/task.md", line: 2 }),
    "err: docs:check FAIL  docs/terms/task.md:2 must carry exactly one of `description` and `vocabulary`."
  ],
  MisplacedTerm: [
    TypeFinding.cases.MisplacedTerm.make({ file: "docs/task.md", line: 2 }),
    "err: docs:check FAIL  docs/task.md:2 declares a Term. Give it an address of the form docs/terms/<slug>.md."
  ],
  UnknownType: [
    TypeFinding.cases.UnknownType.make({ file: "docs/a.md", line: 2, written: "Tooling Guide" }),
    'err: docs:check FAIL  docs/a.md:2 gives `type` "Tooling Guide", which no schema declares. A document\'s type is one of\n' +
      "    Decision, History, Reference, Research, Plan, Goal, Standard, Brief, Exploration, Capture, Decisions, Index, Guide, Note, Glossary or Term; a new one needs its schema and the owner's word (docs/laws.md)."
  ],
  UndeclaredKey: [
    TypeFinding.cases.UndeclaredKey.make({
      file: "goals/g/PLAN.md",
      line: 5,
      type: "Plan",
      key: "status",
      carries: ["type", "title", "description"],
      may: ["from"]
    }),
    "err: docs:check FAIL  goals/g/PLAN.md:5 gives a Plan the key `status`, which the type does not declare: a Plan carries\n" +
      "    `type`, `title` and `description` and may carry `from`; take `status` out, or spell it as one of those (docs/laws.md)."
  ],
  MissingKey: [
    TypeFinding.cases.MissingKey.make({
      file: "explorations/e/README.md",
      line: 2,
      type: "Exploration",
      key: "next",
      expected: "text"
    }),
    "err: docs:check FAIL  explorations/e/README.md:2 is an Exploration with no `next`, which every Exploration carries: give it, text\n" +
      "    (docs/laws.md)."
  ],
  WrongShape: [
    TypeFinding.cases.WrongShape.make({
      file: "goals/g/SPEC.md",
      line: 5,
      type: "Goal",
      key: "status",
      written: '"activ"',
      expected: "active, done or dropped"
    }),
    'err: docs:check FAIL  goals/g/SPEC.md:5 gives `status` "activ", which a Goal does not take: its `status` is\n' +
      "    active, done or dropped (docs/laws.md)."
  ],
  ReadmeWords: [
    TypeFinding.cases.ReadmeWords.make({
      folder: "goals",
      key: "status",
      type: "Goal",
      named: [],
      declared: ["active", "done", "dropped"]
    }),
    "err: docs:check FAIL  goals/README.md names no word for `status`, and the schema of a Goal\n" +
      "    declares active, done or dropped: the schema is the one source, so write its words in backticks after\n" +
      '    `status`, as "`status` (`active`, `done` or `dropped`)" (docs/laws.md).'
  ],
  Held: [
    TypeFinding.cases.Held.make({
      types: [TypeHeld.make({ type: "Decision", documents: 2 }), TypeHeld.make({ type: "Index", documents: 1 })]
    }),
    "out: docs:check OK  3 documents held to the schema of their type: 2 Decision, 1 Index"
  ]
})

members<RetypeFinding>("docs retype", RetypeFinding, RetypeFinding.retypeSentence, {
  Retyped: [
    RetypeFinding.cases.Retyped.make({ file: "docs/kit.md", line: 2, from: "Component Guide", to: "Guide" }),
    "out: docs retype  docs/kit.md:2  Component Guide -> Guide"
  ],
  Unchanged: [
    RetypeFinding.cases.Unchanged.make({ from: ["Scope", "note"], to: "Reference" }),
    "out: docs retype  no document needs retyping from Scope, note to Reference; nothing changed"
  ]
})

// The statements are put together from two halves, so the rule does not read this file's rows as its own imports.
const line: {
  (source: string): (clause: string) => string
  (clause: string, source: string): string
} = dual(2, (clause: string, source: string): string => `import ${clause} from "${source}"`)
const optionLine = line("* as O", "effect/Option")

members<ImportFault>("laws imports, one import", ImportFault, ImportFault.faultSentence, {
  UnknownPath: [
    ImportFault.cases.UnknownPath.make({ source: "effect/Strings", package: "effect" }),
    'unknown-path: "effect/Strings" is not a path of the installed effect'
  ],
  BarrelBare: [
    ImportFault.cases.BarrelBare.make({ kind: "RootBarrel", source: "effect" }),
    'root-barrel: "effect" is a barrel. Import each module from its own path'
  ],
  BarrelWhole: [
    ImportFault.cases.BarrelWhole.make({ kind: "NestedBarrel", source: "effect/http" }),
    'nested-barrel: "effect/http" is a barrel and cannot be imported whole. Import each module from its own path'
  ],
  BarrelModule: [
    ImportFault.cases.BarrelModule.make({
      kind: "RootBarrel",
      imported: "Option",
      source: "effect",
      write: optionLine
    }),
    `root-barrel: Option from "effect". Write: ${optionLine}`
  ],
  BarrelFunction: [
    ImportFault.cases.BarrelFunction.make({ kind: "RootBarrel", imported: "pipe" }),
    `root-barrel: pipe from "effect". Write: ${line("{ pipe }", "effect/Function")}`
  ],
  BarrelNoModule: [
    ImportFault.cases.BarrelNoModule.make({
      kind: "NestedBarrel",
      imported: "Whatever",
      source: "effect/sql",
      leaf: "effect/sql/Whatever"
    }),
    'nested-barrel: Whatever from "effect/sql", and "effect/sql/Whatever" is not a module. Find its module and import that'
  ],
  Alias: [
    ImportFault.cases.Alias.make({ source: "effect/Option", local: "Option", write: optionLine, others: ["Opt"] }),
    `alias: "effect/Option" as Option. Write: ${optionLine} (or Opt)`
  ],
  NamedImport: [
    ImportFault.cases.NamedImport.make({ imported: "some", source: "effect/Option", write: optionLine, name: "O" }),
    `named-import: some from "effect/Option". Write: ${optionLine} and O.some`
  ],
  ReExport: [
    ImportFault.cases.ReExport.make({ source: "effect" }),
    `re-export from "effect", a barrel. Re-export from the module's own path`
  ],
  DynamicImport: [
    ImportFault.cases.DynamicImport.make({ source: "effect/sql" }),
    `import("effect/sql") loads a barrel. Load the module's own path`
  ],
  TestRelative: [
    ImportFault.cases.TestRelative.make({ source: "../src/Kept.atoms.ts", write: "@inventory/review/Kept" }),
    'test-relative: "../src/Kept.atoms.ts" is a file the package exports. Write: "@inventory/review/Kept" (imports.md, IM-4)'
  ],
  OwnName: [
    ImportFault.cases.OwnName.make({ source: "@inventory/review/Kept", write: "./Kept.atoms.ts" }),
    `own-name: "@inventory/review/Kept" is this package's own name. Write: "./Kept.atoms.ts" (imports.md, IM-5)`
  ],
  ReactNamed: [
    ImportFault.cases.ReactNamed.make({
      imported: ["lazy", "Suspense"],
      source: "react",
      write: line("* as React", "react"),
      name: "React"
    }),
    `react-named: lazy, Suspense from "react". Write: ${line("* as React", "react")} and React.lazy (imports.md, IM-7)`
  ],
  AppPath: [
    ImportFault.cases.AppPath.make({ source: "../Runtime/Api.runtime.ts", write: "@/Runtime/Api.runtime" }),
    'app-path: "../Runtime/Api.runtime.ts". Write: "@/Runtime/Api.runtime": from @/ without its extension when it leaves its folder, ./ with it beside (imports.md, IM-8)'
  ]
})

members<RepairLeft>("laws imports, what a repair leaves", RepairLeft, RepairLeft.leftSentence, {
  SharedName: [RepairLeft.cases.SharedName.make({}), "two modules would share one name: repair this file by hand"],
  Overlap: [RepairLeft.cases.Overlap.make({}), "overlapping edits: repair this file by hand"],
  Commented: [
    RepairLeft.cases.Commented.make({}),
    "a comment inside a React import would be lost: repair this file by hand"
  ],
  DeclaredAgain: [
    RepairLeft.cases.DeclaredAgain.make({ name: "Option", to: "O" }),
    "Option is declared again inside the file: rename its uses to O by hand"
  ]
})

members<EffectImportsFinding>("laws imports", EffectImportsFinding, EffectImportsFinding.effectImportsSentence, {
  Wrote: [
    EffectImportsFinding.cases.Wrote.make({ changed: 211, files: 595 }),
    "out: check-imports wrote 211 of 595 files"
  ],
  Held: [
    EffectImportsFinding.cases.Held.make({ files: 597 }),
    "out: check-imports OK  597 files, every import by the path and the name its standard gives it"
  ],
  Refused: [
    EffectImportsFinding.cases.Refused.make({ problems: 15, files: 599 }),
    "err: check-imports FAIL  15 in 599 files (docs/standards/effect-imports.md, docs/standards/imports.md)"
  ],
  Left: [
    EffectImportsFinding.cases.Left.make({ file: "src/a.ts", left: RepairLeft.cases.Overlap.make({}) }),
    "err:   src/a.ts  overlapping edits: repair this file by hand"
  ],
  Fault: [
    EffectImportsFinding.cases.Fault.make({
      file: "src/a.ts",
      line: 12,
      inComment: true,
      fault: ImportFault.cases.ReExport.make({ source: "effect" })
    }),
    `err:   src/a.ts:12  in a comment, re-export from "effect", a barrel. Re-export from the module's own path`
  ]
})

const wordsRead =
  "UI package source and scratchpad experiment source are read but tests and the kit's vendored folders; the files in ledgers/words.json are listed"

members<WordsFinding>("laws words", WordsFinding, WordsFinding.wordsSentence, {
  Clean: [
    WordsFinding.cases.Clean.make({ listed: 27 }),
    `out: words:check OK  no new ...Words value outside a table in a .data.ts and no new ...Sentence function outside a .rules.ts: ledgers/words.json still lists 27 files that hold one, each at its number (${wordsRead})`
  ],
  Broken: [
    WordsFinding.cases.Broken.make({}),
    `err: words:check FAIL  a ...Words value is not a table in a .data.ts, or a ...Sentence function is not in a .rules.ts. Write what each line says instead (${wordsRead}):`
  ],
  Unheld: [
    WordsFinding.cases.Unheld.make({}),
    `err: words:check FAIL  its ledger, or what it reads, does not hold (${wordsRead}):`
  ],
  Unlisted: [
    WordsFinding.cases.Unlisted.make({ why: "not a git repository" }),
    "err: git could not list the files, so none was checked: not a git repository"
  ],
  Ledger: [
    WordsFinding.cases.Ledger.make({ said: "a.ts  is in ledgers/words.json but not on main" }),
    "err: a.ts  is in ledgers/words.json but not on main"
  ],
  At: [
    WordsFinding.cases.At.make({
      place: "packages/catalog/web/src/Notices/Notices.rules.ts:100",
      name: "noticeWords",
      kind: "FunctionWords",
      tables: true
    }),
    "err: packages/catalog/web/src/Notices/Notices.rules.ts:100  noticeWords is a function, and a name ending Words is a table of constants: it builds a sentence, so call it noticeSentence and put it in a .rules.ts; see docs/ui.md"
  ],
  Standing: [
    WordsFinding.cases.Standing.make({
      file: "a.ts",
      standing: Standing.cases.Fell.make({ now: 1, held: 2 }),
      words: "breaks the rule no more"
    }),
    "err: a.ts  breaks the rule no more"
  ],
  Unread: [
    WordsFinding.cases.Unread.make({ place: "a.ts:1", why: "the file could not be parsed" }),
    "err: a.ts:1  the file could not be parsed"
  ]
})

it("keeps Promise and try finding fields aligned with their scanners", () => {
  expectTypeOf<Extract<PromiseFinding, { readonly use: PromiseUse }>["use"]>().toEqualTypeOf<PromiseUse>()
  expectTypeOf<Extract<TryFinding, { readonly form: TryForm }>["form"]>().toEqualTypeOf<TryForm>()
})
