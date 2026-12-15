/**
 * Opt in with an authenticated route to the private preview loader. Every guest is synthetic.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

const walk = Effect.gen(function* () {
  const host = yield* Config.URL("SANDBOX_PREVIEW_URL")
  const token = yield* Config.Redacted("SANDBOX_PREVIEW_TOKEN")
  const client = yield* HttpClient.HttpClient
  expect(host.protocol).toBe("https:")
  expect(host.hostname).toMatch(/^inventory-sandbox-305cbc19\.[a-z0-9-]+\.workers\.dev$/)
  const check = Effect.fn("Sandbox.check")(function* ({
    path,
    input,
    status,
    output
  }: {
    readonly path: string
    readonly input: string
    readonly status: number
    readonly output: string
  }): Effect.fn.Return<void, HttpClientError.HttpClientError> {
    const response = yield* HttpClientRequest.post(new URL(path, host)).pipe(
      HttpClientRequest.bearerToken(token),
      HttpClientRequest.bodyText(input),
      client.execute
    )
    expect(response.status).toBe(status)
    const text = yield* response.text
    expect(text).toBe(output)
  })
  const published = (version: string) => (output: string) =>
    check({
      path: `/published?app=history-preview-sandbox-305cbc19-one&version=${version}`,
      input: "",
      status: 200,
      output
    })
  const agent =
    (body: string) =>
    (output: string, status = 200) =>
      check({ path: "/agent", input: `export default { async fetch(r,env) { ${body} } }`, status, output })
  const first = published("a2736ad3640784a1b534b65820be15dc500342b6")
  yield* first("first")
  yield* published("3986db6e95bcc755ee6f732218559e93dd2ff315")("second")
  yield* first("first")
  yield* agent('return new Response(Object.keys(env).join(","))')("CATALOGUE")
  yield* agent('return new Response(String(r.headers.has("Authorization")))')("false")
  yield* agent('return env.DB.fetch("https://catalogue.test/read")')("Refused", 422)
  yield* agent('return env.CATALOGUE.fetch("https://catalogue.test/read")')("Test item")
  yield* agent(
    'return new Response(String((await env.CATALOGUE.fetch("https://catalogue.test/read",{method:"POST"})).status))'
  )("403")
  yield* agent(`try { await fetch("https://example.com"); return new Response("allowed") }
    catch (error) { return new Response(String(error.message.includes("not permitted"))) }`)("true")
  yield* agent(`let n=0
    try { for (;n<4;n++) await env.CATALOGUE.fetch("https://catalogue.test/read") }
    catch (error) { return new Response(n+" "+error.message.includes("Too many subrequests")) }
    return new Response("allowed")`)("2 true")
  yield* agent("let n=0; for(let i=0;i<2000000000;i++) n+=Math.sqrt(i); return new Response(String(n))")("Refused", 422)
  yield* agent('await new Promise(r=>setTimeout(r,5000)); return new Response("late")')("Refused", 422)
})

layer(FetchHttpClient.layer, { excludeTestServices: true })((it) => {
  it.effect.skipIf(O.isNone(Effect.runSync(Config.option(Config.String("SANDBOX_PREVIEW_URL")))))(
    "isolates published and agent code in Cloudflare",
    () => walk,
    60000
  )
})
