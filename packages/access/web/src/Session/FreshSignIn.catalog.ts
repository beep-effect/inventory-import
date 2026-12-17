/**
 * Words for confirming the current account and its second factor in place.
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"

import { $I } from "../internal/identity.ts"

const problems = {
  MissingChallenge: {},
  ChallengeFailed: {},
  IdentityChanged: {},
  PromptClosed: {},
  PasswordWrong: {},
  CodeWrong: {},
  RecoveryWrong: {},
  ChallengeExpired: {},
  ChallengeAttemptsUsed: {},
  WaitToTry: {},
  TryAgain: {},
  RestoreFailed: {}
}

/**
 * What stopped a fresh sign-in
 *
 * @see {@link FreshSignInProblem.Encoded} for the reasons a fresh sign-in can fail
 * @category models
 */
export const FreshSignInProblem = S.TaggedUnion(problems).pipe(
  $I.annotate("FreshSignInProblem", { description: "What stopped a fresh sign-in" })
)
export type FreshSignInProblem = typeof FreshSignInProblem.Type
export declare namespace FreshSignInProblem {
  /**
   * The encodings of the prompt's problems, which have no parameters.
   * @see {@link FreshSignInProblem} for the schema that checks the reasons a fresh sign-in can fail
   * @category models
   */
  export type Encoded = FreshSignInProblem
}

/**
 * What the fresh sign-in prompt says
 *
 * @see {@link FreshSignInCopy.Encoded} for the sentence keys for the fresh sign-in prompt
 * @category models
 */
export const FreshSignInCopy = S.TaggedUnion({
  Title: {},
  Line: {},
  Password: {},
  PasskeyLine: {},
  UsePassword: {},
  UsePasskey: {},
  Confirm: {},
  Checking: {},
  Restoring: {},
  CodeLabel: {},
  RecoveryLabel: {},
  UseApp: {},
  UseRecovery: {},
  StartAgain: {},
  Cancel: {},
  ...problems
}).pipe($I.annotate("FreshSignInCopy", { description: "What the fresh sign-in prompt says" }))
export type FreshSignInCopy = typeof FreshSignInCopy.Type
export declare namespace FreshSignInCopy {
  /**
   * The encodings of the prompt's sentences, which have no parameters.
   * @see {@link FreshSignInCopy} for the schema that checks the sentence keys for the fresh sign-in prompt
   * @category models
   */
  export type Encoded = FreshSignInCopy
}

/**
 * Words read in the current reader's language.
 * @category constants
 */
