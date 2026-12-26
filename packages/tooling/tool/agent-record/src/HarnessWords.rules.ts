/**
 * The fixed words by which Claude Code and T3 Code set what they or another agent wrote apart from a person's words.
 *
 * **Details**
 *
 * Both put such text where a person's message stands. The one thing not to break: a form is as much of the fixed wording
 * as there is, because a person can begin a message with the first few words of it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { MessageAuthor } from "@beep/agent-record-model/Message"
import { ByHarness, ByOtherAgent, ByUnknown } from "@beep/agent-record-model/Message"

/**
 * How what somebody else wrote begins, and who that is
 *
 * @category models
 */
export interface Mark {
  readonly form: RegExp
  readonly author: MessageAuthor
}

const notice = ByHarness.make({ sign: "Notice" })

/** How what the harness, T3 Code or another agent wrote begins, where a person's words would stand. */
const machineWords: ReadonlyArray<Mark> = [
  { form: /^\[T3 Code: the agent in T3 thread [^\]]*\]/, author: ByOtherAgent.make({ sign: "SentByThread" }) },
  { form: /^\[T3 Code: scheduled task [^\]]*\]/, author: ByUnknown.make({ sign: "Scheduled" }) },
  { form: /^\[T3 Code: this message came through [^\]]*\]/, author: ByUnknown.make({ sign: "ThroughTools" }) },
  { form: /^<task-notification>/, author: notice },
  { form: /^<(?:bash-stdout|local-command-[a-z]+)>/, author: ByHarness.make({ sign: "CommandOutput" }) },
  { form: /^Delegated task (?:".*" )?\[[\w-]+\]/, author: notice },
  {
    form: /^Delegated task \S+ (?:reached a terminal state|asked a question and is still|is blocked on a question)/,
    author: notice
  },
  { form: /^Delegated tasks? finished\. (?:Read the result with|Call) task_status /, author: notice },
  { form: /^The thread you launched, .*, ended: /, author: notice },
  {
    form: /^Note: (?:the T3 server restarted|the agent runtime process exited), and this background work was cancelled /,
    author: notice
  },
  { form: /^Update on pull request #\d+ \([^)]*\), which T3 Code is watching for you:/, author: notice },
  { form: /^Context handoff \([^)]*\)(?::\s|\. \d+ handoff records;)/, author: ByHarness.make({ sign: "Summary" }) }
]

/** What the harness writes before the words of a message. */
const reminders = /^\s*(?:<system-reminder>[\s\S]*?<\/system-reminder>\s*)+/

/** How T3 Code sets a person's words apart from what it or an agent wrote before them in the same message. */
const personSays = "\n\nUser message:\n"

/**
 * What a person said in a message: all of it, or what follows a machine's words in it, or nothing.
 *
 * @category getters
 */
export const saidByPerson = (message: string): O.Option<string> => {
  const words = pipe(message, Str.replace(reminders, ""), Str.trimStart)
  return A.some(machineWords, ({ form }) => form.test(words))
    ? pipe(
        words,
        Str.indexOf(personSays),
        O.flatMap((at) => saidByPerson(Str.slice(at + personSays.length)(words)))
      )
    : O.some(words)
}

/**
 * What T3 Code puts before the whole message where the person chose the longest thinking.
 *
 * @category constants
 */
export const thinksLonger = /^Ultrathink: ?/

/**
 * How T3 Code begins the task of an agent that it gives a role.
 *
 * @category constants
 */
export const role = /^Act as the .{1,200}? sub-agent for this task\. ?/

/**
 * What T3 Code tells a thread once it stands in its new folder.
 *
 * @category constants
 */
export const moved = /^Handoff succeeded\. You're in the new worktree/

/**
 * How a message begins where T3 Code put before it what was said in another session. That stands before any mark.
 *
 * @category constants
 */
export const handedOver = /^(?:Context handoff \(|You are in a side chat beside the main thread\.)/

/**
 * A command to the harness. T3 Code puts no mark on one, so in it nobody knows whether a person sent it.
 *
 * @category constants
 */
export const command = /^(?:\/|\p{Sc}[a-zA-Z0-9:_-]*[a-zA-Z])/u

/**
 * Threads that began earlier were started by a T3 Code that marked no message, whoever sent it.
 *
 * @category constants
 */
export const marksSince = DateTime.makeUnsafe("2026-11-21T00:00:00Z")
