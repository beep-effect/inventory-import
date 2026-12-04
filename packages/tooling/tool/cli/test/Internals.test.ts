/**
 * `laws internals`, the reader of goals/public-surface (an app's `cli/` folder is read too): one case of each rule of docs/standards/internals.md it
 * reads, what a `null` entry closes, and what it prints of a workspace and a file. It reports only, so no case fails
 * the command.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { render } from "../src/Report.schema.ts"
import type { InternalsOptions } from "../src/commands/Laws/Internals.check.ts"
import { internals } from "../src/commands/Laws/Internals.check.ts"
import type { InternalsRule } from "../src/commands/Laws/Internals.schema.ts"
import { internalsSentence } from "../src/commands/Laws/Internals.schema.ts"
import { captureOf, nameFormOf, openedBy, waysInto } from "../src/commands/Laws/internal/internalsCode.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, printed } from "./support/tree.ts"

const everything: InternalsOptions = { rule: O.none(), workspaces: false, files: false }

const only = (rule: InternalsRule): InternalsOptions => ({ ...everything, rule: O.some(rule) })

const report = (options: InternalsOptions) => Effect.map(internals(options), render(internalsSentence))

const identity = "export const id = 1\n"

/** A package with no `exports`, one that breaks every rule of its keys and files, and one that offers one module. */
const tree: Tree = {
  "packages/bare/package.json": json({ name: "@t/bare" }),
  "packages/bare/src/Bare.ts": "export const bare = 1\n",
  "packages/lib/package.json": json({ name: "@t/lib", exports: { "./Open": "./src/Open.ts" } }),
  "packages/lib/src/Open.ts": "export const open = 1\n",
  "packages/lib/src/Loose.ts": "export const loose = 1\n",
  "packages/lib/src/internal/identity.ts": identity,
  "packages/host/package.json": A.join(
    [
      "{",
      '  "name": "@t/host",',
      '  "exports": {',
      '    "./Thing": "./src/Thing.ts",',
      '    "./Secret": "./src/internal/secret.ts",',
      '    "./Gone": "./src/Gone.ts",',
      '    "./*.value": "./src/*.value.ts",',
      '    "./index": "./src/index.ts",',
      '    "./Folder": "./src/Folder/index.ts"',
      "  }",
      "}",
      ""
    ],
    "\n"
  ),
  "packages/host/src/Thing.ts": A.join(
    [
      'import type { Hidden } from "./internal/Hidden.value.ts"',
      'import { loop } from "./internal/loop.ts"',
      'import { thing as own } from "@t/host/Thing"',
      'import { closed } from "@t/lib/Closed"',
      'import { open } from "@t/lib/Open"',
      'export { secret } from "./internal/secret.ts"',
      "export const thing = [loop, own, closed, open]",
      "export type Kept = Hidden",
      ""
    ],
    "\n"
  ),
  "packages/host/src/Loose.ts": "export const loose = 1\n",
  "packages/host/src/index.ts": 'export * from "./Thing.ts"\n',
  "packages/host/src/Folder/index.ts": "export const folder = 1\n",
  "packages/host/cli/src/Run.ts": 'import { closed } from "@t/lib/Closed"\nexport const run = closed\n',
  "packages/host/cli/test/Run.test.ts": "export const ran = 1\n",
  "packages/host/src/internal/identity.ts": identity,
  "packages/host/src/internal/secret.ts": "export const secret = 1\n",
  "packages/host/src/internal/Hidden.value.ts": "export type Hidden = string\n",
  "packages/host/src/internal/loop.ts": 'import { thing } from "../Thing.ts"\nexport const loop = thing\n',
  "packages/host/src/Deep/internal/part.ts": "export const part = 1\n",
  "packages/host/test/Thing.test.ts": 'import { secret } from "../src/internal/secret.ts"\nexport const seen = secret\n'
}

const host = "packages/host"

