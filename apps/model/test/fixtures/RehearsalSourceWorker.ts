/** Stands in for the pinned source artifact with the native bridge's proxy method binding. */

import { DurableObject, WorkerEntrypoint } from "cloudflare:workers"

import type {
  RehearsalBindings,
  RehearsalCaptureReceipt,
  RehearsalCaptureRequest
} from "../../src/internal/rehearsalEntrypoints.ts"

class OriginalCatalogDomain extends DurableObject<RehearsalBindings> {
  constructor(ctx: DurableObjectState, env: RehearsalBindings) {
    super(ctx, env)
    // Local workerd lacks PITR bookmarks. Keep identity and storage operations native in this fixture.
    const storage = new Proxy(ctx.storage, {
      get: (target, property) => {
        if (property === "getCurrentBookmark") return () => Promise.resolve("fixture-bookmark")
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
    this.ctx.storage.sql.exec("CREATE TABLE fixture (id INTEGER PRIMARY KEY, label TEXT)")
    this.ctx.storage.sql.exec("INSERT INTO fixture VALUES (?, ?)", 1, "portable")
    return this.ctx.storage
      .put("fixture", "portable")
      .then(() => this.ctx.storage.setAlarm(alarmMs))
      .then(() => "ready")
  }

  alarm(): void {}
}

class OriginalUsageDomain extends OriginalCatalogDomain {}

/** An unrelated export on the original artifact. */
export class OriginalMaintenance extends DurableObject {
  namedFixture(): string {
    return "original named export"
  }
}

/** The RPC surface after the catalog or usage class is wrapped by the real source entry. */
export type RehearsalSourceFixture = OriginalCatalogDomain & {
  captureRehearsal(request: RehearsalCaptureRequest): Promise<RehearsalCaptureReceipt>
}

export { OriginalCatalogDomain as "Catalog.Domain", OriginalUsageDomain as "Usage.Domain" }

/** The unchanged default entrypoint from the reviewed artifact. */
export default class OriginalWorker extends WorkerEntrypoint {
  defaultFixture(): string {
    return "original default export"
  }
}
