import { describe, expect, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import type { DepsFinding, PackageManager } from "../src/commands/Deps/Deps.task.ts"
import {
  DepsFinding as DepsFindingSchema,
  SyncpackFile,
  asksIn,
  dependencyVersion,
  depsUpdate,
  heldBecause,
  newerThan,
  versionOf,
  writtenAs
} from "../src/commands/Deps/Deps.task.ts"
import { lines } from "./support/sync.ts"
import type { Tree, TreeResult } from "./support/tree.ts"
import { inTree, json, printed } from "./support/tree.ts"

// A registry that answers from a table, and an install that writes a lockfile from every package.json of the
// workspaces as it is when the install runs, as bun does: no network, nothing installed. A test then sees in
// bun.lock what the install was given. A failing install still writes its lockfile first, as a half-finished one can.
const lockOf = Effect.gen(function* () {
  const repo = yield* Repo
  const workspaces = yield* repo.workspaces
  const files = A.prepend(
    A.map(workspaces, (workspace) => repo.join(workspace.dir, "package.json")),
    repo.join(repo.root, "package.json")
  )
  const texts = yield* Effect.forEach(
    files,
    (file) => Effect.map(repo.text(file), (text) => `${repo.relative(file, repo.root)} ${text}`),
    { concurrency: 1 }
  )
  yield* repo.write(repo.join(repo.root, "bun.lock"), A.join(texts, ""))
})
type RegistryOptions = { readonly installCode?: number }

const registry: {
  (options: RegistryOptions): (newest: Record<string, string>) => PackageManager
  (newest: Record<string, string>, options: RegistryOptions): PackageManager
} = dual(2, (newest: Record<string, string>, { installCode = 0 }: RegistryOptions): PackageManager => ({
  newest: (name) => Effect.succeed(R.get(newest, name)),
  install: Effect.gen(function* () {
    yield* lockOf
    return { code: installCode, output: "error: lockfile had changes\nline two" }
  })
}))

const held = json({
  updateGroups: [
    {
      label: "Patched at install: it moves by hand. To move: `bun run tool:repin -- main`, then the full check",
      dependencies: ["typescript", "@tool/**"],
      isIgnored: true
    },
    { label: "A group that only limits how far", dependencies: ["react"], target: "minor" }
  ]
})

type ManifestOptions = { readonly extra?: ReadonlyArray<string> }

const manifest: {
  (vitest: string, options: ManifestOptions): (effect: string) => string
  (effect: string, vitest: string, options: ManifestOptions): string
} = dual(3, (effect: string, vitest: string, { extra = [] }: ManifestOptions): string =>
  lines([
    "{",
    '  "name": "@x/kernel",',
    '  "dependencies": {',
    '    "@x/schema": "workspace:*",',
    `    "effect": "${effect}"${A.isReadonlyArrayEmpty(extra) ? "" : ","}`,
    ...extra,
    "  },",
    '  "devDependencies": {',
    `    "@effect/vitest": "${effect}",`,
    '    "@tool/patcher": "0.70.0",',
    '    "typescript": "~7.0.2",',
    `    "vitest": "${vitest}",`,
    '    "xlsx": "https://cdn.example.test/xlsx-0.20.3.tgz"',
    "  }",
    "}"
  ])
)

const tree = (extra: ReadonlyArray<string> = []): Tree => ({
  "package.json": lines([
    "{",
    '  "name": "root",',
    '  "workspaces": ["packages/*"],',
    '  "devDependencies": {',
    '    "typescript": "~7.0.2"',
    "  }",
    "}"
  ]),
  ".syncpackrc.json": held,
  "packages/kernel/package.json": manifest("4.1.4", "^5.1.0", { extra }),
  "packages/schema/package.json": json({ name: "@x/schema", dependencies: { effect: "4.1.4" } }),
  "README.md": "Effect 4.1.4\n",
  "bun.lock": "the lockfile before\n"
})

const newest = {
  effect: "4.1.5",
  "@effect/vitest": "4.1.5",
  vitest: "5.2.0",
  typescript: "8.0.0",
  "@tool/patcher": "0.73.2"
}

type DepsRun = {
  readonly first: Report
  readonly second: Report
  readonly files: Readonly<Record<string, string>>
  readonly installed: boolean
  readonly lock: string
}

const run: {
  (
    packages: PackageManager,
    mode: "Write" | "DryRun",
    read: ReadonlyArray<string>
  ): (files: Tree) => TreeResult<DepsRun, RepoError, Repo>
  (
    files: Tree,
    packages: PackageManager,
    mode: "Write" | "DryRun",
    read: ReadonlyArray<string>
  ): TreeResult<DepsRun, RepoError, Repo>
} = dual(
  4,
  (
    files: Tree,
    packages: PackageManager,
    mode: "Write" | "DryRun",
    read: ReadonlyArray<string>
  ): TreeResult<DepsRun, RepoError, Repo> =>
    inTree(
      files,
      Effect.gen(function* () {
        const repo = yield* Repo
        const first = yield* Effect.map(depsUpdate(mode, packages), render(DepsFindingSchema.depsSentence))
        const second = yield* Effect.map(depsUpdate(mode, packages), render(DepsFindingSchema.depsSentence))
        const texts = yield* Effect.forEach(
          read,
          (file) => Effect.map(repo.text(repo.join(repo.root, file)), (text) => [file, text] as const),
          { concurrency: 1 }
        )
        const lock = yield* repo.text(repo.join(repo.root, "bun.lock"))
        return { first, second, files: R.fromEntries(texts), installed: lock !== "the lockfile before\n", lock }
      })
    )
)

describe("deps update", () => {
  it.effect(
    "a dry run says what would move and what is held with its reason, and writes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* run(tree(), registry(newest, {}), "DryRun", ["packages/kernel/package.json"])
      expect(printed(result.first)).toEqual([
        "out: deps:update  3 package.json files, 6 dependencies: 3 to move, 2 held, 1 not compared (nothing written)",
        "out:   held  @tool/patcher 0.70.0 (newest 0.73.2)",
        "out:   held  typescript ~7.0.2 (newest 8.0.0)",
        "out:         why: Patched at install: it moves by hand.",
        "out:         to move: `bun run tool:repin -- main`, then the full check",
        "out:   skip  xlsx https://cdn.example.test/xlsx-0.20.3.tgz: not written as a version the registry can be asked about",
        "out:   move   @effect/vitest 4.1.4 -> 4.1.5 (1 package.json)",
        "out:   move   effect 4.1.4 -> 4.1.5 (2 package.json files)",
        "out:   move   vitest ^5.1.0 -> ^5.2.0 (1 package.json)"
      ])
      expect(result.first.failed).toBe(false)
      expect(result.files["packages/kernel/package.json"]).toBe(manifest("4.1.4", "^5.1.0", {}))
      expect(result.installed).toBe(false)
      expect(printed(result.second)).toEqual(printed(result.first))
    })
  )

  it.effect(
    "writes every package.json, installs, brings the documents along, and a second run moves nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* run(tree(), registry(newest, {}), "Write", [
        "packages/kernel/package.json",
        "packages/schema/package.json",
        "package.json",
        "README.md"
      ])
      expect(printed(result.first)).toEqual([
        "out: deps:update  3 package.json files, 6 dependencies: 3 moved, 2 held, 1 not compared",
        "out:   held  @tool/patcher 0.70.0 (newest 0.73.2)",
        "out:   held  typescript ~7.0.2 (newest 8.0.0)",
        "out:         why: Patched at install: it moves by hand.",
        "out:         to move: `bun run tool:repin -- main`, then the full check",
        "out:   skip  xlsx https://cdn.example.test/xlsx-0.20.3.tgz: not written as a version the registry can be asked about",
        "out:   moved  @effect/vitest 4.1.4 -> 4.1.5 (1 package.json)",
        "out:   moved  effect 4.1.4 -> 4.1.5 (2 package.json files)",
        "out:   moved  vitest ^5.1.0 -> ^5.2.0 (1 package.json)",
        "out: version-sync  wrote 1 place in 1 file",
        "out:   README.md:1  Effect's version, from the `effect` the package.json files state: 4.1.4 -> 4.1.5",
        "out: deps:update  bun install ran: bun.lock and node_modules follow the new versions"
      ])
      expect(result.files).toEqual({
        "packages/kernel/package.json": manifest("4.1.5", "^5.2.0", {}),
        "packages/schema/package.json": json({ name: "@x/schema", dependencies: { effect: "4.1.5" } }),
        "package.json": tree()["package.json"],
        "README.md": "Effect 4.1.5\n"
      })
      expect(result.installed).toBe(true)
      expect(printed(result.second)).toEqual([
        "out: deps:update  3 package.json files, 6 dependencies: 0 moved, 2 held, 1 not compared",
        "out:   held  @tool/patcher 0.70.0 (newest 0.73.2)",
        "out:   held  typescript ~7.0.2 (newest 8.0.0)",
        "out:         why: Patched at install: it moves by hand.",
        "out:         to move: `bun run tool:repin -- main`, then the full check",
        "out:   skip  xlsx https://cdn.example.test/xlsx-0.20.3.tgz: not written as a version the registry can be asked about"
      ])
    })
  )

  it.effect(
    "Effect and its packages move to one version or not at all",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const behind = { ...newest, "@effect/vitest": "4.1.4" }
      const result = yield* run(tree(), registry(behind, {}), "Write", ["packages/kernel/package.json"])
      expect(printed(result.first)).toEqual([
        "out: deps:update  3 package.json files, 6 dependencies: 1 moved, 2 held, 1 not compared",
        "out:   held  @tool/patcher 0.70.0 (newest 0.73.2)",
        "out:   held  typescript ~7.0.2 (newest 8.0.0)",
        "out:         why: Patched at install: it moves by hand.",
        "out:         to move: `bun run tool:repin -- main`, then the full check",
        "out:   skip  xlsx https://cdn.example.test/xlsx-0.20.3.tgz: not written as a version the registry can be asked about",
        "out:   wait  effect and the @effect/* packages released with it are not at one newest version (@effect/vitest 4.1.4, effect 4.1.5): none of them moves until they are",
        "out:   moved  vitest ^5.1.0 -> ^5.2.0 (1 package.json)",
        "out: version-sync OK  2 places agree with what they are derived from",
        "out: deps:update  bun install ran: bun.lock and node_modules follow the new versions"
      ])
      expect(result.files["packages/kernel/package.json"]).toBe(manifest("4.1.4", "^5.2.0", {}))
    })
  )

  it.effect(
    "a dependency the registry does not know, and one already newer than its newest, stay",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* run(
        tree(['    "left-alone": "2.0.0-beta.3",', '    "unknown-here": "^1.0.0"']),
        registry({ "left-alone": "1.9.0" }, {}),
        "DryRun",
        []
      )
      expect(printed(result.first)).toEqual([
        "out: deps:update  3 package.json files, 8 dependencies: 0 to move, 2 held, 5 not compared (nothing written)",
        "out:   held  @tool/patcher 0.70.0",
        "out:   held  typescript ~7.0.2",
        "out:         why: Patched at install: it moves by hand.",
        "out:         to move: `bun run tool:repin -- main`, then the full check",
        "out:   skip  @effect/vitest 4.1.4: the registry named no newest version for it",
        "out:   skip  effect 4.1.4: the registry named no newest version for it",
        "out:   skip  unknown-here ^1.0.0: the registry named no newest version for it",
        "out:   skip  vitest ^5.1.0: the registry named no newest version for it",
        "out:   skip  xlsx https://cdn.example.test/xlsx-0.20.3.tgz: not written as a version the registry can be asked about"
      ])
    })
  )

  it.effect(
    "a registry that answers for nothing is said, and nothing is written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | ReadonlyArray<DepsFinding>> {
      const error = yield* inTree(tree(), Effect.flip(depsUpdate("Write", registry({}, {}))))
      expect(error.message).toBe(
        "deps:update could not learn the newest version of any of the 5 dependencies it asked about: `bun info <name> version` answered for none. Is the registry reachable? Nothing was written"
      )
    })
  )

  it.effect(
    "the scratchpad is not read: its package.json and its own lockfile are the experiments'",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const scratch = json({ name: "@x/scratchpad", dependencies: { "left-pad": "^1.0.0" } })
      const result = yield* run(
        { ...tree(), "scratchpad/package.json": scratch, "scratchpad/bun.lock": "the scratchpad's own\n" },
        registry({ ...newest, "left-pad": "1.3.0" }, {}),
        "Write",
        ["scratchpad/package.json", "scratchpad/bun.lock"]
      )
      expect(A.filter(printed(result.first), Str.includes("left-pad"))).toEqual([])
      expect(printed(result.first)[0]).toBe(
        "out: deps:update  3 package.json files, 6 dependencies: 3 moved, 2 held, 1 not compared"
      )
      expect(result.files).toEqual({
        "scratchpad/package.json": scratch,
        "scratchpad/bun.lock": "the scratchpad's own\n"
      })
      // The root's install was made from the workspaces only.
      expect(result.lock).not.toContain("scratchpad")
    })
  )

  it.effect.each([
    {
      case: "cannot start",
      install: Effect.andThen(lockOf, RepoError.make({ path: "bun", message: "bun could not be started" })),
      ended: Cause.hasFails
    },
    { case: "is interrupted", install: Effect.andThen(lockOf, Effect.interrupt), ended: Cause.hasInterruptsOnly }
  ])(
    "an install that $case after the files were written puts every file back, the lockfile too",
    Effect.fnUntraced(function* ({ install, ended }): Effect.fn.Return<void, ReadonlyArray<DepsFinding> | RepoError> {
      const packages: PackageManager = {
        newest: registry(newest, {}).newest,
        install: Effect.as(install, { code: 0, output: "" })
      }
      const after = yield* inTree(
        tree(),
        Effect.gen(function* () {
          const repo = yield* Repo
          // How the run ended: the install's own failure, or its interruption, never a success.
          const cause = yield* depsUpdate("Write", packages).pipe(Effect.sandbox, Effect.flip)
          const read = (file: string) => repo.text(repo.join(repo.root, file))
          const kernel = yield* read("packages/kernel/package.json")
          const readme = yield* read("README.md")
          const lock = yield* read("bun.lock")
          return { cause, kernel, readme, lock }
        })
      )
      assertTrue(ended(after.cause), "the run did not end as its install did")
      expect(after.kernel).toBe(manifest("4.1.4", "^5.1.0", {}))
      expect(after.readme).toBe("Effect 4.1.4\n")
      expect(after.lock).toBe("the lockfile before\n")
    })
  )

  it.effect(
    "a lockfile there was none of before is removed when the install fails, not left half made",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const files = R.remove(tree(), "bun.lock")
      const after = yield* inTree(
        files,
        Effect.gen(function* () {
          const repo = yield* Repo
          const report = yield* Effect.map(
            depsUpdate("Write", registry(newest, { installCode: 1 })),
            render(DepsFindingSchema.depsSentence)
          )
          const lock = yield* repo.exists(repo.join(repo.root, "bun.lock"))
          return { report, lock }
        })
      )
      expect(after.report.failed).toBe(true)
      expect(after.lock).toBe(false)
    })
  )

  it.effect(
    "an install that fails puts every file back, the lockfile too, so a second run finds the same moves",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* run(tree(), registry(newest, { installCode: 1 }), "Write", [
        "packages/kernel/package.json",
        "packages/schema/package.json",
        "README.md"
      ])
      const failed =
        "err: deps:update FAIL  bun install did not finish, so the 4 files written (the package.json files, what version-sync brought along, bun.lock) are put back as they were. node_modules may be half installed: `bun install` puts it back. Fix what bun said, then run `bun run beep deps update` again. bun said:\nerror: lockfile had changes\nline two"
      expect(result.first.failed).toBe(true)
      expect(A.last(printed(result.first))).toEqual(O.some(failed))
      expect(result.files).toEqual({
        "packages/kernel/package.json": manifest("4.1.4", "^5.1.0", {}),
        "packages/schema/package.json": json({ name: "@x/schema", dependencies: { effect: "4.1.4" } }),
        "README.md": "Effect 4.1.4\n"
      })
      expect(result.lock).toBe("the lockfile before\n")
      // The second run is not a silent "0 moved": it finds the same three moves and tries again.
      expect(printed(result.second)[0]).toBe(
        "out: deps:update  3 package.json files, 6 dependencies: 3 moved, 2 held, 1 not compared"
      )
      expect(A.last(printed(result.second))).toEqual(O.some(failed))
    })
  )

  it("reads a held group's label as its reason and, after To move, what moves it", () => {
    expect(heldBecause("Pinned as one set. To move: `bun run beep vendor alchemy repin main`")).toEqual({
      reason: "Pinned as one set.",
      move: O.some("`bun run beep vendor alchemy repin main`")
    })
    expect(heldBecause("Patched at install")).toEqual({ reason: "Patched at install", move: O.none() })
  })

  it("decodes missing, blank, and compound hold labels without losing an explicitly empty move", () => {
    const config = SyncpackFile.decodeOption({
      updateGroups: [
        {},
        { label: " " },
        { label: " Wait. To move: " },
        { label: " Wait. To move: first To move: next " }
      ]
    })
    assertSome(
      O.map(config, (file) => A.map(file.updateGroups, (group) => group.label)),
      [
        { reason: "held in .syncpackrc.json, with no reason written", move: O.none() },
        { reason: "", move: O.none() },
        { reason: "Wait.", move: O.some("") },
        { reason: "Wait.", move: O.some("first To move: next") }
      ]
    )
  })

  const { parts: Version } = dependencyVersion
  it.effect.prop(
    "round-trips generated comparable version parts",
    [Arbitrary.schema(Version)],
    Effect.fnUntraced(function* ([version]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(dependencyVersion.fromString)(version)
      const decoded = yield* S.decodeEffect(dependencyVersion.fromString)(encoded)
      expect(decoded).toEqual(version)
      expect(
        A.every(version.numbers, (number) => number >= 0 && (Number.isInteger(number) || number === Infinity))
      ).toBe(true)
    })
  )

  it("preserves leading zeros, prerelease text, and positive overflow in parsed versions", () => {
    expect(() => Version.make({ numbers: [1, 2, 3], pre: O.some("") })).toThrow()
    expect(versionOf("001.02.3-beta.04")).toMatchObject(O.some({ numbers: [1, 2, 3], pre: O.some("beta.04") }))
    expect(versionOf(`${Str.repeat(310)("9")}.0.0`)).toMatchObject(O.some({ numbers: [Infinity, 0, 0], pre: O.none() }))
  })

  it("reads how a dependency is written, and which version came later", () => {
    const later: {
      (current: string): (candidate: string) => boolean
      (candidate: string, current: string): boolean
    } = dual(2, (candidate: string, current: string) =>
      versionOf(candidate).pipe(
        O.zipWith(versionOf(current), (a, b) => newerThan(b)(a)),
        O.getOrElse(() => false)
      )
    )
    expect(later("4.1.5", "4.1.4")).toBe(true)
    expect(later("4.1.4", "4.1.4")).toBe(false)
    expect(later("4.10.0", "4.9.9")).toBe(true)
    expect(later("2.0.0", "2.0.0-beta.87")).toBe(true)
    expect(later("2.0.0-beta.100", "2.0.0-beta.87")).toBe(true)
    expect(later("2.0.0-beta.87", "2.0.0")).toBe(false)
    expect(O.map(writtenAs("^1.2.3"), (found) => found.lead)).toEqual(O.some("^"))
    expect(O.map(writtenAs("1.2.3"), (found) => found.lead)).toEqual(O.some(""))
    expect(
      A.map(["workspace:*", "catalog:", "https://x.test/a.tgz", ">=1 <3", "latest", "1.2"], (spec) =>
        O.isNone(writtenAs(spec))
      )
    ).toEqual([true, true, true, true, true, true])
  })

  it("finds every place a package.json asks for a dependency, the root's catalog too", () => {
    const text = lines([
      "{",
      '  "name": "root",',
      '  "catalog": { "effect": "4.1.4" },',
      '  "dependencies": { "effect": "catalog:", "react": "^19.3.1" },',
      '  "peerDependenciesMeta": { "react": { "optional": true } }',
      "}"
    ])
    expect(A.map(asksIn("package.json")(text), (ask) => `${ask.name} ${ask.spec.value} line ${ask.line}`)).toEqual([
      "effect catalog: line 4",
      "react ^19.3.1 line 4",
      "effect 4.1.4 line 3"
    ])
  })

  it.effect(
    "a patched dependency with a newer version stops the update: nothing moves, and its patches are named",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const patched: Tree = {
        ...tree(),
        "packages/patches/vitest/01-a-fix.patch": lines([
          "Package: vitest",
          "Applies-to: 5.1.0",
          "Upstream: not yet reported",
          "Why: The runner drops a test's name.",
          "Remove-when: The runner keeps it.",
          "Test: test/vitest/KeepsTheName.test.ts",
          "",
          "diff --git a/dist/run.js b/dist/run.js"
        ])
      }
      const result = yield* run(patched, registry(newest, {}), "Write", ["packages/kernel/package.json"])
      expect(printed(result.first)).toEqual([
        "out: deps:update  3 package.json files, 6 dependencies: 3 to move, 2 held, 1 not compared (nothing written)",
        "out:   held  @tool/patcher 0.70.0 (newest 0.73.2)",
        "out:   held  typescript ~7.0.2 (newest 8.0.0)",
        "out:         why: Patched at install: it moves by hand.",
        "out:         to move: `bun run tool:repin -- main`, then the full check",
        "out:   skip  xlsx https://cdn.example.test/xlsx-0.20.3.tgz: not written as a version the registry can be asked about",
        "out:   move   @effect/vitest 4.1.4 -> 4.1.5 (1 package.json)",
        "out:   move   effect 4.1.4 -> 4.1.5 (2 package.json files)",
        "out:   move   vitest ^5.1.0 -> ^5.2.0 (1 package.json)",
        'err: deps:update STOP  vitest would move to ^5.2.0, and packages/patches/vitest holds patches made for 5.1.0. Nothing was moved: bun would install vitest unpatched. Re-make each patch for the new version or drop it (docs/patches.md, "When a patched dependency moves"), then run `bun run beep deps update` again'
      ])
      expect(result.first.failed).toBe(true)
      expect(result.files["packages/kernel/package.json"]).toBe(manifest("4.1.4", "^5.1.0", {}))
      expect(result.installed).toBe(false)
    })
  )

  it.effect(
    "patches whose headers do not say what they are for stop the update too: they could be for what moves",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const unfinished: Tree = {
        ...tree(),
        "packages/patches/vitest/01-a-fix.patch": lines([
          "Package: vitest",
          "Applies-to: 5.1.0",
          "Upstream: not yet reported",
          "Why:",
          "Remove-when: The runner keeps it.",
          "Test: test/vitest/KeepsTheName.test.ts",
          "",
          "diff --git a/dist/run.js b/dist/run.js"
        ])
      }
      const result = yield* run(unfinished, registry(newest, {}), "Write", ["packages/kernel/package.json"])
      expect(A.last(printed(result.first))).toEqual(
        O.some(
          "err: deps:update STOP  packages/patches/vitest: its patches do not say which package and version they are for (a header with a field missing or empty, or two that disagree), so a dependency they patch could move and be installed unpatched. Nothing was moved. Run `bun run beep patches check`, finish the headers, then run `bun run beep deps update` again"
        )
      )
      expect(result.first.failed).toBe(true)
      expect(result.files["packages/kernel/package.json"]).toBe(manifest("4.1.4", "^5.1.0", {}))
      expect(result.installed).toBe(false)
    })
  )
})
