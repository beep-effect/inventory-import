/**
 * The labels, actions and status messages of the emailed-code steps.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/** The static labels, actions and completion messages of the emailed-code steps. */
const CodeStepText = LiteralKit([
  "SignInAddress",
  "SignInSend",
  "SignInCode",
  "SignInSubmit",
  "SignInDone",
  "ResetPasswordAddress",
  "ResetPasswordSend",
  "ResetPasswordCode",
  "ResetPasswordSubmit",
  "ResetPasswordDone",
  "VerifyAddressAddress",
  "VerifyAddressSend",
  "VerifyAddressCode",
  "VerifyAddressSubmit",
  "VerifyAddressDone",
  "CurrentAddressAddress",
  "CurrentAddressSend",
  "CurrentAddressCode",
  "CurrentAddressSubmit",
  "CurrentAddressDone",
  "NewAddressAddress",
  "NewAddressSend",
  "NewAddressCode",
  "NewAddressSubmit",
  "NewAddressDone",
  "Resend",
  "UseAnotherAddress",
  "NewPassword",
  "VerifyTitle",
  "VerifyDescription",
  "Close",
  "Reload"
]).pipe($I.annotate("CodeStepText", { description: "The static text of the emailed-code steps" }))

/**
 * Labels and actions for every emailed-code purpose. Each translation follows {@link Book}.
 * See {@link codeStepStatusBook} for delivery and resend messages that include an address or a wait in seconds.
 *
 * @category constants
 */
