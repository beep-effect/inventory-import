/**
 * The canary session: a made-up transcript with a planted secret of every kind (each known format, a high-entropy
 * string and a value set in the test's environment) comes out of the redactor with no canary left, and the counts
 * match the plants by kind. Every canary is built here from parts at run time and is not a real secret.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Str from "effect/String"

import type { SecretKind } from "@beep/agent-record-model/Evidence"
import { entropy, isHighEntropy, machineSecrets, makeRedactor, placeholder } from "@beep/agent-record/Redaction"

/** A canary of one kind, joined from parts so no secret-shaped text sits whole in the source. */
const canary = (plant: { readonly kind: SecretKind; readonly parts: ReadonlyArray<string> }) => ({
  kind: plant.kind,
  value: A.join(plant.parts, "")
})

const machineValue = A.join(["canary", "-machine-", "value-", "7Q2x"], "")

const plants = [
  canary({ kind: "AnthropicKey", parts: ["sk-", "ant-", "api03-", "CanaryCanaryCanary0123456789abcd"] }),
  canary({ kind: "OpenAiKey", parts: ["sk-", "proj-", "CanaryCanaryCanary0123456789abcd"] }),
  canary({ kind: "GitHubToken", parts: ["gh", "p_", "CanaryCanaryCanary0123456789abcdefgh"] }),
  canary({ kind: "AwsAccessKey", parts: ["AK", "IA", "CANARYCANARY0123"] }),
  canary({ kind: "SlackToken", parts: ["xo", "xb-", "0000000000-canarycanary"] }),
  canary({ kind: "OnePasswordToken", parts: ["op", "s_", "eyJjYW5hcnkiOiJjYW5hcnkifQ0123456789"] }),
  canary({ kind: "Jwt", parts: ["ey", "JhbGciOiJub25lIn0", ".", "eyJjYW5hcnkiOnRydWV9", ".", "Y2FuYXJ5Y2FuYXJ5"] }),
  canary({
    kind: "PrivateKey",
    parts: ["-----BEGIN ", "OPENSSH PRIVATE KEY-----\\n", "Y2FuYXJ5\\n", "-----END ", "OPENSSH PRIVATE KEY-----"]
  }),
  canary({ kind: "HighEntropy", parts: ["Zq7Lw2Xv9Kp4", "Rt6Ym1Nc8Bh3", "Gd5Fs0Jx"] }),
  canary({ kind: "MachineSecret", parts: [machineValue] })
]

/** A made-up session: one JSON line a plant, as a tool's output would carry it, between ordinary lines. */
const session = A.join(
  [
    `{"type":"user","cwd":"/work/widgets","message":"Ada Lovelace asked for the totals"}`,
    ...A.map(plants, (plant) => `{"type":"tool_result","content":"value: ${plant.value} end"}`),
    `{"type":"assistant","message":"commit 0f3c2a9e5b7d1c4a8e6f2b9d0c3a5e7f1b2d4c6a, session 6f1e2d3c-4b5a-4c6d-8e7f-9a0b1c2d3e4f"}`
  ],
  "\n"
)

const encode = (text: string) => new TextEncoder().encode(text)
const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes)

/** The machine's secrets as a run reads them, from an environment set by the test. */
const secretsFrom = (env: Record<string, string>) =>
  machineSecrets.pipe(
    Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnv({ env })),
    Effect.map((secrets) => ({ secrets }))
  )

