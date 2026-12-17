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

function* boundaries(first: string) {
  const sites: ReadonlyArray<Schedule["hold"]> = first === "A" ? ["notify", "publish", "none"] : ["publish", "none"]
  for (const [fault, hold] of A.cartesian(A.reverse(sites), sites)) {
    if (fault === "publish" && hold === "notify") continue
    for (const provisional of fault === "notify" ? [false, true] : [false]) yield { fault, hold, provisional }
  }
}

// The first send always addresses run one. All later sends start during its hold or all run sequentially.
export function* schedules(): Generator<Schedule> {
  const alphabet = ["D", "A", "d", "a"]
  const tails = [...A.cartesian(alphabet, alphabet), ...A.map(alphabet, (x) => [x]), []]
  for (const first of ["A", "D"]) {
    for (const [boundary, tail] of A.cartesian(Array.from(boundaries(first)), tails)) {
      yield { calls: [first, ...tail], ...boundary }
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

interface Prediction {
  snapshot: string
  injected: boolean
  readonly actions: Array<string>
  readonly messages: Array<string>
}

const recordActions = (p: Prediction, s: Schedule, run: string, event: string, fails: boolean) => {
  p.actions.push(`${run}:publish:${event}`)
  if (fails && s.fault === "publish") return
  const provisional = s.provisional && event === "approve"
  p.messages.push(`${run}:${event}:${provisional ? "provisional" : "final"}`)
  if (event === "approve") p.actions.push(`${run}:notify:approve`)
}

const finish = (p: Prediction, event: string) => {
  const state = event === "approve" ? "Approved" : "Denied"
  p.snapshot = `${state}/Draft>${event}>${state}`
  return `Finished:${event === "approve" ? "publish,notify" : "publish"}:${p.snapshot}`
}

// The frozen model allows either replaying a stored failure or trying the action again.
const matchesReply = (p: Prediction, s: Schedule, run: string, call: Reply) => {
  if (p.snapshot !== "Draft") return call.result === `Refused:AlreadyFinished:${p.snapshot}`
  const event = decision(call.letter)
  const sameEvent = event === decision(A.headNonEmpty(s.calls))
  if (p.injected && sameEvent && call.result === "Failed") return true
  const fails = sameEvent && shouldInject(p, s, run)
  recordActions(p, s, run, event, fails)
  if (!fails) return call.result === finish(p, event)
  p.injected = true
  return call.result === "Failed"
}

const shouldInject = (p: Prediction, s: Schedule, run: string) => run === "one" && !p.injected && s.fault !== "none"

const legal = (s: Schedule, o: Observation, run: string, order: ReadonlyArray<Reply>) => {
  // Entry proves admission of the held call. No order is imposed on its waiters.
  if (s.hold !== "none" && run === "one" && order[0] !== o.replies[0]) return false
  const p: Prediction = { snapshot: "Draft", actions: [], messages: [], injected: false }
  if (!A.every(order, (call) => matchesReply(p, s, run, call))) return false
  return matchesHistory(o, run, p)
}

const matchesHistory = (o: Observation, run: string, { snapshot, actions, messages }: Prediction) => {
  const same = (actual: ReadonlyArray<string>, expected: ReadonlyArray<string>) =>
    A.join(A.filter(actual, Str.startsWith(`${run}:`)), "|") === A.join(expected, "|")
  return same(o.stored, [`${run}:${snapshot}`]) && same(o.actions, actions) && same(o.messages, messages)
}

const runFindings = (s: Schedule, o: Observation, run: string) => {
  const rules: Array<string> = []
  const calls = A.filter(o.replies, (call) => target(call.letter) === run)
  if (A.filter(calls, (call) => Str.startsWith(call.result, "Finished:")).length > 1) rules.push("two-winners")
  if (!A.some(Array.from(orders(calls)), (order) => legal(s, o, run, order))) rules.push("no-serial-order")
  // A recipient can act on either final decision.
  if (o.messages.includes(`${run}:approve:final`) && o.messages.includes(`${run}:deny:final`))
    rules.push("conflicting-finals")
  return rules
}

export const findings = ({ s, o }: { s: Schedule; o: Observation }) => {
  const rules = A.flatMap(A.dedupe(A.map(s.calls, target)), (run) => runFindings(s, o, run))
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
  yield* fewerCalls(s)
}

function* fewerCalls(s: Schedule): Generator<Schedule> {
  const pinned = s.hold !== "none" || s.fault !== "none"
  for (const i of s.calls.keys()) {
    if (i === 0 && pinned) continue
    const calls = A.remove(s.calls, i)
    if (A.isArrayNonEmpty(calls) && target(A.headNonEmpty(calls)) === "one") yield { ...s, calls }
  }
}

export const byKey = (id: string) => O.getOrThrow(A.findFirst(Array.from(schedules()), (s) => key(s) === id))
