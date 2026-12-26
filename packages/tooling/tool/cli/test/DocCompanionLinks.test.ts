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
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as TestConsole from "effect/testing/TestConsole"

import { Project } from "ts-morph"
import { vi } from "vitest"

import { CheckFailed, RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { checkChanged } from "../src/commands/Check/CheckChanged.command.ts"
import { DocExtractorLive, inventorySession } from "../src/commands/Docs/DocExtract.service.ts"
import { companionBatches, companionBatchesWith } from "../src/commands/Docs/DocInventory.task.ts"
import { checkCompanions, workspaceCompanions } from "../src/commands/Laws/DocCompanionLinks.task.ts"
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

/** What the model pass leaves for the links law, with no record and no link: the companion check then runs alone. */
const emptyModel = {
  "packages/fixture/.data/docs/targets.json": "[]",
  "packages/fixture/.data/docs/model.json": json({
    version: 1,
    generatedBy: "@beep/repo-cli",
    generatedAt: "2000-01-01T00:00:00.000Z",
    inputHash: null,
    signatures: "Overloads",
    modules: [],
    apis: []
  })
}

describe("companion link callers", () => {
  it.effect("matches every separate-project inventory item before and after changing the link target", () =>
    inGitTree(
      {
        ...tree,
        "tsconfig.config.json": config,
        "build.js": "export const build = 1",
        "packages/fixture/tsconfig.test.json": json({ extends: "./tsconfig.json", include: ["src"] }),
        "packages/fixture/test/Read.test.ts": "export const example = 2"
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        const extractor = yield* Layer.build(DocExtractorLive)
        const compare = Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo | Scope.Scope> {
          const changed = O.none<ReadonlyArray<string>>()
          const legacy = yield* companionBatchesWith({
            changed,
            compile: ({ config, roots }) => {
              const project = new Project({
                tsConfigFilePath: config,
                skipAddingFilesFromTsConfig: true,
                compilerOptions: { allowJs: true, noEmit: true }
              })
              for (const file of roots) project.addSourceFileAtPathIfExists(file)
              return project.getProgram().compilerObject
            }
          }).pipe(Effect.provideContext(extractor))
          const shared = yield* companionBatches(changed).pipe(Effect.provideContext(extractor))
          expect(shared).toEqual(legacy)
          // A scan too large to keep its parsed files parses them again for the next group, and reads the same.
          const compile = yield* inventorySession({ root: repo.root, parsedFiles: 0 })
          const released = yield* companionBatchesWith({ changed, compile }).pipe(Effect.provideContext(extractor))
          expect(released).toEqual(legacy)
          expect(A.flatMap(shared, (batch) => batch.directions)).toHaveLength(2)
          expect(A.flatMap(shared, (batch) => A.map(batch.files, (item) => item.file))).toEqual(
            expect.arrayContaining(["build.js", "packages/fixture/test/Read.test.ts"])
          )
        })
        yield* compare()
        yield* repo.write(repo.join(repo.root, target), "export { Account as Input } from './Account'")
        yield* compare()
      })
    )
  )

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

const complete = Str.replace("Input.Encoded", "Account.Encoded")(tree[reader])
const reversed = Str.replace(" * @see {@link Account} for the schema that derives the key.", " *")(complete)

// Each shape a leading link can take: imported under another name, wrapped onto the next line, written through a
// namespace, named only by a sibling package's barrel, followed by a second link, and pointing at the wrong type.
const shapes = {
  "packages/fixture/src/Shapes.ts": `
import type { Account as Renamed } from "./Account"
import * as Accounts from "./Account"
declare class Base {
  static readonly ast: unknown
  static readonly Rebuild: unknown
  static readonly DecodingServices: never
  static readonly EncodingServices: never
}
/**
 * Wrapped.
 *
 * @see {@link
 * Wrapped.Encoded} for the supplied fields.
 */
export class Wrapped extends Base {}
export declare namespace Wrapped {
  /**
   * Supplied fields.
   *
   * @see {@link Wrapped} for the schema, unlike {@link Renamed}.
   * @see {@link Wrapped} for the same schema again.
   */
  export interface Encoded { readonly email: string }
}
/**
 * Wrong target.
 *
 * @see {@link Renamed.Encoded} for the supplied fields.
 */
export class Wrong extends Base {}
export declare namespace Wrong {
  /**
   * Supplied fields.
   *
   * @see {@link Accounts.Account} for another schema.
   * @see plain words that name {@link Wrong} too late.
   */
  export interface Encoded { readonly email: string }
}
`,
  "packages/other/package.json": json({ name: "@fixture/other", type: "module" }),
  "packages/other/tsconfig.json": config,
  "packages/other/src/index.ts": "export * from '../../fixture/src/Shapes'"
}

describe("links tied only where a direction needs them", () => {
  it.effect("finds in the workspace what a scan that ties every link finds", () =>
    inGitTree(
      { ...tree, [reader]: complete, ...shapes },
      Effect.gen(function* () {
        const code = A.filter(R.keys({ ...tree, ...shapes }), Str.endsWith(".ts"))
        const every = yield* checkCompanions(O.some(code))
        const leading = yield* checkCompanions(O.none())
        expect(leading).toEqual(every)
        expect(leading.deferred).toEqual([])
        expect(A.map(leading.missing, (gap) => [gap.from, gap.direction])).toEqual([
          ["NamespaceDeclaration:Type:@fixture/docs/Shapes.Wrong.Encoded", "encoded-to-schema"],
          ["RootDeclaration:Value:@fixture/docs/Shapes.Wrong", "schema-to-encoded"]
        ])
        expect(leading.missing).toMatchObject([
          { actual: [{ target: "Accounts.Account", resolution: { apiFqn: "@fixture/docs/Account.Account" } }] },
          { actual: [{ target: "Renamed.Encoded", resolution: { apiFqn: "@fixture/docs/Account.Account.Encoded" } }] }
        ])
        expect(leading.duplicates).toMatchObject([{ expected: "@fixture/docs/Shapes.Wrapped" }])
      })
    )
  )
})

describe("absolute companion gate", () => {
  it.effect("rejects an unchanged missing direction and accepts its repair without a main ref", () =>
    inGitTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        const renamed = yield* repo.run("git", ["branch", "-m", "main", "other"])
        expect(renamed.code).toBe(0)
        const file = repo.join(repo.root, reader)
        const existing = yield* Effect.flip(workspaceCompanions(false))
        expect(CheckFailed.is(existing)).toBe(true)
        yield* repo.write(file, complete)
        yield* workspaceCompanions(false)
        yield* repo.write(file, reversed)
        const fresh = yield* Effect.flip(workspaceCompanions(false))
        expect(CheckFailed.is(fresh)).toBe(true)
      })
    )
  )

  it.effect("leaves frozen deployed callers out but checks the same pair in a neighboring folder", () =>
    inGitTree(
      {
        ...tree,
        [reader]: complete,
        "package.json": json({ name: "root", workspaces: ["packages/*", "apps/*"] }),
        "apps/inventory/package.json": json({ name: "@fixture/inventory", type: "module" }),
        "apps/inventory/tsconfig.json": config,
        "apps/inventory/test/server/supported/Account.ts": reversed
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* workspaceCompanions(false)
        const sibling = "apps/inventory/test/server/supported-next/Account.ts"
        yield* repo.write(repo.join(repo.root, sibling), reversed)
        const scan = yield* checkCompanions(O.none())
        expect(scan.missing).toMatchObject([{ file: sibling, direction: "encoded-to-schema" }])
        const failure = yield* Effect.flip(workspaceCompanions(false))
        expect(CheckFailed.is(failure)).toBe(true)
      })
    )
  )

  it.effect("refuses renamed schemas and a new pair with no written links", () =>
    inGitTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        const file = repo.join(repo.root, reader)
        yield* repo.write(file, Str.replaceAll("Account", "Customer")(tree[reader]))
        const renamed = yield* Effect.flip(workspaceCompanions(false))
        expect(CheckFailed.is(renamed)).toBe(true)
        yield* repo.write(file, complete)
        yield* repo.write(
          repo.join(repo.root, "packages/fixture/src/New.ts"),
          Str.replaceAll(/.*@see.*\n/g, "")(tree[reader])
        )
        const added = yield* Effect.flip(workspaceCompanions(false))
        expect(CheckFailed.is(added)).toBe(true)
      })
    )
  )

  it.effect("rejects an Encoded candidate whose imported schema base cannot be resolved", () =>
    inGitTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        const file = "packages/fixture/src/Unknown.ts"
        yield* repo.write(
          repo.join(repo.root, file),
          `
        import { Missing } from "./absent"
        export class Unknown extends Missing {}
        export declare namespace Unknown { export type Encoded = string }
      `
        )
        const failure = yield* Effect.flip(workspaceCompanions(false))
        expect(RepoError.is(failure)).toBe(true)
        expect(failure.message).toContain("companion-type")
        expect(failure.message).toContain("Unknown.ts")
      })
    )
  )
})

layer(TestConsole.layer)("companion diagnostics through the commands", (it) => {
  it.effect("refuses unreadable workspace inputs even when strict findings pass", () =>
    inGitTree(
      {
        ...tree,
        "packages/fixture/test/Broken.ts": "export const broken =",
        ...emptyModel
      },
      Effect.gen(function* () {
        const failure = yield* Effect.flip(documentationLedgers({ law: O.some("doc-links"), list: false }))
        expect(RepoError.is(failure)).toBe(true)
        if (RepoError.is(failure)) expect(failure.path).toContain("Broken.ts")
      })
    )
  )

  it.effect("prints the same location, direction and target for a changed reader and a workspace run", () =>
    inGitTree(
      {
        ...firstStageTree,
        ...tree,
        "bin/turbo": "#!/bin/sh\nexit 0\n",
        ...emptyModel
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
          const failure = yield* Effect.flip(documentationLaw("doc-links")({ local: false, list: true }))
          expect(CheckFailed.is(failure)).toBe(true)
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
