/**
 * Rebuild Codex session rows from the captured state and history stores.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as MutableList from "effect/MutableList"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { KnownText, UnknownSetting } from "@beep/agent-record-model/Common"
import { ParserVersion, RunSettings, SessionKey, WitnessUnread } from "@beep/agent-record-model/Witness"

import type { DatedRows, TranscriptPart } from "./ClaudeWitness.task.ts"
import { codexBriefingReads } from "./CodexBriefingReads.task.ts"
import { CodexPage, codexThreadOf } from "./CodexCapture.schema.ts"
import { rebuildSessionPages } from "./WitnessPages.task.ts"
import { countInvalidJsonLines, decodeEvidenceText } from "./WitnessText.task.ts"

/**
 * The parser version stamped on Codex Witness rows.
 *
 * @category constructors
 */
export const codexParserVersion = ParserVersion.make("codex@2")

const unknown = UnknownSetting.make({})
const recorded = (value: O.Option<string>) =>
  value.pipe(O.filter(Str.isNonEmpty), O.match({ onNone: () => unknown, onSome: (value) => KnownText.make({ value }) }))

const readPage = S.decodeUnknownOption(CodexPage)

/**
 * Read a Codex session from its captured state, history and rollout evidence.
 *
 * @category getters
 */
export const parseCodex = (parts: A.NonEmptyReadonlyArray<TranscriptPart>): DatedRows => {
  const unread = MutableList.make<WitnessUnread>()
  const raw = MutableList.make<TranscriptPart>()
  const addUnread = (part: TranscriptPart) => (reason: string) =>
    MutableList.append(
      unread,
      WitnessUnread.make({
        harness: "Codex",
        parsedBy: codexParserVersion,
        file: part.segment.file,
        evidence: [part.segment.sha256],
        reason
      })
    )
  return rebuildSessionPages({
    parts,
    unread,
    readPage: (part) => {
      const text = decodeEvidenceText(part.bytes)
      if (Str.endsWith(".codex-rollout.jsonl")(part.segment.file)) {
        MutableList.append(raw, part)
        if (O.isNone(text)) addUnread(part)("missing or unreadable Codex rollout, or invalid UTF-8")
        else {
          const bad = countInvalidJsonLines(text.value)
          if (bad > 0) addUnread(part)(`${bad} Codex rollout records could not be decoded as JSON`)
        }
        return O.none()
      }
      const page = text.pipe(
        O.flatMap(readPage),
        O.filter(
          (value) =>
            codexThreadOf(part.segment.file) === value.thread.id &&
            A.every(value.rows, (row) => (row.thread_id ?? row.id ?? row.parent_thread_id) === value.thread.id)
        )
      )
      if (O.isNone(page))
        addUnread(part)(
          O.isNone(text) ? "segment missing, unreadable or inconsistent with its digest" : "invalid Codex history page"
        )
      return page
    },
    sessionFields: ({ thread, evidence }) => {
      const rollout = MutableList.takeAll(raw)
      return {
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
      }
    }
  })
}
