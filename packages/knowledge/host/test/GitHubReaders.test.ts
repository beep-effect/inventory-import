/**
 * The GitHub readers of the knowledge model against an HTTP client double that answers in GitHub's recorded shapes:
 * a cited file's excerpt and digest, a missing file, the open steps of active goals' plans, a merged pull request, a
 * GitHub 5xx refused as `StorageUnavailable`, and a token that reaches GitHub and never a log line or an error. No test
 * calls GitHub.
 *
 * @packageDocumentation
 */

import { describe, layer } from "@effect/vitest"
import { assertFalse, assertNone, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Str from "effect/String"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import type { ProbeAnswer } from "@inventory/knowledge-contract/values/ProbeAnswer.value"
import { Span } from "@inventory/knowledge-contract/values/Span.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import { EvidenceReader } from "@inventory/knowledge-domain/WorkItem/EvidenceReader.port"
import { PlanSteps } from "@inventory/knowledge-domain/WorkItem/PlanSteps.port"
import { ProbeReader } from "@inventory/knowledge-domain/WorkItem/ProbeReader.port"
import { EvidenceReaderGitHub } from "@inventory/knowledge-host/EvidenceReaderGitHub"
import { PlanStepsGitHub } from "@inventory/knowledge-host/PlanStepsGitHub"
import { ProbeReaderGitHub } from "@inventory/knowledge-host/ProbeReaderGitHub"

import { $I } from "../src/internal/identity.ts"

const token = "knowledge-reader-test-token-never-logged"
const owner = "beep-effect"
const repo = "inventory-import"
const organizationId = OrganizationId.make("org_prairie")
const otherOrganization = OrganizationId.make("org_harbor")
const cited = "0123456789abcdef0123456789abcdef01234567"
const head = "89abcdef0123456789abcdef0123456789abcdef"
const repository = `https://api.github.com/repos/${owner}/${repo}`

const specActive = `---
type: Goal
title: Alpha
status: active
---

# Alpha

## Acceptance

- [ ] It works.
`

const specDone = `---
type: Goal
title: Beta
status: "done"
---

# Beta
`

const planAlpha = `---
type: Plan
title: Alpha plan
---

# Alpha plan

\`\`\`md
| # | Step | Status |
| --- | --- | --- |
| 9 | An example in a fence. | todo |
\`\`\`

| # | Step | Tests | Status |
| --- | --- | --- | --- |
| 1 | Make the schema. | 1 | done [history](history/one.md) |
| 2 | Build the adapter. | 2 | doing |
| 3 | Wire the Worker. | 3 | todo |
| 4 | An idea set aside. | 4 | dropped |

## Notes

| Choice | Status |
| --- | --- |
| A | todo |
`

/** A GraphQL answer whose repository holds the given fields, as GitHub writes it. */
const graphQl = (fields: string) => `{"data":{"repository":{${fields}}}}`

/** A file's text as GraphQL's `Blob.text` writes it: a JSON string. */
const quoted = (text: string) =>
  `"${Str.replaceAll(Str.replaceAll(Str.replaceAll(text, "\\", "\\\\"), '"', '\\"'), "\n", "\\n")}"`

const pullRequest42 = `{"number":42,"title":"Add the readers","body":"Reads GitHub.","state":"closed","merged_at":"2026-12-16T10:00:00Z","head":{"sha":"${head}"},"user":{"login":"someone"},"draft":false}`

/** A request body's text, when it was sent as bytes. */
const bodyText = (body: HttpBody.HttpBody): string =>
  body instanceof HttpBody.Uint8Array ? new TextDecoder().decode(body.body) : ""

const graphQlUrl = "https://api.github.com/graphql"

/** One answer of the double: the request it matches, and GitHub's status and body for it. */
interface Route {
  readonly matches: (request: { readonly url: string; readonly body: string }) => boolean
  readonly status: number
  readonly text: string
}

/** A REST path of the repository answered whole. */
const restAt = ({
  path,
  status,
  text
}: {
  readonly path: string
  readonly status: number
  readonly text: string
}): Route => ({
  matches: ({ url }) => url === `${repository}${path}`,
  status,
  text
})

/** A GraphQL query naming `marker` in its body. */
const graphQlNaming = ({ marker, text }: { readonly marker: string; readonly text: string }): Route => ({
  matches: ({ url, body }) => url === graphQlUrl && Str.includes(marker)(body),
  status: 200,
  text
})

/** What the double answers, in order; anything else is GitHub's 404. */
const routes: ReadonlyArray<Route> = [
  restAt({ path: "/contents/docs/notes.md", status: 200, text: "line one\nline two\nline three\n" }),
  restAt({ path: "/pulls/42", status: 200, text: pullRequest42 }),
  restAt({ path: "/pulls/500", status: 502, text: '{"message":"Server Error"}' }),
  graphQlNaming({
    marker: "$goals",
    text: graphQl(
      `"head":{"oid":"${head}"},"goals":{"entries":[{"name":"alpha","type":"tree"},{"name":"beta","type":"tree"},{"name":"README.md","type":"blob"}]}`
    )
  }),
  graphQlNaming({
    marker: "SPEC.md",
    text: graphQl(`"f0":{"text":${quoted(specActive)}},"f1":{"text":${quoted(specDone)}}`)
  }),
  graphQlNaming({ marker: "PLAN.md", text: graphQl(`"f0":{"text":${quoted(planAlpha)}}`) })
]

/** What the double answers for a request: GitHub's status and body. */
const answer = (request: HttpClientRequest.HttpClientRequest): Response => {
  const sent = { url: request.url, body: bodyText(request.body) }
  return A.findFirst(routes, (route) => route.matches(sent)).pipe(
    O.match({
      onNone: () => new Response('{"message":"Not Found"}', { status: 404 }),
      onSome: (route) => new Response(route.text, { status: route.status })
    })
  )
}

/** One request the double answered. */
interface Seen {
  readonly url: string
  readonly authorization: O.Option<string>
}

/** The requests the double answered. */
interface RequestsShape {
  readonly all: Effect.Effect<ReadonlyArray<Seen>>
}

/** The record of the requests the double answered. */
class Requests extends Context.Service<Requests, RequestsShape>()($I.id("TestRequests")) {}

/** The text of every log line the readers wrote, annotations and cause included. */
const logged: Array<string> = []

const capturedLogs = Logger.layer([Logger.make((options) => logged.push(Logger.formatJson.log(options)))])

/** The HTTP client double, and the record of what it answered. */
const recordingHttp = Effect.fnUntraced(function* (): Effect.fn.Return<Layer.Layer<HttpClient.HttpClient | Requests>> {
  const seen = yield* Ref.make(A.empty<Seen>())
  const double = HttpClient.make((request) =>
    Ref.update(
      seen,
      A.append({ url: request.url, authorization: O.fromUndefinedOr(request.headers.authorization) })
    ).pipe(Effect.as(HttpClientResponse.fromWeb(request, answer(request))))
  )
  const requests = Layer.sync(Requests, () => {
    const all: RequestsShape["all"] = Ref.get(seen)
    return Requests.of({ all })
  })
  return double.pipe(Layer.succeed(HttpClient.HttpClient), Layer.merge(requests))
})

const settings = ConfigProvider.layer(
  ConfigProvider.fromUnknown({
    KNOWLEDGE_GITHUB_TOKEN: token,
    KNOWLEDGE_GITHUB_OWNER: owner,
    KNOWLEDGE_GITHUB_REPO: repo,
    KNOWLEDGE_GITHUB_ORGANIZATION: organizationId
  })
)

const readers: Layer.Layer<EvidenceReader | PlanSteps | ProbeReader | Requests> = Layer.unwrap(
  recordingHttp().pipe(
    Effect.map((http) =>
      Layer.mergeAll(EvidenceReaderGitHub, PlanStepsGitHub, ProbeReaderGitHub).pipe(
        Layer.provideMerge(http),
        Layer.provide(settings),
        Layer.orDie
      )
    )
  )
).pipe(Layer.merge(capturedLogs))

/** The answer a probe observes now. */
const answerOf = Effect.fn("test.answerOf")(function* (
  probe: Probe
): Effect.fn.Return<O.Option<ProbeAnswer>, never, ProbeReader> {
  const reader = yield* ProbeReader
  const result = yield* reader.observe(probe)
  return O.map(result, (observed) => observed.answer)
})

describe("the knowledge model's GitHub readers", () => {
  layer(readers, { timeout: "30 seconds" })((it) => {
    it.effect(
      "opens an existing file pointer to its cited lines and the SHA-256 of their bytes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, EvidenceReader> {
        const reader = yield* EvidenceReader
        const found = yield* reader.open({
          organizationId,
          pointer: Pointer.cases.GitRange.make({
            commit: cited,
            path: "docs/notes.md",
            span: Span.make({ unit: "Line", start: 1, end: 2 })
          })
        })

        assertSome(found, {
          excerpt: "line two\n",
          digest: Digest.make("6c49a5c084a239ab9911b14f378d793a8eb3942ee7582354f4ef4d527dc0d528"),
          author: O.none()
        })
      })
    )

    it.effect(
      "answers none for a file the repository does not hold, a span past its end and another organization",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, EvidenceReader> {
        const reader = yield* EvidenceReader
        const missing = yield* reader.open({
          organizationId,
          pointer: Pointer.cases.GitRange.make({
            commit: cited,
            path: "docs/missing.md",
            span: Span.make({ unit: "Line", start: 0, end: 1 })
          })
        })
        const pastTheEnd = yield* reader.open({
          organizationId,
          pointer: Pointer.cases.GitRange.make({
            commit: cited,
            path: "docs/notes.md",
            span: Span.make({ unit: "Line", start: 2, end: 9 })
          })
        })
        const stranger = yield* reader.open({
          organizationId: otherOrganization,
          pointer: Pointer.cases.GitRange.make({
            commit: cited,
            path: "docs/notes.md",
            span: Span.make({ unit: "Line", start: 1, end: 2 })
          })
        })

        assertNone(missing)
        assertNone(pastTheEnd)
        assertNone(stranger)
      })
    )

    it.effect(
      "lists the open steps of active goals' plans, and none for another organization",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, PlanSteps> {
        const plans = yield* PlanSteps
        const steps = yield* plans.list(organizationId)
        const stranger = yield* plans.list(otherOrganization)

        deepStrictEqual(steps, [WorkItemRef.make("goals/alpha#2"), WorkItemRef.make("goals/alpha#3")])
        deepStrictEqual(stranger, [])
      })
    )

    it.effect(
      "observes a merged pull request as merged",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ProbeReader> {
        const merged = yield* answerOf(Probe.cases.PullRequestState.make({ number: 42, is: "Merged" }))
        const open = yield* answerOf(Probe.cases.PullRequestState.make({ number: 42, is: "Open" }))
        const missing = yield* answerOf(Probe.cases.PullRequestState.make({ number: 7, is: "Merged" }))

        assertSome(merged, "Holds")
        assertSome(open, "Fails")
        assertSome(missing, "Fails")
      })
    )

    it.effect(
      "refuses a GitHub 5xx as StorageUnavailable, and a probe on it as not checked",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, EvidenceReader | ProbeReader> {
        const reader = yield* EvidenceReader
        const during = yield* reader
          .open({ organizationId, pointer: Pointer.cases.PullRequest.make({ number: 500, head }) })
          .pipe(Effect.match({ onFailure: (refusal): string => refusal.during, onSuccess: (): string => "Opened" }))
        const probed = yield* answerOf(Probe.cases.PullRequestState.make({ number: 500, is: "Merged" }))

        strictEqual(during, "Read")
        assertSome(probed, "NotChecked")
      })
    )

    it.effect(
      "sends the token to GitHub and never writes it to a log line or an error",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, EvidenceReader | Requests> {
        const reader = yield* EvidenceReader
        const refusal = yield* reader
          .open({ organizationId, pointer: Pointer.cases.PullRequest.make({ number: 500, head }) })
          .pipe(
            Effect.match({
              onFailure: (refused) => ({ during: refused.during, text: Formatter.format(refused) }),
              onSuccess: () => ({ during: "Opened", text: "" })
            })
          )
        const requests = yield* Requests
        const seen = yield* requests.all

        assertTrue(A.every(seen, (request) => O.contains(request.authorization, `Bearer ${token}`)))
        assertTrue(A.isReadonlyArrayNonEmpty(logged))
        assertFalse(A.some(logged, Str.includes(token)))
        strictEqual(refusal.during, "Read")
        assertFalse(Str.includes(token)(refusal.text))
      })
    )
  })
})
