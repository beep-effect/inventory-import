/**
 * What a reader sees for a client, transport or request failure.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"

import { $I } from "./internal/identity.ts"

/**
 * Messages for client, transport and request failures.
 *
 * @category models
 */
export const FailureText = S.TaggedUnion({
  MissingImport: {},
  Unhandled: {},
  RetryReload: {},
  RequestTitle: {},
  ReloadRequest: {},
  SessionTitle: {},
  AnotherMember: {},
  NoSession: {},
  RoleTitle: {},
  AskEditor: {},
  StorageTitle: {},
  ModelTitle: {},
  ModelDown: {},
  BusyTitle: {},
  BusyRetry: {},
  FileTitle: {},
  RefusalTitle: {},
  ConnectionTitle: {},
  ConnectionRetry: {},
  ServerTitle: {},
  CheckBeforeRetry: {},
  BehindTitle: {},
  WaitForRead: {},
  FileNotKeptTitle: {},
  FinishHere: {},
  ReloadTitle: {},
  Reload: {},
  ChooseAgain: {},
  TooManyTitle: {},
  Wait: {},
  UnreadableTitle: {},
  ReloadRetry: {},
  ValueRefused: {},
  FieldRefused: { label: S.String },
  SeveralProblems: { count: S.Natural },
  Reference: { id: S.String }
}).pipe($I.annotate("FailureText", { description: "Messages for client, transport and request failures." }))
export type FailureText = typeof FailureText.Type
export declare namespace FailureText {
  export type Encoded =
    | { readonly _tag: "MissingImport" }
    | { readonly _tag: "Unhandled" }
    | { readonly _tag: "RetryReload" }
    | { readonly _tag: "RequestTitle" }
    | { readonly _tag: "ReloadRequest" }
    | { readonly _tag: "SessionTitle" }
    | { readonly _tag: "AnotherMember" }
    | { readonly _tag: "NoSession" }
    | { readonly _tag: "RoleTitle" }
    | { readonly _tag: "AskEditor" }
    | { readonly _tag: "StorageTitle" }
    | { readonly _tag: "ModelTitle" }
    | { readonly _tag: "ModelDown" }
    | { readonly _tag: "BusyTitle" }
    | { readonly _tag: "BusyRetry" }
    | { readonly _tag: "FileTitle" }
    | { readonly _tag: "RefusalTitle" }
    | { readonly _tag: "ConnectionTitle" }
    | { readonly _tag: "ConnectionRetry" }
    | { readonly _tag: "ServerTitle" }
    | { readonly _tag: "CheckBeforeRetry" }
    | { readonly _tag: "BehindTitle" }
    | { readonly _tag: "WaitForRead" }
    | { readonly _tag: "FileNotKeptTitle" }
    | { readonly _tag: "FinishHere" }
    | { readonly _tag: "ReloadTitle" }
    | { readonly _tag: "Reload" }
    | { readonly _tag: "ChooseAgain" }
    | { readonly _tag: "TooManyTitle" }
    | { readonly _tag: "Wait" }
    | { readonly _tag: "UnreadableTitle" }
    | { readonly _tag: "ReloadRetry" }
    | { readonly _tag: "ValueRefused" }
    | { readonly _tag: "FieldRefused"; readonly label: string }
    | { readonly _tag: "SeveralProblems"; readonly count: number }
    | { readonly _tag: "Reference"; readonly id: string }
}
export const failures = {
  cases: FailureText,
  en: {
    MissingImport: "No import with that id in your organization.",
    Unhandled: "Something went wrong",
    RetryReload: "Try again, and reload the page if it keeps happening.",
    RequestTitle: "This was not accepted",
    ReloadRequest: "Something in it was not accepted. Reload the page and try again.",
    SessionTitle: "We could not tell who you are",
    AnotherMember: "You are signed in as someone else in this browser. Reload to carry on as them.",
    NoSession: "Reload the page. If it happens again, sign in again.",
    RoleTitle: "Your role does not allow this",
    AskEditor: "Ask an admin in your organization for the editor role.",
    StorageTitle: "The records could not be reached",
    ModelTitle: "The model did not answer",
    ModelDown: "The model is not answering right now. Try again later.",
    BusyTitle: "Nothing was written",
    BusyRetry: "Something kept changing meanwhile. Try again in a moment.",
    FileTitle: "The file was not read",
    RefusalTitle: "That did not work",
    ConnectionTitle: "The server could not be reached",
    ConnectionRetry: "Check the connection and try again. Nothing was lost on this page.",
    ServerTitle: "Something went wrong on our side",
    CheckBeforeRetry: "It may not have gone through. Reload the page to see what is stored before trying again.",
    BehindTitle: "This is taking longer than usual",
    WaitForRead: "The page has not caught up yet. Reload it in a moment to see what is stored before trying again.",
    FileNotKeptTitle: "This browser would not keep your progress",
    FinishHere:
      "Your work on this page is fine, but a refresh would lose it. Finish here, or allow this site to store data.",
    ReloadTitle: "A newer version is out",
    Reload: "Reload to carry on.",
    ChooseAgain: "The file was moved or changed, choose it again.",
    TooManyTitle: "Too many requests at once",
    Wait: "Wait a few seconds and try again.",
    UnreadableTitle: "The server's answer could not be read",
    ReloadRetry: "Reload the page and try again.",
    ValueRefused: "A value was not accepted. Check it and try again.",
    FieldRefused: "{$label} was not accepted. Check it and try again.",
    SeveralProblems: "{$count} things need a look before it can be saved.",
    Reference: "Reference {$id}"
  },
  es: {},
  "es-MX": {},
  parameters: { count: ({ value }) => String(value) }
} satisfies Book<typeof FailureText>
/** Say the case in today's English client. */
export const sayFailure = English.words.say(failures)
