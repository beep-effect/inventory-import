/**
 * Exercises lookup against real workspace manifests, TypeScript reads and a warmed documentation cache.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import { Repo } from "../src/Repo.service.ts"
import { DocExtractorLive } from "../src/commands/Docs/DocExtract.service.ts"
import type { LookupOptions } from "../src/commands/Docs/PackageLookup.task.ts"
import { lookupJson, lookupText, packageLookup } from "../src/commands/Docs/PackageLookup.task.ts"
import { inGitTree, json } from "./support/tree.ts"

const target = "packages/fixture"
const packageName = "@fixture/events"
const consumer = "packages/consumer"
const callerName = "@fixture/consumer"
const entry = `${target}/src/Events.schema.ts`
const manifest = `${target}/package.json`
const callerManifest = `${consumer}/package.json`
const exports = {
  "./Events": "./src/Events.schema.ts",
  "./Prose": "./src/Prose.ts",
  "./Repeat": "./src/Repeat.ts",
  "./*.rules": "./src/*.rules.ts",
  "./Nested/Excluded/*": null,
  "./PrivateAlias": "./src/Nested/internal/Hidden.rules.ts"
}
const provider = (input: { readonly exports: Readonly<Record<string, unknown>>; readonly family?: string }) =>
  json({ name: packageName, type: "module", exports: input.exports, beep: { family: input.family ?? "foundation" } })
const caller = (declares: boolean) =>
  json({
    name: callerName,
    type: "module",
    beep: { family: "foundation" },
    dependencies: declares ? { [packageName]: "workspace:*" } : {}
  })
const config = json({
  compilerOptions: { module: "NodeNext", target: "ESNext", strict: true },
  include: ["src"]
})
const source = `/**
 * Config loading events.
 *
 * @packageDocumentation
 */

import { writeFileSync } from "node:fs"

writeFileSync(new URL("../executed.txt", import.meta.url), "executed")

/** The value sent when configuration changes. */
export const Payload = "loaded"

/** The payload in a type position. */
export type Payload = typeof Payload

