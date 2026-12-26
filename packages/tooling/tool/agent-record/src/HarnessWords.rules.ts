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
import * as Eq from "effect/Equal"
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
const sentByThread = ByOtherAgent.make({ sign: "SentByThread" })
const scheduled = ByUnknown.make({ sign: "Scheduled" })
const throughTools = ByUnknown.make({ sign: "ThroughTools" })
const summary = ByHarness.make({ sign: "Summary" })

/** How what the harness, T3 Code or another agent wrote begins, where a person's words would stand. */
const machineWords: ReadonlyArray<Mark> = [
  { form: /^\[T3 Code: the agent in T3 thread [^\]]*\]/, author: sentByThread },
  { form: /^\[T3 Code: scheduled task [^\]]*\]/, author: scheduled },
  { form: /^\[T3 Code: this message came through [^\]]*\]/, author: throughTools },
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
  { form: /^Context handoff \([^)]*\)(?::\s|\. \d+ handoff records;)/, author: summary },
  { form: /^Pull request #\d+ \([^)]*\) was (?:merged into |closed without merging)/, author: notice },
  { form: /^Background task completed\.$/, author: notice },
  { form: /^The user linked .+ with \S+ access\. Pass environmentId /, author: notice },
  { form: /^The user declined to link .+\.$/, author: notice },
  { form: /^Linking .+ failed: [\s\S]*Call t3_environment_link again if the user still wants it\.$/, author: notice },
  { form: /^The user accepted moving this thread to .+, but the move failed: /, author: notice },
  { form: /^Your steer to thread \S+ may not have been delivered: /, author: notice }
]

/** What the harness writes before the words of a message. */
const reminders = /^\s*(?:<system-reminder>[\s\S]*?<\/system-reminder>\s*)+/

/**
 * How T3 Code sets a person's words apart from what it or an agent wrote before them in the same message.
 *
 * @category constants
 */
export const personSays = "\n\nUser message:\n"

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

/**
 * What the harness or T3 Code puts into a message at any place: a reminder, the open file or its selection, a project's
 * notes, a page from another service, what the person attached or answered to, and how to hand a result back.
 *
 * @see {@link insertedBy} for who put each in
 * @category constants
 */
export const inserted =
  /<(system-reminder|ide_opened_file|ide_selection|external_[\w.-]+|t3_context|assistant_citations)(?:\s[^>]*)?>[\s\S]*?<\/\1>|<project id="chan_[^"\s]+" type="project">[\s\S]*?<\/project>|^\[Attached \w+ "[^\n]*" is (?:saved at|unavailable): [^\n]*\]$|^\[User attached one or more files without additional text\. [^\n]*\]$|^Untrusted captured-window data follows as JSON\. [\s\S]*?^End untrusted captured-window data\.$|^\[Optional captured-window context was truncated [^\n]*\]$|\[The user invoked this skill\. Follow the instructions at: [^\n]*?\]|^A program reads the result of this turn, not a person\.\n[\s\S]*/gm

const authorBy = ({
  marks,
  words
}: {
  readonly marks: ReadonlyArray<Mark>
  readonly words: string
}): O.Option<MessageAuthor> =>
  pipe(
    marks,
    A.findFirst(({ form }) => form.test(words)),
    O.map(({ author }) => author)
  )

const insertions: ReadonlyArray<Mark> = [
  { form: /^<system-reminder/, author: ByHarness.make({ sign: "Reminder" }) },
  { form: /^<external_/, author: ByHarness.make({ sign: "External" }) },
  { form: /^A program reads /, author: notice },
  { form: /^\[The user invoked /, author: notice }
]

/**
 * Who put words into a message, for a text that {@link inserted} found.
 *
 * @category getters
 */
export const insertedBy = (words: string): MessageAuthor =>
  O.getOrElse(authorBy({ marks: insertions, words }), () => ByHarness.make({ sign: "Attached" }))

/** Forms that only the reader of messages needs. A sign of whose thread it is comes from no such words. */
const messageMarks: ReadonlyArray<Mark> = [
  ...machineWords,
  { form: /^<bash-stderr>/, author: ByHarness.make({ sign: "CommandOutput" }) },
  { form: /^<(?:teammate|cross-session)-message[\s>]/, author: sentByThread },
  {
    form: /^(?:Implement the following plan:|PLEASE IMPLEMENT THIS PLAN:)\n/,
    author: ByOtherAgent.make({ sign: "Plan" })
  },
  { form: role, author: ByOtherAgent.make({ sign: "SubAgentTask" }) },
  { form: moved, author: notice },
  { form: /^\[Request interrupted by user/, author: notice },
  { form: /^You are in a side chat beside the main thread\./, author: summary },
  { form: /^This session is being continued from a previous conversation/, author: summary }
]

/** A message without what T3 Code puts before the whole of it. */
const withoutAsk = (words: string): string => pipe(words, Str.trimStart, Str.replace(thinksLonger, ""), Str.trimStart)

/**
 * Who the fixed words at the beginning of a text name as its author.
 *
 * @category getters
 */
export const markOf = (words: string): O.Option<MessageAuthor> =>
  authorBy({ marks: messageMarks, words: withoutAsk(words) })

/**
 * Whether a text is a command to the harness, as it was typed or as the harness writes it down.
 *
 * @category predicates
 */
export const isCommand = (words: string): boolean => {
  const own = withoutAsk(words)
  return command.test(own) || /^<command-(?:name|message|args)>/.test(own)
}

/**
 * Whether T3 Code asks the agent to go on with a turn that was cut off. A person can write the same first words.
 *
 * @category predicates
 */
export const isResume = (words: string): boolean =>
  /^Continue (?:from )?where you left off\.(?:$| Your last turn was cut short, so a command )/.test(
    Str.trim(withoutAsk(words))
  )

/**
 * Whether what was said in another session follows.
 *
 * @category predicates
 */
export const isHandover = (author: MessageAuthor): boolean => Eq.equals(author, summary)

/**
 * Whether T3 Code named the author as who sent the whole message.
 *
 * @category predicates
 */
export const isSender = (author: MessageAuthor): boolean => A.contains([sentByThread, scheduled, throughTools], author)