describe("laws internals", () => {
  it.effect(
    "reports one place for each rule a workspace breaks, and fails nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(tree, report(everything))
      expect(said.failed).toBe(false)
      expect(printed(said)).toEqual([
        "out: internals:check  read 3 workspaces, 16 files: 8 public, 6 internal, 2 test, 0 vendored, 0 generated",
        "out: internals:check  no-exports: 1",
        "out: internals:check  exported-internal: 1",
        "out: internals:check  reachable-internal: 1",
        "out: internals:check  undenied-internal: 2",
        "out: internals:check  dead-key: 1",
        "out: internals:check  stray-wildcard: 1",
        "out: internals:check  index-key: 2",
        "out: internals:check  barrel: 2",
        "out: internals:check  reexported-internal: 1",
        "out: internals:check  internal-signature: 1",
        "out: internals:check  internal-cycle: 1",
        "out: internals:check  unexported-import: 2",
        "out: internals:check  self-import: 1",
        "out: internals:check  internal-name: 1",
        "out: internals:check  unexported-public: 1",
        "out: no-exports  packages/bare  packages/bare/package.json:1  no exports field",
        `out: exported-internal  ${host}  ${host}/package.json:5  ./Secret opens ./src/internal/secret.ts`,
        `out: reachable-internal  ${host}  ${host}/src/internal/Hidden.value.ts:1  ./*.value opens it as ./internal/Hidden.value`,
        `out: undenied-internal  ${host}  ${host}/package.json:1  a pattern key can reach src/Deep/internal/: no "./Deep/internal/*": null`,
        `out: undenied-internal  ${host}  ${host}/package.json:1  a pattern key can reach src/internal/: no "./internal/*": null`,
        `out: dead-key  ${host}  ${host}/package.json:6  ./Gone names no file: ./src/Gone.ts`,
        `out: stray-wildcard  ${host}  ${host}/package.json:7  ./*.value is a pattern key, and no law reads this package's keys`,
        `out: index-key  ${host}  ${host}/package.json:8  ./index opens ./src/index.ts`,
        `out: index-key  ${host}  ${host}/package.json:9  ./Folder opens ./src/Folder/index.ts`,
        `out: barrel  ${host}  ${host}/src/Folder/index.ts:1  an index file`,
        `out: barrel  ${host}  ${host}/src/index.ts:1  an index file`,
        `out: reexported-internal  ${host}  ${host}/src/Thing.ts:6  re-exports from "./internal/secret.ts"`,
        `out: internal-signature  ${host}  ${host}/src/Thing.ts:8  Kept names Hidden of "./internal/Hidden.value.ts"`,
        `out: internal-cycle  ${host}  ${host}/src/internal/loop.ts:1  "../Thing.ts" imports this file back`,
        `out: unexported-import  ${host}  ${host}/cli/src/Run.ts:1  "@t/lib/Closed" is not exported`,
        `out: unexported-import  ${host}  ${host}/src/Thing.ts:4  "@t/lib/Closed" is not exported`,
        `out: self-import  ${host}  ${host}/src/Thing.ts:3  "@t/host/Thing"`,
        `out: internal-name  ${host}  ${host}/src/internal/Hidden.value.ts:1  a kind ending (.value)`,
        "out: unexported-public  packages/lib  packages/lib/src/Loose.ts:1  outside internal/, and no key opens it"
      ])
    })
  )

  it.effect(
    "an exported signature that names what internal/ declares is listed, by a type, a value or a namespace",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const leaking: Tree = {
        "packages/lib/package.json": json({ name: "@t/lib", exports: { "./Open": "./src/Open.ts" } }),
        "packages/lib/src/Open.ts": A.join(
          [
            'import { $I } from "./internal/identity.ts"',
            'import type { Row } from "./internal/rows.ts"',
            'import { RowSchema, helper } from "./internal/rows.ts"',
            'import * as Rows from "./internal/rows.ts"',
            "export const take = (row: Row): number => helper(row)",
            'export class State extends Made<State>($I.id("State"))({ rows: List(RowSchema) }, $I.named("State", { description: "State" })) {}',
            "export interface Shape { readonly one: Rows.Row }",
            "export declare namespace State { export type Encoded = { readonly rows: ReadonlyArray<Row> } }",
            "const inside = (row: Row): Row => row",
            "export const inferred = helper(inside)",
            ""
          ],
          "\n"
        ),
        "packages/lib/src/internal/identity.ts": identity,
        "packages/lib/src/internal/rows.ts":
          "export type Row = number\nexport const RowSchema = 1\nexport const helper = 1\n"
      }
      const said = yield* inTree(leaking, report({ ...everything, rule: O.some("internal-signature") }))
      expect(printed(said)).toEqual([
        "out: internals:check  read 1 workspaces, 3 files: 1 public, 2 internal, 0 test, 0 vendored, 0 generated",
        "out: internals:check  internal-signature: 4",
        'out: internal-signature  packages/lib  packages/lib/src/Open.ts:5  take names Row of "./internal/rows.ts"',
        'out: internal-signature  packages/lib  packages/lib/src/Open.ts:6  State names RowSchema of "./internal/rows.ts"',
        'out: internal-signature  packages/lib  packages/lib/src/Open.ts:7  Shape names Rows of "./internal/rows.ts"',
        'out: internal-signature  packages/lib  packages/lib/src/Open.ts:8  State names Row of "./internal/rows.ts"'
      ])
    })
  )

  it.effect(
    "classifies a canonical executable host with no source exports as a program",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const folder = "packages/briefings/host"
      const manifest = {
        name: "@t/briefing-host",
        exports: { "./package.json": "./package.json" },
        beep: { family: "context", context: "briefings", layer: "host" }
      }
      const source: Tree = {
        [`${folder}/src/bin.main.ts`]: 'import { serve } from "./Briefing.mcp.ts"\nserve()\n',
        [`${folder}/src/Briefing.mcp.ts`]: "export const serve = () => undefined\n"
      }
      const inspect = (bin: string) =>
        inTree(
          { ...source, [`${folder}/package.json`]: json({ ...manifest, bin: { briefings: bin } }) },
          report(only("unexported-public"))
        )
      const program = yield* inspect("./src/bin.main.ts")
      expect(A.filter(printed(program), Str.startsWith("out: unexported-public "))).toEqual([])
      const other = yield* inspect("./src/nested/bin.main.ts")
      expect(A.filter(printed(other), Str.startsWith("out: unexported-public "))).toHaveLength(2)
      const aliased = yield* inTree(
        {
          ...source,
          [`${folder}/package.json`]: json({
            ...manifest,
            bin: { briefings: "./src/bin.main.ts" },
            exports: { "./package.json": "./src/Briefing.mcp.ts" }
          })
        },
        report(only("unexported-public"))
      )
      expect(A.filter(printed(aliased), Str.startsWith("out: unexported-public "))).toHaveLength(1)
    })
  )

  it.effect(
    "a null entry closes an internal folder to a pattern key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const closed: Tree = {
        "packages/lib/package.json": json({
          name: "@t/lib",
          exports: { "./*.value": "./src/*.value.ts", "./internal/*": null }
        }),
        "packages/lib/src/Open.value.ts": "export const open = 1\n",
        "packages/lib/src/internal/identity.ts": identity,
        "packages/lib/src/internal/Hidden.value.ts": "export const hidden = 1\n"
      }
      const said = yield* inTree(closed, report(everything))
      expect(A.filter(printed(said), Str.includes("-internal  "))).toEqual([])
      const opened = yield* inTree(
        {
          ...closed,
          "packages/lib/package.json": json({ name: "@t/lib", exports: { "./*.value": "./src/*.value.ts" } })
        },
        report(only("reachable-internal"))
      )
      expect(printed(opened)).toEqual([
        "out: internals:check  read 1 workspaces, 3 files: 1 public, 2 internal, 0 test, 0 vendored, 0 generated",
        "out: internals:check  reachable-internal: 1",
        "out: reachable-internal  packages/lib  packages/lib/src/internal/Hidden.value.ts:1  ./*.value opens it as ./internal/Hidden.value"
      ])
    })
  )

  it.effect(
    "prints a line for each workspace and each file when asked, a vendored file as vendored",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        {
          "packages/lib/package.json": json({
            name: "@t/lib",
            exports: { "./Open": "./src/Open.ts", "./internal/*": null }
          }),
          "packages/lib/src/Open.ts":
            '// Vendored from beep-effect packages/lib/src/Open.ts\nexport * from "./internal/identity.ts"\n',
          "packages/lib/src/internal/identity.ts": identity,
          "packages/lib/src/internal/generated/Made.ts": "export const made = 1\n",
          "packages/lib/test/Open.test.ts": "export const seen = 1\n"
        },
        report({ rule: O.none(), workspaces: true, files: true })
      )
      expect(printed(said)).toEqual([
        "out: internals:check  read 1 workspaces, 4 files: 0 public, 1 internal, 1 test, 1 vendored, 1 generated",
        "out: internals:check  barrel: 1 (1 vendored)",
        "out: internals:check  reexported-internal: 1 (1 vendored)",
        'out: barrel  packages/lib  packages/lib/src/Open.ts:2  export * from "./internal/identity.ts"  (vendored)',
        'out: reexported-internal  packages/lib  packages/lib/src/Open.ts:2  re-exports from "./internal/identity.ts"  (vendored)',
        "out: workspace  packages/lib  2 keys, 0 pattern, 1 null, 4 files: 0 public, 1 internal, 1 test, 1 vendored, 1 generated",
        "out: file  vendored  packages/lib/src/Open.ts",
        "out: file  generated  packages/lib/src/internal/generated/Made.ts",
        "out: file  internal  packages/lib/src/internal/identity.ts",
        "out: file  test  packages/lib/test/Open.test.ts"
      ])
    })
  )
})

