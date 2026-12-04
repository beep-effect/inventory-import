/**
 * The ingest Worker's loop group, in a local isolate with a local bucket: only the loop's own credential opens it, it
 * keeps a candidate once, reads back only `loop/` keys, and the loop's credential opens nothing else. The candidate
 * is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import { Miniflare, convertV4MiniflareOptions } from "miniflare"

import type { CandidateStoreFailed } from "@beep/agent-record-model/AgentRecord"
import { PutResult } from "@beep/agent-record-model/CandidateStore"
import { RepositoryName } from "@beep/agent-record-model/Common"
import { ObjectKey } from "@beep/agent-record-model/Evidence"
import { candidateKey, ReplayCandidate } from "@beep/agent-record-model/ReplayCandidate"

import { workerStore } from "../src/LoopStore.service.ts"
import { remote } from "../src/Transfer.task.ts"
import { workerScript } from "./support/Worker.fixture.ts"

const loop = "synthetic-loop"
const rebuild = "synthetic-rebuild"
const sample: ReplayCandidate.Encoded = {
  repository: "example/widgets",
  session: { harness: "ClaudeCode", sessionId: "s-1" },
  merge: Str.repeat("c", 40),
  failure: { kind: "Reverted", by: Str.repeat("d", 40) },
  segments: [Str.repeat("a", 64)],
  transcript: "PLANTED-MARKER-90b2",
  cutBy: "replay-cut@1"
}

layer(Layer.mergeAll(NodeServices.layer, FetchHttpClient.layer))("the Worker's loop group", (it) => {
  it.effect(
    "opens only to the loop's credential, keeps a candidate once, and reaches nothing outside loop/",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | CandidateStoreFailed,
      Scope.Scope | HttpClient.HttpClient
    > {
      const script = yield* workerScript
      const worker = yield* Effect.acquireRelease(
        Effect.sync(
          () =>
            new Miniflare(
              convertV4MiniflareOptions({
                modules: true,
                script,
                compatibilityDate: "2026-11-01",
                compatibilityFlags: ["nodejs_compat"],
                r2Buckets: ["EVIDENCE"],
                bindings: { AGENT_RECORD_ADMIN: "invented", AGENT_RECORD_REBUILD: rebuild, AGENT_LOOP: loop }
              })
            )
        ),
        (mf) => Effect.promise(() => mf.dispose())
      )
      const url = (yield* Effect.promise(() => worker.ready)).origin
      const candidate = yield* S.decodeEffect(ReplayCandidate)(sample)
      const repository = yield* S.decodeEffect(RepositoryName)("example/widgets")

      const store = yield* workerStore({ url, credential: Redacted.make(loop) })
      const first = yield* store.put(candidate)
      expect(first).toBe(PutResult.Enum.Written)
      const changed = yield* S.decodeEffect(ReplayCandidate)({ ...sample, transcript: "another cut" })
      const second = yield* store.put(changed)
      expect(second).toBe(PutResult.Enum.AlreadyStored)
      const keys = yield* store.keys(repository)
      expect(keys).toEqual([candidateKey(candidate)])
      const kept = yield* store.get(candidateKey(candidate))
      expect(O.map(kept, (row) => row.transcript)).toEqual(O.some(sample.transcript))
      const outside = yield* S.decodeEffect(ObjectKey)("evidence/octocat/invented/run/file.seg")
      const refusedOutside = yield* Effect.exit(store.get(outside))
      expect(Exit.isFailure(refusedOutside)).toBe(true)

      const asRebuild = yield* workerStore({ url, credential: Redacted.make(rebuild) })
      const refusedRebuild = yield* Effect.exit(asRebuild.put(candidate))
      expect(Exit.isFailure(refusedRebuild)).toBe(true)

      const loopClient = yield* remote({ url, credential: Redacted.make(loop) })
      const evidence = yield* Effect.exit(loopClient.rebuild.list({ query: {} }))
      expect(Exit.isFailure(evidence)).toBe(true)
      const current = yield* Effect.exit(loopClient.rebuild.current())
      expect(Exit.isFailure(current)).toBe(true)
    })
  )
})
