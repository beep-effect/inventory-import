/**
 * Canaries for the output redaction hook: each secret shape is replaced in place, the tool output keeps its shape,
 * and a capture receipt passes unchanged. Canaries are assembled at run time so no fixture reads as a real token.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { UnknownValue } from "@beep/schema/Wire"

import { redactText, redactValue, redactedAnswer } from "../src/commands/Hook/Redact.rules.ts"
import type { SecretShape } from "../src/commands/Hook/Redact.schema.ts"
import { RedactedToolOutput } from "../src/commands/Hook/Redact.schema.ts"

const pem = (body: string) =>
  `${Str.repeat(5)("-")}BEGIN RSA PRIVATE KEY${Str.repeat(5)("-")}\n${body}\n${Str.repeat(5)("-")}END RSA PRIVATE KEY${Str.repeat(5)("-")}`

const canaries: ReadonlyArray<readonly [SecretShape, string]> = [
  ["PrivateKey", pem(Str.repeat(64)("Q"))],
  ["GitHubToken", `gh${"p"}_${Str.repeat(36)("Z")}`],
  ["GitHubToken", `github${"_"}pat_${Str.repeat(40)("Z")}`],
  ["OnePasswordToken", `op${"s"}_${Str.repeat(48)("Z")}`],
  ["ApiKey", `s${"k"}-ant-${Str.repeat(40)("Z")}`],
  ["StripeKey", `s${"k"}_live_${Str.repeat(24)("Z")}`],
  ["AwsAccessKey", `AK${"IA"}${Str.repeat(16)("Z")}`],
  ["SlackToken", `xo${"x"}b-${Str.repeat(12)("1")}`],
  ["GoogleApiKey", `AI${"za"}${Str.repeat(35)("Z")}`],
  ["Jwt", `ey${"J"}${Str.repeat(12)("a")}.ey${"J"}${Str.repeat(12)("b")}.${Str.repeat(16)("c")}`],
  ["OtpEnrollment", `otpauth://totp/Fixture:demo?secret=${Str.repeat(32)("A")}&issuer=Fixture`]
]

const receipt =
  '{"reference":"op://vvvvvvvvvvvvvvvvvvvvvvvvvv/iiiiiiiiiiiiiiiiiiiiiiiiii/password","length":40,"prefix":"ghp_","hash":"0a1b2c3d"}'

const Answer = S.fromJsonString(RedactedToolOutput).pipe(S.decodeUnknownEffect)

it.each(canaries)("replaces a %s in text and names its shape", (shape, canary) => {
  const [text, found] = redactText(`before ${canary} after`)
  expect(text).toBe(`before [redacted ${shape}] after`)
  expect(found).toEqual([shape])
})

it("passes a capture receipt and ordinary output unchanged", () => {
  const ordinary = `${receipt}\ncommit 5bc1e5636 sk-short task-${Str.repeat(40)("a")} ghp_ AKIA`
  expect(redactText(ordinary)).toEqual([ordinary, []])
})

it("counts a token inside a private key block once, as the block", () => {
  const [text, found] = redactText(pem(`gh${"p"}_${Str.repeat(36)("Z")}`))
  expect(text).toBe("[redacted PrivateKey]")
  expect(found).toEqual(["PrivateKey"])
})

it("keeps the output's shape and replaces every string in it", () => {
  const canary = `gh${"s"}_${Str.repeat(36)("Y")}`
  const output = {
    stdout: `token=${canary}\n${receipt}`,
    stderr: "",
    interrupted: false,
    file: { content: [canary, 3, null] }
  }
  const [updated, found] = redactValue(output)
  expect(updated).toEqual({
    stdout: `token=[redacted GitHubToken]\n${receipt}`,
    stderr: "",
    interrupted: false,
    file: { content: ["[redacted GitHubToken]", 3, null] }
  })
  expect(found).toEqual(["GitHubToken", "GitHubToken"])
})

it.effect(
  "answers a payload that holds a token with the redacted output, and the token nowhere",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const canary = `gh${"p"}_${Str.repeat(36)("X")}`
    const payload = yield* UnknownValue.FromJson.encodeEffect({
      hook_event_name: "PostToolUse",
      tool_name: "Bash",
      tool_response: { stdout: `${canary}\n${receipt}`, stderr: "", interrupted: false, isImage: false }
    })
    const answer = yield* redactedAnswer(payload)
    const text = O.getOrElse(answer, () => "")
    expect(text).not.toBe("")
    expect(Str.includes(canary)(text)).toBe(false)
    const decoded = yield* Answer(text)
    expect(decoded.hookSpecificOutput.hookEventName).toBe("PostToolUse")
    expect(decoded.hookSpecificOutput.updatedToolOutput).toEqual({
      stdout: `[redacted GitHubToken]\n${receipt}`,
      stderr: "",
      interrupted: false,
      isImage: false
    })
    expect(Str.includes("GitHubToken")(decoded.hookSpecificOutput.additionalContext)).toBe(true)
  })
)

it.effect.each([
  "",
  "not json",
  '{"hook_event_name":"PostToolUse"}',
  `{"tool_response":"${Str.replaceAll('"', '\\"')(receipt)}"}`,
  '{"tool_response":{"stdout":"nothing secret","stderr":""}}'
])(
  "answers nothing for a payload it cannot read or whose output holds no secret shape",
  Effect.fnUntraced(function* (payload: string): Effect.fn.Return<void> {
    const answer = yield* redactedAnswer(payload)
    expect(answer).toEqual(O.none())
  })
)

it("covers every secret shape with a canary", () => {
  expect(A.dedupe(A.map(canaries, ([shape]) => shape))).toHaveLength(10)
})