describe("an export key, resolved as Node resolves it", () => {
  it("a pattern's star takes a slash, and at least one character", () => {
    expect(captureOf({ pattern: "./*.value", text: "./Review/Row.value" })).toEqual(O.some("Review/Row"))
    expect(captureOf({ pattern: "./*.value", text: "./.value" })).toEqual(O.none())
    expect(captureOf({ pattern: "./Thing", text: "./Thing" })).toEqual(O.none())
  })

  it("the key with the longest text before its star wins, and a null target opens nothing", () => {
    const exports = { "./*.value": "./src/*.value.ts", "./internal/*": null, "./Thing": "./src/Thing.ts" }
    expect(openedBy({ exports, subpath: "./Row.value" })).toEqual(O.some(["./src/Row.value.ts"]))
    expect(openedBy({ exports, subpath: "./internal/Row.value" })).toEqual(O.none())
    expect(openedBy({ exports, subpath: "./Thing" })).toEqual(O.some(["./src/Thing.ts"]))
    expect(openedBy({ exports, subpath: "./Other" })).toEqual(O.none())
  })

  it("a file's ways in are the keys that open it once a null entry has had its say", () => {
    const open = { "./*.value": "./src/*.value.ts" }
    expect(waysInto({ exports: open, within: "src/internal/Row.value.ts" })).toEqual([
      { key: "./*.value", subpath: "./internal/Row.value" }
    ])
    expect(waysInto({ exports: { ...open, "./internal/*": null }, within: "src/internal/Row.value.ts" })).toEqual([])
    expect(waysInto({ exports: { "./Types": { types: "./src/Types.ts" } }, within: "src/Types.ts" })).toEqual([
      { key: "./Types", subpath: "./Types" }
    ])
  })

  it("a name under internal/ is camelCase, or it is named for what it is instead", () => {
    expect(nameFormOf("src/internal/rows.ts")).toEqual(O.none())
    expect(nameFormOf("src/internal/TestAccounts.ts")).toEqual(O.some("PascalCase"))
    expect(nameFormOf("src/internal/People.atoms.ts")).toEqual(O.some("a kind ending (.atoms)"))
    expect(nameFormOf("src/internal/kebab-case.ts")).toEqual(O.some("neither camelCase nor PascalCase"))
  })
})
