/**
 * Code-step refusals in the person's words, keyed by the next action they can take.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * A refusal of a send or a check, before it is worded
 *
 * @see {@link CodeStepProblem.Encoded} for the plain refusal tag carried in a message or held in state
 * @category models
 */
export const CodeStepProblem = LiteralKit([
  "SendFailed",
  "SignInFailed",
  "ResetFailed",
  "VerifyFailed",
  "ChangeFailed",
  "Disconnected",
  "Reload",
  "SessionEnded",
  "WaitToSend",
  "RateLimited",
  "WrongEmailCode",
  "ExpiredEmailCode",
  "EmailAttemptsUsed",
  "WrongAuthenticatorCode",
  "ExpiredAuthenticatorCode",
  "WrongRecoveryCode",
  "ExpiredChallenge",
  "SecondFactorAttemptsUsed",
  "InvalidEmail",
  "AddressTaken",
  "PasswordTooShort",
  "PasswordTooLong",
  "PasswordCompromised",
  "ChallengeMissing",
  "ChallengeRefused",
  "Banned"
]).pipe($I.annotate("CodeStepProblem", { description: "A refusal of a send or a check, before it is worded" }))

export type CodeStepProblem = typeof CodeStepProblem.Type

export declare namespace CodeStepProblem {
  /**
   * The refusal case carried by a message or held in state.
   *
   * @see {@link CodeStepProblem} for the schema that validates a refusal of a send or a check
   * @category models
   */
  export type Encoded =
    | "SendFailed"
    | "SignInFailed"
    | "ResetFailed"
    | "VerifyFailed"
    | "ChangeFailed"
    | "Disconnected"
    | "Reload"
    | "SessionEnded"
    | "WaitToSend"
    | "RateLimited"
    | "WrongEmailCode"
    | "ExpiredEmailCode"
    | "EmailAttemptsUsed"
    | "WrongAuthenticatorCode"
    | "ExpiredAuthenticatorCode"
    | "WrongRecoveryCode"
    | "ExpiredChallenge"
    | "SecondFactorAttemptsUsed"
    | "InvalidEmail"
    | "AddressTaken"
    | "PasswordTooShort"
    | "PasswordTooLong"
    | "PasswordCompromised"
    | "ChallengeMissing"
    | "ChallengeRefused"
    | "Banned"
}

/**
 * A {@link Book} of translations for each {@link CodeStepProblem} and the next action available in its flow.
 *
 * @category constants
 */
