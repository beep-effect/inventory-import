/**
 * Changing a re-export changes the meaning of a link even when the reader's module
 * and its documentation have identical bytes.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as TestConsole from "effect/testing/TestConsole"

import { vi } from "vitest"

import { Repo } from "../src/Repo.service.ts"
import { checkChanged } from "../src/commands/Check/CheckChanged.command.ts"
import { checkCompanions } from "../src/commands/Laws/DocCompanionLinks.task.ts"
import { documentationLaw, documentationLedgers } from "../src/commands/Laws/DocLaw.task.ts"
import { firstStageTree } from "./support/firstStage.ts"
import { inGitTree, json } from "./support/tree.ts"

const containsText = (text: string) => (line: unknown) => P.isString(line) && Str.includes(text)(line)

const reader = "packages/fixture/src/Account.ts"
const target = "packages/fixture/src/Target.ts"
const config = json({ compilerOptions: { noLib: true, types: [], moduleResolution: "bundler", module: "esnext" } })
const source = (path: string) => `
import type { Input } from "${path}"
declare class Base {
  static readonly ast: unknown
  static readonly Rebuild: unknown
  static readonly DecodingServices: never
  static readonly EncodingServices: never
}
/**
 * An account.
 *
 * @see {@link Input.Encoded} for the supplied fields.
 */
export class Account extends Base {}
export declare namespace Account {
  /**
   * Supplied fields.
   *
   * @see {@link Account} for the schema that derives the key.
   */
  export interface Encoded { readonly email: string }
}
`

const tree = {
  "packages/fixture/package.json": json({ name: "@fixture/docs", type: "module", scripts: { "docs:model": "model" } }),
  "packages/fixture/tsconfig.json": config,
  [reader]: source("./Relay"),
  "packages/fixture/src/Relay.ts": "export type { Input } from './Target'",
  [target]: "export declare namespace Input { export type Encoded = string }"
}

describe("companion link callers", () => {
  it.effect("compares the resolved identity in both scopes and refreshes an unchanged reader", () =>
    inGitTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        const focused = checkCompanions(O.some([target]))
        const full = checkCompanions(O.none())
        const before = yield* focused
        const beforeFull = yield* full
        expect(before).toEqual(beforeFull)
        expect(before.missing).toMatchObject([
          {
            file: reader,
            code: "missing-companion-link",
            direction: "schema-to-encoded",
            expected: "@fixture/docs/Account.Account.Encoded",
            actual: [
              {
                resolution: {
                  apiId: "NamespaceDeclaration:Type:@fixture/docs/Target.Input.Encoded",
                  apiFqn: "@fixture/docs/Target.Input.Encoded"
                }
              }
            ]
          }
        ])
        yield* repo.write(repo.join(repo.root, target), "export { Account as Input } from './Account'")
        const after = yield* focused
        const afterFull = yield* full
        expect(after).toEqual(afterFull)
        expect(after.missing).toEqual([])
        expect(after.deferred).toEqual([])
      })
    )
  )

  it.effect("defers a foreign declaration until the target owner supplies its record", () =>
    inGitTree(
      {
        ...tree,
        [reader]: source("../../other/src/Foreign"),
        "packages/other/package.json": json({ name: "@fixture/other", type: "module" }),
        "packages/other/tsconfig.json": config,
        "packages/other/src/Foreign.ts": "export declare namespace Input { export type Encoded = string }"
      },
      Effect.gen(function* () {
        const local = yield* checkCompanions(O.some([reader]))
        expect(local.deferred).toHaveLength(1)
        expect(local.missing).toEqual([])
        const full = yield* checkCompanions(O.none())
        expect(full.deferred).toEqual([])
        expect(full.missing).toMatchObject([{ direction: "schema-to-encoded", file: reader }])
      })
    )
  )
})

layer(TestConsole.layer)("companion diagnostics through the commands", (it) => {
  it.effect("reports unavailable advisory evidence after strict findings pass", () =>
    inGitTree(
      {
        ...tree,
        "packages/fixture/test/Broken.ts": "export const broken =",
        "packages/fixture/.data/docs/doc-links.json": json({ files: [reader, target], places: [] })
      },
      Effect.gen(function* () {
        yield* documentationLedgers({ law: O.some("doc-links"), list: false })
        const warnings = yield* TestConsole.warnLines
        expect(A.some(warnings, containsText("doc-links companions unavailable"))).toBe(true)
      })
    )
  )

  it.effect("prints the same location, direction and target for a changed reader and a workspace run", () =>
    inGitTree(
      {
        ...firstStageTree,
        ...tree,
        "bin/turbo": "#!/bin/sh\nexit 0\n",
        "packages/fixture/.data/docs/doc-links.json": json({ files: [reader, target], places: [] })
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        expect((yield* repo.run("git", ["update-ref", "refs/remotes/origin/main", "main"])).code).toBe(0)
        yield* repo.write(repo.join(repo.root, reader), `${tree[reader]}\n`)
        const bin = repo.join(repo.root, "bin")
        expect((yield* repo.run("chmod", ["+x", repo.join(bin, "turbo")])).code).toBe(0)
        const path = yield* Config.String("PATH")
        const lines = Effect.map(TestConsole.logLines, A.filter(containsText("missing-companion-link")))
        const compareCommands = Effect.gen(function* () {
          yield* checkChanged({ base: O.none(), stage: "first", args: [] })
          const local = yield* lines
          expect(local).toHaveLength(1)
          expect(local[0]).toContain("schema-to-encoded")
          yield* documentationLaw("doc-links")({ local: false, list: true })
          const combined = yield* lines
          expect(combined).toEqual([...local, ...local])
        })
        yield* Effect.acquireUseRelease(
          Effect.sync(() => {
            vi.stubEnv("PATH", `${bin}:${path}`)
          }),
          () => compareCommands,
          () =>
            Effect.sync(() => {
              vi.unstubAllEnvs()
            })
        )
      })
    )
  )
})