export const codeStepBook = {
  cases: CodeStepText,
  en: {
    SignInAddress: "Email for a sign-in code",
    SignInSend: "Email me a sign-in code",
    SignInCode: "Sign-in code",
    SignInSubmit: "Sign in with code",
    SignInDone: "Signed in.",
    ResetPasswordAddress: "Email for the account",
    ResetPasswordSend: "Email me a reset code",
    ResetPasswordCode: "Reset code",
    ResetPasswordSubmit: "Set the new password",
    ResetPasswordDone: "The password is updated. Sign in with it.",
    VerifyAddressAddress: "Email to verify",
    VerifyAddressSend: "Email me a verification code",
    VerifyAddressCode: "Verification code",
    VerifyAddressSubmit: "Verify this address",
    VerifyAddressDone: "This address is verified.",
    CurrentAddressAddress: "Current email",
    CurrentAddressSend: "Email a code to my current address",
    CurrentAddressCode: "Code from the current address",
    CurrentAddressSubmit: "Email a code to the new address",
    CurrentAddressDone: "The current address is confirmed.",
    NewAddressAddress: "New email",
    NewAddressSend: "Email a code to this address",
    NewAddressCode: "Code for the new email",
    NewAddressSubmit: "Change the email",
    NewAddressDone: "The email is updated.",
    Resend: "Send another code",
    UseAnotherAddress: "Use another address",
    NewPassword: "New password",
    VerifyTitle: "Verify email",
    VerifyDescription: "A code goes to the address. It is verified when that code matches.",
    Close: "Close",
    Reload: "Reload"
  },
  es: {
    SignInAddress: modelEntry({
      text: "Correo electrónico para recibir un código de inicio de sesión",
      sourceHash: "96eec0d148e4e24736a30a3acdf6763bfd4e1a4c0d4c52aa0a67cdceb5c30b76",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SignInSend: modelEntry({
      text: "Envíeme un código de inicio de sesión por correo electrónico",
      sourceHash: "d6687d2b32178d9e1085b921df8df19447bbfb0c78b97b29827f3a0659fc20ec",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SignInCode: modelEntry({
      text: "Código de inicio de sesión",
      sourceHash: "fbff35798a3c400636915929da8566fd31ea6964b225aacdfac6e20cb0b7c1cf",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SignInSubmit: modelEntry({
      text: "Iniciar sesión con código",
      sourceHash: "702fcd077076f17ceeb0f10279979fc53b9232b0e508513ac6e7f194e2133a75",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SignInDone: modelEntry({
      text: "Sesión iniciada.",
      sourceHash: "5cd6ecedae89e12c8c6e90a53952db3d45709d694399495280a07b75ea099d3c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ResetPasswordAddress: modelEntry({
      text: "Correo electrónico de la cuenta",
      sourceHash: "fde038a90e38753969fdd77f4323718b8f18e89c0f2079566a754653345e1604",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ResetPasswordSend: modelEntry({
      text: "Envíeme un código de restablecimiento por correo electrónico",
      sourceHash: "2c1d44a8e3233aa946ab7050eaf9405fe8c4b0a0fc753144b5e01b0c46ff545b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ResetPasswordCode: modelEntry({
      text: "Código de restablecimiento",
      sourceHash: "1df15fd319a1f1203156147d007ac120b667538b847d6f440ac62ce080556b80",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ResetPasswordSubmit: modelEntry({
      text: "Establezca la nueva contraseña",
      sourceHash: "3a6d2911cb6e84d10011d2b8c36bae17e28c0ac97c5b6354bfb09bf387069132",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ResetPasswordDone: modelEntry({
      text: "La contraseña se ha actualizado. Inicie sesión con ella.",
      sourceHash: "8775bb5fc45ece2ecb5764b256164e405faa92422c40862e08e608aa7d9f2975",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    VerifyAddressAddress: modelEntry({
      text: "Correo electrónico que debe verificar",
      sourceHash: "89c020507cf1da1cb43e9395145c3c941566ad21faafbda7089f0d7cbe25d96c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    VerifyAddressSend: modelEntry({
      text: "Envíeme un código de verificación por correo electrónico",
      sourceHash: "bf5b9641d1aabf0b21d47441ac2a7ffbfd1ea996c2660910bd1dea17b863b52a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    VerifyAddressCode: modelEntry({
      text: "Código de verificación",
      sourceHash: "3ee75029c70e284c46b5af29eb87592f923e747f460353b02059a645f332b990",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    VerifyAddressSubmit: modelEntry({
      text: "Verifique esta dirección",
      sourceHash: "143faaddaa40b8ff4686db82fa6b1d9cd70c0d092bbb71c60d849d0d9973952f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    VerifyAddressDone: modelEntry({
      text: "Esta dirección está verificada.",
      sourceHash: "ecd1cbd4a738a3001d2aea2e7bafc5772770cb2e820ad74c8b7ce3b9a0bef4bf",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CurrentAddressAddress: modelEntry({
      text: "Correo electrónico actual",
      sourceHash: "3711d146f8a9acaa5d832acb06e0a4128c45606f8a61ad2a5a99a0979d923cf2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CurrentAddressSend: modelEntry({
      text: "Envíe un código a su dirección actual por correo electrónico",
      sourceHash: "7b430194d66cb27a0ea1475de0e485c33fe1fbe39021aa527ced7318ff0c2ab6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CurrentAddressCode: modelEntry({
      text: "Código de la dirección actual",
      sourceHash: "38ea2ee1d7313ddfbb4253226d73d39fef0b50c012f550f88a72b7435dab7fb5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CurrentAddressSubmit: modelEntry({
      text: "Enviar un código a la nueva dirección",
      sourceHash: "7dbde08d39800679455e7ef98775c85caae1df717540401ec94a2b4bbf0c6d3b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CurrentAddressDone: modelEntry({
      text: "La dirección actual está confirmada.",
      sourceHash: "e6e499cb3a0657937bcb2a9666105bf3165c43122a7b52c47d8a0c316ab065f2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    NewAddressAddress: modelEntry({
      text: "Nuevo correo electrónico",
      sourceHash: "0d25c8b1db6122fe95837d2cb284634461f452b44b6ba2c290ee3072f5276c83",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    NewAddressSend: modelEntry({
      text: "Enviar un código a esta dirección",
      sourceHash: "0558ddfbb1524bda6c5e167ea73e96d868e9bd7af2167e841a9c97bdfb20f4a6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    NewAddressCode: modelEntry({
      text: "Código para el nuevo correo electrónico",
      sourceHash: "6e28e467fe11dc6e58aa6cf4bbc58e11efc9aa62353aceb20edf41ca4de38117",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    NewAddressSubmit: modelEntry({
      text: "Cambiar el correo electrónico",
      sourceHash: "b9902fe9f88b087359404948e6ec5380ce18fe2324fe1b39a397347cad92b016",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    NewAddressDone: modelEntry({
      text: "El correo electrónico se ha actualizado.",
      sourceHash: "ba2a91864263b489b9f6912829032b21d50b04452f10602ba8c20f698e98a3e4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Resend: modelEntry({
      text: "Enviar otro código",
      sourceHash: "3b9b97d9a5b160a953fedd3ea9b34753f3ca66f3442fe917daa46a49982143be",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UseAnotherAddress: modelEntry({
      text: "Usar otra dirección",
      sourceHash: "98823d6e5d4346f73adc5c4c0e38eb1a8b66db624e6fb6e51b5fecc8dad385ee",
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
    VerifyTitle: modelEntry({
      text: "Verificar correo electrónico",
      sourceHash: "e89a77e7fe58a6d14ffde89db2a9d370d605da0cad4b8df1fa7eec63fb2fac2b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    VerifyDescription: modelEntry({
      text: "Se envía un código a la dirección. Se verifica cuando ese código coincide.",
      sourceHash: "23524960070b03a6412a618e85e40be6b11ef22831241a954c6ec51ac5968b47",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Close: modelEntry({
      text: "Cerrar",
      sourceHash: "7d9eb7acb13e24625c404401d8e88b2350e32162455885f18276cf802f7701ed",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Reload: modelEntry({
      text: "Recargar",
      sourceHash: "bdc090ec61e3fcfc65f469951dfe00f3f2ecfc6003c44deac8e05b7237092de6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof CodeStepText>

const Address = S.String.annotateKey({ description: "The typed code recipient, repeated in the message" })

/**
 * An emailed-code status carrying the address or seconds
 *
 * **Details**
 *
 * In {@link CodeStepStatus.Encoded}, delivery cases carry the address and ResendIn carries the seconds left.
 * {@link codeStepStatusBook} renders both as complete sentences.
 *
 * @see {@link CodeStepStatus.Encoded} for the wire shape carrying the delivery address or the seconds until resend
 * @category models
 */
export const CodeStepStatus = S.TaggedUnion({
  SignIn: { address: Address },
  ResetPassword: { address: Address },
  VerifyAddress: { address: Address },
  CurrentAddress: { address: Address },
  NewAddress: { address: Address },
  ResendIn: { seconds: S.Natural.annotateKey({ description: "Seconds before the next send" }) }
}).pipe($I.annotate("CodeStepStatus", { description: "An emailed-code status carrying the address or seconds" }))

export type CodeStepStatus = typeof CodeStepStatus.Type

export declare namespace CodeStepStatus {
  /**
   * The wire shape checked by {@link CodeStepStatus} carries the delivery address or the seconds until resend.
   *
   * @see {@link CodeStepStatus} for the schema that checks each delivery or resend status
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "SignIn"; readonly address: string }
    | { readonly _tag: "ResetPassword"; readonly address: string }
    | { readonly _tag: "VerifyAddress"; readonly address: string }
    | { readonly _tag: "CurrentAddress"; readonly address: string }
    | { readonly _tag: "NewAddress"; readonly address: string }
    | { readonly _tag: "ResendIn"; readonly seconds: number }
}

/**
 * Complete delivery and resend sentences with the address or seconds from {@link CodeStepStatus} in each
 * reader's word order.
 *
 * @category constants
 */
export const codeStepStatusBook = {
  cases: CodeStepStatus,
  en: {
    SignIn: "If {$address} can sign in, a six-digit code is on its way to it.",
    ResetPassword: "If {$address} has an account, a six-digit code is on its way to it.",
    VerifyAddress: "If {$address} can be verified, a six-digit code is on its way to it.",
    CurrentAddress: "A six-digit code is on its way to {$address}. Enter it with the new address.",
    NewAddress: "If {$address} is free, a six-digit code is on its way to it.",
    ResendIn: "Send another code in {$seconds :integer useGrouping=never} s"
  },
  es: {
    SignIn: modelEntry({
      text: "Si {$address} puede iniciar sesión, le llegará un código de seis dígitos.",
      sourceHash: "8853bc8aaf47e1ce1166f082a023fe56ae45bb95cc0e1705fa366a0a2cef654e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ResetPassword: modelEntry({
      text: "Si {$address} tiene una cuenta, le llegará un código de seis dígitos.",
      sourceHash: "a853f5215ca8db7baeec93e110361b542399b6df795b63ae44e9ecef72982c6d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    VerifyAddress: modelEntry({
      text: "Si {$address} puede verificarse, le llegará un código de seis dígitos.",
      sourceHash: "d4d0697fa357f3b649f80bc5c3faf44a07948f508abd0f72150c0664e3be94b0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CurrentAddress: modelEntry({
      text: "Le llegará un código de seis dígitos a {$address}. Introdúzcalo con la nueva dirección.",
      sourceHash: "dcf2600f2405589c724cae4f46c7486adce2b6078a7c9fa406a5458159a34d13",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    NewAddress: modelEntry({
      text: "Si {$address} está libre, le llegará un código de seis dígitos.",
      sourceHash: "ae0e8e5528652665cfa346bfe0f810f7cad5dd2a31f9888c1915ed6cc2fa8334",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ResendIn: modelEntry({
      text: "Envíe otro código en {$seconds :integer useGrouping=never} s",
      sourceHash: "daffccf9f2c8b85cec3e69adb13ea03ce4dede62fd8fbbd2e814ad604e54a359",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof CodeStepStatus>
