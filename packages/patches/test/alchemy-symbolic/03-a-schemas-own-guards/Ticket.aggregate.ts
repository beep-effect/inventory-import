/**
 * A ticket that is new, then open, then closed, with every case told the way a schema tells it: the union's own
 * `guards`, `isAnyOf`, `match` and `matchOrElse`, `Schema.is`, and `constTrue` and `constFalse`
 * as the answers. That reading is what the patch is about. Each function decides one rule that holds and one that is
 * broken on purpose, so a prover that read the function as anything else would lose one of the two.
 *
 * @packageDocumentation
 */

import { constFalse, constTrue } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as Domain from "@alchemy.run/domain"

/** A ticket was opened under this title. */
export class Opened extends Domain.Event("Opened", { title: S.String }) {}

/** A note was added to an open ticket. */
export class Noted extends Domain.Event("Noted", {}) {}

/** A ticket was closed by this person. */
export class Closed extends Domain.Event("Closed", { by: S.String }) {}

/**
 * An event recorded on a ticket
 *
 * **Details**
 *
 * The `_tag` field distinguishes the events.
 *
 * @see {@link TicketEvent.Encoded} for the cases tagged `Opened` and `Noted` among others
 */
export const TicketEvent = S.Union([Opened, Noted, Closed]).pipe(
  S.annotate({ identifier: "TicketEvent", description: "An event recorded on a ticket" }),
  S.toTaggedUnion("_tag")
)
/** An event of a ticket. */
export type TicketEvent = typeof TicketEvent.Type
/** `TicketEvent` on the wire. */
export declare namespace TicketEvent {
  /**
   * The input representation of `TicketEvent`.
   *
   * @see {@link TicketEvent} for the schema that checks the cases tagged `Opened` and `Noted` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Opened"; readonly title: string }
    | { readonly _tag: "Noted" }
    | { readonly _tag: "Closed"; readonly by: string }
}

/** The ticket is not in the state the command needs. */
export class NotNow extends Domain.Rejection("NotNow", {}) {}

/** The title is longer than a ticket keeps. */
export class TitleTooLong extends Domain.Rejection("TitleTooLong", {}) {}

/** Open a new ticket under a title. */
export class Open extends Domain.Command("Open", {
  input: { ticketId: S.String, title: S.String },
  events: [Opened],
  rejects: [NotNow, TitleTooLong]
}) {}

/** Add a note to an open ticket. */
export class Note extends Domain.Command("Note", {
  input: { ticketId: S.String },
  events: [Noted],
  rejects: [NotNow]
}) {}

/** Close an open ticket. */
export class Close extends Domain.Command("Close", {
  input: { ticketId: S.String, by: S.String },
  events: [Closed],
  rejects: [NotNow]
}) {}

/**
 * A nonempty name
 *
 * **Details**
 *
 * The name identifies the person who closed the ticket.
 *
 * @see {@link Name.Encoded} for the name supplied as a string
 */
export const Name = S.String.check(S.isMinLength(1)).annotate({ identifier: "Name", description: "A nonempty name" })
/** A name, as code holds it. */
export type Name = typeof Name.Type
/** `Name` on the wire. */
export declare namespace Name {
  /**
   * The input representation of `Name`.
   *
   * @see {@link Name} for the schema that checks the name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A command sent to a ticket
 *
 * **Details**
 *
 * The `_tag` field identifies the command.
 *
 * @see {@link TicketCommand.Encoded} for the cases tagged `Open` and `Note` among others
 */
export const TicketCommand = S.Union([Open, Note, Close]).pipe(
  S.annotate({ identifier: "TicketCommand", description: "A command sent to a ticket" }),
  S.toTaggedUnion("_tag")
)
/** A command of a ticket. */
export type TicketCommand = typeof TicketCommand.Type
/** `TicketCommand` on the wire. */
export declare namespace TicketCommand {
  /**
   * The input representation of `TicketCommand`.
   *
   * @see {@link TicketCommand} for the schema that checks the cases tagged `Open` and `Note` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Open"; readonly ticketId: string; readonly title: string }
    | { readonly _tag: "Note"; readonly ticketId: string }
    | { readonly _tag: "Close"; readonly ticketId: string; readonly by: string }
}

const Title = S.String.check(S.isMaxLength(20))
  .annotate({ identifier: "Title", description: "A ticket title of at most twenty characters" })
  .pipe(S.annotateKey({ description: "The title under which the ticket was opened" }))
const Notes = S.Int.check(S.isBetween({ minimum: 0, maximum: 3 }))
  .annotate({ identifier: "Notes", description: "The number of notes on a ticket" })
  .pipe(S.annotateKey({ description: "The number of notes added to the ticket" }))

/**
 * A new, open, or closed ticket
 *
 * **Details**
 *
 * A new ticket has only a status. {@link TicketState.Open} and {@link TicketState.Closed} share two
 * private field schemas. `Title` allows at most 20 characters and `Notes` allows a count from 0 to 3.
 *
 * @see {@link TicketState.Encoded} for the new, open and closed ticket records
 */
export const TicketState = S.Union([
  S.Struct({ status: S.Literal("New").pipe(S.annotateKey({ description: "The ticket has yet to open" })) }),
  S.Struct({
    status: S.Literal("Open").pipe(S.annotateKey({ description: "The ticket is open" })),
    title: Title,
    notes: Notes
  }),
  S.Struct({
    status: S.Literal("Closed").pipe(S.annotateKey({ description: "The ticket is closed" })),
    title: Title,
    notes: Notes,
    by: S.String.pipe(S.annotateKey({ description: "The person who closed the ticket" }))
  })
]).pipe(
  S.annotate({ identifier: "TicketState", description: "A new, open, or closed ticket" }),
  S.toTaggedUnion("status")
)
/** What a ticket is, as code holds it. */
export type TicketState = typeof TicketState.Type
/** Each case of `TicketState`, and `TicketState` on the wire. */
export declare namespace TicketState {
  export type New = Extract<TicketState, { readonly status: "New" }>
  export type Open = Extract<TicketState, { readonly status: "Open" }>
  export type Closed = Extract<TicketState, { readonly status: "Closed" }>
  /**
   * The input representation of `TicketState`.
   *
   * @see {@link TicketState} for the schema that checks the new, open and closed ticket records
   * @category models
   */
  export type Encoded = New.Encoded | Open.Encoded | Closed.Encoded
  export namespace New {
    export type Encoded = { readonly status: "New" }
  }
  export namespace Open {
    export type Encoded = { readonly status: "Open"; readonly title: string; readonly notes: number }
  }
  export namespace Closed {
    export type Encoded = {
      readonly status: "Closed"
      readonly title: string
      readonly notes: number
      readonly by: string
    }
  }
}

const notesOf = TicketState.match({ New: () => 0, Open: (open) => open.notes, Closed: (closed) => closed.notes })
const isLive = TicketState.isAnyOf(["New", "Open"])

/** One ticket. */
export class Ticket extends Domain.Aggregate("Ticket", {
  id: S.String,
  state: TicketState,
  initial: { status: "New" },
  invariants: {
    // `guards`, on a state the code built: the whole case, its title's length included.
    ATitleIsNeverLongerThanTwenty: (ticket) =>
      TicketState.matchOrElse(ticket, { New: constTrue }, (titled) => titled.title.length <= 20),
    // Broken on purpose, by the title "x": a guard that never answers yes would keep it.
    ATicketIsNeverTitledX: (ticket) => TicketState.guards.New(ticket) || ticket.title !== "x",
    // `match`, data-last: each case's own handler.
    ATicketNeverHoldsMoreThanThreeNotes: (ticket) => notesOf(ticket) <= 3,
    // Broken on purpose, by a second note.
    ATicketNeverHoldsTwoNotes: (ticket) =>
      TicketState.match(ticket, { New: constTrue, Open: (open) => open.notes < 2, Closed: constTrue }),
    // `isAnyOf` of two cases: a ticket is one of them or closed, so each case named has to count.
    ATicketIsLiveOrClosed: (ticket) => isLive(ticket) || TicketState.guards.Closed(ticket),
    // Broken on purpose, by a close: `isAnyOf` of every case, said of a closed ticket.
    ATicketIsNeverClosed: (ticket) => !TicketState.isAnyOf(["Closed"])(ticket),
    // `matchOrElse`, data-last, with `constFalse` as the answer for the one case it names.
    ATicketIsNeverClosedByNobody: TicketState.matchOrElse({ Closed: (closed) => Str.isNonEmpty(closed.by) }, constTrue),
    // Broken on purpose, by a close: `constFalse` read as anything but no would keep it.
    AnOpenTicketIsTheOnlyKind: TicketState.matchOrElse({ Closed: constFalse }, constTrue)
  },
  transitions: {
    // A union's guard of a command's class: yes to its own command, though the prover loaded the class a second time.
    OnlyACloseCloses: ({ before, after, command }) =>
      !TicketState.guards.Closed(after) || TicketState.guards.Closed(before) || TicketCommand.guards.Close(command),
    // Broken on purpose, by a close: a guard that said yes to another command's class would keep it.
    OnlyAnOpenChangesATicket: ({ before, after, command }) =>
      TicketCommand.guards.Open(command) || TicketState.guards.Closed(after) === TicketState.guards.Closed(before)
  },
  commands: [Open, Note, Close],
  keyOf: (cmd) => cmd.ticketId,
  decide: {
    Open: (ticket, cmd) => {
      if (!TicketState.guards.New(ticket)) return NotNow.make({})
      // The guard of a case, asked of a value built here: it says yes only when the title fits the case's schema,
      // and no to a value that leaves a field of the case out (who closed it).
      return TicketState.guards.Open({ status: "Open", title: cmd.title, notes: 0 }) &&
        !TicketState.guards.Closed({ status: "Closed", title: cmd.title, notes: 0 })
        ? [Opened.make({ title: cmd.title })]
        : TitleTooLong.make({})
    },
    Note: (ticket) => (TicketState.guards.Open(ticket) && ticket.notes < 3 ? [Noted.make({})] : NotNow.make({})),
    Close: (ticket, cmd) =>
      // `Schema.is` of a plain schema, on the command's text.
      S.is(
        /* schema-operation-proof: 03-a-schemas-own-guards the prover reads a guard of a plain schema on command text. */ Name
      )(cmd.by) && TicketState.guards.Open(ticket)
        ? [Closed.make({ by: cmd.by })]
        : NotNow.make({})
  },
  evolve: {
    // `Schema.is` of an event's class, and the event union's own guard: each says yes to its own event only.
    Opened: (ticket, event): TicketState =>
      S.is(
        /* schema-operation-proof: 03-a-schemas-own-guards the prover reads a domain event-class guard during evolve. */ Opened
      )(event) &&
      TicketEvent.guards.Opened(event) &&
      !TicketEvent.guards.Closed(event)
        ? { status: "Open", title: event.title, notes: 0 }
        : ticket,
    Noted: (ticket, event): TicketState =>
      TicketState.guards.Open(ticket) && TicketEvent.guards.Noted(event)
        ? { ...ticket, notes: ticket.notes + 1 }
        : ticket,
    Closed: (ticket, event): TicketState =>
      TicketState.guards.Open(ticket) && TicketEvent.isAnyOf(["Closed"])(event)
        ? { status: "Closed", title: ticket.title, notes: ticket.notes, by: event.by }
        : ticket
  }
}) {}
