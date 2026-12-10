/**
 * Scheduled checks send mail through the local email simulator.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import { assertTrue, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { Miniflare, convertV4MiniflareOptions } from "miniflare"

import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "../src/internal/identity.ts"
import { workerScript } from "./support/Worker.fixture.ts"

class MailList extends S.Opaque<MailList, { readonly brand: unique symbol }>()(
  S.Struct({
    result: S.NonEmptyArray(
      S.Struct({
        subject: S.String,
        messageId: S.String,
        to: S.Array(S.String)
      })
    ).pipe(S.annotateKey({ description: "Messages captured by the local binding" }))
  }).pipe($I.annotate("MailList", { description: "A nonempty local mailbox" }))
) {}
class MailDetail extends S.Opaque<MailDetail, { readonly brand: unique symbol }>()(
  S.Struct({
    result: S.Struct({ text: S.String }).pipe(S.annotateKey({ description: "The captured email body" }))
  }).pipe($I.annotate("MailDetail", { description: "One local email" }))
) {}

it.effect(
  "emails once per quiet period and accepts idle receipts from the authenticated machine",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    const script = yield* workerScript
    const from = "agent@example.com"
    const to = "reader@example.com"
    const worker = yield* Effect.acquireRelease(
      Effect.sync(
        () =>
          new Miniflare(
            convertV4MiniflareOptions({
              name: "ingest",
              modules: [
                {
                  type: "ESModule",
                  path: "fixture.mjs",
                  contents: `
                    import ingest from "./ingest.mjs"
                    export default {
                      async scheduled(event, env) {
                        const actualNow = Date.now
                        Date.now = () => event.scheduledTime
                        try {
                          await ingest.scheduled(event, env)
                        } finally {
                          Date.now = actualNow
                        }
                      }
                    }`
                },
                { type: "ESModule", path: "ingest.mjs", contents: script }
              ],
              compatibilityDate: "2026-11-01",
              compatibilityFlags: ["nodejs_compat"],
              r2Buckets: ["EVIDENCE"],
              unsafeLocalExplorer: true,
              email: { send_email: [{ name: "QUIET_EMAIL", destination_address: to }] },
              bindings: { QUIET_FROM: from, QUIET_TO: to }
            })
          )
      ),
      (mf) => Effect.promise(() => mf.dispose())
    )
    const bucket = yield* Effect.promise(() => worker.getR2Bucket("EVIDENCE"))
    const entry = yield* Effect.promise(() => worker.getWorker())
    const person = "octocat"
    const repository = "example/project"
    const old = "2030-01-01T00:00:00.000Z"
    const plant = (machine: string) => (receivedAt: string) =>
      UnknownValue.FromJson.encodeEffect([
        {
          writer: { person, machine: "invented", account: { kind: "Unknown" } },
          ranAt: old,
          source: { repository, harness: "ClaudeCode", root: "/tmp/example", capture: { kind: "AppendOnly" } },
          coverage: { kind: "Idle" }
        }
      ]).pipe(
        Effect.flatMap((text) =>
          Effect.promise(() =>
            bucket.put(`evidence/${person}/${machine}/${receivedAt}/receipts.json`, text, {
              customMetadata: { person, machine, receivedAt }
            })
          )
        )
      )
    for (const machine of ["studio", "laptop"]) {
      const text = yield* UnknownValue.FromJson.encodeEffect({
        issuedAt: old,
        enrollment: { person, machine, repositories: [repository] }
      })
      yield* Effect.promise(() => bucket.put(`tokens/${machine}.json`, text))
      yield* plant(machine)(old)
    }
    const tick = (date: string) =>
      Effect.promise(() =>
        entry.scheduled({ scheduledTime: DateTime.toDateUtc(DateTime.makeUnsafe(date)), cron: "0 9 * * *" })
      )
    const endpoint = "http://localhost/cdn-cgi/local/explorer/api/local/email/sending?worker=ingest"
    const inspect = (url: string) =>
      Effect.promise(() => worker.dispatchFetch(url)).pipe(
        Effect.flatMap((response) => Effect.promise(() => response.json()))
      )
    const mails = inspect(endpoint).pipe(Effect.flatMap(S.decodeUnknownEffect(MailList)))
    const first = "2030-01-04T00:00:00.000Z"
    yield* plant("laptop")(first)
    strictEqual((yield* tick(first)).outcome, "ok")
    const { result } = yield* mails
    strictEqual(result.length, 1)
    const message = result[0]
    strictEqual(message.subject, "Quiet agent: studio / claude-code")
    assertTrue(A.contains(message.to, to))
    const detail = yield* inspect(endpoint + "&email_id=" + encodeURIComponent(message.messageId)).pipe(
      Effect.flatMap(S.decodeUnknownEffect(MailDetail))
    )
    assertTrue(Str.includes(old)(detail.result.text))
    strictEqual((yield* tick("2030-01-05T00:00:00Z")).outcome, "ok")
    strictEqual((yield* mails).result.length, 1)
    yield* plant("studio")("2030-01-05T01:00:00.000Z")
    yield* plant("laptop")("2030-01-07T02:00:00.000Z")
    strictEqual((yield* tick("2030-01-07T02:00:00Z")).outcome, "ok")
    strictEqual((yield* mails).result.length, 2)

    // Anchor both runs to the native upload time from the real bucket.
    const reservation = "notices/octocat/boundary/claude-code/enrollment-2000-01-01T00:00:00.000Z"
    const boundaryGrant = yield* UnknownValue.FromJson.encodeEffect({
      issuedAt: "2000-01-01T00:00:00.000Z",
      enrollment: { person, machine: "boundary", repositories: [repository] }
    })
    yield* Effect.promise(() => bucket.put("tokens/boundary.json", boundaryGrant))
    const pending = yield* Effect.promise(() => bucket.put(reservation, "reserved"))
    const atCutoff = DateTime.fromDateUnsafe(pending.uploaded).pipe(DateTime.addDuration(Duration.hours(1)))
    const justBefore = atCutoff.pipe(DateTime.subtractDuration(Duration.millis(1)), DateTime.formatIso)
    strictEqual((yield* tick(justBefore)).outcome, "ok")
    strictEqual((yield* mails).result.length, 2)
    const atExpiry = yield* atCutoff.pipe(DateTime.formatIso, tick)
    strictEqual(atExpiry.outcome, "ok")
    const afterCutoff = yield* mails
    strictEqual(afterCutoff.result.length, 3)
    assertTrue(A.some(afterCutoff.result, (mail) => mail.subject === "Quiet agent: boundary / claude-code"))
  }),
  30000
)
