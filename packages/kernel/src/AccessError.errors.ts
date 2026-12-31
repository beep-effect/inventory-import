/**
 * The four refusals every part of the API shares: nobody is signed in, the role is too low, a write came from
 * another site, or one address asked too often.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Role } from "./Role.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * The access decision explained to the person making the request
 *
 * **Details**
 *
 * The access decision whose words the reader sees.
 *
 * @see {@link AccessReason.Encoded} for the cases tagged `SignIn` and `NoOrganization` among others
 * @category models
 */
export const AccessReason = S.TaggedUnion({
  SignIn: {},
  NoOrganization: {},
  MembershipEnded: {},
  MembershipChanged: {},
  AnotherMember: {},
  CrossSite: {},
  TooOften: {},
  MemberRole: { role: Role, organization: S.String, required: Role },
  AgentRole: { agent: S.String, maxRole: Role, required: Role },
  NeedsEditor: { organization: S.String },
  FinishUpload: { organization: S.String },
  OperatorMembership: { organization: S.String },
  RoleNow: { held: Role, organization: S.String },
  LeftNow: { organization: S.String }
}).pipe(
  $I.annotate("AccessReason", { description: "The access decision explained to the person making the request" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type AccessReason = typeof AccessReason.Type
export declare namespace AccessReason {
  /**
   * A tagged reason for refusing access, with the facts needed to explain it.
   *
   * @see {@link AccessReason} for the schema that checks the cases tagged `SignIn` and `NoOrganization` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "SignIn" }
    | { readonly _tag: "NoOrganization" }
    | { readonly _tag: "MembershipChanged" }
    | { readonly _tag: "MembershipEnded" }
    | { readonly _tag: "AnotherMember" }
    | { readonly _tag: "CrossSite" }
    | { readonly _tag: "TooOften" }
    | {
        readonly _tag: "MemberRole"
        readonly role: Role.Encoded
        readonly organization: string
        readonly required: Role.Encoded
      }
    | {
        readonly _tag: "AgentRole"
        readonly agent: string
        readonly maxRole: Role.Encoded
        readonly required: Role.Encoded
      }
    | { readonly _tag: "NeedsEditor"; readonly organization: string }
    | { readonly _tag: "FinishUpload"; readonly organization: string }
    | { readonly _tag: "OperatorMembership"; readonly organization: string }
    | { readonly _tag: "RoleNow"; readonly held: Role.Encoded; readonly organization: string }
    | { readonly _tag: "LeftNow"; readonly organization: string }
}

/**
 * The role a member holds now, as the sentence about it names it.
 *
 * **Details**
 *
 * English says the role with its article. Spanish says it after "el rol de", without one.
 *
 * @category constants
 */
export const heldRoles = {
  cases: Role,
  en: { viewer: "a viewer", editor: "an editor", admin: "an admin" },
  es: {
    viewer: modelEntry({
      text: "visor",
      sourceHash: "4b9a9c0251e936c755c5f6d4d11d949a31156de4b05e66c899fcd5c612dbd640",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-31",
      reviewed: false
    }),
    editor: modelEntry({
      text: "editor",
      sourceHash: "090d1d868124e3641d61a07287bcd00770e33a64581c722b5978aae9e180b092",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-31",
      reviewed: false
    }),
    admin: modelEntry({
      text: "administrador",
      sourceHash: "dfd7b79676483643cf1da04defb4bdacace288ec2d08b86ed2f4e917a0855b74",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-31",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof Role>

/**
 * Messages explaining why a request needs a different sign-in or organization.
 *
 * @category constants
 */
export const accessReasons = {
  cases: AccessReason,
  en: {
    SignIn: "Sign in to continue.",
    NoOrganization: "You are signed in but not part of an organization yet.",
    MembershipChanged: "Your membership has changed. Reload this page.",
    MembershipEnded: "You are no longer a member of that organization.",
    AnotherMember: "This page was opened for somebody else than is signed in now. Load the page again.",
    CrossSite: "This request came from another site, so it was refused. Open the app itself and try again there.",
    TooOften: "Too many attempts from this address. Wait a minute, then try again.",
    MemberRole: "You are a {$role} in {$organization}. This needs the {$required} role: ask an admin there.",
    AgentRole:
      "{$agent} acts for you with at most the {$maxRole} role. This needs the {$required} role. Do this yourself to continue.",
    NeedsEditor: "Your role does not allow this in {$organization}. This needs the editor role: ask an admin there.",
    FinishUpload: "Finishing an upload in {$organization} needs the editor role: ask an admin there.",
    OperatorMembership:
      "An operator cannot change memberships in {$organization}. Ask another admin of {$organization} to make the change.",
    RoleNow: "You are now {$held} in {$organization}. This needs the admin role: ask an admin there.",
    LeftNow: "You are no longer a member of {$organization}, so this was not done."
  },
  es: {
    SignIn: modelEntry({
      text: "Inicie sesión para continuar.",
      sourceHash: "73c27c81d39848a002a19d217154ffdae0b3ee7736c2087a70e191f9366712e7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NoOrganization: modelEntry({
      text: "Ha iniciado sesión, pero todavía no forma parte de ninguna organización.",
      sourceHash: "845358c5ef5eeb17d6ed0b881d90b4d06026596d0b0e51155c40ad51040f552f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MembershipChanged: modelEntry({
      text: "Su pertenencia ha cambiado. Vuelva a cargar esta página.",
      sourceHash: "d13e7d2ef91d7789842daf0ac3c9367ce45450c53e3fc41162df423235b42d84",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MembershipEnded: modelEntry({
      text: "Ya no es miembro de esa organización.",
      sourceHash: "542b0fa0a30342d66862a8ca0e89ad1547598278ff477d4450f094a7786a00b9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AnotherMember: modelEntry({
      text: "Esta página se abrió para otra persona distinta de la que ha iniciado sesión ahora. Vuelva a cargar la página.",
      sourceHash: "df4276f998ac403e48f27d319d9eb32fefc31b2f1462f2c6bc7747613ca1a8d9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    CrossSite: modelEntry({
      text: "Esta solicitud llegó desde otro sitio, así que se rechazó. Abra la propia aplicación e inténtelo de nuevo allí.",
      sourceHash: "af568948fca7aece56e0996c9dadbcd4cd9757a0d7b54de72493ac469cbf4679",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    TooOften: modelEntry({
      text: "Demasiados intentos desde esta dirección. Espere un minuto y vuelva a intentarlo.",
      sourceHash: "3825c7cf97b4836997897a4a9d033da7dae63a66da800721810fe52dd09af252",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MemberRole: modelEntry({
      text: "Tiene el rol de {$role} en {$organization}. Esto requiere el rol de {$required}: pida ayuda a un administrador de allí.",
      sourceHash: "e243769c5430c0e2764f87e1b21a7547889e4bdc03ba0679f3f59c4ff4585e41",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AgentRole: modelEntry({
      text: "{$agent} actúa en su nombre con un rol máximo de {$maxRole}. Esto requiere el rol de {$required}. Hágalo usted mismo para continuar.",
      sourceHash: "5a2b741b4164d53a53bc75ed5727707e17e7272ac1a96e15f66ddc38aebe9fdc",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NeedsEditor: modelEntry({
      text: "Su rol no permite esto en {$organization}. Esto requiere el rol de editor: pida ayuda a un administrador de allí.",
      sourceHash: "0a5f4c3323687705966cd5c08d6f72079226bf0afe231a4a2cba69a5a95ac340",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FinishUpload: modelEntry({
      text: "Finalizar una carga en {$organization} requiere el rol de editor: pida ayuda a un administrador de allí.",
      sourceHash: "6e79c1970311f53df5fec0b2613303c59878d92feae59dde0d2c2b1691c73668",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    OperatorMembership: modelEntry({
      text: "Un operador no puede cambiar las pertenencias en {$organization}. Pida a otro administrador de {$organization} que haga el cambio.",
      sourceHash: "1d1e95fd84d87df847136c82fe623aaac04f2b62d1d6257bbabcbf6971a39eb0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    RoleNow: modelEntry({
      text: "Ahora tiene el rol de {$held} en {$organization}. Esto requiere el rol de administrador: pida ayuda a un administrador de allí.",
      sourceHash: "bf3e894017886565c0d596ec6d56652e372a70b9a36358fc0d78b0f9005917c3",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-31",
      reviewed: false
    }),
    LeftNow: modelEntry({
      text: "Ya no es miembro de {$organization}, por lo que esta acción no se realizó.",
      sourceHash: "6b849689333195cab726b437c422d7b27dacb0f231636249a1fc506af4c2c6ca",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    })
  },
  "es-MX": {},
  parameters: {
    held: ({ value, say }) => say(value, heldRoles)
  }
} satisfies Book<typeof AccessReason>
/**
 * Write the access refusal in the app's own words.
 *
 * @category formatting
 */
export const sayAccessReason = English.words.say(accessReasons)

/**
 * Why no member was resolved: no session, or a page opened for another member than the session's.
 *
 * **Details**
 *
 * When a sign-in changes in another tab, the open page can name a different person from the current session.
 * Traces, logs and the person's words distinguish that case from a missing session.
 *
 * decision: 2026-11-29-not-signed-in-cause
 *
 * @see {@link NotSignedInCause.Encoded} for the input alternatives `"NoSession"` and `"AnotherMember"`
 * @category models
 */
export const NotSignedInCause = LiteralKit(["NoSession", "AnotherMember"]).pipe(
  $I.annotate("NotSignedInCause", {
    description: "Why no member was resolved: no session, or a page opened for another member than the session's.",
    examples: ["AnotherMember"]
  })
)

export type NotSignedInCause = typeof NotSignedInCause.Type

export declare namespace NotSignedInCause {
  /**
   * The two causes that can require the person to sign in again.
   *
   * @see {@link NotSignedInCause} for the schema that distinguishes the cases `"NoSession"` and `"AnotherMember"`
   * @category models
   */
  export type Encoded = "NoSession" | "AnotherMember"
}

/**
 * The request has no session, its person is in no organization yet, or its page was opened for another member.
 *
 * **Details**
 *
 * No member could be resolved for this request. The reason says what to do, without echoing what was sent; the cause
 * says which case it is, "NoSession" unless it is made otherwise.
 *
 * @see {@link NotSignedIn.Encoded} for fields such as `_tag` and `detail`
 * @category errors
 */
export class NotSignedIn extends S.TaggedError<NotSignedIn, { readonly brand: unique symbol }>($I.id("NotSignedIn"))(
  "NotSignedIn",
  {
    detail: S.Union([
      AccessReason.cases.SignIn,
      AccessReason.cases.NoOrganization,
      AccessReason.cases.MembershipEnded,
      AccessReason.cases.MembershipChanged,
      AccessReason.cases.AnotherMember
    ]),
    cause: NotSignedInCause.pipe(
      S.annotateKey({ description: "Why no member was resolved: no session, or another member's page." }),
      S.withConstructorDefault(Effect.succeed<NotSignedInCause>("NoSession"))
    )
  },
  {
    description:
      "The request has no session, its person is in no organization yet, or its page was opened for another member.",
    httpApiStatus: 401
  }
) {
  get reason(): string {
    return sayAccessReason(this.detail)
  }
  /** A refusal: one Info line naming what was refused and why, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Info"
  }

  /** Which case it is, on the line the reporter writes. */
  override get [ErrorReporter.attributes](): R.ReadonlyRecord<string, unknown> {
    return {
      "app.not_signed_in.cause": NotSignedInCause.match(this.cause, {
        NoSession: () => "no session",
        AnotherMember: () => "another member"
      })
    }
  }

  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly is = S.is(this)

  /** The refusal as a JSON value for the API. */
  static readonly JsonValue = S.toCodecJson(this).pipe(
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )
}

export declare namespace NotSignedIn {
  /**
   * A session refusal with its cause and the wording offered to the person.
   *
   * @see {@link NotSignedIn} for the schema that checks fields such as `_tag` and `detail`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "NotSignedIn"
    readonly detail: Extract<
      AccessReason.Encoded,
      { readonly _tag: "SignIn" | "NoOrganization" | "MembershipEnded" | "MembershipChanged" | "AnotherMember" }
    >
    readonly cause: NotSignedInCause.Encoded
  }
}

/**
 * The member's role is too low for this action.
 *
 * **Details**
 *
 * The member is known but their role is too low for this action. `required` is the role that would be allowed.
 *
 * @see {@link Forbidden.Encoded} for fields such as `_tag` and `detail`
 * @category errors
 */
export class Forbidden extends S.TaggedError<Forbidden, { readonly brand: unique symbol }>($I.id("Forbidden"))(
  "Forbidden",
  {
    detail: S.Union([
      AccessReason.cases.MemberRole,
      AccessReason.cases.AgentRole,
      AccessReason.cases.NeedsEditor,
      AccessReason.cases.FinishUpload,
      AccessReason.cases.OperatorMembership,
      AccessReason.cases.RoleNow,
      AccessReason.cases.LeftNow
    ]),
    required: Role.pipe(S.annotateKey({ description: "The lowest role that may do this." }))
  },
  {
    description: "The member's role is too low for this action.",
    httpApiStatus: 403
  }
) {
  get reason(): string {
    return sayAccessReason(this.detail)
  }
  /** A refusal: one Info line naming who was refused what, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Info"
  }

  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly is = S.is(this)
}

export declare namespace Forbidden {
  /**
   * A role refusal with the role required for the action.
   *
   * @see {@link Forbidden} for the schema that checks fields such as `_tag` and `detail`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Forbidden"
    readonly detail: Extract<
      AccessReason.Encoded,
      {
        readonly _tag:
          | "MemberRole"
          | "AgentRole"
          | "NeedsEditor"
          | "FinishUpload"
          | "OperatorMembership"
          | "RoleNow"
          | "LeftNow"
      }
    >
    readonly required: Role.Encoded
  }
}

/**
 * A write that did not come from this app's own pages.
 *
 * **Details**
 *
 * A write that a page on another site asked the browser to send. Refused before identity is read, so it never acts
 * as anyone. The reason says what to do instead.
 *
 * @see {@link CrossSiteRequest.Encoded} for the `_tag` field
 * @category errors
 */
export class CrossSiteRequest extends S.TaggedError<CrossSiteRequest, { readonly brand: unique symbol }>(
  $I.id("CrossSiteRequest")
)(
  "CrossSiteRequest",
  {},
  {
    description: "A write that did not come from this app's own pages.",
    httpApiStatus: 403
  }
) {
  get reason(): string {
    return sayAccessReason(AccessReason.cases.CrossSite.make({}))
  }
  /** A refusal: one Info line naming who was refused what, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Info"
  }

  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace CrossSiteRequest {
  /**
   * The response explaining that a cross-site request was refused.
   *
   * @see {@link CrossSiteRequest} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CrossSiteRequest"
  }
}

/**
 * One address asked too often within a minute.
 *
 * **Details**
 *
 * One address sent more sign-ins, sign-ups and model requests in a minute than the coarse limit lets through.
 * Refused before sign-in or the model is reached; the exact limits behind it (Better Auth's, the day's model calls)
 * were not touched. The reason says how long to wait.
 *
 * @see {@link TooManyRequests.Encoded} for the `_tag` field
 * @category errors
 */
export class TooManyRequests extends S.TaggedError<TooManyRequests, { readonly brand: unique symbol }>(
  $I.id("TooManyRequests")
)(
  "TooManyRequests",
  {},
  {
    description: "One address asked too often within a minute.",
    httpApiStatus: 429
  }
) {
  get reason(): string {
    return sayAccessReason(AccessReason.cases.TooOften.make({}))
  }
  /** A refusal: one Warn line naming who was refused what, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }

  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace TooManyRequests {
  /**
   * An address-rate refusal with the wait before trying again.
   *
   * @see {@link TooManyRequests} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TooManyRequests"
  }
}
