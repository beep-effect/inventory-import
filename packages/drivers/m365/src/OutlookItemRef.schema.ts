/**
 * Outlook web links and raw item ids, decoded into Graph item references.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { flow, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { GraphPathSegment } from "./M365.service.ts"
import { $I } from "./internal/identity.ts"

/**
 * A Graph message or conversation id decoded from a pasted Outlook link or raw id.
 *
 * **Details**
 *
 * A Graph mail item named by a pasted Outlook link or id.
 *
 * Unless the input named the kind (`message:<id>` / `conversation:<id>`),
 * the tag (`Message` or `Conversation`) is a hint taken from the id prefix: `AAQk` ids are conversation
 * ids, everything else is treated as a message id. A host should still fall
 * back to the other kind when Graph does not find the item. The id is in
 * Graph's REST alphabet (`-` and `_` instead of `/` and `+`).
 *
 * **Example** (A message reference)
 *
 * ```ts
 * import { OutlookItemRef } from "@beep/m365/OutlookItemRef"
 *
 * const ref = OutlookItemRef.cases.Message.make({ id: "AAMkAGI2" })
 * ref._tag // => "Message"
 * ```
 *
 * @see {@link OutlookItemRef.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const OutlookItemRef = S.Union([
  S.TaggedStruct("Message", {
    id: GraphPathSegment.annotateKey({ description: "Graph message id (REST alphabet)." })
  }),
  S.TaggedStruct("Conversation", {
    id: GraphPathSegment.annotateKey({ description: "Graph conversation id (REST alphabet)." })
  })
]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("OutlookItemRef", {
    description: "A Graph message or conversation id decoded from a pasted Outlook link or raw id."
  })
)

export type OutlookItemRef = typeof OutlookItemRef.Type

export declare namespace OutlookItemRef {
  /**
   * {@link OutlookItemRef} as it is encoded.
   *
   * @see {@link OutlookItemRef} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Message"; readonly id: GraphPathSegment.Encoded }
    | { readonly _tag: "Conversation"; readonly id: GraphPathSegment.Encoded }
}

const OUTLOOK_HOSTS = HashSet.make("outlook.cloud.microsoft", "outlook.office.com", "outlook.office365.com")
const CONVERSATION_PREFIX = "AAQk"
const REST_ID_PATTERN = /^[A-Za-z0-9_=-]+$/
const KIND_SEPARATOR = ":"
const TAGGED_INPUT_PATTERN = /^([a-z]+):\s*(.*)$/s
const ITEM_ID_QUERY_PATTERN = /^itemid=/i

// literal-case: the words a person types before the id (`message:<id>`), read as written
const OutlookItemKind = LiteralKit(["message", "conversation"]).pipe(
  $I.annotate("OutlookItemKind", { description: "The kind a person names before a pasted id." })
)
type OutlookItemKind = typeof OutlookItemKind.Type

const refOfKind =
  (kind: OutlookItemKind) =>
  (id: GraphPathSegment): OutlookItemRef =>
    OutlookItemKind.match(kind, {
      message: () => OutlookItemRef.cases.Message.make({ id }),
      conversation: () => OutlookItemRef.cases.Conversation.make({ id })
    })

const kindOfRef = (ref: OutlookItemRef): OutlookItemKind =>
  OutlookItemRef.match(ref, {
    Message: (): OutlookItemKind => "message",
    Conversation: (): OutlookItemKind => "conversation"
  })

const issue = (message: string) => new SchemaIssue.InvalidValue({ message })

const percentDecode = (raw: string): Result.Result<string, SchemaIssue.Issue> =>
  Result.try({
    try: () => decodeURIComponent(raw),
    catch: () => issue("The item id is not valid percent-encoding.")
  })

const ewsToRestIdAlphabet = flow(Str.replaceAll("/", "-"), Str.replaceAll("+", "_"))

const pathItemId = (url: URL): O.Option<string> => {
  const segments = Str.split("/")(url.pathname)
  return pipe(
    A.findLastIndex(segments, (segment) => segment === "id"),
    O.flatMap((index) => A.get(segments, index + 1)),
    O.filter(Str.isNonEmpty)
  )
}

const rawQueryItemId = (url: URL): O.Option<string> =>
  pipe(
    Str.split("&")(Str.slice(1)(url.search)),
    A.findFirst((pair) => ITEM_ID_QUERY_PATTERN.test(pair)),
    O.map(Str.replace(ITEM_ID_QUERY_PATTERN, "")),
    O.filter(Str.isNonEmpty)
  )

const linkItemId = (url: URL): Result.Result<string, SchemaIssue.Issue> =>
  HashSet.has(OUTLOOK_HOSTS, url.hostname)
    ? pipe(
        pathItemId(url),
        O.orElse(() => rawQueryItemId(url)),
        O.match({
          onNone: () => Result.fail(issue("The Outlook link carries no item id.")),
          onSome: percentDecode
        })
      )
    : Result.fail(issue(`"${url.hostname}" is not an Outlook web host.`))

const parseLink = (input: string): O.Option<URL> =>
  /^https?:\/\//i.test(input) ? Result.getSuccess(Result.try(() => new URL(input))) : O.none()

const rawItemId = (input: string): Result.Result<string, SchemaIssue.Issue> =>
  Str.includes("%")(input) ? percentDecode(input) : Result.succeed(input)

const explicitKind = (input: string): O.Option<readonly [OutlookItemKind, string]> =>
  pipe(
    Str.match(TAGGED_INPUT_PATTERN)(input),
    O.flatMap((found) => O.all([pipe(A.get(found, 1), O.filter(OutlookItemKind.is)), A.get(found, 2)]))
  )

const hintedKind = (id: string): OutlookItemKind =>
  Str.startsWith(CONVERSATION_PREFIX)(id) ? "conversation" : "message"

const classify =
  (kind: O.Option<OutlookItemKind>) =>
  (id: string): Result.Result<OutlookItemRef, SchemaIssue.Issue> =>
    REST_ID_PATTERN.test(id) && GraphPathSegment.is(id)
      ? kind.pipe(
          O.match({ onNone: () => refOfKind(hintedKind(id))(id), onSome: (named) => refOfKind(named)(id) }),
          Result.succeed
        )
      : Result.fail(issue("Expected an Outlook web link or a Graph message or conversation id."))

// The input arrives trimmed: the codec's encoded side is `S.Trim`.
const decodeInput = (input: string): Effect.Effect<OutlookItemRef, SchemaIssue.Issue> => {
  const explicit = explicitKind(input)
  const raw = O.match(explicit, {
    onNone: () => pipe(parseLink(input), O.match({ onNone: () => rawItemId(input), onSome: linkItemId })),
    onSome: ([, id]) => rawItemId(id)
  })
  return Effect.fromResult(
    pipe(raw, Result.map(ewsToRestIdAlphabet), Result.flatMap(classify(O.map(explicit, ([kind]) => kind))))
  )
}

/**
 * Codec from a pasted Outlook web link or raw id to a Graph message or conversation reference.
 *
 * **Details**
 *
 * Accepts `https://outlook.cloud.microsoft/mail/.../id/<id>` and the
 * `outlook.office.com` / `outlook.office365.com` forms, including the classic
 * `?ItemID=<id>` query, a bare id, and the tagged `message:<id>` /
 * `conversation:<id>` form that names the kind instead of taking it from the
 * id prefix; Graph ids never contain `:`, so the tagged form is unambiguous.
 * The id is percent-decoded and mapped to Graph's REST alphabet: Exchange's EWS
 * ids use standard base64, and REST ids swap `/` for `-` and `+` for `_`. The
 * classic `ItemID` query value is read raw, so a literal `+` is not turned into
 * a space by form decoding.
 * Encoding returns the tagged form, so decoding an encoded reference gives
 * the reference back, whatever its id looks like.
 *
 * **Example** (Decode a conversation link)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { OutlookItemRefFromInput } from "@beep/m365/OutlookItemRef"
 *
 * const ref = Effect.runSync(
 *   OutlookItemRefFromInput.decodeEffect("https://outlook.cloud.microsoft/mail/inbox/id/AAQkAGI2%2FAb%2Bc%3D")
 * )
 * ref.id // => "AAQkAGI2-Ab_c="
 * ```
 *
 * @see {@link OutlookItemRefFromInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const OutlookItemRefFromInput = S.Trim.pipe(
  S.decodeTo(OutlookItemRef, {
    decode: SchemaGetter.transformEffect(decodeInput),
    encode: SchemaGetter.transform((ref: OutlookItemRef) => `${kindOfRef(ref)}${KIND_SEPARATOR}${ref.id}`)
  }),
  $I.annotate("OutlookItemRefFromInput", {
    description: "Codec from a pasted Outlook web link or raw id to a Graph message or conversation reference."
  }),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
)

export type OutlookItemRefFromInput = typeof OutlookItemRefFromInput.Type

export declare namespace OutlookItemRefFromInput {
  /**
   * {@link OutlookItemRefFromInput} as it is encoded.
   *
   * @see {@link OutlookItemRefFromInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string
}
