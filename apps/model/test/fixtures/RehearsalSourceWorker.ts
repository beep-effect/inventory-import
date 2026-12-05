/** Stands in for the pinned source artifact with the native bridge's proxy method binding. */

import { DurableObject, WorkerEntrypoint } from "cloudflare:workers"

import * as Effect from "effect/Effect"

import type { RehearsalBindings } from "../../src/internal/rehearsalEntrypoints.ts"

class OriginalCatalogDomain extends DurableObject<RehearsalBindings> {
  constructor(ctx: DurableObjectState<{}>, env: RehearsalBindings) {
    super(ctx, env)
    // Local workerd lacks PITR bookmarks. Keep identity and storage operations native in this fixture.
    const storage = new Proxy(ctx.storage, {
      get: (target, property) => {
        if (property === "getCurrentBookmark") return () => Effect.runPromise(Effect.succeed("fixture-bookmark"))
        const member: unknown = Reflect.get(target, property)
        return typeof member === "function" ? member.bind(target) : member
      }
    })
    this.ctx = new Proxy(ctx, {
      get: (target, property) => (property === "storage" ? storage : Reflect.get(target, property))
    })
    return new Proxy(this, {
      get: (target, property) => {
        const member: unknown = Reflect.get(target, property)
        return typeof member === "function" ? member.bind(target) : member
      }
    })
  }

  seedFixture(alarmMs: number): Promise<string> {
    const storage = this.ctx.storage
    storage.sql.exec("CREATE TABLE fixture (id INTEGER PRIMARY KEY, label TEXT)")
    storage.sql.exec("INSERT INTO fixture VALUES (?, ?)", 1, "portable")
    return Effect.runPromise(
      Effect.gen(function* () {
        yield* Effect.promise(() => storage.put("fixture", "portable"))
        yield* Effect.promise(() => storage.setAlarm(alarmMs))
        return "ready"
      })
    )
  }

  override alarm(): void {}
}

class OriginalUsageDomain extends OriginalCatalogDomain {}

/** An unrelated export on the original artifact. */
export class OriginalMaintenance extends DurableObject {
  // A plain value would come back synchronously through the test runtime's proxy; a Promise keeps the call awaited.
  namedFixture(): Promise<string> {
    return Effect.runPromise(Effect.succeed("original named export"))
  }
}

/** The original source fixture's methods, inherited by the source overlay. */
export type RehearsalSourceFixture = OriginalCatalogDomain

export { OriginalCatalogDomain as "Catalog.Domain", OriginalUsageDomain as "Usage.Domain" }

/** The unchanged default entrypoint from the reviewed artifact. */
export default class OriginalWorker extends WorkerEntrypoint {
  // A plain value would come back synchronously through the test runtime's proxy; a Promise keeps the call awaited.
  defaultFixture(): Promise<string> {
    return Effect.runPromise(Effect.succeed("original default export"))
  }
}
