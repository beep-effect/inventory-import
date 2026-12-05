/**
 * Rebuild Codex session rows from the captured state and history stores.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { KnownText, UnknownSetting } from "@beep/agent-record-model/Common"
import { ParserVersion, RunSettings, SessionKey, WitnessUnread } from "@beep/agent-record-model/Witness"

import type { DatedRows, TranscriptPart } from "./ClaudeWitness.task.ts"
import { codexBriefingReads } from "./CodexBriefingReads.task.ts"
import type { CodexThread } from "./CodexCapture.schema.ts"
import { CodexPage, codexThreadOf } from "./CodexCapture.schema.ts"
import { rebuildSessionPages } from "./WitnessPages.task.ts"
import { countInvalidJsonLines, decodeEvidenceText } from "./WitnessText.task.ts"

/**
 * The parser version stamped on Codex Witness rows.
 *
 * @category constants
 */
export const codexParserVersion = ParserVersion.make("codex@2")

const unknown = UnknownSetting.make({})
const recorded = (value: O.Option<string>) =>
  value.pipe(O.filter(Str.isNonEmpty), O.match({ onNone: () => unknown, onSome: (value) => KnownText.make({ value }) }))

const readPage = S.decodeUnknownOption(CodexPage)

/**
 * Read a Codex session from its captured state, history and rollout evidence.
 *
 * @category converting
 */
export const parseCodex = (parts: A.NonEmptyReadonlyArray<TranscriptPart>): DatedRows => {
  const unread = (part: TranscriptPart) => (reason: string) =>
    WitnessUnread.make({
      harness: "Codex",
      parsedBy: codexParserVersion,
      file: part.segment.file,
      evidence: [part.segment.sha256],
      reason
    })
  const isRollout = (part: TranscriptPart) => Str.endsWith(".codex-rollout.jsonl")(part.segment.file)
  const [decoded, failures] = A.partition(parts, (part) => {
    const text = decodeEvidenceText(part.bytes)
    if (isRollout(part)) {
      if (O.isNone(text)) return Result.fail(unread(part)("missing or unreadable Codex rollout, or invalid UTF-8"))
      const bad = countInvalidJsonLines(text.value)
      return bad > 0
        ? Result.fail(unread(part)(`${bad} Codex rollout records could not be decoded as JSON`))
        : Result.succeed(O.none<{ readonly thread: CodexThread; readonly segment: TranscriptPart["segment"] }>())
    }
    const page = text.pipe(
      O.flatMap(readPage),
      O.filter(
        (value) =>
          codexThreadOf(part.segment.file) === value.thread.id &&
          A.every(value.rows, (row) => (row.thread_id ?? row.id ?? row.parent_thread_id) === value.thread.id)
      )
    )
    return O.match(page, {
      onSome: ({ thread }) => Result.succeed(O.some({ thread, segment: part.segment })),
      onNone: () =>
        Result.fail(
          unread(part)(
            O.isNone(text)
              ? "segment missing, unreadable or inconsistent with its digest"
              : "invalid Codex history page"
          )
        )
    })
  })
  const rollout = A.filter(parts, isRollout)
  return rebuildSessionPages({
    first: A.headNonEmpty(parts).segment,
    pages: A.getSomes(decoded),
    failures,
    sessionFields: ({ thread, evidence }) => ({
      session: SessionKey.make({ harness: "Codex", sessionId: thread.id }),
      file: `${thread.id}.codex-state.json`,
      startedAt: thread.created_at_ms,
      worktree: KnownText.make({ value: thread.cwd }),
      branch: recorded(thread.git_branch),
      evidence: [...evidence, ...A.map(rollout, (part) => part.segment.sha256)],
      briefingReads: codexBriefingReads({ id: thread.id, rollout }),
      parsedBy: codexParserVersion,
      settings: RunSettings.make({
        modelAsked: recorded(thread.model),
        modelAnswered: unknown,
        effort: recorded(thread.reasoning_effort),
        ultracode: unknown,
        fastMode: unknown,
        harnessVersion: recorded(O.some(thread.cli_version)),
        route: unknown
      })
    })
  })
}
