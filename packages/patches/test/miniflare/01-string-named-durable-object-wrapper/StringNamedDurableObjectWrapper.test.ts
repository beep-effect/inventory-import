/**
 * Checks that miniflare starts a Worker whose SQLite Durable Object class is exported under a name that is not an
 * identifier while Durable Objects are inspected, as wrangler's test harness does. Unpatched, miniflare writes
 * `export const Catalog.Domain = ...` into its wrapper entry, and workerd refuses to start with "Missing
 * initializer in const declaration".
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"

import { Miniflare, convertV4MiniflareOptions } from "miniflare"

/** A Worker with one class under a string export name and one under an identifier, each answering its own name. */
const worker = A.join(
  [
    'import { DurableObject } from "cloudflare:workers"',
    'class Domain extends DurableObject { fetch() { return new Response("Catalog.Domain") } }',
    'export class OriginalMaintenance extends DurableObject { fetch() { return new Response("OriginalMaintenance") } }',
    'export { Domain as "Catalog.Domain" }',
    'const answer = (namespace) => namespace.get(namespace.idFromName("one")).fetch("http://object/")',
    "export default {",
    "  async fetch(request, env) {",
    "    const answers = await Promise.all([answer(env.Catalog), answer(env.Maintenance)])",
    '    return new Response((await Promise.all(answers.map((response) => response.text()))).join(" "))',
    "  }",
    "}",
    ""
  ],
  "\n"
)

it.effect(
  "wraps a Durable Object class exported under a string name, and one under an identifier, for inspection",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const miniflare = yield* Effect.acquireRelease(
      Effect.sync(
        () =>
          new Miniflare(
            convertV4MiniflareOptions({
              compatibilityDate: "2026-11-27",
              unsafeInspectDurableObjects: true,
              modules: [{ type: "ESModule", path: "worker.js", contents: worker }],
              durableObjects: {
                Catalog: { className: "Catalog.Domain", useSQLite: true },
                Maintenance: { className: "OriginalMaintenance", useSQLite: true }
              }
            })
          )
      ),
      (started) => Effect.promise(() => started.dispose())
    )
    const response = yield* Effect.promise(() => miniflare.dispatchFetch("http://worker/"))
    const text = yield* Effect.promise(() => response.text())
    expect(text).toBe("Catalog.Domain OriginalMaintenance")
  }),
  30_000
)
