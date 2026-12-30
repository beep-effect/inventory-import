/**
 * The words Review shows when a queued command was refused.
 *
 * @packageDocumentation
 */

import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { modelEntry } from "@beep/locale/Entry"
import type { WordsShape } from "@beep/locale/Words"
import { withStatics } from "@beep/schema/SchemaUtils"

import { reviewFailures } from "@inventory/catalog-contract/Import/ReviewFailure.catalog"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import * as RecordSuggestion from "@inventory/catalog-domain/Import/commands/RecordSuggestion.command"
import * as EditItem from "@inventory/catalog-domain/Item/commands/EditItem.command"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { NotUploading } from "@inventory/catalog-domain/Upload/Upload.rejection"
import type { Said } from "@inventory/client/SayError.rules"
import { roleRefusedTitle, sayError } from "@inventory/client/SayError.rules"
import type { RefusalSentences } from "@inventory/client/SayError.runtime"
import { installRejectionSentences } from "@inventory/client/SayError.runtime"
import { AccessReason, accessReasons } from "@inventory/kernel/AccessError"
import { Member } from "@inventory/kernel/Member"
import { Role } from "@inventory/kernel/Role"

import { ReviewScreen, reviewScreen } from "../Review/ReviewScreen.catalog.ts"
import { rowsListed } from "../Review/TakeBack.rules.ts"
import { $I } from "../internal/identity.ts"
import { QueuedCommand } from "./values/QueuedCommand.value.ts"
import { SinceDecided } from "./values/SinceDecided.value.ts"

const Sentence = S.String.annotateKey({ description: "The refusal's explanation" })
const Row = RowId.annotateKey({ description: "The file row affected by the command" })
const ActFailureText = S.TaggedUnion({
  Title: {},
  NotPermitted: { role: Role.annotateKey({ description: "The role required for this decision" }) },
  RoleHeldNow: {},
  HeldWhileSending: {},
  CheckingSince: {},
  SinceUnread: {},
  RowsChangedSince: {
    count: S.Natural.annotateKey({ description: "How many rows of the group changed" }),
    rows: S.String.annotateKey({ description: "The rows by number, as a list" })
  },
  ReviewChangedSince: {},
  NotOpen: {},
  ConfirmedSince: {},
  WithdrawnSince: {},
  GroupedSince: {},
  DecidedSince: {},
  PutBackSince: {},
  NoLongerThere: {},
  MatchedSince: {},
  UndoneSince: {},
  NotYourStep: {},
  OtherAuthor: {},
  GroupedAfter: {},
  DecidedBeforeTheConfirm: {},
  HistoryEnds: {},
  NotWhatWasUnder: {},
  StepTaken: {},
  ReviewMovedOn: {},
  RowDecision: { row: Row, sentence: Sentence },
  RowUndo: { row: Row, sentence: Sentence },
  GroupDecision: {
    label: S.String.annotateKey({ description: "The description of the group decision" }),
    sentence: Sentence
  },
  GroupUndo: { sentence: Sentence }
}).pipe($I.annotate("ActFailureText", { description: "The refusal and its details for a queued review command" }))
/**
 * Messages shown when an action on a draft fails.
 *
 * @category constants
 */
