/**
 * A briefing admits only outcomes with a stated link to its repository and subject.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { Briefing, BriefingCandidate, buildBriefing } from "@beep/agent-record-model/Briefing"

it.effect(
  "keeps the stated outcome and coverage while excluding inferred, foreign, and unrelated outcomes",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const at = "2026-12-03T10:00:00.000Z"
    const repository = "example/widgets"
    const subject = { kind: "Package", name: "@example/widgets" } as const
    const stated = yield* BriefingCandidate.decodeUnknownEffect({
      repository,
      subject,
      link: "Stated",
      event: { kind: "Revert", at, reference: "commit-1" }
    })
    const inferred = yield* BriefingCandidate.decodeUnknownEffect({
      repository,
      subject,
      link: "Inferred",
      event: { kind: "Revert", at, reference: "commit-2" }
    })
    const foreign = yield* BriefingCandidate.decodeUnknownEffect({
      repository: "example/other",
      subject,
      link: "Stated",
      event: { kind: "QualityHold", at, reference: "receipt-1" }
    })
    const unrelated = yield* BriefingCandidate.decodeUnknownEffect({
      repository,
      subject: { kind: "Skill", name: "@example/widgets" },
      link: "Stated",
      event: { kind: "DecisionAgainst", at, reference: "decisions/example.md" }
    })
    const stamp = {
      repository,
      subject,
      through: "c6e126596ab38cc5545ce99b0dad57cc33101517",
      builtAt: "2026-12-04T09:00:00.000Z",
      coverage: { unreadSessions: 2, unlinkedMerges: 3 }
    }
    const briefing = yield* Briefing.decodeEffect({ ...stamp, events: [], eventCount: 0 })
    const built = buildBriefing(Struct.assign(briefing, { candidates: [stated, inferred, foreign, unrelated] }))

    const encoded = yield* Briefing.encodeEffect(built)
    expect(encoded).toEqual({ ...stamp, eventCount: 1, events: [{ kind: "Revert", at, reference: "commit-1" }] })
  })
)