/** The callback's metadata. */
export interface EventShape {
  /** The time the event was sent. */
  timestamp: string
}
`
const tree = {
  [manifest]: provider({ exports }),
  [callerManifest]: caller(true),
  [`${target}/tsconfig.json`]: config,
  [entry]: source,
  [`${target}/src/Prose.ts`]:
    "/** Payload and Events are mentioned here. @packageDocumentation */\nexport const Other = 1",
  [`${target}/src/Repeat.ts`]: "export const Payload = 2",
  [`${target}/src/Nested/Open.rules.ts`]: "export const OpenRule = true",
  [`${target}/src/Nested/Excluded/Blocked.rules.ts`]: "export const Blocked = true",
  [`${target}/src/Nested/internal/Hidden.rules.ts`]: "export const Hidden = true"
}

const options: LookupOptions = {
  query: "Payload",
  package: packageName,
  caller: O.some(callerName),
  from: O.none(),
  limit: 1,
  all: false
}

describe("docs lookup", () => {
  it.effect(
    "ranks aliases and symbols above prose, expands ambiguous results and distinguishes types and members",
    () =>
      inGitTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          const extractor = yield* Layer.build(DocExtractorLive)
          const run = (overrides: Partial<LookupOptions>) =>
            packageLookup({ ...options, ...overrides }).pipe(Effect.provideContext(extractor))
          const exactPath = yield* run({ query: `${packageName}/Events` })
          expect(exactPath).toMatchObject({
            total: 1,
            ambiguous: false,
            results: [
              {
                specifier: `${packageName}/Events`,
                source: entry,
                matchedBy: "path",
                purpose: "Config loading events."
              }
            ]
          })
          const exactSymbol = yield* run({})
          expect(exactSymbol).toMatchObject({
            ambiguous: true,
            results: [
              {
                specifier: `${packageName}/Events`,
                matchedBy: "symbol",
                symbols: [
                  { name: "Payload", kind: "value", alsoType: true },
                  { name: "EventShape", kind: "type", alsoType: false }
                ]
              }
            ]
          })
          const expanded = yield* run({ all: true })
          expect(A.map(expanded.results, ({ matchedBy }) => matchedBy)).toEqual(["symbol", "symbol", "prose"])
          const member = yield* run({ query: "timestamp" })
          expect(member.results).toMatchObject([{ matchedBy: "member", matchingMembers: ["EventShape.timestamp"] }])

          const nested = yield* run({ query: "Nested/Open.rules" })
          expect(nested.results).toMatchObject([{ specifier: `${packageName}/Nested/Open.rules` }])
          const denied = yield* run({ query: `${packageName}/Nested/Excluded/Blocked.rules` })
          expect(denied.results).toEqual([])
          const privateAlias = yield* run({ query: `${packageName}/PrivateAlias` })
          expect(privateAlias.results).toEqual([])
          const initialized = yield* repo.exists(repo.join(repo.root, target, "executed.txt"))
          expect(initialized).toBe(false)
        })
      )
  )

  it.effect("rechecks source, exports, dependencies and workspace policy after the cache is populated", () =>
    inGitTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        const extractor = yield* Layer.build(DocExtractorLive)
        const run = (query: string) =>
          packageLookup({ ...options, query }).pipe(
            Effect.provideContext(extractor),
            Effect.tap((result) =>
              lookupJson(result).pipe(
                Effect.map((encoded) => {
                  expect(A.map(encoded, ({ text }) => text)).toEqual([json(result)])
                  const rendered = A.join(
                    A.map(lookupText(result), ({ text }) => text),
                    "\n"
                  )
                  expect(rendered).toContain(`${result.results.length} of ${result.total} matches`)
                  for (const match of result.results) {
                    expect(rendered).toContain(match.specifier ?? "Import unavailable")
                    expect(rendered).toContain(match.source)
                    expect(rendered).toContain(match.caller.status)
                    for (const symbol of match.symbols) expect(rendered).toContain(symbol.name)
                  }
                })
              )
            )
          )
        const oldKey = `${packageName}/Events`
        const cache = repo.join(repo.root, target, ".data/docs/lookup.json")
        const warm = yield* run(oldKey)
        const cached = yield* repo.text(cache)
        const warmAgain = yield* run(oldKey)
        const cachedAgain = yield* repo.text(cache)
        expect(warmAgain).toEqual(warm)
        expect(cachedAgain).toBe(cached)

        yield* repo.write(
          repo.join(repo.root, entry),
          "/** Fresh module lead. @packageDocumentation */\nexport type Rewritten = string"
        )
        const changed = yield* run(oldKey)
        expect(changed.results).toMatchObject([
          {
            purpose: "Fresh module lead.",
            symbols: [{ name: "Rewritten", kind: "type" }]
          }
        ])
        const changedCache = yield* repo.text(cache)
        expect(changedCache).not.toBe(cached)

        yield* repo.write(
          repo.join(repo.root, manifest),
          provider({
            exports: { "./Renamed": "./src/Events.schema.ts", "./*.rules": "./src/*.rules.ts" }
          })
        )
        const removed = yield* run(oldKey)
        expect(removed.results).toEqual([])
        yield* repo.write(repo.join(repo.root, target, "src/Nested/Added.rules.ts"), "export const Arrived = true")
        const added = yield* run("Arrived")
        expect(added.results).toMatchObject([{ specifier: `${packageName}/Nested/Added.rules`, matchedBy: "symbol" }])
        yield* repo.remove(repo.join(repo.root, target, "src/Nested/Added.rules.ts"))
        const deleted = yield* run(`${packageName}/Nested/Added.rules`)
        expect(deleted.results).toEqual([])

        yield* repo.write(repo.join(repo.root, callerManifest), caller(false))
        const newKey = `${packageName}/Renamed`
        const missing = yield* run(newKey)
        expect(missing.results).toMatchObject([{ specifier: newKey, caller: { status: "missing-dependency" } }])
        yield* repo.write(
          repo.join(repo.root, manifest),
          provider({
            exports: { "./Renamed": "./src/Events.schema.ts" },
            family: "tooling"
          })
        )
        const forbidden = yield* run(newKey)
        expect(forbidden.results).toMatchObject([{ specifier: null, caller: { status: "forbidden" } }])
        expect(
          A.join(
            A.map(lookupText(forbidden), ({ text }) => text),
            "\n"
          )
        ).not.toContain(newKey)
        const unknown = yield* packageLookup({ ...options, query: newKey, caller: O.some("@fixture/unknown") }).pipe(
          Effect.provideContext(extractor)
        )
        expect(unknown.results).toMatchObject([{ specifier: null, caller: { status: "unknown-caller" } }])
      })
    )
  )

  it.effect("allows a host module from an app's server and refuses it from the browser", () =>
    inGitTree(
      {
        ...tree,
        "apps/caller/package.json": json({
          name: "@fixture/app",
          dependencies: { [packageName]: "workspace:*" }
        }),
        [manifest]: json({
          name: packageName,
          type: "module",
          exports: { "./Adapter": "./src/Adapter.adapter.ts" },
          beep: { family: "context", context: "fixture", layer: "host" }
        }),
        [`${target}/src/Adapter.adapter.ts`]: "export const Adapter = 1"
      },
      Effect.gen(function* () {
        const extractor = yield* Layer.build(DocExtractorLive)
        const run = (from: string) =>
          packageLookup({ ...options, query: "Adapter", caller: O.some("@fixture/app"), from: O.some(from) }).pipe(
            Effect.provideContext(extractor)
          )
        const server = yield* run("apps/caller/src/server/Consumer.ts")
        expect(server.results).toMatchObject([
          {
            specifier: `${packageName}/Adapter`,
            caller: { status: "allowed" }
          }
        ])
        const browser = yield* run("apps/caller/src/web/Consumer.ts")
        expect(browser.results).toMatchObject([{ specifier: null, caller: { status: "forbidden" } }])
      })
    )
  )
})
