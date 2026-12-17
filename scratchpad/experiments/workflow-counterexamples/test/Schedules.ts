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
    for (const [boundary, tail] of A.cartesian(A.fromIterable(boundaries(first)), tails)) {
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
  if (A.isReadonlyArrayEmpty(rest)) yield []
  for (const [index, call] of rest.entries()) {
    if (A.some(rest, (other) => other.end < call.start)) continue
    for (const tail of orders(A.remove(rest, index))) yield [call, ...tail]
  }
}

export interface Example {
  readonly s: Schedule
  readonly o: Observation
}

interface RunExample extends Example {
  readonly run: string
}

// Each candidate order gets its own sequential model.
const model = ({ s, o, run }: RunExample) => {
  let snapshot = "Draft"
  let injected = false
  const actions: Array<string> = []
  const messages: Array<string> = []

  const recordActions = ({ event, fails }: { readonly event: string; readonly fails: boolean }) => {
    actions.push(`${run}:publish:${event}`)
    if (fails && s.fault === "publish") return
    const provisional = s.provisional && event === "approve"
    messages.push(`${run}:${event}:${provisional ? "provisional" : "final"}`)
    if (event === "approve") actions.push(`${run}:notify:approve`)
  }

  const finish = (event: string) => {
    const state = event === "approve" ? "Approved" : "Denied"
    snapshot = `${state}/Draft>${event}>${state}`
    return `Finished:${event === "approve" ? "publish,notify" : "publish"}:${snapshot}`
  }

  const shouldInject = () => run === "one" && !injected && s.fault !== "none"
  // The frozen model allows either replaying a stored failure or trying the action again.
  const matchesReply = (call: Reply) => {
    if (snapshot !== "Draft") return call.result === `Refused:AlreadyFinished:${snapshot}`
    const event = decision(call.letter)
    const sameEvent = event === decision(A.headNonEmpty(s.calls))
    if (injected && sameEvent && call.result === "Failed") return true
    const fails = sameEvent && shouldInject()
    recordActions({ event, fails })
    if (!fails) return call.result === finish(event)
    injected = true
    return call.result === "Failed"
  }

  const observed = (actual: ReadonlyArray<string>) => A.join(A.filter(actual, Str.startsWith(`${run}:`)), "|")
  const matchesHistory = () =>
    observed(o.stored) === `${run}:${snapshot}` &&
    observed(o.actions) === A.join(actions, "|") &&
    observed(o.messages) === A.join(messages, "|")
  return { matchesReply, matchesHistory }
}

const legal = (example: RunExample) => (order: ReadonlyArray<Reply>) => {
  const { s, o, run } = example
  // Entry proves admission of the held call. No order is imposed on its waiters.
  if (s.hold !== "none" && run === "one" && order[0] !== o.replies[0]) return false
  const prediction = model(example)
  return A.every(order, prediction.matchesReply) && prediction.matchesHistory()
}

const runFindings = ({ s, o, run }: RunExample) => {
  const rules: Array<string> = []
  const calls = A.filter(o.replies, (call) => target(call.letter) === run)
  if (A.filter(calls, (call) => Str.startsWith(call.result, "Finished:")).length > 1) rules.push("two-winners")
  if (!A.some(A.fromIterable(orders(calls)), legal({ s, o, run }))) rules.push("no-serial-order")
  // A recipient can act on either final decision.
  if (A.contains(o.messages, `${run}:approve:final`) && A.contains(o.messages, `${run}:deny:final`))
    rules.push("conflicting-finals")
  return rules
}

export const findings = ({ s, o }: Example) => {
  const rules = A.flatMap(A.dedupe(A.map(s.calls, target)), (run) => runFindings({ s, o, run }))
  if (A.contains(o.trace, "overlap")) rules.push("concurrent-admission")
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

export const byKey = (id: string) => O.getOrThrow(A.findFirst(A.fromIterable(schedules()), (s) => key(s) === id))
