/**
 * What each request of a shared offline draft is for, read from its method, address and body alone. The journey counts
 * them, breaks one kind at a time and waits for the one that proves a fault was met.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../../src/internal/identity.ts"

/**
 * One request as the browser sends it.
 *
 * @category models
 */
export interface Sent {
  readonly method: string
  readonly url: URL
  readonly body: string | null
}

/**
 * What a request is for. `Read` asks for the shared import, `Other` is no request of a shared draft.
 *
 * @category models
 */
const SharingPurpose = LiteralKit([
  "Begin",
  "Piece",
  "Finish",
  "Match",
  "Edit",
  "Withdraw",
  "TakeBack",
  "Read",
  "Confirm",
  "Other"
]).pipe($I.annotate("SharingPurpose", { description: "What a request of a shared offline draft is for" }))

/**
 * One of the purposes a request can have.
 *
 * @category models
 */
export type SharingPurpose = typeof SharingPurpose.Type

const uuid = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}"
const imports = "/api/v1/imports"

const addresses: ReadonlyArray<{ readonly line: RegExp; readonly purpose: SharingPurpose }> = [
  { line: new RegExp(`^POST ${imports}/uploads$`), purpose: "Begin" },
  { line: new RegExp(`^PUT ${imports}/uploads/${uuid}/chunks$`), purpose: "Piece" },
  { line: new RegExp(`^POST ${imports}/uploads/${uuid}/finish$`), purpose: "Finish" },
  { line: new RegExp(`^GET ${imports}/${uuid}$`), purpose: "Read" },
  { line: new RegExp(`^POST ${imports}/${uuid}/commit$`), purpose: "Confirm" }
]

const purposeOfAct = Match.type<string>().pipe(
  Match.when("MatchColumn", (): SharingPurpose => "Match"),
  Match.when("DecideRow", (): SharingPurpose => "Edit"),
  Match.when("WithdrawAct", (): SharingPurpose => "Withdraw"),
  Match.when("UndoRowStep", (): SharingPurpose => "TakeBack"),
  Match.whenOr("ImportReview", "ImportReviewItems", "MyStepUnder", (): SharingPurpose => "Read"),
  Match.orElse((): SharingPurpose => "Other")
)

// The live model takes every act at one address and names it in the body.
const actOf = (body: string | null) =>
  O.fromNullOr(body).pipe(O.flatMap(Str.match(/"tag":"(\w+)"/)), O.flatMap(A.get(1)), O.map(purposeOfAct))

/**
 * Name what a request is for.
 *
 * @category converting
 */
export const purposeOf = ({ method, url, body }: Sent): SharingPurpose => {
  if (!Str.isEmpty(url.search)) return "Other"
  const line = `${method} ${url.pathname}`
  if (line === "POST /api/model/catalog/member/") return O.getOrElse(actOf(body), (): SharingPurpose => "Other")
  return A.findFirst(addresses, (address) => address.line.test(line)).pipe(
    O.match({ onNone: (): SharingPurpose => "Other", onSome: ({ purpose }) => purpose })
  )
}

/**
 * Whether the private page may send this request once sharing is on. A Confirm belongs to the online Review.
 *
 * @category predicates
 */
export const isSharing = (sent: Sent): boolean => !A.contains(["Confirm", "Other"], purposeOf(sent))

/**
 * What makes two tries one request: the address and the work it carries, a command with its own id. The number the
 * model's client gives each call, its trace and its headers are of the try alone.
 *
 * @category getters
 */
export const workOf = ({ method, url, body }: { readonly [Part in "body" | "method" | "url"]: string }): string => {
  const work = Str.match(/"payload":(.*?),"(?:traceId|headers)":/)(body).pipe(O.flatMap(A.get(1)))
  return `${method} ${url} ${O.getOrElse(work, () => body)}`
}

/**
 * The upload a piece or a finish belongs to, from its address.
 *
 * @category getters
 */
export const uploadOf = (url: string): O.Option<string> =>
  Str.match(new RegExp(`${imports}/uploads/(${uuid})/`))(url).pipe(O.flatMap(A.get(1)))