export const freshSignInBook = {
  cases: FreshSignInCopy,
  en: {
    Title: "Confirm it is you",
    Line: "For your security, sign in again before this change. Nothing on this page is lost.",
    Password: "Password",
    PasskeyLine: "Your browser will ask for your passkey.",
    UsePassword: "Use your password",
    UsePasskey: "Use a passkey",
    Confirm: "Confirm",
    Checking: "Checking…",
    Restoring: "Returning to your account…",
    CodeLabel: "Code from your authenticator",
    RecoveryLabel: "Recovery code",
    UseApp: "Use your authenticator app",
    UseRecovery: "Use a recovery code",
    StartAgain: "Start again",
    Cancel: "Cancel",
    IdentityChanged: "The active account or workspace changed. Cancel and check which account is signed in.",
    PromptClosed: "The passkey prompt was closed. Try again, or use your password.",
    PasswordWrong: "The password is wrong. Check it and try again.",
    CodeWrong:
      "That code from your authenticator is wrong. Check the app shows this account, then enter its newest code.",
    RecoveryWrong: "That recovery code is wrong or was already used. Each recovery code works once.",
    ChallengeExpired: "This sign-in waited too long. Start again and sign in with your password.",
    ChallengeAttemptsUsed: "Too many codes were tried. Start again and sign in with your password.",
    WaitToTry: "Too many attempts. Wait before trying again.",
    TryAgain: "Your sign-in could not be confirmed. Try again.",
    MissingChallenge: "Complete the verification before submitting the form.",
    ChallengeFailed: "Verification expired or was refused. Complete the new challenge and try again.",
    RestoreFailed: "We could not return to your account. Try again or reload the page."
  },
  es: {
    Title: modelEntry({
      text: "Confirme que es usted",
      sourceHash: "4e4c8ad8f4494c1103b49f7eadd105c7de99e694299794e2730911454f38e216",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Line: modelEntry({
      text: "Por su seguridad, inicie sesión de nuevo antes de este cambio. No se pierde nada de lo que hay en esta página.",
      sourceHash: "e425b4126d12cff587cc4c1cfa678ddab230eb5bc667243af30fbd8a4856a21c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Password: modelEntry({
      text: "Contraseña",
      sourceHash: "e7cf3ef4f17c3999a94f2c6f612e8a888e5b1026878e4e19398b23bd38ec221a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    PasskeyLine: modelEntry({
      text: "Su navegador le pedirá su clave de acceso.",
      sourceHash: "ffd367e4cd24ad024baf50314a128588c3f299b82ccd94c1195fbe57ba8731e0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UsePassword: modelEntry({
      text: "Use su contraseña",
      sourceHash: "4fb534c0b444ba8a44ff8fb638f8ddaadd9a4f9f45da65a20b85f92cea932851",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UsePasskey: modelEntry({
      text: "Use una clave de acceso",
      sourceHash: "b60b19cdc9535fc84b1fe476f9b453ef4bf79aaf257f06f146ef93c95e04a71c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Confirm: modelEntry({
      text: "Confirmar",
      sourceHash: "eebdd24a77d9ad32222660c07777163bf5f6732df2b172351f3f8d5783e4f529",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Checking: modelEntry({
      text: "Comprobando…",
      sourceHash: "ec963ffc911b840134fc738b41a8bb0493489c402a4a761efd36c16dea7d984b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Restoring: modelEntry({
      text: "Volviendo a su cuenta…",
      sourceHash: "68a7c0c8304a7178a59615927260ef9a919f2d6446cb365dca0c1ddbca4ba9ea",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CodeLabel: modelEntry({
      text: "Código de su aplicación de autenticación",
      sourceHash: "b32a6a4a9b8895b85d1b0a383a28fca7fdfd4d15bf6761ad307257d4f62e4417",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RecoveryLabel: modelEntry({
      text: "Código de recuperación",
      sourceHash: "5bda8302b5ecf4d357d2ee14f3cfb5eabd34c3d804c614042d45176cfa44bcdb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UseApp: modelEntry({
      text: "Use su aplicación de autenticación",
      sourceHash: "1a684ad004196717ba35e34d160b2e414c65a58e81153dab9377a27dcff46053",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UseRecovery: modelEntry({
      text: "Use un código de recuperación",
      sourceHash: "883b556c7c47fb91c2b4beccca5a3c309309940e9520f88fc023db9cb6ecd33a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    StartAgain: modelEntry({
      text: "Empiece de nuevo",
      sourceHash: "962e64b761961fe056e96cdc9641daaf786022d8c32cec531c6da20c71218c24",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Cancel: modelEntry({
      text: "Cancelar",
      sourceHash: "19766ed6ccb2f4a32778eed80d1928d2c87a18d7c275ccb163ec6709d3eb2e27",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    IdentityChanged: modelEntry({
      text: "La cuenta o el espacio de trabajo activo ha cambiado. Cancele y compruebe qué cuenta está conectada.",
      sourceHash: "b2b721df7b67b6c1799c3dec25894c1087e2335ddaeeb23dbdbb072905a2858c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    PromptClosed: modelEntry({
      text: "Se cerró la ventana de la clave de acceso. Vuelva a intentarlo o use su contraseña.",
      sourceHash: "2cca8fae2b03046d478280ed9bfe12ccc3bde5c5e9b4c3b957019ed5190867a7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    PasswordWrong: modelEntry({
      text: "La contraseña es incorrecta. Compruébela e inténtelo de nuevo.",
      sourceHash: "e1e80b6e09c814fb841d027c8afa5ee029ead921bdfc2288607df92701cc512c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CodeWrong: modelEntry({
      text: "Ese código de su aplicación de autenticación es incorrecto. Compruebe que la aplicación muestra esta cuenta e introduzca su código más reciente.",
      sourceHash: "d74f71b6269029e67fa529c17bf44b2d95d98b3be887e534193a47ec2e0c03b2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RecoveryWrong: modelEntry({
      text: "Ese código de recuperación es incorrecto o ya se utilizó. Cada código de recuperación funciona una sola vez.",
      sourceHash: "068f85f62add624f04c8c9f7a962cb9e4f77a12ef8f732c30bdb8651ec943acb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ChallengeExpired: modelEntry({
      text: "Este inicio de sesión tardó demasiado. Empiece de nuevo e inicie sesión con su contraseña.",
      sourceHash: "476d48eb6e40dabcd5a981a3d268187b293d5c5f570f9a4401142594e8c445cf",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ChallengeAttemptsUsed: modelEntry({
      text: "Se han probado demasiados códigos. Empiece de nuevo e inicie sesión con su contraseña.",
      sourceHash: "5c4cead530c3300f499b2166bff0a6c2c48841b50556453e880a45f3d0c37fbf",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    WaitToTry: modelEntry({
      text: "Demasiados intentos. Espere antes de volver a intentarlo.",
      sourceHash: "853b60f51632557394287c6fbfc8e39a337d639738484ab63b22ca8d70ec50d3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    TryAgain: modelEntry({
      text: "No se pudo confirmar su inicio de sesión. Inténtelo de nuevo.",
      sourceHash: "6ba672110bcebca757612f199f661c3a467248bfcba91879ce2688c003ae4004",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RestoreFailed: modelEntry({
      text: "No pudimos volver a su cuenta. Inténtelo de nuevo o recargue la página.",
      sourceHash: "7a026fe07ca5bed3dc9c9fe9b6cb936c4151899a684ab95ebaa82da11772c56b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    MissingChallenge: modelEntry({
      text: "Complete la verificación antes de enviar el formulario.",
      sourceHash: "d242666c4fb2bcebfbb9f708e894ebc38640e2eaffbce054744f5dc872ddfcf5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ChallengeFailed: modelEntry({
      text: "La verificación caducó o fue rechazada. Complete el nuevo desafío e inténtelo de nuevo.",
      sourceHash: "2fef110cc7c7b0dbd3982205d2afb49e3736f847b4393cda5e463ab997e2446a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof FreshSignInCopy>
