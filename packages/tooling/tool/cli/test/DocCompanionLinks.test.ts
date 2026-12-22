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
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as TestConsole from "effect/testing/TestConsole"

import { vi } from "vitest"

import { CheckFailed, RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { checkChanged } from "../src/commands/Check/CheckChanged.command.ts"
import { workspaceCompanions } from "../src/commands/Laws/DocCompanionBase.task.ts"
import { checkCompanions } from "../src/commands/Laws/DocCompanionLinks.task.ts"
import { documentationLaw, documentationLedgers } from "../src/commands/Laws/DocLaw.task.ts"
import { firstStageTree } from "./support/firstStage.ts"
import { inGitTree, inTree, json, onMain } from "./support/tree.ts"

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

const complete = Str.replace("Input.Encoded", "Account.Encoded")(tree[reader])
const reversed = Str.replace(" * @see {@link Account} for the schema that derives the key.", " *")(complete)

const refusedComparison = (name: string) => (value: string) =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      vi.stubEnv(name, value)
    }),
    () => Effect.flip(workspaceCompanions(false)),
    () =>
      Effect.sync(() => {
        vi.unstubAllEnvs()
      })
  )

describe("companion regression gate", () => {
  it.effect("allows old debt after a line shift but refuses a different missing direction", () =>
    inGitTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        const file = repo.join(repo.root, reader)
        yield* repo.write(file, `\n\n${tree[reader]}`)
        yield* workspaceCompanions(false)
        yield* repo.write(file, reversed)
        const failure = yield* Effect.flip(workspaceCompanions(false))
        expect(CheckFailed.is(failure)).toBe(true)
        yield* repo.write(file, complete)
        yield* workspaceCompanions(false)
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

  it.effect("treats a moved module as a new obligation and releases the comparison tree on failure", () =>
    inGitTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        const before = yield* repo.run("git", ["worktree", "list", "--porcelain"])
        const move = yield* repo.run("git", ["mv", reader, "packages/fixture/src/Moved.ts"])
        expect(move.code).toBe(0)
        const moved = yield* refusedComparison("GIT_INDEX_FILE")(repo.join(repo.root, ".git/index"))
        expect(CheckFailed.is(moved)).toBe(true)
        const after = yield* repo.run("git", ["worktree", "list", "--porcelain"])
        expect(after.stdout).toEqual(before.stdout)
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

  it.effect("refuses a comparison commit whose missing workspace would select the enclosing checkout", () =>
    inTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        const manifest = repo.join(repo.root, "package.json")
        const original = yield* repo.text(manifest)
        yield* repo.write(manifest, json({ name: "old" }))
        yield* onMain()
        yield* repo.write(manifest, original)
        const failure = yield* refusedComparison("TMPDIR")(repo.root)
        expect(RepoError.is(failure)).toBe(true)
        expect(failure.message).toContain("no workspace manifest")
      })
    )
  )

  it.effect("compares a dependency with an optional peer installed only in the proposal", () =>
    inGitTree(
      {
        ...tree,
        ".gitignore": "node_modules/\n",
        [reader]: `import "../../../vendor/adapter"\n${complete}`,
        "vendor/adapter.d.ts": "export type { Peer } from 'optional-peer'"
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.write(repo.join(repo.root, "node_modules/optional-peer/index.d.ts"), "export type Peer = string")
        yield* workspaceCompanions(false)
      })
    )
  )

  it.effect("refuses declarations borrowed from the surrounding checkout", () =>
    inGitTree(
      R.set(tree, reader, source("outer-only")),
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.write(repo.join(repo.root, "node_modules/outer-only/index.d.ts"), tree[target])
        const failure = yield* refusedComparison("TMPDIR")(repo.root)
        expect(RepoError.is(failure)).toBe(true)
        expect(failure.message).toContain("Compiler input outside the workspace")
      })
    )
  )

  it.effect("refuses a missing comparison ref instead of accepting an empty baseline", () =>
    inGitTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        const renamed = yield* repo.run("git", ["branch", "-m", "main", "other"])
        expect(renamed.code).toBe(0)
        const failure = yield* Effect.flip(workspaceCompanions(false))
        expect(RepoError.is(failure)).toBe(true)
        if (RepoError.is(failure)) expect(failure.message).toContain("neither origin/main nor main")
      })
    )
  )
})

layer(TestConsole.layer)("companion diagnostics through the commands", (it) => {
  it.effect("refuses unreadable comparison inputs even when strict findings pass", () =>
    inGitTree(
      {
        ...tree,
        "packages/fixture/test/Broken.ts": "export const broken =",
        "packages/fixture/.data/docs/doc-links.json": json({ files: [reader, target], places: [] })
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
