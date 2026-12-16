---
type: History
title: UTF-8 byte count measurements
description: Compare the JSONL scan, a cached TextEncoder and Effect ByteSize on Bun and Node.
---

# UTF-8 byte count measurements

The chosen API uses a cached encoder in `@beep/text/Utf8`. Use `Utf8.size` for budgets and
`Utf8.byteLength` for numeric offsets. D1 compares sizes on the serialized JSON including delimiters.
JSONL advances numeric cursors. The reproduction below uses the original JSONL scan at the baseline commit.

Effect 4.2.1's `ByteSize` brands a bigint. The `bytes(number)` constructor validates a non-negative safe integer and calls `BigInt`. It accepts an existing byte count. The installed Effect source has private UTF-8 counters in `ui/MessageLog.ts` and `chat/ChatMarkdown.ts`. By inspection they count a lone high surrogate as four and two bytes respectively. TextEncoder produces three bytes for U+FFFD.

## Measurements

Measured on 2026-12-15 at baseline `916e243f808ab01287d7bd8176f3eab76f713cba`, with Effect 4.2.1 on Linux 7.3.9-1-cachyos x86-64 and an AMD Ryzen Threadripper 9970X. Bun 1.4.4 and Node 26.15.0 (V8 14.6.202.34-node.58) ran sequentially with CPU affinity set to logical CPU 8. Each case used one warm-up and seven timed samples per method, rotating method order. The fixture strings were built and checked before timing. Each timed sample checked its accumulated byte count after stopping the clock.

Values are median ns/op with the minimum and maximum in parentheses. Wrapped columns include converting the resulting bigint back to a number for the common checksum. They measure the round trip, so the timings do not isolate the constructor.

| Runtime | Input | UTF-8 bytes | JSONL scan | Cached encoder | Scan + ByteSize | Encoder + ByteSize |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Bun | Short SKU | 10 | 511.7 (423.0–553.5) | 27.3 (21.6–31.7) | 523.8 (445.2–581.7) | 37.7 (32.5–50.8) |
| Bun | Escaped JSON | 155–156 | 7,292 (5,800–9,698) | 58.0 (53.7–91.0) | 7,187 (6,520–7,866) | 71.1 (58.2–89.2) |
| Bun | Large multibyte JSON | 900,166–900,292 | 27,773,059 (25,299,503–34,589,558) | 239,467 (170,058–350,127) | 28,055,123 (22,464,201–30,766,718) | 276,990 (223,508–315,517) |
| Node | Short SKU | 10 | 170.6 (138.0–235.6) | 43.5 (39.3–56.9) | 194.6 (152.7–231.5) | 56.8 (55.0–63.4) |
| Node | Escaped JSON | 155–156 | 2,768 (2,157–3,201) | 269.4 (233.7–333.3) | 2,674 (2,273–3,529) | 268.7 (255.6–349.9) |
| Node | Large multibyte JSON | 900,166–900,292 | 12,098,855 (10,002,301–16,083,655) | 441,147 (359,312–474,607) | 10,864,450 (10,236,599–14,060,803) | 491,326 (360,665–545,432) |

The encoder's median was about 19×, 126× and 116× faster on Bun and 3.9×, 10× and 27× faster on Node, respectively. The encoder's ByteSize round trip added about 10 ns on Bun and 13 ns on Node for the short SKU, based on the difference between medians. Variation in the large-input runs makes the difference between the two encoder columns an unreliable estimate of that conversion cost.

## Surrogate parity

Both runtimes passed 1,124,645 checks for all four methods. The inputs include 13 explicit examples with expected counts, all 65,536 individual UTF-16 code units, all 1,048,576 valid high/low pairs, 10,000 deterministic surrogate-heavy strings, and 520 timing fixtures. The expected counts include three bytes for either lone surrogate, four for a valid pair and eight for the serialized JSON string holding an isolated high surrogate (quotes plus the six-character escape). Each check uses the supplied count where present and TextEncoder otherwise.

## What the timing covers

These are steady-state, repeated reads of synthetic strings that were already serialized. The harness does not measure end-to-end import, Cloudflare Workers or browsers, fresh string and substring costs, heap peaks, or GC separately. The JSONL scan avoids an encoded byte array. TextEncoder creates one per call, including about 900 KB for each large fixture. Scan timings describe the existing Effect-helper-based implementation. A direct JavaScript scan or a different counting API could have different costs.

## Reproduce

From a checkout of the baseline with its locked dependencies installed, copy the JavaScript block into a scratch file outside the repository and use it as terminal input. Run from the repository root so the two imports resolve there. Select a logical CPU available on your machine.

