/**
 * One line of the audit trail: who did what, in words a person can read. `Activity` is the stored row;
 * `Activity.json` is what crosses the API.
 *
 * **Details**
 *
 * A `Model.Class` takes one type argument, so this class carries no brand (schema rule SF-9's one exception here);
 * its id is branded.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as Model from "effect/schema/Model"

import { ActingOperator } from "./Actor.context.ts"
import { ActivityId, MemberId, OrganizationId, TraceId } from "./Ids.id.ts"
import { aboutClass, aboutPath, aboutProperty, noTerm } from "./Terms.rules.ts"
import { DisplayName } from "./Text.schema.ts"
import { $I } from "./internal/identity.ts"

// The marks of the four fields built as a `Model` `Field` (report 14 section 3.5). A `Field` is marked on each variant
// it has with `Model.fieldEvolve`, each function written in place as `(s) => s.annotateKey(mark)` so that it keeps the
// variant's own type; the marks are hoisted as annotation objects, never as an `S.annotateKey(...)` callback, which
// would type every variant it touched as `Top`.
const subjectMark = aboutClass("inv:AuditEntry")
// Decision 135: the run that made the change, then its agent's name. The lift states nothing for it (decision 155):
// `AgentRun` stores no id, so a run is stated on fixtures by hand.
const agentMark = {
  description: "The agent that did this for the actor. None: the person did it themselves.",
  ...aboutPath([{ property: "inv:recordedAgentRun", node: "inv:AgentRun" }, { property: "inv:agentName" }])
}
const operatorMark = {
  description: "The operator signed in as the person who did this. None: the person did it themselves.",
  ...noTerm("Screen")
}
const atMark = aboutProperty("inv:recordedAt")
// The reference of a failure on our side (decision "failed-confirm-in-activity" of the observability packet): it
// describes a failure, so it stands for no term.
const referenceMark = {
  description:
    "The reference a person quotes for a confirm or take-back that failed on our side: the request's trace id. None on every other line",
  ...noTerm("Error")
}

// The reader’s wording belongs to the read models. The write stores the fact in its own column.
const actionLabel = S.optionalKey(S.String).pipe(
  S.annotateKey({ description: "The recorded action in the reader's language", ...noTerm("Screen") })
)

/** The words Activity shows for each action the app records. */
const activityWords: R.ReadonlyRecord<string, string> = {
  AddedPerson: "Added a person",
  ChangedRole: "Changed a role",
  CreatedTeam: "Created a team",
  RenamedTeam: "Renamed a team",
  DeletedTeam: "Deleted a team",
  AddedTeamMember: "Added someone to a team",
  RemovedTeamMember: "Removed someone from a team",
  GrantedDefinedRole: "Granted a defined role",
  RevokedDefinedRole: "Revoked a defined role",
  RemovedPerson: "Removed a person",
  ImportedItems: "Imported items",
  TookBackAnImport: "Took back an import",
  FinishedACutOffTakeBack: "Finished a take-back that was interrupted",
  FinishedACutOffImport: "Finished an import that was interrupted",
  ReopenedAnImport: "Reopened an import",
  RemovedAnImport: "Removed an import",
  MatchedAColumn: "Matched a column",
  UploadedAFile: "Uploaded a file",
  AskedForAView: "Asked for a view",
  AskedForSuggestions: "Asked for suggestions",
  EditedAnItem: "Edited an item",
  ImportFailed: "Import failed, nothing was written",
  TakeBackFailed: "Take-back failed, nothing was changed"
}

/**
 * Read an action for the audit trail, with the text of an older or custom action as written.
 *
 * @category formatting
 */
export const activityActionWord = (action: string): string => {
  const word = R.get(activityWords, action)
  return O.isSome(word) ? word.value : action
}

/**
 * One line of the audit trail: who did what, in words a person can read
 *
 * **Details**
 *
 * One line of the audit trail: who did what, in words a person can read. Written by the thing it records, in the same
 * batch; never by a request of its own. The one exception is the line of a confirm or take-back that died on our side
 * ("Import failed, nothing was written"): there is no batch left to write it in, so the import store writes it after,
 * only while nothing the attempt sent is stored, with its `reference`.
 *
 * It points at `inv:AuditEntry` (report 14 section 3.5, decision 98). Every field carries one mark, and each mark
 * reaches all six variants: `Activity.json`, the element of the audit trail, carries the same field marks and no
 * class pointer of its own.
 *
 * @see {@link Activity.Encoded} for fields such as `id` and `organizationId`
 * @category models
 */
