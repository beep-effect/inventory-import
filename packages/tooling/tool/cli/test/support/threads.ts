/**
 * Stand-ins for the T3 CLI's answers about threads.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { ThreadSendShape } from "../../src/commands/Orchestrator/ThreadSend.service.ts"
import { ThreadGone } from "../../src/commands/Orchestrator/Wake.errors.ts"

/** A lookup that finds every thread but `gone`, which are archived. */
export const archivedOnly =
  (gone: ReadonlyArray<string>): ThreadSendShape["find"] =>
  (threadId) =>
    A.contains(gone, threadId) ? Effect.fail(ThreadGone.make({ said: "the thread is archived" })) : Effect.void
