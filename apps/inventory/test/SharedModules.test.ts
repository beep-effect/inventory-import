/**
 * The files of the "fast" project share the modules their worker has loaded, so what a page's module keeps in memory
 * would pass from one file to the next. A test that loads such a module belongs in a folder the "fresh" project holds.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

/** Every file beside the shared tests: a helper that loads the page brings it into each test that uses the helper. */
const shared = import.meta.glob<string>(
  [
    "/test/**/*.ts",
    "/cli/test/**/*.ts",
    "!/test/web/**",
    "!/test/doc-examples/web/**",
    "!/**/*.slow.test.ts",
    "!/**/*.live.test.ts",
    // It writes out the forms it refuses.
    "!/test/SharedModules.test.ts"
  ],
  { query: "?raw", import: "default", eager: true }
)

/**
 * Where a page's state may be: the app's web code, the page tests' helpers, and the packages the page is made of. A
 * file of such a package that is named `.rules` only works a value out, so anyone may load it.
 */
const page = String.raw`"(?:@\/|(?:\.\.?\/)+(?:src\/|test\/)?web\/|@(?:inventory\/(?:[\w-]+-web|client|ui)|beep\/browser)\/(?![^"]*\.rules"))`

/** Every form of import that loads a value. An `import type` and a `typeof import` are erased and load nothing. */
const loadsThePage = new RegExp(
  String.raw`(?:^import (?!type )[^"]*|^export (?:\*[^"]*|\{[^"}]*\}) from |(?<!typeof )import\(\s*|importActual\S*\(\s*)${page}`,
  "m"
)

/** What outlives the file that called it: Vitest puts neither a stand-in for a module nor a stubbed global back. */
const leavesAStub = /\bvi\.(?:doMock|mock|stubEnv|stubGlobal|useFakeTimers)\(/

const filesWith = (pattern: RegExp) => (sources: R.ReadonlyRecord<string, string>) =>
  R.keys(R.filter(sources, (source) => O.isSome(Str.match(pattern)(source))))

it("loads no module of the page in a file that shares its modules", () => {
  expect(R.size(shared)).toBeGreaterThan(50)
  // Move a test listed here beside the page's other tests, where each file loads its own modules. A helper that only
  // slow tests use is listed too: import what it needs as a type, or keep it beside the page's tests.
  expect(filesWith(loadsThePage)(shared)).toEqual([])
})

it("leaves no stub behind in a file that shares its modules", () => {
  expect(filesWith(leavesAStub)(shared)).toEqual([])
})

it("finds each way to load the page", () => {
  const loading = {
    aHelper: 'import { openDevice } from "../web/support/device.ts"',
    aHelperBeside: 'import { openDevice } from "./web/support/device.ts"',
    anActual: '  vi.importActual<Runtime>("../../src/web/Offline/Offline.runtime.ts")',
    anAlias: 'import { page } from "@beep/browser/PageRuntime"',
    aPackage: 'import * as Session from "@inventory/access-web/Session/Session.runtime"',
    aPackageLater: '  yield* Effect.promise(() => import("@inventory/access-web/Session/Session.runtime"))',
    aScreen: 'import { ReviewStep } from "@inventory/catalog-web/Review/ReviewStep.screen"',
    forItsEffect: 'import "@/Runtime/Inventory.runtime"',
    handedOn: 'export * from "../../src/web/Offline/Offline.runtime.ts"',
    onItsOwnLine: '  import(\n    "../../src/web/Offline/Offline.runtime.ts"\n  )',
    onSeveralLines: 'import {\n  localRegistry\n} from "../../src/web/Offline/Offline.runtime.ts"'
  }
  expect(filesWith(loadsThePage)(loading)).toEqual(R.keys(loading))
})

it("lets a file name the page without loading it", () => {
  const naming = {
    aPath: 'export const page = "../../src/web/Offline/Offline.runtime.ts"',
    aRule: 'import { readSpreadsheet } from "@inventory/catalog-web/Reading/Spreadsheet.rules"',
    aType: 'import type { Owner } from "../../src/web/Offline/Owner.browser.ts"',
    aTypeOfAModule: 'type Runtime = typeof import("../../src/web/Offline/Offline.runtime.ts")',
    theServer: 'import { Security } from "../../src/server/Security.layer.ts"',
    typeAfterAValue: 'export const one = 1\nimport type { Owner } from "../../src/web/Offline/Owner.browser.ts"'
  }
  expect(filesWith(loadsThePage)(naming)).toEqual([])
})