export class Activity extends Model.Class<Activity>($I.id("Activity"))(
  {
    id: Model.fieldEvolve(Model.UuidV4Insert(ActivityId), {
      select: (s) => s.annotateKey(subjectMark),
      insert: (s) => s.annotateKey(subjectMark),
      update: (s) => s.annotateKey(subjectMark),
      json: (s) => s.annotateKey(subjectMark)
    }),
    // Marked with no description: a description here would change the OpenAPI document, which a mark must not.
    organizationId: OrganizationId.pipe(S.annotateKey(aboutProperty("inv:inTenant"))),
    actorId: MemberId.pipe(S.annotateKey(aboutProperty("inv:recordedActor"))),
    actorName: DisplayName.pipe(
      S.annotateKey({
        description: "Who did it: the member's name as it was then, for the screen. Not an id",
        ...noTerm("Screen")
      })
    ),
    action: S.String.check(S.isMinLength(1), S.isMaxLength(120)).pipe(
      S.annotateKey({
        description: "What was done, in a few words a person reads",
        examples: ["ImportedItems"],
        ...aboutProperty("inv:action")
      })
    ),
    actionLabel: Model.Field({ select: actionLabel, json: actionLabel }),
    detail: S.String.check(S.isMaxLength(4000)).pipe(
      S.annotateKey({
        description: "What it was done to and what came of it, in a sentence; may be empty",
        examples: ["Created 11 items from items.csv"],
        ...noTerm("Screen")
      })
    ),
    agent: Model.fieldEvolve(Model.FieldOption(DisplayName), {
      select: (s) => s.annotateKey(agentMark),
      insert: (s) => s.annotateKey(agentMark),
      update: (s) => s.annotateKey(agentMark),
      json: (s) => s.annotateKey(agentMark),
      jsonCreate: (s) => s.annotateKey(agentMark),
      jsonUpdate: (s) => s.annotateKey(agentMark)
    }),
    // None unless the session is marked as an operator signed in as this person. Writers can leave it out.
    operator: Model.fieldEvolve(Model.FieldOption(DisplayName), {
      select: (s) => s.annotateKey(operatorMark).pipe(S.withConstructorDefault(Effect.succeedNone)),
      insert: (s) => s.annotateKey(operatorMark).pipe(S.withConstructorDefault(Effect.succeedNone)),
      update: (s) => s.annotateKey(operatorMark).pipe(S.withConstructorDefault(Effect.succeedNone)),
      json: (s) => s.annotateKey(operatorMark),
      jsonCreate: (s) => s.annotateKey(operatorMark),
      jsonUpdate: (s) => s.annotateKey(operatorMark)
    }),
    // Starts as None: only the line of a failed attempt has one, so the writers of every other line leave it out.
    reference: Model.fieldEvolve(Model.FieldOption(TraceId), {
      select: (s) => s.annotateKey(referenceMark).pipe(S.withConstructorDefault(Effect.succeedNone)),
      insert: (s) => s.annotateKey(referenceMark).pipe(S.withConstructorDefault(Effect.succeedNone)),
      update: (s) => s.annotateKey(referenceMark).pipe(S.withConstructorDefault(Effect.succeedNone)),
      json: (s) => s.annotateKey(referenceMark),
      jsonCreate: (s) => s.annotateKey(referenceMark),
      jsonUpdate: (s) => s.annotateKey(referenceMark)
    }),
    createdAt: Model.fieldEvolve(Model.DateTimeInsert, {
      select: (s) => s.annotateKey(atMark),
      insert: (s) => s.annotateKey(atMark),
      json: (s) => s.annotateKey(atMark)
    })
  },
  {
    ...aboutClass("inv:AuditEntry"),
    description: "One line of the audit trail: who did what, in words a person can read"
  }
) {
  /** Keep the public title of the audit-trail item when the model identifier changes. */
  static override readonly json = super.json.annotate({ title: "Activity.json" })

  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

/**
 * Name the operator on a line written while the session is marked. A line that already names one is left as it is.
 *
 * @category combinators
 */
export const withActingOperator = Effect.fn("Activity.withActingOperator")(function* (
  line: Activity
): Effect.fn.Return<Activity> {
  if (O.isSome(line.operator)) return line
  const acting = yield* Effect.serviceOption(ActingOperator)
  if (O.isNone(acting)) return line
  return Activity.make(Struct.assign(line, { operator: O.some(acting.value.name) }))
})

export declare namespace Activity {
  /**
   * The audit entry carried by Confirm and Take Back write commands.
   *
   * @see {@link Activity} for the schema that checks fields such as `id` and `organizationId`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly organizationId: string
    readonly actorId: string
    readonly actorName: string
    readonly action: string
    readonly actionLabel?: string
    readonly detail: string
    readonly agent: string | null
    readonly operator: string | null
    readonly reference: string | null
    readonly createdAt: string
  }
}
