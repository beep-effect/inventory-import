/**
 * Inputs to one isolated T-17 story. A ruling signs the digest of the named submission unless the story changes it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as F from "effect/Function"

import type { ProbeAnswer } from "@inventory/knowledge-contract/values/ProbeAnswer.value"

type Actor =
  | "adminAgent"
  | "editorAgent"
  | "viewerAgent"
  | "viewer"
  | "editor"
  | "benjamin"
  | "otherAdmin"
  | "otherOrganization"
type Action = "SubmitProposal" | "AcceptProposal" | "RejectProposal" | "WithdrawPublication"

interface Request {
  readonly action: Action
  readonly id: string
  readonly head: number
  readonly actor: Actor
  readonly proposalId: string
  readonly state?: "Blocked" | "Cleared"
  readonly correction?: "Changed" | number
  readonly start?: number
  readonly probe?: ProbeAnswer | "GoalDone"
  readonly recheck?: number
  readonly now?: number
  readonly openedAt?: number
  readonly ruler?: Actor
  readonly wrongDigest?: boolean
  readonly signature?: "missing" | "head" | "digest" | "organization" | "ruling" | "command" | "item"
}

interface Observation {
  readonly events: ReadonlyArray<string>
  readonly result: string
  readonly receipt: unknown
  readonly head: number
  readonly pending: ReadonlyArray<string>
  readonly ruled: ReadonlyArray<string>
  readonly versions: ReadonlyArray<string>
  readonly status: string
  readonly recordedAt?: number
  readonly openedAt?: number
  readonly selfAccepted?: boolean
}

export const submit = {
  action: "SubmitProposal",
  id: "submit",
  head: 0,
  actor: "editorAgent",
  proposalId: "p1",
  state: "Blocked",
  start: 10
} as const
export const accept = {
  action: "AcceptProposal",
  id: "accept",
  head: 0,
  actor: "benjamin",
  proposalId: "p1"
} as const
export const reject = { ...accept, action: "RejectProposal", id: "reject" } as const
export const withdraw = { ...accept, action: "WithdrawPublication", id: "withdraw", head: 1, openedAt: 11 } as const
export const published = [submit, accept] as const
export const clear = {
  ...submit,
  id: "clear",
  proposalId: "p2",
  head: 1,
  correction: "Changed",
  start: 12,
  state: "Cleared"
} as const
export const approve = { ...accept, id: "approve", proposalId: "p2", head: 1 } as const

// Each call opens a fresh in-memory model. Each send in that model observes the same command store and stream.
export const openStory = (): Effect.Effect<(request: Request) => Effect.Effect<Observation>> =>
  Effect.sync(() => F.hole<(request: Request) => Effect.Effect<Observation>>())
