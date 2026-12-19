/**
 * Words for the signed-out card and its alternative views.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * A label or instruction on the sign-in card
 *
 * @see {@link SignInCopy.Encoded} for the sentence keys used across sign-in methods
 * @category models
 */
export const SignInCopy = LiteralKit([
  "SignIn",
  "Create",
  "Already",
  "Closed",
  "Credentials",
  "Invited",
  "Admin",
  "Waiting",
  "EmailCodeTitle",
  "WorkAccountTitle",
  "ResetPasswordTitle",
  "VerifyAddressTitle",
  "HandoffTitle",
  "SecondFactorTitle",
  "EmailCodeLine",
  "WorkAccountLine",
  "ResetPasswordLine",
  "VerifyAddressLine",
  "HandoffLine",
  "SecondFactorLine",
  "Name",
  "Email",
  "Password",
  "Organization",
  "Identifier",
  "SubmitCreate",
  "TryPurchasing",
  "PurchasingHint",
  "Back",
  "TestAccounts",
  "TestPassword",
  "Empty",
  "Seed",
  "As",
  "Receive",
  "OwnCode",
  "SubmitCode",
  "InvalidCode",
  "Passkey",
  "PasskeyFailed",
  "OtherMethods",
  "MoreWays",
  "OpenEmailCode",
  "OpenResetPassword",
  "OpenVerifyAddress",
  "OpenHandoff",
  "OpenWorkAccount",
  "WorkEmail",
  "WorkSend",
  "WorkOpening",
  "WorkNoProvider",
  "WorkRefused",
  "NameMissing",
  "EmailMissing",
  "PasswordMissing",
  "OrganizationMissing",
  "IdentifierMissing",
  "IdentifierRefused",
  "EmailRefused",
  "WrongUsername",
  "WrongEmail",
  "MissingChallenge",
  "ChallengeFailed",
  "Compromised",
  "TooShort",
  "TooLong",
  "AccountAlreadyExists"
]).pipe($I.annotate("SignInCopy", { description: "A label or instruction on the sign-in card" }))

export type SignInCopy = typeof SignInCopy.Type

export declare namespace SignInCopy {
  /**
   * The message key on the wire.
   *
   * @see {@link SignInCopy} for the schema that checks the sentence keys used across sign-in methods
   * @category models
   */
  export type Encoded =
    | "SignIn"
    | "Create"
    | "Already"
    | "Closed"
    | "Credentials"
    | "Invited"
    | "Admin"
    | "Waiting"
    | "EmailCodeTitle"
    | "WorkAccountTitle"
    | "ResetPasswordTitle"
    | "VerifyAddressTitle"
    | "HandoffTitle"
    | "SecondFactorTitle"
    | "EmailCodeLine"
    | "WorkAccountLine"
    | "ResetPasswordLine"
    | "VerifyAddressLine"
    | "HandoffLine"
    | "SecondFactorLine"
    | "Name"
    | "Email"
    | "Password"
    | "Organization"
    | "Identifier"
    | "SubmitCreate"
    | "TryPurchasing"
    | "PurchasingHint"
    | "Back"
    | "TestAccounts"
    | "TestPassword"
    | "Empty"
    | "Seed"
    | "As"
    | "Receive"
    | "OwnCode"
    | "SubmitCode"
    | "InvalidCode"
    | "Passkey"
    | "PasskeyFailed"
    | "OtherMethods"
    | "MoreWays"
    | "OpenEmailCode"
    | "OpenResetPassword"
    | "OpenVerifyAddress"
    | "OpenHandoff"
    | "OpenWorkAccount"
    | "WorkEmail"
    | "WorkSend"
    | "WorkOpening"
    | "WorkNoProvider"
    | "WorkRefused"
    | "NameMissing"
    | "EmailMissing"
    | "PasswordMissing"
    | "OrganizationMissing"
    | "IdentifierMissing"
    | "IdentifierRefused"
    | "EmailRefused"
    | "WrongUsername"
    | "WrongEmail"
    | "MissingChallenge"
    | "ChallengeFailed"
    | "Compromised"
    | "TooShort"
    | "TooLong"
    | "AccountAlreadyExists"
}

/**
 * The {@link Book} of labels and instructions for each {@link SignInCopy} case.
 *
 * @category constants
 */