export const codeStepProblemBook = {
  cases: CodeStepProblem,
  en: {
    SendFailed: "The request for a code did not go through. Try again.",
    SignInFailed: "You were not signed in. Try again.",
    ResetFailed: "The password was not reset. Try again.",
    VerifyFailed: "The address was not verified. Try again.",
    ChangeFailed: "The address was not changed. Try again.",
    Disconnected: "The server could not be reached. Check the connection and try again.",
    Reload: "Reload the page to get the latest version, then try again.",
    SessionEnded: "You are no longer signed in. Reload the page and sign in again.",
    WaitToSend: "Too many codes were asked for. Send another once the count below ends.",
    RateLimited: "Too many attempts. Wait a minute, then try again.",
    WrongEmailCode: "That code is wrong. Try again, or request another code.",
    ExpiredEmailCode: "That code has expired. Request another code.",
    EmailAttemptsUsed: "Too many attempts. Request another code.",
    WrongAuthenticatorCode:
      "That code from your authenticator is wrong. Check the app shows this account, then enter its newest code.",
    ExpiredAuthenticatorCode: "That code has expired. Enter the newest code from your authenticator.",
    WrongRecoveryCode: "That recovery code is wrong or was already used. Each recovery code works once.",
    ExpiredChallenge: "This sign-in waited too long. Go back and sign in with your password again.",
    SecondFactorAttemptsUsed: "Too many attempts. Go back and sign in with your password again.",
    InvalidEmail: "Email was not accepted. Check it and try again.",
    AddressTaken: "That address is already an account. Choose another address.",
    PasswordTooShort: "This password is too short. Choose a longer one.",
    PasswordTooLong: "This password is too long. Choose a shorter one.",
    PasswordCompromised: "This password has appeared in a data breach. Choose another one.",
    ChallengeMissing: "Complete the verification before submitting the form.",
    ChallengeRefused: "Verification expired or was refused. Complete the new challenge and try again.",
    Banned: "This account is banned. Contact your administrator for help."
  },
  es: {
    SendFailed: modelEntry({
      text: "La solicitud de código no se completó. Inténtelo de nuevo.",
      sourceHash: "9ed3f95b2a1609435f7c1a4a935c880a75b655537b566ebcf150ef2a2fda6e16",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SignInFailed: modelEntry({
      text: "No se pudo iniciar sesión. Inténtelo de nuevo.",
      sourceHash: "c91a8a95bc88320b5451d493bbc9bca9498320ab1d52954e7041ad9e6eea4ffa",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ResetFailed: modelEntry({
      text: "No se restableció la contraseña. Inténtelo de nuevo.",
      sourceHash: "bff5ab99c03d5727594e27b8d51d761e71f8977755d34f6eafb7ae0657cd7360",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    VerifyFailed: modelEntry({
      text: "No se pudo verificar la dirección. Inténtelo de nuevo.",
      sourceHash: "f13e0ccfbc9c07dedaff7667761d79b9a8fa13fa1c3adec5659abe3fe36e22e4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ChangeFailed: modelEntry({
      text: "No se pudo cambiar la dirección. Inténtelo de nuevo.",
      sourceHash: "70ed10a459142fcf405c8aa8baa90fedd9788c88ba90271571b4ad2e8a4d4e93",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Disconnected: modelEntry({
      text: "No se pudo conectar con el servidor. Compruebe la conexión e inténtelo de nuevo.",
      sourceHash: "f3a30e85d2f5c222a3622a79e96fd56589b4495605d9c58e9b7e9e555b22aa9d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Reload: modelEntry({
      text: "Recargue la página para obtener la versión más reciente y, después, inténtelo de nuevo.",
      sourceHash: "3a27a2b7fe1235f88de09ff11cc0440196a425c2abddd01b274e6a87ffaed7f1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SessionEnded: modelEntry({
      text: "Ya no tiene la sesión iniciada. Recargue la página e inicie sesión de nuevo.",
      sourceHash: "d581ec6b85db3f1676a37eef16f07cd3a4ca88d50db47fba019727c3ef5da99d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    WaitToSend: modelEntry({
      text: "Se han solicitado demasiados códigos. Envíe otro cuando termine el contador de abajo.",
      sourceHash: "ce852407496972092195414ce53b47253e27d774d54cbea0b711391b69b53091",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RateLimited: modelEntry({
      text: "Demasiados intentos. Espere un minuto y, después, inténtelo de nuevo.",
      sourceHash: "820c5dc377d15466045be332f4988bc13643dd7af8b7f58388807bafeefbc1c2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    WrongEmailCode: modelEntry({
      text: "Ese código es incorrecto. Inténtelo de nuevo o solicite otro código.",
      sourceHash: "5056a8bdb6d18af3d68cd5a881d10472ffb67759be52bf7ef31ba30d759ab07b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ExpiredEmailCode: modelEntry({
      text: "Ese código ha caducado. Solicite otro código.",
      sourceHash: "d3658df5265357d3b9a6c4f1dac6c457fcee55855f74e28991a883a2aed2064b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    EmailAttemptsUsed: modelEntry({
      text: "Demasiados intentos. Solicite otro código.",
      sourceHash: "56d4c6b2c9b690aa28f9329a75dbaa2cdab00047b7b8b27cf4dc2d772099dd52",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    WrongAuthenticatorCode: modelEntry({
      text: "El código de su aplicación de autenticación es incorrecto. Compruebe que la aplicación muestra esta cuenta e introduzca su código más reciente.",
      sourceHash: "d74f71b6269029e67fa529c17bf44b2d95d98b3be887e534193a47ec2e0c03b2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ExpiredAuthenticatorCode: modelEntry({
      text: "Ese código ha caducado. Introduzca el código más reciente de su aplicación de autenticación.",
      sourceHash: "00aaba91dda2b72f144ef3d4252a1e08fe0664a726d4d0515017de1f19d8621e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    WrongRecoveryCode: modelEntry({
      text: "Ese código de recuperación es incorrecto o ya se utilizó. Cada código de recuperación funciona una sola vez.",
      sourceHash: "068f85f62add624f04c8c9f7a962cb9e4f77a12ef8f732c30bdb8651ec943acb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ExpiredChallenge: modelEntry({
      text: "Este inicio de sesión tardó demasiado. Vuelva atrás e inicie sesión de nuevo con su contraseña.",
      sourceHash: "e4fad3ff60892588292b167d0eef6bf93c1fa42a355fc64f75c04067fcda4cbe",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SecondFactorAttemptsUsed: modelEntry({
      text: "Demasiados intentos. Vuelva atrás e inicie sesión de nuevo con su contraseña.",
      sourceHash: "87294f7c65a1a56556aefd845f5488817b21a7f9bc0b219ad2f2efe91e73f8dd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    InvalidEmail: modelEntry({
      text: "No se aceptó el correo electrónico. Compruébelo e inténtelo de nuevo.",
      sourceHash: "c8a3b9f077ac3959ddd162baa7e83f7c4f95e8a9bada15488d22fa69647ab9ba",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    AddressTaken: modelEntry({
      text: "Esa dirección ya pertenece a una cuenta. Elija otra dirección.",
      sourceHash: "fc3a7422cfa7d9db0866a248dbf1b07c6de411ad5ef237397c83adf4e445192c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    PasswordTooShort: modelEntry({
      text: "Esta contraseña es demasiado corta. Elija una más larga.",
      sourceHash: "7a79a53a55b4f4a23c3fa6d4c1d786048256769d1e9c6860e973f508c9ae62b3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    PasswordTooLong: modelEntry({
      text: "Esta contraseña es demasiado larga. Elija una más corta.",
      sourceHash: "6871c604aab0c07df4a46c1e7abd31c03d1137e2743636bb5cccb5092ecd08c8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    PasswordCompromised: modelEntry({
      text: "Esta contraseña ha aparecido en una filtración de datos. Elija otra.",
      sourceHash: "ce7bec6e24fa5f13f432d92e6848a822e07e1810461bb07220944970c524a359",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ChallengeMissing: modelEntry({
      text: "Complete la verificación antes de enviar el formulario.",
      sourceHash: "d242666c4fb2bcebfbb9f708e894ebc38640e2eaffbce054744f5dc872ddfcf5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ChallengeRefused: modelEntry({
      text: "La verificación caducó o fue rechazada. Complete la nueva comprobación e inténtelo de nuevo.",
      sourceHash: "2fef110cc7c7b0dbd3982205d2afb49e3736f847b4393cda5e463ab997e2446a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Banned: modelEntry({
      text: "Esta cuenta está suspendida. Póngase en contacto con su administrador para obtener ayuda.",
      sourceHash: "5bb36ba6a1832214265dc98cc0c1fd4ed2ed3e3b9bfd8deadeda6b3b1b58a20c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof CodeStepProblem>
