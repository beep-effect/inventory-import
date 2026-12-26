/**
 * The session that a captured file belongs to, told from its path under its source's root. An erase and a refusal both
 * read it here, so a file that an erase removes is one that the next capture refuses.
 *
 * @packageDocumentation
 */

import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { Harness } from "@beep/agent-record-model/Common"

import { CodexThreadId, codexThreadOf } from "./CodexCapture.schema.ts"
import { GrokSessionId } from "./GrokCapture.schema.ts"
import { T3ThreadId, t3ThreadOf } from "./T3Capture.schema.ts"

/** The first folder of a path, when it has one. */
const firstFolder = (file: string): O.Option<string> =>
  Str.indexOf("/")(file).pipe(O.map((at) => Str.slice(0, at)(file)))

/** The name of a Claude Code transcript that lies in no folder. */
const transcriptName = (file: string): O.Option<string> =>
  pipe(file, O.liftPredicate(Str.endsWith(".jsonl")), O.map(Str.replace(/\.jsonl$/, "")))

/**
 * Whether a file is a sub-agent's transcript beside its session's, where older versions of the harness kept it. Its path
 * does not name its session. Its lines do.
 *
 * @category predicates
 */
export const isBesideParent = (file: string): boolean => /^agent-[^/]+\.jsonl$/.test(file)

/** Whether a name can be a session's: `.` and `..` are places, not sessions. */
const namesSession = (name: string): boolean => Str.isNonEmpty(name) && name !== "." && name !== ".."

/**
 * The harness's own id of the session that a file belongs to, or nothing when its path names none.
 *
 * **Details**
 *
 * A Claude Code sub-agent's file lies in a folder named after its session, and belongs to that session.
 *
 * @category getters
 */
export const sessionOf = ({ harness, file }: { readonly harness: Harness; readonly file: string }): O.Option<string> =>
  Harness.matchOrElse(
    harness,
    {
      ClaudeCode: () =>
        firstFolder(file).pipe(
          O.orElse(() => transcriptName(file)),
          O.filter(namesSession)
        ),
      T3Code: () => pipe(file, O.liftPredicate(Str.endsWith(".json")), O.map(t3ThreadOf), O.filter(T3ThreadId.is)),
      Codex: () => O.some(codexThreadOf(file)).pipe(O.filter((thread) => thread !== file && CodexThreadId.is(thread))),
      Grok: () => firstFolder(file).pipe(O.filter(GrokSessionId.is))
    },
    () => O.none()
  )
