/**
 * The session that a captured file belongs to: each harness's own names for its files, the sub-agent files that lie
 * under a session's folder, and the paths that name no session. Every id here is invented for the test.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import type { Harness } from "@beep/agent-record-model/Common"

import { sessionOf } from "../src/SessionFile.rules.ts"

/** The session that each path names, or null for a path that names none. */
const named = ({ harness, files }: { readonly harness: Harness; readonly files: ReadonlyArray<string> }) =>
  A.map(files, (file) => [file, O.getOrNull(sessionOf({ harness, file }))])

it("names the session of each harness's files, and none for the rest", () => {
  expect(
    named({
      harness: "ClaudeCode",
      files: [
        "one.jsonl",
        "one/subagents/agent-a.jsonl",
        "one/subagents/agent-a.meta.json",
        "one/workflows/wf_x.json",
        "one.meta.json",
        "../one.jsonl",
        "./one.jsonl",
        "/one.jsonl",
        ".jsonl"
      ]
    })
  ).toEqual([
    ["one.jsonl", "one"],
    ["one/subagents/agent-a.jsonl", "one"],
    ["one/subagents/agent-a.meta.json", "one"],
    ["one/workflows/wf_x.json", "one"],
    ["one.meta.json", null],
    ["../one.jsonl", null],
    ["./one.jsonl", null],
    ["/one.jsonl", null],
    [".jsonl", null]
  ])
  expect(
    named({ harness: "T3Code", files: ["two.t3.json", "two.t3-state.json", "two.jsonl", "a/two.t3.json"] })
  ).toEqual([
    ["two.t3.json", "two"],
    ["two.t3-state.json", "two"],
    ["two.jsonl", null],
    ["a/two.t3.json", null]
  ])
  expect(
    named({ harness: "Codex", files: ["three.codex-rollout.jsonl", "three.codex-state.json", "three", "three.jsonl"] })
  ).toEqual([
    ["three.codex-rollout.jsonl", "three"],
    ["three.codex-state.json", "three"],
    ["three", null],
    ["three.jsonl", null]
  ])
  expect(named({ harness: "Grok", files: ["four/summary.json", "four", "a.b/summary.json"] })).toEqual([
    ["four/summary.json", "four"],
    ["four", null],
    ["a.b/summary.json", null]
  ])
  expect(named({ harness: "Cursor", files: ["five.jsonl", "five/one.jsonl"] })).toEqual([
    ["five.jsonl", null],
    ["five/one.jsonl", null]
  ])
})
