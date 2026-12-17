/** The finite input alphabet and independent sequential specification for the trial. */
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

export interface Schedule {
  readonly calls: A.NonEmptyReadonlyArray<string>
  readonly hold: "publish" | "notify" | "none"
  readonly fault: "publish" | "notify" | "none"
  readonly provisional: boolean
}

export const key = (s: Schedule) =>
  A.join([A.join(s.calls, ""), s.hold, s.fault, s.provisional ? "provisional" : "final"], "-")

export const decision = (letter: string) => (letter === "A" || letter === "a" ? "approve" : "deny")
export const target = (letter: string) => (letter === "A" || letter === "D" ? "one" : "two")

// The first send always addresses run one. All later sends start during its hold or all run sequentially.
export function* schedules(): Generator<Schedule> {
  const alphabet = ["D", "A", "d", "a"]
  const tails = [...A.cartesian(alphabet, alphabet), ...A.map(alphabet, (x) => [x]), []]
  for (const first of ["A", "D"]) {
    const sites: ReadonlyArray<Schedule["hold"]> = first === "A" ? ["notify", "publish", "none"] : ["publish", "none"]
    for (const fault of A.reverse(sites)) {
      for (const hold of sites) {
        if (fault === "publish" && hold === "notify") continue
        for (const provisional of fault === "notify" ? [false, true] : [false]) {
          for (const tail of tails) yield { calls: [first, ...tail], hold, fault, provisional }
        }
      }
    }
  }
}

export interface Reply {
  readonly start: number
  readonly end: number
  readonly letter: string
  readonly result: string
}

export interface Observation {
  readonly replies: ReadonlyArray<Reply>
  readonly stored: ReadonlyArray<string>
  readonly actions: ReadonlyArray<string>
  readonly messages: ReadonlyArray<string>
  readonly trace: ReadonlyArray<string>
  readonly progress: boolean
  readonly read: string
}

function* orders(rest: ReadonlyArray<Reply>): Generator<ReadonlyArray<Reply>> {
  if (rest.length === 0) yield []
  for (const [index, call] of rest.entries()) {
    if (A.some(rest, (other) => other.end < call.start)) continue
    for (const tail of orders(A.remove(rest, index))) yield [call, ...tail]
  }
}

// A finished run refuses every further submission.
// A second identical submission after a defect may replay the engine's stored failure
// or try the action again. Neither permits a second success after a terminal transition.
const legal = (s: Schedule, o: Observation, run: string, order: ReadonlyArray<Reply>) => {
  // Entry proves admission of the held call. No order is imposed on its waiters.
  if (s.hold !== "none" && run === "one" && order[0] !== o.replies[0]) return false
  let snapshot = "Draft"
  const actions: Array<string> = []
  const messages: Array<string> = []
  const failed = decision(A.headNonEmpty(s.calls))
  let injected = false
  for (const call of order) {
    const event = decision(call.letter)
    if (snapshot !== "Draft") {
      if (call.result !== `Refused:AlreadyFinished:${snapshot}`) return false
      continue
    }
    if (injected && event === failed && call.result === "Failed") continue
    const fails = run === "one" && !injected && s.fault !== "none" && event === failed
    actions.push(`${run}:publish:${event}`)
    if (!fails || s.fault !== "publish") {
      messages.push(`${run}:${event}:${s.provisional && event === "approve" ? "provisional" : "final"}`)
      if (event === "approve") actions.push(`${run}:notify:approve`)
    }
    if (fails) {
      injected = true
      if (call.result !== "Failed") return false
    } else {
      const state = event === "approve" ? "Approved" : "Denied"
      snapshot = `${state}/Draft>${event}>${state}`
      if (call.result !== `Finished:${event === "approve" ? "publish,notify" : "publish"}:${snapshot}`) return false
    }
  }
  const same = (actual: ReadonlyArray<string>, expected: ReadonlyArray<string>) =>
    A.join(A.filter(actual, Str.startsWith(`${run}:`)), "|") === A.join(expected, "|")
  return same(o.stored, [`${run}:${snapshot}`]) && same(o.actions, actions) && same(o.messages, messages)
}

export const findings = ({ s, o }: { s: Schedule; o: Observation }) => {
  const rules: Array<string> = []
  for (const run of A.dedupe(A.map(s.calls, target))) {
    const calls = A.filter(o.replies, (call) => target(call.letter) === run)
    if (A.filter(calls, (call) => Str.startsWith(call.result, "Finished:")).length > 1) rules.push("two-winners")
    if (!A.some(Array.from(orders(calls)), (order) => legal(s, o, run, order))) rules.push("no-serial-order")
    // A recipient can act on either final decision.
    if (o.messages.includes(`${run}:approve:final`) && o.messages.includes(`${run}:deny:final`))
      rules.push("conflicting-finals")
  }
  if (o.trace.includes("overlap")) rules.push("concurrent-admission")
  if (!o.progress) rules.push("progress-inconclusive")
  if (o.read !== "absent") rules.push(Str.startsWith(o.read, "waited:") ? "read-after-release" : "read-during-action")
  return A.dedupe(rules)
}

// The definition is projected onto the commands left in each candidate, dropping unused ending states.
export function* smaller(s: Schedule): Generator<Schedule> {
  if (s.hold !== "none") yield { ...s, hold: "none" }
  if (s.provisional) yield { ...s, provisional: false }
  else if (s.fault !== "none") yield { ...s, fault: "none" }
  for (const i of s.calls.keys()) {
    const calls = A.remove(s.calls, i)
    if (
      A.isArrayNonEmpty(calls) &&
      target(A.headNonEmpty(calls)) === "one" &&
      (i !== 0 || (s.hold === "none" && s.fault === "none"))
    )
      yield { ...s, calls }
  }
}

export const byKey = (id: string) => O.getOrThrow(A.findFirst(Array.from(schedules()), (s) => key(s) === id))
