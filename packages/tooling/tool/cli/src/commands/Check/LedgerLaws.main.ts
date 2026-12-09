/**
 * A worker thread of `bun run beep check ledger-laws`: it answers the run's `RunLaw`, one law at a time, each as the
 * run's plan says: whole through its own command, as `bun run beep laws <name>` runs it, or by file. It holds what the
 * law prints. The thread reads the repository once for the laws it is given (`readOnce`), so each thread keeps its own
 * cache of the files it reads.
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as NodeWorkerRunner from "@effect/platform-node/NodeWorkerRunner"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Digest from "effect/crypto/Digest"
import * as RpcServer from "effect/rpc/RpcServer"

import { Repo } from "../../Repo.service.ts"
import { TurboCache } from "../Cache/TurboCache.service.ts"
import { heldLawRun } from "./CheckLedgerLaws.task.ts"
import { HostBudget } from "./HostBudget.service.ts"
import { LedgerLawRpcs } from "./LedgerLaws.schema.ts"
import { readOnce } from "./ReadOnce.service.ts"

/** The services a law is given, as `bun run beep laws` gives them, over the repository read once for this thread. */
const lawServices = TurboCache.layer.pipe(
  Layer.provideMerge(HostBudget.layer),
  Layer.provideMerge(Layer.effect(Repo, readOnce)),
  Layer.provide(Repo.layer()),
  Layer.provideMerge(Layer.mergeAll(BunServices.layer, Digest.layerWebCrypto))
)

/** The one call a thread answers: a law, run here, in a scope of its own. */
const handlers = LedgerLawRpcs.toLayer(
  Effect.map(Effect.context<Layer.Success<typeof lawServices>>(), (services) => ({
    RunLaw: ({ law, run }) => heldLawRun({ law, run }).pipe(Effect.scoped, Effect.provideContext(services))
  }))
)

// The thread's entry: it serves the run until the run closes it.
RpcServer.layer(LedgerLawRpcs, { concurrency: 1 }).pipe(
  Layer.provide([handlers, RpcServer.layerProtocolWorkerRunner]),
  Layer.provide([lawServices, NodeWorkerRunner.layer]),
  Layer.launch,
  BunRuntime.runMain
)