```sh
taskset -c 8 bun run - < /tmp/utf8-measure.txt
taskset -c 8 node --input-type=module - < /tmp/utf8-measure.txt
```

```js
import { createRequire } from "node:module"

const require = createRequire(process.cwd() + "/package.json")
const ByteSize = await import(require.resolve("effect/ByteSize"))
const { utf8Length } = await import(process.cwd() + "/packages/foundation/modeling/jsonl/src/internal/utf8.ts")
const encoder = new TextEncoder()
const encoded = (text) => encoder.encode(text).byteLength
const methods = [
  ["scan", utf8Length],
  ["encoder", encoded],
  ["scan + ByteSize", (text) => Number(ByteSize.toBigInt(ByteSize.bytes(utf8Length(text))))],
  ["encoder + ByteSize", (text) => Number(ByteSize.toBigInt(ByteSize.bytes(encoded(text))))],
]
const escaped = (i) => ({
  sku: "SKU-" + (100000 + i),
  name: 'Café "東京" \\ € 😀\n\t',
  decision: JSON.stringify({ text: 'quote " slash \\ line\n', lone: "\ud800" }),
  quantity: i % 97,
})
const cases = [
  ["short SKU", 200_000, (i) => "SKU-" + (100000 + i)],
  ["escaped JSON", 60_000, (i) => JSON.stringify(escaped(i)) + "\n"],
  ["large multibyte JSON", 64, (i) => JSON.stringify({
    ...escaped(i), notes: 'é€漢😀\n\\"'.repeat(50_000 + i),
  }) + "\n"],
].map(([name, repeats, make]) => [name, repeats,
  Array.from({ length: name === "large multibyte JSON" ? 8 : 256 }, (_, i) => make(i)),
])

let verified = 0
function check(text, expected = encoded(text)) {
  for (const [name, measure] of methods) {
    if (measure(text) !== expected) throw Error(name + " mismatch for " + JSON.stringify(text))
  }
  verified++
}
for (const [text, expected] of [
  ["", 0], ["\0\u007f\u0080\u07ff\u0800", 9], ["\ufffd", 3],
  ["\ud800", 3], ["\udc00", 3], ["\ud800a", 4], ["\ud800\ud800", 6],
  ["\ud800\udfff", 4], ["\udc00\ud800", 6], ["\ud800\ud800\udc00", 7],
  ["\ud800\udc00\udc00", 7], ["é€漢😀", 12], [JSON.stringify("\ud800"), 8],
]) check(text, expected)
for (let unit = 0; unit <= 0xffff; unit++) check(String.fromCharCode(unit))
for (let high = 0xd800; high <= 0xdbff; high++) {
  for (let low = 0xdc00; low <= 0xdfff; low++) check(String.fromCharCode(high, low), 4)
}
let rng = 0x853abc71
for (let sample = 0; sample < 10_000; sample++) {
  let text = ""
  for (let i = 0; i < sample % 25; i++) {
    rng = (Math.imul(rng, 1_664_525) + 1_013_904_223) >>> 0
    const highBits = rng >>> 16
    text += String.fromCharCode(i % 3 === 0 ? 0xd800 + (highBits % 2048) : highBits)
  }
  check(text)
}
for (const [, , values] of cases) for (const value of values) check(value)
console.log({ versions: process.versions.bun ?? process.versions.node, verified })

function time(measure, values, repeats) {
  const start = performance.now()
  let sum = 0
  for (let i = 0; i < repeats; i++) sum += measure(values[i % values.length])
  return [(performance.now() - start) * 1e6 / repeats, sum]
}
for (const [name, repeats, values] of cases) {
  const sizes = values.map(encoded)
  const expected = Array.from({ length: repeats }, (_, i) => sizes[i % sizes.length])
    .reduce((sum, bytes) => sum + bytes, 0)
  const timings = methods.map(() => [])
  for (let sample = -1; sample < 7; sample++) {
    for (let order = 0; order < methods.length; order++) {
      const index = (order + sample + methods.length) % methods.length
      const [elapsed, sum] = time(methods[index][1], values, repeats)
      if (sum !== expected) throw Error("checksum mismatch")
      if (sample >= 0) timings[index].push(elapsed)
    }
  }
  console.log(name, { minBytes: Math.min(...sizes), maxBytes: Math.max(...sizes), repeats })
  for (const [index, [method]] of methods.entries()) {
    console.log(method, timings[index].map((ns) => ns.toFixed(1)).join(" "), "ns/op")
  }
}
```