describe("the redactor", () => {
  it.effect(
    "leaves no canary in the canary session, and counts each plant by its kind",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ConfigProvider.SourceError> {
      const { secrets } = yield* secretsFrom({
        CANARY_API_TOKEN: machineValue,
        HOME: "/home/canary",
        SHORT_TOKEN: "abc"
      })
      expect(secrets).toStrictEqual([machineValue])
      const redacted = yield* makeRedactor({ machineSecrets: secrets }).redact(encode(session))
      const text = decode(redacted.bytes)
      A.forEach(plants, (plant) => {
        assertFalse(Str.includes(plant.value)(text))
        assertTrue(Str.includes(placeholder(plant.kind))(text))
      })
      const counted = A.sort(
        A.map(redacted.redactions, (one) => `${one.kind}:${one.count}`),
        (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
      )
      const planted = A.sort(
        A.map(plants, (plant) => `${plant.kind}:1`),
        (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
      )
      expect(counted).toStrictEqual(planted)
    })
  )

  it.effect(
    "keeps names, prose, a commit hash, a session's UUID, a tool's name, a word holding sk- and a path, and the bytes as read when nothing is found",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const plain = A.join(
        [
          `{"type":"assistant","message":"Ada Lovelace merged 0f3c2a9e5b7d1c4a8e6f2b9d0c3a5e7f1b2d4c6a in 6f1e2d3c-4b5a-4c6d-8e7f-9a0b1c2d3e4f"}`,
          `{"type":"tool_use","name":"mcp__claude_ai_Microsoft_365__outlook_batch_modify_labels_v2"}`,
          `{"type":"attachment","content":"task-notification-for-the-background-job-number-12"}`,
          `{"type":"tool_use","file_path":"/home/someone/Widgets2/packages/tool/agent-record9/src/Redaction_v2"}`
        ],
        "\n"
      )
      const bytes = encode(plain)
      const redacted = yield* makeRedactor({ machineSecrets: [] }).redact(bytes)
      expect(redacted.redactions).toStrictEqual([])
      assertTrue(redacted.bytes === bytes)
    })
  )

  it.effect(
    "replaces a machine secret escaped inside a JSON string, and leaves a base64 run too long to be a secret",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const quoted = A.join(["canary", '"quoted', "\\value"], "")
      const escaped = A.join(["canary", '\\"quoted', "\\\\value"], "")
      const image = Str.repeat(20)("iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB")
      const redacted = yield* makeRedactor({ machineSecrets: [quoted] }).redact(
        encode(`{"content":"${escaped}","image":"${image}"}`)
      )
      const text = decode(redacted.bytes)
      assertFalse(Str.includes(escaped)(text))
      assertTrue(Str.includes(image)(text))
      expect(A.map(redacted.redactions, (one) => one.kind)).toStrictEqual(["MachineSecret"])
    })
  )

  it.effect(
    "replaces a secret that begins right after an escape, and leaves the escape and the line's JSON whole",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { redact } = makeRedactor({ machineSecrets: [machineValue] })
      const colours = [
        "\u001b[32m",
        "\\u001b[32m",
        "\\\\u001b[32m",
        "\\u001b[01;31m\\u001b[K",
        "\\u001b[m",
        "\\x1b[1;32m"
      ]
      const escapes = [
        "\\n",
        "\\t",
        "\\r",
        "\\/",
        "\\u000a",
        "\\\\",
        "\\\\n",
        "\\\\u000a",
        "\\\\\\n",
        "%3D",
        ...colours
      ]
      const lines = A.flatMap(plants, (plant) =>
        A.map(escapes, (escape) => ({
          given: `{"content":"first${escape}${plant.value}${escape}last"}`,
          hoped: `{"content":"first${escape}${placeholder(plant.kind)}${escape}last"}`
        }))
      )
      const texts = yield* Effect.forEach(
        lines,
        ({ given }) => Effect.map(redact(encode(given)), ({ bytes }) => decode(bytes)),
        { concurrency: 1 }
      )
      expect(texts).toStrictEqual(A.map(lines, ({ hoped }) => hoped))
    })
  )

  it.effect(
    "replaces a secret of the shortest length whose own first letter could end an escape",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { redact } = makeRedactor({ machineSecrets: [] })
      const secret = "nq7Lw2Xv9Kp4Rt6Ym1Nc8Bh3Gd5Fs0Jx"
      const redacted = yield* Effect.forEach(
        [`"\\\\${secret}"`, `"\\\\n${secret}"`, `"\\n${secret}"`, `"\\${secret}"`],
        (text) => Effect.map(redact(encode(text)), ({ bytes }) => decode(bytes)),
        { concurrency: 1 }
      )
      expect(secret).toHaveLength(32)
      expect(redacted).toStrictEqual([
        // Behind two backslashes the letter is the secret's own, and behind one it ends the line break.
        '"\\\\[REDACTED:highEntropy]"',
        '"\\\\n[REDACTED:highEntropy]"',
        '"\\n[REDACTED:highEntropy]"',
        `"\\${secret}"`
      ])
    })
  )

  it("reads a hexadecimal hash as below the entropy floor and a random token as above it", () => {
    assertTrue(entropy("0f3c2a9e5b7d1c4a8e6f2b9d0c3a5e7f1b2d4c6a") <= 4)
    assertFalse(isHighEntropy("0f3c2a9e5b7d1c4a8e6f2b9d0c3a5e7f1b2d4c6a"))
    assertTrue(isHighEntropy(A.join(["Zq7Lw2Xv9Kp4", "Rt6Ym1Nc8Bh3", "Gd5Fs0Jx"], "")))
  })
})