export const actFailureText = {
  cases: ActFailureText,
  en: {
    Title: "The review decision was not saved",
    NotPermitted: "Ask an admin in your organization for the {$role} role.",
    RoleHeldNow: "Your role allows this now. Save it again, or dismiss it.",
    HeldWhileSending:
      "Your role allows this now. Your other decision is still being sent. Wait for it, or dismiss this one.",
    CheckingSince: "Your role allows this now. Checking whether the review changed since you decided.",
    SinceUnread:
      "Your role allows this now, but we could not check whether the review changed since you decided. Reload the page to check again, or dismiss this.",
    RowsChangedSince:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{Row {$rows} changed since you decided. Look at it, decide again if you still want to, then dismiss this.}}\n* {{Rows {$rows} changed since you decided. Look at them, decide again if you still want to, then dismiss this.}}",
    ReviewChangedSince:
      "The review changed since you decided. Look at its rows, decide again if you still want to, then dismiss this.",
    NotOpen: "This import is no longer open for review.",
    ConfirmedSince:
      "This import was confirmed while you were reviewing it. Open the import again to see what was saved.",
    WithdrawnSince:
      "You undid this decision before it was saved, so it was not saved. Decide again if you still want it.",
    GroupedSince: "A group decision arrived since you last saw the review. Check the current group decision.",
    DecidedSince: "Someone decided this row while you were reviewing it. Look at their decision before choosing again.",
    PutBackSince: "An earlier decision was restored for this row. Check its current decision.",
    NoLongerThere: "The decision you saw was taken back. Check the row before deciding again.",
    MatchedSince: "A column was matched again since you last saw it. Check the updated review before deciding.",
    UndoneSince: "This row's decision was undone while you were reviewing it. Check its current decision.",
    NotYourStep:
      "You can only undo your own steps that are still in effect. If someone else took this step, they need to undo it.",
    OtherAuthor: "Someone else took this step. You can only undo your own steps.",
    GroupedAfter: "A later group decision is still in force. It needs to be undone first.",
    DecidedBeforeTheConfirm:
      "This decision was included in a confirmation. Take back the import to undo what was written.",
    HistoryEnds: "There is no earlier decision to restore for this row.",
    NotWhatWasUnder: "The decision to restore has changed. Check the row before trying again.",
    StepTaken: "This step already recorded a group decision. Check the current group before deciding again.",
    ReviewMovedOn: "The review has changed. Check the current decisions before trying again.",
    RowDecision: "Row {$row}. {$sentence}",
    RowUndo: "Row {$row} was not undone. {$sentence}",
    GroupDecision: "Not saved: {$label}. {$sentence}",
    GroupUndo: "The group decision was not undone. {$sentence}"
  },
  es: {
    Title: modelEntry({
      text: "No se guardó la decisión de revisión",
      sourceHash: "8133fed57ed5af6b2ec2af26982ef6ae17e1e235bccaff7ded96082d1f8fdf54",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NotPermitted: modelEntry({
      text: "Pide a un administrador de tu organización el rol {$role}.",
      sourceHash: "b8c693dda190f5798c08783f0b775225ad41dda4de85142f02a995e2018dacbf",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    RoleHeldNow: modelEntry({
      text: "Su rol ya lo permite. Guárdelo de nuevo o descártelo.",
      sourceHash: "be5f71552ac75daf7ec9624dfdbe7ac757b0be807f08ac8758c2432c7a591323",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-28",
      reviewed: false
    }),
    HeldWhileSending: modelEntry({
      text: "Su rol ya lo permite. Su otra decisión todavía se está enviando. Espere a que termine o descarte esta.",
      sourceHash: "cf4de356281e8bdbb39ee5d4d017ee5a1d1cc308052e133cf93e22d871717aa8",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-29",
      reviewed: false
    }),
    CheckingSince: modelEntry({
      text: "Su rol ya lo permite. Comprobando si la revisión cambió desde que usted decidió.",
      sourceHash: "f6559b1b90b4fc43eba44fb63a60f4dc8d6e6575d38459848d6ca698f6c99045",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-28",
      reviewed: false
    }),
    SinceUnread: modelEntry({
      text: "Su rol ya lo permite, pero no pudimos comprobar si la revisión cambió desde que usted decidió. Vuelva a cargar la página para comprobarlo de nuevo o descarte este aviso.",
      sourceHash: "36e037a6c08429270cbe9c182bcb74598adf60081d290d9eed5acc0a4431c6f3",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-28",
      reviewed: false
    }),
    RowsChangedSince: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{La fila {$rows} cambió desde que usted decidió. Revísela, decida de nuevo si todavía quiere hacerlo y después descarte este aviso.}}\n* {{Las filas {$rows} cambiaron desde que usted decidió. Revíselas, decida de nuevo si todavía quiere hacerlo y después descarte este aviso.}}",
      sourceHash: "965ab26fad829b9a47e4fccdd637c45f66be1afc3cfdc2ee4606f4ea3d3c7a3c",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-28",
      reviewed: false
    }),
    ReviewChangedSince: modelEntry({
      text: "La revisión cambió desde que usted decidió. Revise sus filas, decida de nuevo si todavía quiere hacerlo y después descarte este aviso.",
      sourceHash: "515eeaccfe9b6c040dfc672c3b565351497ed10a9aa70c34b98e85facb790526",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-28",
      reviewed: false
    }),
    NotOpen: modelEntry({
      text: "Esta importación ya no está abierta para revisión.",
      sourceHash: "9a2fa61d49c14f18574e6006b88aaf991febf7723e2abd18411db68d03c1f216",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ConfirmedSince: modelEntry({
      text: "Esta importación se confirmó mientras la revisabas. Vuelve a abrirla para ver lo que se guardó.",
      sourceHash: "733399668c4f397e4af6e93a5bea0a49a088d19844d635818b61094e07d76b28",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    WithdrawnSince: modelEntry({
      text: "Usted deshizo esta decisión antes de que se guardara, así que no se guardó. Decida de nuevo si todavía quiere hacerlo.",
      sourceHash: "ef676c5a70fd4c24fed39f6639615050fd88769b319d4feefc2b6a4dcc6e76b4",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-29",
      reviewed: false
    }),
    GroupedSince: modelEntry({
      text: "Desde la última vez que vio la revisión, llegó una decisión de grupo. Revise la decisión de grupo actual.",
      sourceHash: "581120d1d227cf20e9a9fb50c58e5d13d3bfa419c3206d5546001512fcac029b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    DecidedSince: modelEntry({
      text: "Alguien decidió esta fila mientras usted la revisaba. Revise su decisión antes de elegir de nuevo.",
      sourceHash: "c62c41fd5dbe30a05a23714f135ea18b8ab00b7c73b967699eda909daf274de2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    PutBackSince: modelEntry({
      text: "Se restauró una decisión anterior para esta fila. Revise su decisión actual.",
      sourceHash: "74e22ca711d7c5e95f1c33744e7879001637b0e234aa0639861381e9a57318ea",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NoLongerThere: modelEntry({
      text: "La decisión que vio fue revocada. Revise la fila antes de decidir de nuevo.",
      sourceHash: "b2de8c6d32e6601d110bca4b72d40bf90b1368e055e067c3cea5aa06f3bab740",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MatchedSince: modelEntry({
      text: "Una columna volvió a emparejarse desde la última vez que la vio. Revise la revisión actualizada antes de decidir.",
      sourceHash: "f036d081c101bddbabab1f1118bb46840949193f0f390cceacd5b3bc9a4ea55a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    UndoneSince: modelEntry({
      text: "La decisión de esta fila se deshizo mientras usted la revisaba. Revise su decisión actual.",
      sourceHash: "be598e70c3d3d9429d3197c06a35dada17f3db82f461ae4f40ac678f8eed0d99",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NotYourStep: modelEntry({
      text: "Solo puede deshacer sus propios pasos que sigan vigentes. Si otra persona tomó este paso, debe deshacerlo.",
      sourceHash: "7e8717088748e059babbcc306524c83131bc338d0a7f491be502a7ca2119329b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    OtherAuthor: modelEntry({
      text: "Otra persona tomó este paso. Solo puede deshacer sus propios pasos.",
      sourceHash: "ee60a2e54b6ff5ca3866a8bdb6e07b37da0f441bf760a079126fc1e21536b1a3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    GroupedAfter: modelEntry({
      text: "Una decisión de grupo posterior sigue vigente. Primero debe deshacerse.",
      sourceHash: "95dd08dbfacdbad9ae01f9ad65325a5af82384687c029349b6aeb06f3ed4ca66",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    DecidedBeforeTheConfirm: modelEntry({
      text: "Esta decisión se incluyó en una confirmación. Revierta la importación para deshacer lo escrito.",
      sourceHash: "99156da53877598028da7d12c2a9f9376d8b9adf2e7caca5b4ba7f2da3c3e139",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    HistoryEnds: modelEntry({
      text: "No hay una decisión anterior que restaurar para esta fila.",
      sourceHash: "647fb53bcfadfa54b734bc411c3cf0766b33419e547d68826bfaebf461df525d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NotWhatWasUnder: modelEntry({
      text: "La decisión que se iba a restaurar ha cambiado. Revise la fila antes de intentarlo de nuevo.",
      sourceHash: "2ef0b0b8c646aa79cf6d9db0f6d6bd5d755a01adce1f88c9f56fd36a7f47d06b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    StepTaken: modelEntry({
      text: "Este paso ya registró una decisión de grupo. Revise el grupo actual antes de decidir de nuevo.",
      sourceHash: "c6e82691b19cb5d5f2fd1548e8d4989518ce532f6ebe74fdce71b8709ce7d0d3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ReviewMovedOn: modelEntry({
      text: "La revisión ha cambiado. Revise las decisiones actuales antes de intentarlo de nuevo.",
      sourceHash: "bc4f178ac9fdc965ca720231cc25b51997b8159cc4b70e9b16feeac9232df8cb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    RowDecision: modelEntry({
      text: "Fila {$row}. {$sentence}",
      sourceHash: "a316f16777e762b24eb864b97af59c4869ff412142612e20895dff658487ad86",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    RowUndo: modelEntry({
      text: "La fila {$row} no se deshizo. {$sentence}",
      sourceHash: "2f0bd5f2a1f12eff1c72c12a55588a4039b01199d67555ba544f47f2d4503773",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-28",
      reviewed: false
    }),
    GroupDecision: modelEntry({
      text: "No guardado: {$label}. {$sentence}",
      sourceHash: "6ed9773134358fb83db369f2f5f10849a0a9287665c40b539a68a039b0a79df2",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-28",
      reviewed: false
    }),
    GroupUndo: modelEntry({
      text: "La decisión de grupo no se deshizo. {$sentence}",
      sourceHash: "109bafae90c77022927addf5544cd3f5b807d6bfdc9b010de92f94a37e8f99a7",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-28",
      reviewed: false
    })
  },
  "es-MX": {},
  parameters: { row: ({ value }) => Str.slice(value, 4) }
} satisfies Book<typeof ActFailureText>

const text = ActFailureText.cases

const Rejection = S.Union([
  ...DecideRow.Command.rejects,
  ...UndoRowStep.Command.rejects,
  ...DecideGroup.Command.rejects,
  ...UndoGroup.Command.rejects,
  ...RecordSuggestion.Command.rejects,
  ...EditItem.Command.rejects,
  // A staging or a cancel with no upload on its way for its sender: read in the words of an upload that is not there.
  NotUploading
]).pipe(
  withStatics((schema) => ({
    is: S.is(schema),
    match: Match.valueTags
  }))
)

type Rejection = typeof Rejection.Type

/** Who reads the refusal: their words, and the member the page holds, if it holds one. */
interface ActReader {
  readonly reader: WordsShape
  readonly member: O.Option<Member>
}

const sentences = ({ member, reader }: ActReader): RefusalSentences<Rejection> => {
  const say = reader.say(actFailureText)
  const title = say(text.Title.make({}))
  const words = (sentence: string) => ({ title, sentence })
  return {
    ItemChanged: () => ({
      title: "Changed by someone else",
      sentence: "Someone changed this item just before you saved, so your change was not saved."
    }),
    ItemNotFound: () => ({
      title: "Item not found",
      sentence: "This item is not in your organization any more."
    }),
    NotPermitted: ({ required }) => ({
      title: roleRefusedTitle(reader),
      // A role lowered while the page was open can still read as enough here: naming it would contradict the refusal.
      sentence: member.pipe(
        O.filter((held) => !Member.allows(held, required)),
        O.match({
          onNone: () => say(text.NotPermitted.make({ role: required })),
          onSome: ({ organizationName, role }) =>
            reader.say(
              AccessReason.cases.MemberRole.make({ role, organization: organizationName, required }),
              accessReasons
            )
        })
      )
    }),
    ImportNotFound: ({ reason }) => words(reader.say(reason, reviewFailures)),
    NotUploading: () => words(reader.say(ReviewFailure.cases.MissingUpload.make({}), reviewFailures)),
    NotOpen: () => words(say(text.NotOpen.make({}))),
    ConfirmedSince: () => words(say(text.ConfirmedSince.make({}))),
    WithdrawnSince: () => words(say(text.WithdrawnSince.make({}))),
    GroupedSince: () => words(say(text.GroupedSince.make({}))),
    DecidedSince: () => words(say(text.DecidedSince.make({}))),
    PutBackSince: () => words(say(text.PutBackSince.make({}))),
    NoLongerThere: () => words(say(text.NoLongerThere.make({}))),
    MatchedSince: () => words(say(text.MatchedSince.make({}))),
    UndoneSince: () => words(say(text.UndoneSince.make({}))),
    NotYourStep: ({ otherAuthor }) => words(say(otherAuthor ? text.OtherAuthor.make({}) : text.NotYourStep.make({}))),
    GroupedAfter: () => words(say(text.GroupedAfter.make({}))),
    DecidedBeforeTheConfirm: () => words(say(text.DecidedBeforeTheConfirm.make({}))),
    HistoryEnds: () => words(say(text.HistoryEnds.make({}))),
    NotWhatWasUnder: () => words(say(text.NotWhatWasUnder.make({}))),
    StepTaken: () => words(say(text.StepTaken.make({}))),
    ReviewMovedOn: () => words(say(text.ReviewMovedOn.make({}))),
    SuggestionsStillRunning: () => ({
      title: reader.say(ReviewScreen.cases.ImportRefused.make({}), reviewScreen),
      sentence: reader.say(ReviewScreen.cases.SuggestionsRunning.make({}), reviewScreen)
    })
  }
}

/**
 * Register the reader-aware renderer for failed review actions.
 *
 * @category programs
 */
export const installReviewActFailures = (): void =>
  installRejectionSentences(Rejection, sentences({ reader: English.words, member: O.none() }))

/** A refusal's sentence under the name of what it did not save: its row, its group decision or its undo. */
const namedFor =
  (reader: WordsShape) =>
  ({ command, sentence }: { readonly command: QueuedCommand; readonly sentence: string }): string => {
    const say = reader.say(actFailureText)
    return QueuedCommand.match(command, {
      DecideRow: ({ row }) => say(text.RowDecision.make({ row, sentence })),
      UndoRowStep: ({ row }) => say(text.RowUndo.make({ row, sentence })),
      DecideGroup: ({ label }) => say(text.GroupDecision.make({ label, sentence })),
      UndoGroup: () => say(text.GroupUndo.make({ sentence }))
    })
  }

/**
 * Name the affected row or group from the command that the refusal is attached to.
 *
 * **Details**
 *
 * A refusal for the role names the role `member` holds and their organization, as the API's own refusal does. With no
 * member, or one whose role would allow the act, it names only the role needed.
 *
 * @category formatting
 */
export const readerActFailure =
  ({ member, reader }: ActReader) =>
  ({ command, rejection }: { readonly command: QueuedCommand; readonly rejection: unknown }): Said => {
    const failure = sayError(rejection, { fields: {}, reader })
    const localized = Rejection.is(rejection) ? Rejection.match(rejection, sentences({ reader, member })) : failure
    return {
      ...failure,
      title: localized.title,
      sentence: namedFor(reader)({ command, sentence: localized.sentence })
    }
  }

/** What to look at before a group decision is made again: the rows that changed, or the review where none is known. */
const movedSentence =
  (reader: WordsShape) =>
  ({ rows }: { readonly rows: ReadonlyArray<string> }): string => {
    const count = rows.length
    return reader.say(actFailureText)(
      count === 0
        ? text.ReviewChangedSince.make({})
        : text.RowsChangedSince.make({ count, rows: rowsListed({ rows, count, words: reader }) })
    )
  }

/**
 * What is said of an act that was refused for the role once the reader holds that role: it is still not saved, and can
 * be saved now, or what has to be looked at first.
 *
 * **Details**
 *
 * `since` is what became of the review under a group decision (`groupMovedSince`). Any other act can be saved as it is.
 * While another decision is on its way (`sending`) nothing can be saved again. The sentence asks to wait and does not
 * promise a save after it: that decision can move the same group.
 *
 * @category formatting
 */
export const readerActHeldNow =
  (reader: WordsShape) =>
  ({
    since,
    command,
    sending
  }: {
    readonly command: QueuedCommand
    readonly since: SinceDecided
    readonly sending: boolean
  }): string => {
    const say = reader.say(actFailureText)
    return namedFor(reader)({
      command,
      sentence: SinceDecided.match(since, {
        Unmoved: () => say(sending ? text.HeldWhileSending.make({}) : text.RoleHeldNow.make({})),
        Checking: () => say(text.CheckingSince.make({})),
        Unread: () => say(text.SinceUnread.make({})),
        Moved: movedSentence(reader)
      })
    })
  }

/**
 * What a row's line says when a column was matched again under an unsaved decision of it. The line names the row.
 *
 * @category formatting
 */
export const readerMatchedAgain = (reader: WordsShape): string => reader.say(text.MatchedSince.make({}), actFailureText)

/**
 * Render a failed review action using the English catalog, for no known member.
 *
 * @category formatting
 */
export const sayReviewActFailure = readerActFailure({ reader: English.words, member: O.none() })
