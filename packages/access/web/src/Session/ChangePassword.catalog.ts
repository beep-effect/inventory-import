/**
 * Copy for changing the signed-in account's password.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"

import { $I } from "../internal/identity.ts"

const problems = {
  WrongPassword: {},
  NoPassword: {},
  BadLength: {},
  Compromised: {},
  OperatorRefused: {},
  ConfirmAgain: {},
  TryAgain: {}
}

/**
 * What stopped a password change
 *
 * @see {@link ChangePasswordProblem.Encoded} for the reasons a password change can fail
 * @category models
 */
export const ChangePasswordProblem = S.TaggedUnion(problems).pipe(
  $I.annotate("ChangePasswordProblem", { description: "What stopped a password change" })
)
export type ChangePasswordProblem = typeof ChangePasswordProblem.Type
export declare namespace ChangePasswordProblem {
  /**
   * The reasons a password change can fail.
   *
   * @see {@link ChangePasswordProblem} for the schema that checks the reasons a password change can fail
   * @category models
   */
  export type Encoded = ChangePasswordProblem
}

/**
 * What the change-password form says
 *
 * @see {@link ChangePasswordCopy.Encoded} for the password form labels and outcomes
 * @category models
 */
export const ChangePasswordCopy = S.TaggedUnion({
  Title: {},
  CurrentPassword: {},
  NewPassword: {},
  Length: {},
  Submit: {},
  Changing: {},
  Changed: {},
  ...problems
}).pipe($I.annotate("ChangePasswordCopy", { description: "What the change-password form says" }))
export type ChangePasswordCopy = typeof ChangePasswordCopy.Type
export declare namespace ChangePasswordCopy {
  /**
   * The password form labels and outcomes.
   *
   * @see {@link ChangePasswordCopy} for the schema that checks the password form labels and outcomes
   * @category models
   */
  export type Encoded = ChangePasswordCopy
}

/** Words for the inline form and its result, keyed by {@link ChangePasswordCopy}.
 * @category constants
 */
export const changePasswordBook = {
  cases: ChangePasswordCopy,
  en: {
    Title: "Change password",
    CurrentPassword: "Current password",
    NewPassword: "New password",
    Length: "Use 12 to 128 characters.",
    Submit: "Change password",
    Changing: "Changing password…",
    Changed: "Your password was changed.",
    WrongPassword: "The current password is wrong. Check it and try again.",
    NoPassword: "This account has no password to change.",
    BadLength: "Use a new password with 12 to 128 characters.",
    Compromised: "That password appeared in a data breach. Choose a different one.",
    OperatorRefused: "You can’t change this person’s password during support. They can change it in their own session.",
    ConfirmAgain: "Your password was not changed. Confirm your sign-in to try again.",
    TryAgain: "Your password could not be changed. Try again."
  },
  es: {
    Title: modelEntry({
      text: "Cambiar contraseña",
      sourceHash: "3f9c991f63a9a376bb02fee8db355879a987ce640654bc66d20b4c6ff2e999be",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CurrentPassword: modelEntry({
      text: "Contraseña actual",
      sourceHash: "72ed2bd767cef62711f4293e17fef76dfe2858fe169db0a6b5c757193d45aa0c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    NewPassword: modelEntry({
      text: "Nueva contraseña",
      sourceHash: "3dd9df4441fb348f669bdae9739d50a873549c30e3344415f6ea098d9050db81",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Length: modelEntry({
      text: "Use de 12 a 128 caracteres.",
      sourceHash: "6302ac33f20c4ca8f706acb66ccf59e77863b1e2756671c392fc1d88e797435c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Submit: modelEntry({
      text: "Cambiar contraseña",
      sourceHash: "3f9c991f63a9a376bb02fee8db355879a987ce640654bc66d20b4c6ff2e999be",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Changing: modelEntry({
      text: "Cambiando contraseña…",
      sourceHash: "58eb827ad535ec1349045d1508f518bc7c71a972cbbd03f67fa81aa4f1fa6d45",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Changed: modelEntry({
      text: "Su contraseña se ha cambiado.",
      sourceHash: "0f5834d5358cd660290e153f419047d5d82e604a6227df4b54f69838b3d3e3c4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    WrongPassword: modelEntry({
      text: "La contraseña actual es incorrecta. Compruébela e inténtelo de nuevo.",
      sourceHash: "ac68eff23d8ce47836cebba314f55cefe00cffa74f2f1fbeedbbcf705d14e96f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    NoPassword: modelEntry({
      text: "Esta cuenta no tiene ninguna contraseña que cambiar.",
      sourceHash: "ccb59d9b0f9bc1ff062dda8a7dfaae3735256031ed92c364adea9fa4684403df",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    BadLength: modelEntry({
      text: "Use una nueva contraseña de 12 a 128 caracteres.",
      sourceHash: "7a7e0334aec6b02b96468021fcc0bd3eb52d9a35ee94947a722367747ff9d7ce",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Compromised: modelEntry({
      text: "Esa contraseña apareció en una filtración de datos. Elija una diferente.",
      sourceHash: "c9269de38fa4998e278d8d613680de25d86a72f7a4f0cded8f54e607fe04b303",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    OperatorRefused: modelEntry({
      text: "No puede cambiar la contraseña de esta persona durante la asistencia. La persona puede cambiarla en su propia sesión.",
      sourceHash: "4f80c9071744df7df3e207d1fa54a905c9010cda6d20d4bc226c772ba88cf218",
      model: "openai/gpt-6.3-astra",
      on: "2026-12-22",
      reviewed: false
    }),
    ConfirmAgain: modelEntry({
      text: "Su contraseña no se ha cambiado. Confirme su inicio de sesión para volver a intentarlo.",
      sourceHash: "294269bd7f3b283357f77696ca2a22fdbb14a520b627a395e1455e44ce57fa11",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    TryAgain: modelEntry({
      text: "No se pudo cambiar su contraseña. Inténtelo de nuevo.",
      sourceHash: "135cb3a3bcfb9746e60ceb6e541f0ce8599ea1abcba562f6da6f4714fd7105cc",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof ChangePasswordCopy>