export const signInBook = {
  cases: SignInCopy,
  en: {
    NameMissing: "Give your name.",
    EmailMissing: "Give your email.",
    PasswordMissing: "Give your password.",
    OrganizationMissing: "Give the organization a name.",
    IdentifierMissing: "Give your email or username.",
    IdentifierRefused: "Enter an email address or a username of 3–30 letters, digits, periods or underscores.",
    EmailRefused: "Email was not accepted. Check it and try again.",
    WrongUsername: "The username or password is wrong. Check both, then sign in again.",
    WrongEmail: "The email or password is wrong. Check both, then sign in again.",
    MissingChallenge: "Complete the verification before submitting the form.",
    ChallengeFailed: "Verification expired or was refused. Complete the new challenge and try again.",
    Compromised: "This password has appeared in a data breach. Choose another one.",
    TooShort: "This password is too short. Choose a longer one.",
    TooLong: "This password is too long. Choose a shorter one.",
    AccountAlreadyExists: "An account with this email already exists. Sign in instead, or use another email.",
    SignIn: "Sign in",
    Create: "Create an account",
    Already: "I already have an account",
    Closed: "Use your email and password. New accounts are added by the person who runs this app.",
    Credentials: "Use your email and password.",
    Invited: "For an email that has been invited. You will be the admin of a new organization.",
    Admin: "You will be the admin of a new organization.",
    Waiting: "An operator or an admin adds you to an organization",
    EmailCodeTitle: "Sign in with an email code",
    WorkAccountTitle: "Sign in with your work account",
    ResetPasswordTitle: "Reset your password",
    VerifyAddressTitle: "Verify your address",
    HandoffTitle: "Sign in from another browser",
    SecondFactorTitle: "Confirm your sign-in",
    EmailCodeLine: "A six-digit code goes to the address of your account.",
    WorkAccountLine: "Your organization's own sign-in page opens for your work email.",
    ResetPasswordLine: "A code goes to the address of your account; with it you set a new password.",
    VerifyAddressLine: "A code goes to the address, to show it is yours.",
    HandoffLine: "Use a code from a browser where you are already signed in.",
    SecondFactorLine:
      "Your password was right. Enter the code from your authenticator app, or one of your recovery codes.",
    Name: "Your name",
    Email: "Email",
    Password: "Password",
    Organization: "Organization name",
    Identifier: "Email or username",
    SubmitCreate: "Create account",
    TryPurchasing: "Try the purchasing example",
    PurchasingHint: "Fictional records for one hour. No sign-in needed.",
    Back: "Back to sign in",
    TestAccounts: "Test accounts",
    TestPassword: "Each signs in with one click. Local only: their password is",
    Empty: "This database has none.",
    Seed: "writes them into the local database.",
    As: "as",
    Receive: "Code from your signed-in browser",
    OwnCode: "Use a code you created yourself on this Inventory site.",
    SubmitCode: "Sign in with handoff code",
    InvalidCode: "Could not sign in with that code. Create a new one in your signed-in browser.",
    Passkey: "Sign in with a passkey",
    PasskeyFailed: "Passkey sign-in did not finish. Try again or use another sign-in method.",
    OtherMethods: "Or",
    MoreWays: "More ways to sign in",
    OpenEmailCode: "Email me a sign-in code instead",
    OpenResetPassword: "Forgot your password?",
    OpenVerifyAddress: "Verify your address",
    OpenHandoff: "Use a handoff code",
    OpenWorkAccount: "Sign in with your work account (SSO)",
    WorkEmail: "Work email",
    WorkSend: "Continue with single sign-on",
    WorkOpening: "Opening your organization's sign-in page…",
    WorkNoProvider:
      "No single sign-on provider is set up for that email domain. Check the address or ask your admin for help.",
    WorkRefused: "Work account sign-in did not start. Try again or ask your admin for help."
  },
  es: {
    NameMissing: modelEntry({
      text: "Escriba su nombre.",
      sourceHash: "cbb6fb701ded27a83fbe2ae72a427fe241b12553df1d525e87a80b0f7b9c945a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    EmailMissing: modelEntry({
      text: "Escriba su correo electrónico.",
      sourceHash: "12aa0ce52164eb8491e35ffd7c6a3d0ab833c6d993c3b15706113fff517d1e2e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    PasswordMissing: modelEntry({
      text: "Escriba su contraseña.",
      sourceHash: "df69a0c927bf67ff6990ec03623384382d9614bc470fe8a055e1c29c759a6453",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    OrganizationMissing: modelEntry({
      text: "Escriba un nombre para la organización.",
      sourceHash: "a6c57c20ff4489320edd96d2659c0e264d1ef9994adf3f657b7828936ed68ef3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    IdentifierMissing: modelEntry({
      text: "Escriba su correo electrónico o nombre de usuario.",
      sourceHash: "ace790f25466eefac8a03914cfbff12786eac0a52032011d174b2e5e6344bba4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    IdentifierRefused: modelEntry({
      text: "Introduzca una dirección de correo electrónico o un nombre de usuario de 3–30 letras, dígitos, puntos o guiones bajos.",
      sourceHash: "2d8d3c2dbb8ae8d7bcc58ad10cf6ef9fad0f9c5372831d85a5911eb728fe0706",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    EmailRefused: modelEntry({
      text: "No se aceptó el correo electrónico. Compruébelo e inténtelo de nuevo.",
      sourceHash: "c8a3b9f077ac3959ddd162baa7e83f7c4f95e8a9bada15488d22fa69647ab9ba",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    WrongUsername: modelEntry({
      text: "El nombre de usuario o la contraseña son incorrectos. Compruébelos y vuelva a iniciar sesión.",
      sourceHash: "54be77f46efbf9944255d72364c81fa4d2e28c3d84ca62d7865ab7edcf353bf6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    WrongEmail: modelEntry({
      text: "El correo electrónico o la contraseña son incorrectos. Compruébelos y vuelva a iniciar sesión.",
      sourceHash: "df6dbf228254bb1cf9ba9bed3b50338a6d7fe146e10e7834066c4933309b9f4a",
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
      text: "La verificación expiró o fue rechazada. Complete la nueva comprobación e inténtelo de nuevo.",
      sourceHash: "2fef110cc7c7b0dbd3982205d2afb49e3736f847b4393cda5e463ab997e2446a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Compromised: modelEntry({
      text: "Esta contraseña ha aparecido en una filtración de datos. Elija otra.",
      sourceHash: "ce7bec6e24fa5f13f432d92e6848a822e07e1810461bb07220944970c524a359",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    TooShort: modelEntry({
      text: "Esta contraseña es demasiado corta. Elija una más larga.",
      sourceHash: "7a79a53a55b4f4a23c3fa6d4c1d786048256769d1e9c6860e973f508c9ae62b3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    TooLong: modelEntry({
      text: "Esta contraseña es demasiado larga. Elija una más corta.",
      sourceHash: "6871c604aab0c07df4a46c1e7abd31c03d1137e2743636bb5cccb5092ecd08c8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    AccountAlreadyExists: modelEntry({
      text: "Ya existe una cuenta con este correo electrónico. Inicie sesión o use otro correo electrónico.",
      sourceHash: "ef37e34c4e5535197ff32df8e62bd169bede876358fe09fb6b426911f9da7d2e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SignIn: modelEntry({
      text: "Iniciar sesión",
      sourceHash: "bfd402b2f6f3812529b55596136d3a11c51616317e3b1cd999928e2d4eae7d3f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Create: modelEntry({
      text: "Crear una cuenta",
      sourceHash: "86033f75a4c0876adfabca55e558f0ae8f9fa098506123fae47b7601411cc3e2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Already: modelEntry({
      text: "Ya tengo una cuenta",
      sourceHash: "869751325dc800ad7b32f03a255a619a1b206659a3ce427d154be877c38a09dd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Closed: modelEntry({
      text: "Use su correo electrónico y contraseña. Las cuentas nuevas las agrega la persona que administra esta aplicación.",
      sourceHash: "30ffc167765a25769de3613c6ba3f60d3ec1099c73f41394897268ef9e10ae53",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Credentials: modelEntry({
      text: "Use su correo electrónico y contraseña.",
      sourceHash: "56b1188adbcffb6d348393d3596bd450324cb9f4f42e35d4b0ef1c5bd7c19342",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Invited: modelEntry({
      text: "Para un correo electrónico que ha sido invitado. Usted será el administrador de una nueva organización.",
      sourceHash: "865b063137cd64aef8a55f100c08f7c88e7161da5cf337d2afc7469eefb2cc4c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Admin: modelEntry({
      text: "Usted será el administrador de una nueva organización.",
      sourceHash: "f2b3d8c88aa2afb0ae730035f1bc6fe660a56e28cabd6a8098205fd63e974250",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Waiting: modelEntry({
      text: "Un operador o un administrador lo agrega a una organización",
      sourceHash: "79ae788dc0ad764461b8664e2a54512c057a01f377e2dd38c280e985932c5404",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    EmailCodeTitle: modelEntry({
      text: "Inicie sesión con un código enviado por correo electrónico",
      sourceHash: "e22bc1b3ae6045715a53fa47a45efbfbb0351523760582566a2da1f2478bb8aa",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    WorkAccountTitle: modelEntry({
      text: "Inicie sesión con su cuenta de trabajo",
      sourceHash: "14f67b444a0a00ea97697331f6dc1ff1c906d0d3bbd80b0fa5352940763be7eb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ResetPasswordTitle: modelEntry({
      text: "Restablezca su contraseña",
      sourceHash: "59fa4379be1f3398d540b1330f0d7c96c62e4def43b2faba97fc1bd234e57f18",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    VerifyAddressTitle: modelEntry({
      text: "Verifique su dirección",
      sourceHash: "f8ce1e489917eb0b21729a7ea8a688f123f4d8609dfb03b88a88ded1eb67a7bd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    HandoffTitle: modelEntry({
      text: "Inicie sesión desde otro navegador",
      sourceHash: "8d6dbf0240f4f53f95b4eaf0fdd1a3a213b6ff4f4e8383674ba6946effd1ad53",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SecondFactorTitle: modelEntry({
      text: "Confirme su inicio de sesión",
      sourceHash: "1269ec96bd4bb92d58a0ba019ed2191b51088c956de24e3a3b4c9bae396f7381",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    EmailCodeLine: modelEntry({
      text: "Se enviará un código de seis dígitos a la dirección de su cuenta.",
      sourceHash: "29a8cae512c1fd4ea99ec88d1ff7d586fd0e4c5a1cccd44bfa1e93cb16fee18b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    WorkAccountLine: modelEntry({
      text: "Se abrirá la página de inicio de sesión de su organización para su correo electrónico de trabajo.",
      sourceHash: "c4057bc0b0f9fef413d710babe90532c390fb219e8f862ff17a5cef00d0947a4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ResetPasswordLine: modelEntry({
      text: "Se enviará un código a la dirección de su cuenta; con él, podrá establecer una nueva contraseña.",
      sourceHash: "accdb8c313947f10feda5e32090a43f41f823137ff193b87cee6d0042bc5e173",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    VerifyAddressLine: modelEntry({
      text: "Se enviará un código a la dirección para confirmar que le pertenece.",
      sourceHash: "f58c14827b5395e2a15524f789f5ccf93e26aca5355c7d3bd541f054c0d6b06a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    HandoffLine: modelEntry({
      text: "Use un código desde un navegador en el que ya tenga la sesión iniciada.",
      sourceHash: "ab75c4493ce9b9130026c067554d1f0e254aa0b8e3ac2c8a13203876b25c15df",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SecondFactorLine: modelEntry({
      text: "Su contraseña es correcta. Introduzca el código de su aplicación de autenticación o uno de sus códigos de recuperación.",
      sourceHash: "125e5814e5abbd67279bea08dc7acc5c431e395ebeb02ef2db8ffed65de8f4a8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Name: modelEntry({
      text: "Su nombre",
      sourceHash: "2c6b2e253c01fb2ed7209c15766745ccee92a35ac8209f544789bdf9500e0944",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Email: modelEntry({
      text: "Correo electrónico",
      sourceHash: "969ccbd3cf6300ecd5c880459d81ae9027df7517563184a1b8b15282db230621",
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
    Organization: modelEntry({
      text: "Nombre de la organización",
      sourceHash: "9a807d52ba21603eed8114507b12c323ffe5881eaeb790904246e9a90f992661",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Identifier: modelEntry({
      text: "Correo electrónico o nombre de usuario",
      sourceHash: "2a347f1933d4835039b40bf0200b38fcf8dee7053485a92afefd2bb89804de7a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SubmitCreate: modelEntry({
      text: "Crear cuenta",
      sourceHash: "798ca2ce18bf2038bc13aaa33ebfe6db7020df5b4bba40f68e21462a9207db3d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    TryPurchasing: modelEntry({
      text: "Pruebe el ejemplo de compras",
      sourceHash: "fc174e957de126593778b3c39e057e97d0d614a6d7560d3f32164d1cdd76b44a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    PurchasingHint: modelEntry({
      text: "Registros ficticios durante una hora. No necesita iniciar sesión.",
      sourceHash: "dc3edc613c5253d74ddbed77482b5042e233bbdd3e20384e08bbbb5f50b3f9dd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Back: modelEntry({
      text: "Volver al inicio de sesión",
      sourceHash: "71fe31ccd37c3268aebf694ffa7af26569e03f3af4454dc98c3746170c403745",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    TestAccounts: modelEntry({
      text: "Cuentas de prueba",
      sourceHash: "0526b433ccf298bb0911d17def6f3447be2bf19976d0a39c6002248bc89d4ade",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    TestPassword: modelEntry({
      text: "Cada una inicia sesión con un solo clic. Solo local: su contraseña es",
      sourceHash: "bece54776560886a10e69e8feb7cd3769c60e82bacbd804501aa576de76abba6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Empty: modelEntry({
      text: "Esta base de datos no tiene ninguna.",
      sourceHash: "48077c25e137a37bbac08c0b7e4e553120c62f805f310480a8caf885a7bf0925",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Seed: modelEntry({
      text: "las escribe en la base de datos local.",
      sourceHash: "d9413927d9dead04d0719ab9c7213588bd52e5f759e123d38c46e3188232eac7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    As: modelEntry({
      text: "como",
      sourceHash: "f4bf9f7fcbedaba0392f108c59d8f4a38b3838efb64877380171b54475c2ade8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Receive: modelEntry({
      text: "Código de su navegador con sesión iniciada",
      sourceHash: "b5fad9bf254eae1ce797d4cc8820ee1231b11ad0248d7811f60c168d40f7a286",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    OwnCode: modelEntry({
      text: "Use un código que usted mismo creó en este sitio de Inventory.",
      sourceHash: "34af707fd174c5f06a009f7aed5b7a262176a16447cfe03a299712d42dffe572",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SubmitCode: modelEntry({
      text: "Iniciar sesión con código de transferencia",
      sourceHash: "bc2b73e96e64eefd607e17713059557034b274f9175e5203d0907f6507b2f8ed",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    InvalidCode: modelEntry({
      text: "No se pudo iniciar sesión con ese código. Cree uno nuevo en su navegador con sesión iniciada.",
      sourceHash: "77409234976b5142926aa852e52f53ca985540c9f372d99ab7906a81290bb772",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Passkey: modelEntry({
      text: "Iniciar sesión con una clave de acceso",
      sourceHash: "b09700bcd53283b4f98f7cb051f5a51718cffee93e3d3dd02804b58aaefcfbde",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    PasskeyFailed: modelEntry({
      text: "No se pudo completar el inicio de sesión con la clave de acceso. Vuelva a intentarlo o use otro método de inicio de sesión.",
      sourceHash: "a4516d4adbf9f0c89f7f265660de653736dbca6b8a7008c9d4d62f776e8a00aa",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    OtherMethods: modelEntry({
      text: "O",
      sourceHash: "0568bd03b8eb6cca2799770a3cb2b2d342e9ae7a8032e8aac7b948341807d7c4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    MoreWays: modelEntry({
      text: "Más formas de iniciar sesión",
      sourceHash: "2c63bc4e87f02b5e27142aa0e38152a533efa3b719eae438425fa4371ff68773",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    OpenEmailCode: modelEntry({
      text: "Envíeme un código de inicio de sesión por correo electrónico",
      sourceHash: "4411ef38683ba46f1a3525f9b417663e3c8f265ccd95b385f7de134a248b4c3d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    OpenResetPassword: modelEntry({
      text: "¿Olvidó su contraseña?",
      sourceHash: "afd25fdf17c7f534649b98afa8673ef6c78d83355950192912a5cadcbd56eb39",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    OpenVerifyAddress: modelEntry({
      text: "Verifique su dirección",
      sourceHash: "f8ce1e489917eb0b21729a7ea8a688f123f4d8609dfb03b88a88ded1eb67a7bd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    OpenHandoff: modelEntry({
      text: "Use un código de transferencia",
      sourceHash: "0a946a1354deaca819f87dcfd8f302dc7a5c65eb0bb5ae048bf6f73ec9d9c041",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    OpenWorkAccount: modelEntry({
      text: "Inicie sesión con la cuenta de trabajo de su organización (SSO)",
      sourceHash: "fc5da5b005797ac1a0709ff7826406c36c84749c0972425f3e869c7a7438c83a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    WorkEmail: modelEntry({
      text: "Correo electrónico de trabajo",
      sourceHash: "932f815786ae75abf32f85c2e222638a12b9348b9d6e2daef63c848266ceb6c9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    WorkSend: modelEntry({
      text: "Continuar con inicio de sesión único",
      sourceHash: "cc24590852da68f6210e4fa5ac269d434042c431e2e95b747e5843a3d6635184",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    WorkOpening: modelEntry({
      text: "Abriendo la página de inicio de sesión de su organización…",
      sourceHash: "d665df89e1fcf8f7ec5ccba553df665e53c7c7f691f37962ae566154931a8936",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    WorkNoProvider: modelEntry({
      text: "No hay ningún proveedor de inicio de sesión único configurado para ese dominio de correo electrónico. Compruebe la dirección o pida ayuda a su administrador.",
      sourceHash: "15bcdf4592dba7b03069d1e01230cf714d203c6865054809dc8b7c41fd6f7cd2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    WorkRefused: modelEntry({
      text: "No se pudo iniciar el inicio de sesión con la cuenta de trabajo. Vuelva a intentarlo o pida ayuda a su administrador.",
      sourceHash: "f0eedcd79942741dbabb274680a2af333be88b98fde7c9c00d766096c6a66de3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof SignInCopy>

/**
 * Password guidance for account creation
 *
 * @see {@link PasswordHint.Encoded} for the arguments for a password strength hint
 * @category models
 */
export const PasswordHint = S.TaggedUnion({
  Short: { count: S.Natural },
  Minimum: { count: S.Natural },
  Checked: { count: S.Natural }
}).pipe($I.annotate("PasswordHint", { description: "Password guidance for account creation" }))
export type PasswordHint = typeof PasswordHint.Type
export declare namespace PasswordHint {
  /** The minimum length shown on the form.
   * @see {@link PasswordHint} for the schema that checks the arguments for a password strength hint
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Short"; readonly count: number }
    | { readonly _tag: "Minimum"; readonly count: number }
    | { readonly _tag: "Checked"; readonly count: number }
}
/**
 * The {@link Book} that uses the minimum length from {@link PasswordHint} to explain the rule before a person
 * chooses a password.
 *
 * @category constants
 */
export const passwordHintBook = {
  cases: PasswordHint,
  en: {
    Short: "Use at least {$count :integer useGrouping=never} characters.",
    Minimum: "At least {$count :integer useGrouping=never} characters.",
    Checked:
      "At least {$count :integer useGrouping=never} characters. Checked against passwords from known data breaches; only the start of its hash leaves the app."
  },
  es: {
    Short: modelEntry({
      text: "Use al menos {$count :integer useGrouping=never} caracteres.",
      sourceHash: "853769937e6d34c84bbc370daf30e4609420919b5b3a2cd73dbb0e65c181a48b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Minimum: modelEntry({
      text: "Al menos {$count :integer useGrouping=never} caracteres.",
      sourceHash: "64e974b67e5ebc930bcc54f4d62b5d44addcd3907a49733814031026e67c4763",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Checked: modelEntry({
      text: "Al menos {$count :integer useGrouping=never} caracteres. Se comprueba con contraseñas de filtraciones de datos conocidas; solo el principio de su hash sale de la aplicación.",
      sourceHash: "26735a6f9fbb92aea849a2ef324390a1df6d5d573d14cb659835178d307346d3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof PasswordHint>
