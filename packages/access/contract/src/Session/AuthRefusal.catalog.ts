/**
 * Better Auth's refusals in the reader's language, by code: the message a caller reads beside the code it keys on.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"

import { AuthRefusalCode } from "./values/AuthRefusalCode.value.ts"

/**
 * The message of each of Better Auth's refusals, by its code
 *
 * **Details**
 *
 * This {@link Book} indexes messages by {@link AuthRefusalCode}.
 * The English is what an English caller reads in Better Auth's `message` today: Better Auth's own words, and the
 * app's for a breached password (`pwnedPasswordMessage`). The Spanish is filled by
 * `bun run beep i18n fill`; a code it has not reached is read in English. A screen never shows these: it says a
 * refusal in the app's own sentence for its code (`AuthWords.data.ts`).
 *
 * @category constants
 */
export const authRefusalBook = {
  cases: AuthRefusalCode,
  en: {
    USER_NOT_FOUND: "User not found",
    FAILED_TO_CREATE_USER: "Failed to create user",
    FAILED_TO_CREATE_SESSION: "Failed to create session",
    FAILED_TO_UPDATE_USER: "Failed to update user",
    FAILED_TO_DELETE_USER: "Failed to delete user",
    FAILED_TO_GET_SESSION: "Failed to get session",
    INVALID_PASSWORD: "Invalid password",
    INVALID_EMAIL: "Invalid email",
    INVALID_EMAIL_OR_PASSWORD: "Invalid email or password",
    INVALID_USER: "Invalid user",
    BANNED_USER: "You have been banned from this application",
    SOCIAL_ACCOUNT_ALREADY_LINKED: "Social account already linked",
    PROVIDER_NOT_FOUND: "Provider not found",
    INVALID_TOKEN: "Invalid token",
    TOKEN_EXPIRED: "Token expired",
    ID_TOKEN_NOT_SUPPORTED: "id_token not supported",
    FAILED_TO_GET_USER_INFO: "Failed to get user info",
    USER_EMAIL_NOT_FOUND: "User email not found",
    EMAIL_NOT_VERIFIED: "Email not verified",
    PASSWORD_TOO_SHORT: "Password too short",
    PASSWORD_TOO_LONG: "Password too long",
    USER_ALREADY_EXISTS: "User already exists.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "User already exists. Use another email.",
    EMAIL_CAN_NOT_BE_UPDATED: "Email can not be updated",
    CHANGE_EMAIL_DISABLED: "Change email is disabled",
    CREDENTIAL_ACCOUNT_NOT_FOUND: "Credential account not found",
    SESSION_EXPIRED: "Session expired. Re-authenticate to perform this action.",
    FAILED_TO_UNLINK_LAST_ACCOUNT: "You can't unlink your last account",
    ACCOUNT_NOT_FOUND: "Account not found",
    USER_ALREADY_HAS_PASSWORD: "User already has a password. Provide that to delete the account.",
    CROSS_SITE_NAVIGATION_LOGIN_BLOCKED:
      "Cross-site navigation login blocked. This request appears to be a CSRF attack.",
    VERIFICATION_EMAIL_NOT_ENABLED: "Verification email isn't enabled",
    EMAIL_ALREADY_VERIFIED: "Email is already verified",
    EMAIL_MISMATCH: "Email mismatch",
    SESSION_NOT_FRESH: "Session is not fresh",
    LINKED_ACCOUNT_ALREADY_EXISTS: "Linked account already exists",
    INVALID_ORIGIN: "Invalid origin",
    INVALID_CALLBACK_URL: "Invalid callbackURL",
    INVALID_REDIRECT_URL: "Invalid redirectURL",
    INVALID_ERROR_CALLBACK_URL: "Invalid errorCallbackURL",
    INVALID_NEW_USER_CALLBACK_URL: "Invalid newUserCallbackURL",
    MISSING_OR_NULL_ORIGIN: "Missing or null Origin",
    CALLBACK_URL_REQUIRED: "callbackURL is required",
    FAILED_TO_CREATE_VERIFICATION: "Unable to create verification",
    FIELD_NOT_ALLOWED: "Field not allowed to be set",
    ASYNC_VALIDATION_NOT_SUPPORTED: "Async validation is not supported",
    VALIDATION_ERROR: "Validation Error",
    MISSING_FIELD: "Field is required",
    METHOD_NOT_ALLOWED_DEFER_SESSION_REQUIRED:
      "POST method requires deferSessionRefresh to be enabled in session config",
    BODY_MUST_BE_AN_OBJECT: "Body must be an object",
    PASSWORD_ALREADY_SET: "User already has a password set",
    YOU_ARE_NOT_ALLOWED_TO_CREATE_A_NEW_ORGANIZATION: "You are not allowed to create a new organization",
    YOU_HAVE_REACHED_THE_MAXIMUM_NUMBER_OF_ORGANIZATIONS: "You have reached the maximum number of organizations",
    ORGANIZATION_ALREADY_EXISTS: "Organization already exists",
    ORGANIZATION_SLUG_ALREADY_TAKEN: "Organization slug already taken",
    ORGANIZATION_NOT_FOUND: "Organization not found",
    USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION: "User is not a member of the organization",
    YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_ORGANIZATION: "You are not allowed to update this organization",
    YOU_ARE_NOT_ALLOWED_TO_DELETE_THIS_ORGANIZATION: "You are not allowed to delete this organization",
    NO_ACTIVE_ORGANIZATION: "No active organization",
    USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION: "User is already a member of this organization",
    MEMBER_NOT_FOUND: "Member not found",
    ROLE_NOT_FOUND: "Role not found",
    YOU_ARE_NOT_ALLOWED_TO_CREATE_A_NEW_TEAM: "You are not allowed to create a new team",
    TEAM_ALREADY_EXISTS: "Team already exists",
    TEAM_NOT_FOUND: "Team not found",
    YOU_CANNOT_LEAVE_THE_ORGANIZATION_AS_THE_ONLY_OWNER: "You cannot leave the organization as the only owner",
    YOU_CANNOT_LEAVE_THE_ORGANIZATION_WITHOUT_AN_OWNER: "You cannot leave the organization without an owner",
    YOU_ARE_NOT_ALLOWED_TO_DELETE_THIS_MEMBER: "You are not allowed to delete this member",
    YOU_ARE_NOT_ALLOWED_TO_INVITE_USERS_TO_THIS_ORGANIZATION:
      "You are not allowed to invite users to this organization",
    USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION: "User is already invited to this organization",
    INVITATION_NOT_FOUND: "Invitation not found",
    YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION: "You are not the recipient of the invitation",
    EMAIL_VERIFICATION_REQUIRED_BEFORE_ACCEPTING_OR_REJECTING_INVITATION:
      "Email verification required before accepting or rejecting invitation",
    EMAIL_VERIFICATION_REQUIRED_FOR_INVITATION:
      "Email verification required to view or list invitations for the session email",
    YOU_ARE_NOT_ALLOWED_TO_CANCEL_THIS_INVITATION: "You are not allowed to cancel this invitation",
    YOU_ARE_NOT_ALLOWED_TO_LIST_INVITATIONS: "You are not allowed to list invitations for this organization",
    INVITER_IS_NO_LONGER_A_MEMBER_OF_THE_ORGANIZATION: "Inviter is no longer a member of the organization",
    YOU_ARE_NOT_ALLOWED_TO_INVITE_USER_WITH_THIS_ROLE: "You are not allowed to invite a user with this role",
    FAILED_TO_RETRIEVE_INVITATION: "Failed to retrieve invitation",
    YOU_HAVE_REACHED_THE_MAXIMUM_NUMBER_OF_TEAMS: "You have reached the maximum number of teams",
    UNABLE_TO_REMOVE_LAST_TEAM: "Unable to remove last team",
    YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_MEMBER: "You are not allowed to update this member",
    ORGANIZATION_MEMBERSHIP_LIMIT_REACHED: "Organization membership limit reached",
    YOU_ARE_NOT_ALLOWED_TO_CREATE_TEAMS_IN_THIS_ORGANIZATION:
      "You are not allowed to create teams in this organization",
    YOU_ARE_NOT_ALLOWED_TO_DELETE_TEAMS_IN_THIS_ORGANIZATION:
      "You are not allowed to delete teams in this organization",
    YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_TEAM: "You are not allowed to update this team",
    YOU_ARE_NOT_ALLOWED_TO_DELETE_THIS_TEAM: "You are not allowed to delete this team",
    INVITATION_LIMIT_REACHED: "Invitation limit reached",
    TEAM_MEMBER_LIMIT_REACHED: "Team member limit reached",
    USER_IS_NOT_A_MEMBER_OF_THE_TEAM: "User is not a member of the team",
    YOU_CAN_NOT_ACCESS_THE_MEMBERS_OF_THIS_TEAM: "You are not allowed to list the members of this team",
    YOU_DO_NOT_HAVE_AN_ACTIVE_TEAM: "You do not have an active team",
    YOU_ARE_NOT_ALLOWED_TO_CREATE_A_NEW_TEAM_MEMBER: "You are not allowed to create a new member",
    YOU_ARE_NOT_ALLOWED_TO_REMOVE_A_TEAM_MEMBER: "You are not allowed to remove a team member",
    YOU_ARE_NOT_ALLOWED_TO_ACCESS_THIS_ORGANIZATION: "You are not allowed to access this organization as an owner",
    YOU_ARE_NOT_A_MEMBER_OF_THIS_ORGANIZATION: "You are not a member of this organization",
    MISSING_AC_INSTANCE:
      "Dynamic Access Control requires a pre-defined ac instance on the server auth plugin. Read server logs for more information",
    YOU_MUST_BE_IN_AN_ORGANIZATION_TO_CREATE_A_ROLE: "You must be in an organization to create a role",
    YOU_ARE_NOT_ALLOWED_TO_CREATE_A_ROLE: "You are not allowed to create a role",
    YOU_ARE_NOT_ALLOWED_TO_UPDATE_A_ROLE: "You are not allowed to update a role",
    YOU_ARE_NOT_ALLOWED_TO_DELETE_A_ROLE: "You are not allowed to delete a role",
    YOU_ARE_NOT_ALLOWED_TO_READ_A_ROLE: "You are not allowed to read a role",
    YOU_ARE_NOT_ALLOWED_TO_LIST_A_ROLE: "You are not allowed to list a role",
    YOU_ARE_NOT_ALLOWED_TO_GET_A_ROLE: "You are not allowed to get a role",
    TOO_MANY_ROLES: "This organization has too many roles",
    INVALID_RESOURCE: "The provided permission includes an invalid resource",
    ROLE_NAME_IS_ALREADY_TAKEN: "That role name is already taken",
    INVALID_ROLE_NAME: "Role name is invalid",
    CANNOT_DELETE_A_PRE_DEFINED_ROLE: "Cannot delete a pre-defined role",
    ROLE_IS_ASSIGNED_TO_MEMBERS:
      "Cannot delete a role that is assigned to members. Please reassign the members to a different role first",
    INVALID_TEAM_ID: "Team id contains a reserved character",
    OTP_EXPIRED: "OTP expired",
    INVALID_OTP: "Invalid OTP",
    TOO_MANY_ATTEMPTS: "Too many attempts",
    PASSWORD_COMPROMISED:
      "This password appears in known data breaches, so it is easy to guess. Choose a different one."
  },
  es: {
    USER_NOT_FOUND: modelEntry({
      text: "Usuario no encontrado",
      sourceHash: "4a1793e9900cd31287a96c8b3f308becaa20fa3e0436a33baecad2be3d0d06d6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    FAILED_TO_CREATE_USER: modelEntry({
      text: "No se pudo crear el usuario",
      sourceHash: "2426e88afc828fa8b9ab41e3508f832350a80c2310300c715fd4b70ed1576548",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    FAILED_TO_CREATE_SESSION: modelEntry({
      text: "No se pudo crear la sesión",
      sourceHash: "ed388a10e96d621fd5c50aa158341f3e4125d1bb22a5fb981398ee02e949fe7d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    FAILED_TO_UPDATE_USER: modelEntry({
      text: "No se pudo actualizar el usuario",
      sourceHash: "237db3c5311568410f954ce755c04cf9d37821dde63a2fc215bae70647e38057",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    FAILED_TO_DELETE_USER: modelEntry({
      text: "No se pudo eliminar el usuario",
      sourceHash: "f157441549fd71b22b551ed35cef884193d8059154a53dd38f3bf305a66e8b1d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    FAILED_TO_GET_SESSION: modelEntry({
      text: "No se pudo obtener la sesión",
      sourceHash: "52ea785d5759e8f4888dde2a68242817ee07534d26c8d16a8ffda27137a31c19",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    INVALID_PASSWORD: modelEntry({
      text: "Contraseña no válida",
      sourceHash: "ee62cca1f63f552b33a0f6b1a8c0569a004bd2a01c6593bb452c11bcc80e2877",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    INVALID_EMAIL: modelEntry({
      text: "Correo electrónico no válido",
      sourceHash: "8864165e8b42303e0dec7d6835dccc1fcc3c2553d0a19f932d2dbfb42fb06f9f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    INVALID_EMAIL_OR_PASSWORD: modelEntry({
      text: "Correo electrónico o contraseña no válidos",
      sourceHash: "4d4ff2e3b9f6bae8f58c4c6d82b4e65260d546ec280ea4ea7475f81c3ca39783",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    INVALID_USER: modelEntry({
      text: "Usuario no válido",
      sourceHash: "bc78d29c95639ebac475197665e9be2f809a78532bb86946bc8172ea0c68e5b2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    SOCIAL_ACCOUNT_ALREADY_LINKED: modelEntry({
      text: "La cuenta social ya está vinculada",
      sourceHash: "13685b8ca66e555351b322cbf6ee08c61f2da73b51a8fcdc77631277f2ebee06",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    PROVIDER_NOT_FOUND: modelEntry({
      text: "Proveedor no encontrado",
      sourceHash: "90c36c40598aa6a6e8dac44bde4143e93aa92512e46be653ac4ea373e976c473",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    INVALID_TOKEN: modelEntry({
      text: "Token no válido",
      sourceHash: "086efea7640e6806644960fcbf8c47eacfcc088aded900d68e6f38fcd40f16fa",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    TOKEN_EXPIRED: modelEntry({
      text: "Token expirado",
      sourceHash: "605a25cfb239ed2d122f59841aa4eea2f43449a1739ba767fd03c035f507fcca",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    ID_TOKEN_NOT_SUPPORTED: modelEntry({
      text: "id_token no compatible",
      sourceHash: "b27a8c000f2e34040a153516cc6c70036232df5376bdb76e5eecd5e064729172",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    FAILED_TO_GET_USER_INFO: modelEntry({
      text: "No se pudo obtener la información del usuario",
      sourceHash: "4ac109708e2821766892c02c9303fbbbc1240933a5708343458b19f389fd9bb0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    USER_EMAIL_NOT_FOUND: modelEntry({
      text: "No se encontró el correo electrónico del usuario",
      sourceHash: "dc850f5f65db811ac469cc07069cf82f2f3bdf02c10dbf95c28f9e9da5010ae6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    EMAIL_NOT_VERIFIED: modelEntry({
      text: "El correo electrónico no está verificado",
      sourceHash: "cadc8ba2da417366cad9e1c4b1298c3df69eced4d60afea02c2623d54a4e2d27",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    PASSWORD_TOO_SHORT: modelEntry({
      text: "La contraseña es demasiado corta",
      sourceHash: "77426899a1d4d0401c7660b577427d97ff977d9e70b0d7a03087fc4f63dd7eaa",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    PASSWORD_TOO_LONG: modelEntry({
      text: "La contraseña es demasiado larga",
      sourceHash: "7273f30a4dfd290c58f6e92419674e6ef721abf918feb34b97d647674891ef8b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    USER_ALREADY_EXISTS: modelEntry({
      text: "El usuario ya existe.",
      sourceHash: "c54409c546e935154bc1cc1ab733e12cb9479916e5c3881a10dec591dd037027",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: modelEntry({
      text: "El usuario ya existe. Utilice otro correo electrónico.",
      sourceHash: "52945019d226226ea63af4526e327908d1f283df479408ed83ed8441719f104c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    EMAIL_CAN_NOT_BE_UPDATED: modelEntry({
      text: "El correo electrónico no se puede actualizar",
      sourceHash: "193ca128d77800fd6a35e48de04fe0e7a8b5b3d0588699d3a5d3e65d13c8c36c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    CHANGE_EMAIL_DISABLED: modelEntry({
      text: "El cambio de correo electrónico está deshabilitado",
      sourceHash: "e086ad7876813945ae7d1db4f8309808be68a697818dae11e7c55b942df4ffe9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    CREDENTIAL_ACCOUNT_NOT_FOUND: modelEntry({
      text: "Cuenta de credenciales no encontrada",
      sourceHash: "dd6653da0d1f5006686b343a9619478c03e4686fcf9334cdfe7d9200a2d12eb0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    SESSION_EXPIRED: modelEntry({
      text: "La sesión ha caducado. Vuelva a autenticarse para realizar esta acción.",
      sourceHash: "098f88824d1cffc12154d34e0685140ba1773ac8218164aac48a5ed4aec7bd99",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    FAILED_TO_UNLINK_LAST_ACCOUNT: modelEntry({
      text: "No puede desvincular su última cuenta",
      sourceHash: "83a5657dcc715eb584991c50e6d044877c49f9492c851fa5028978ba4e4262a8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    ACCOUNT_NOT_FOUND: modelEntry({
      text: "Cuenta no encontrada",
      sourceHash: "08a2ef94ef94039eed728a4a3ab703508a7bfe442d702183ecbd763d5852a232",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    USER_ALREADY_HAS_PASSWORD: modelEntry({
      text: "El usuario ya tiene una contraseña. Proporciónela para eliminar la cuenta.",
      sourceHash: "a16b3b70bc638f648a76ca75c298211e1b2cd1c3424f848851f94bb4b006bcc1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    CROSS_SITE_NAVIGATION_LOGIN_BLOCKED: modelEntry({
      text: "Inicio de sesión por navegación entre sitios bloqueado. Esta solicitud parece ser un ataque CSRF.",
      sourceHash: "db28b5b1fd9442b1e9f988f6716f2bf6d7067fad1d2ec76ead78b430f61190fb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    VERIFICATION_EMAIL_NOT_ENABLED: modelEntry({
      text: "El correo de verificación no está habilitado",
      sourceHash: "fe12fc6a15c01f1f7989343d1ddb62b940117224c027b9a4a16e4cc214b4ff3a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    EMAIL_ALREADY_VERIFIED: modelEntry({
      text: "El correo electrónico ya está verificado",
      sourceHash: "e4d6ba065b318c3cf7442a1f6cbd600b30a5aa95dacc0228d1c0f46f69bbc52f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    EMAIL_MISMATCH: modelEntry({
      text: "El correo electrónico no coincide",
      sourceHash: "6aea0a08efc74eae60f2941a21f6052762972a08ea4f52244533774509f0f829",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    SESSION_NOT_FRESH: modelEntry({
      text: "La sesión no es reciente",
      sourceHash: "4c695d0969f69b4ce6c7e47489d5f17aea667620596848c29db2973ada32ebf7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    LINKED_ACCOUNT_ALREADY_EXISTS: modelEntry({
      text: "La cuenta vinculada ya existe",
      sourceHash: "68ba815074d74560f24a5299b162e990e6d4a807ea4202d3d4f5e4a358a9ed33",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    INVALID_ORIGIN: modelEntry({
      text: "Origen no válido",
      sourceHash: "724804a1286d8c4f9fb6251e5b7071273a26a8b902252c046c6078320de5b95a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    INVALID_CALLBACK_URL: modelEntry({
      text: "callbackURL no válido",
      sourceHash: "9955ec7e494da87df7a271f57d5fca6bf3e3a153948286a295f3050e74b2f02a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    INVALID_REDIRECT_URL: modelEntry({
      text: "redirectURL no válido",
      sourceHash: "c608753204209da0b30c8c1e1128733b0c68dc60a8a6ea926a46da5afe54e450",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    INVALID_ERROR_CALLBACK_URL: modelEntry({
      text: "errorCallbackURL no válido",
      sourceHash: "d5aa66f800056876cb8d7d62e821573cbc5e2b812d662a3952f1e6d95ad5a8e2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    INVALID_NEW_USER_CALLBACK_URL: modelEntry({
      text: "newUserCallbackURL no válido",
      sourceHash: "fe9e648b24e286ffce264e876847ac96be43be25d71fdd9a57a497619bd055af",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    MISSING_OR_NULL_ORIGIN: modelEntry({
      text: "Origin ausente o nulo",
      sourceHash: "8c3c5b55e717d7b652cc311ab538aaf9752a995bec96aac7659180c59f8b8e3f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    CALLBACK_URL_REQUIRED: modelEntry({
      text: "callbackURL es obligatorio",
      sourceHash: "aa2b64cd833c83e681e42a71f609ae4150c30614181eb8ef761d59c7e95f077b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    FAILED_TO_CREATE_VERIFICATION: modelEntry({
      text: "No se pudo crear la verificación",
      sourceHash: "77295e431add008b3e8d8f2660abe3780e373093a9c19808d26be1fad2fe12de",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    FIELD_NOT_ALLOWED: modelEntry({
      text: "No se permite establecer este campo",
      sourceHash: "ebbfa20078c5f79f6f548c9c87a56099dc1ccae2c42d2a09a4393c71b19e2ed9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    ASYNC_VALIDATION_NOT_SUPPORTED: modelEntry({
      text: "La validación asíncrona no es compatible",
      sourceHash: "004091aeaa79e2e2b61fa82c340a5fe7d84b9d48554445de997b16cbeb0314d5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    VALIDATION_ERROR: modelEntry({
      text: "Error de validación",
      sourceHash: "142762b3bdf82534ea418867b86c3a05de23b31901b27711b47893d7d44b547f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    MISSING_FIELD: modelEntry({
      text: "El campo es obligatorio",
      sourceHash: "2c8afacdd93a8ec09757e58ec49cdbaac4f7fb0cd4dfff440b6f5bf5f5fedcee",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    METHOD_NOT_ALLOWED_DEFER_SESSION_REQUIRED: modelEntry({
      text: "El método POST requiere que deferSessionRefresh esté habilitado en la configuración de sesión",
      sourceHash: "a6691e2e25dd931481ee9725cc100693431aef98b3dc480f6ed5733b724b718c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    BODY_MUST_BE_AN_OBJECT: modelEntry({
      text: "El cuerpo de la solicitud debe ser un objeto",
      sourceHash: "969257070e2c80b4f950b6cafd8dd9b1d666bb42aa3f0c99c51ec389bc695f4b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    PASSWORD_ALREADY_SET: modelEntry({
      text: "El usuario ya tiene una contraseña establecida",
      sourceHash: "d2659387eb321235032204d47d5d1b7b44f11c1def5ff400f5b57eb9fc620048",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_CREATE_A_NEW_ORGANIZATION: modelEntry({
      text: "No tiene permiso para crear una nueva organización",
      sourceHash: "8ab114559aed3b402d99e55496914e226c9cd600ad756945c83f5bdecea2567c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_HAVE_REACHED_THE_MAXIMUM_NUMBER_OF_ORGANIZATIONS: modelEntry({
      text: "Ha alcanzado el número máximo de organizaciones",
      sourceHash: "78a94fdbd3b4817c41d6cefc95a3676d41155478531345554a13847ede0db427",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    ORGANIZATION_ALREADY_EXISTS: modelEntry({
      text: "La organización ya existe",
      sourceHash: "28e2d164f5461ab8d2241e54cae474f1a1439d6854d11679a73429ba118fb735",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    ORGANIZATION_SLUG_ALREADY_TAKEN: modelEntry({
      text: "El slug de la organización ya está en uso",
      sourceHash: "4f64daa70a6f5f0864f1cb2e5fec0395247efc5efafc1a05ed8609031bbffdcb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    ORGANIZATION_NOT_FOUND: modelEntry({
      text: "No se encontró la organización",
      sourceHash: "00c50f7a040462676cdc796e282daa8d1048390078c516e53e7b9737cfa042e2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION: modelEntry({
      text: "El usuario no es miembro de la organización",
      sourceHash: "2f1501adba08eba4febec49613cf0397304556c4075688d90b9bb99736a214a5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_ORGANIZATION: modelEntry({
      text: "No tiene permiso para actualizar esta organización",
      sourceHash: "e06250888a1316a9c1a1efb4252cc001ef6c145aefb18622d556c7ca60cf66a2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_DELETE_THIS_ORGANIZATION: modelEntry({
      text: "No tiene permiso para eliminar esta organización",
      sourceHash: "435a3dc70147654428d2a12da18873ea1d9c057fd031ffe9c3d216620c2000b5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    NO_ACTIVE_ORGANIZATION: modelEntry({
      text: "No hay ninguna organización activa",
      sourceHash: "1ed326c93dd4cf43cfb5391cce0f904efd755e0cd69e4f7cffcfed3e127f03b2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION: modelEntry({
      text: "El usuario ya es miembro de esta organización",
      sourceHash: "8eb45780791d21d1a7825c9a871d74518ade642bae970035c231f17fbf40304f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    MEMBER_NOT_FOUND: modelEntry({
      text: "No se encontró el miembro.",
      sourceHash: "4902d47f7de03e039d339d419d85f58e7726eafc576b68874b2017212ebc65a0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    ROLE_NOT_FOUND: modelEntry({
      text: "No se encontró el rol.",
      sourceHash: "8ea4417f4880c7a18e19ac3c5f8d3d6aef072099c8df75f5fef1913bcd88429c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_CREATE_A_NEW_TEAM: modelEntry({
      text: "No tiene permiso para crear un nuevo equipo.",
      sourceHash: "1f44f456377bd684c3121ad868b67a7e8d48c945f91a8e11ca43bc492db6362a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    TEAM_ALREADY_EXISTS: modelEntry({
      text: "El equipo ya existe.",
      sourceHash: "fe451679b05ae2916171ffcae6bfe723c813e846f4e4c3f1a40d5231c17e4e00",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    TEAM_NOT_FOUND: modelEntry({
      text: "No se encontró el equipo.",
      sourceHash: "34d918824a12ef77083cc6c78f0eba4971725d34f5e2b0d3e99f7105db142a50",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_CANNOT_LEAVE_THE_ORGANIZATION_AS_THE_ONLY_OWNER: modelEntry({
      text: "No puede abandonar la organización como único propietario.",
      sourceHash: "6537d3e87972e9211ff70776e9149d9cb8e008edfddc8af2ffb975e2089d9347",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_CANNOT_LEAVE_THE_ORGANIZATION_WITHOUT_AN_OWNER: modelEntry({
      text: "No puede abandonar la organización sin un propietario.",
      sourceHash: "5d1e4bcc61605317b6ec1cc05a8870c4c885359107095cce825e61b11c443594",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_DELETE_THIS_MEMBER: modelEntry({
      text: "No tiene permiso para eliminar este miembro.",
      sourceHash: "0cd35cc66bdc5236ac8ab58a700f3df57197f4aece07017de0f99d3612043de8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_INVITE_USERS_TO_THIS_ORGANIZATION: modelEntry({
      text: "No tiene permiso para invitar usuarios a esta organización.",
      sourceHash: "ed24d563c136842e1e333068730f45550e3d6c3d92f4d9ef4cec0b836586fb21",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION: modelEntry({
      text: "El usuario ya está invitado a esta organización.",
      sourceHash: "75612d4564a40cf93893a1300b177f2d2dc1f03d8c5d9da58e406873b2909946",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    INVITATION_NOT_FOUND: modelEntry({
      text: "No se encontró la invitación.",
      sourceHash: "775ba9ebc4ae1b22f5a4b4f8a5fe797f775328c8a79f8751df6acc06ee3b9fbf",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION: modelEntry({
      text: "Usted no es el destinatario de la invitación.",
      sourceHash: "3443b2dd73f71a6ae3c8b675f20880baca95c28dfa59371eeaabfca2da1cbf7b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    EMAIL_VERIFICATION_REQUIRED_BEFORE_ACCEPTING_OR_REJECTING_INVITATION: modelEntry({
      text: "Se requiere verificación de correo electrónico antes de aceptar o rechazar la invitación",
      sourceHash: "745933e47abc441daecec6807c4da1346e3223ff1f9565d60df2c11f3a3fe3d8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    EMAIL_VERIFICATION_REQUIRED_FOR_INVITATION: modelEntry({
      text: "Se requiere verificación de correo electrónico para ver o listar las invitaciones del correo de la sesión",
      sourceHash: "e7e7b1ea01c68db1b830b4613265aa7dba04c6b46c44c4c01fb6e200be288692",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_CANCEL_THIS_INVITATION: modelEntry({
      text: "No tiene permiso para cancelar esta invitación",
      sourceHash: "d2e7540e013e88f530f70b864c100ee4dd6f3292cdd630bf3d02c42225e47e73",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_LIST_INVITATIONS: modelEntry({
      text: "No tiene permiso para listar las invitaciones de esta organización",
      sourceHash: "ebda1e005196c7aa455439f73dc4e275deb952b99390cb5d9741456eb7266e0e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    INVITER_IS_NO_LONGER_A_MEMBER_OF_THE_ORGANIZATION: modelEntry({
      text: "La persona que envió la invitación ya no es miembro de la organización",
      sourceHash: "b2ff9ac194fd2e7c1f62f96632246f88e050a57591ce37bfccf12d373e4b837a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_INVITE_USER_WITH_THIS_ROLE: modelEntry({
      text: "No tiene permiso para invitar a un usuario con este rol",
      sourceHash: "2d389131ee1de17afad8aa4cb7737e1ab28ec00032f1e32d497bdbe887b60ff7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    FAILED_TO_RETRIEVE_INVITATION: modelEntry({
      text: "No se pudo recuperar la invitación",
      sourceHash: "320de06e1303b29ca63d145f0e316b7863a6a0918c5a67a6c551eb05e702f8c6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_HAVE_REACHED_THE_MAXIMUM_NUMBER_OF_TEAMS: modelEntry({
      text: "Ha alcanzado el número máximo de equipos",
      sourceHash: "c67a31100ef434f9e599f0f3619a754631a999c1724580bfc2c68bc170d01a25",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    UNABLE_TO_REMOVE_LAST_TEAM: modelEntry({
      text: "No se puede eliminar el último equipo",
      sourceHash: "7be77b808a252c354ce7bbb33500885254226356854d2a3d2a506d02425dabc5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_MEMBER: modelEntry({
      text: "No tiene permiso para actualizar este miembro",
      sourceHash: "4774cfec44ceba6417c37b3d5eb9fab643ae5fac40453f677577f3b520784120",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    ORGANIZATION_MEMBERSHIP_LIMIT_REACHED: modelEntry({
      text: "Se ha alcanzado el límite de membresías de la organización",
      sourceHash: "93afc840210874525405399e21b485f22e6d47dbce7584dfa598180e256594a3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_CREATE_TEAMS_IN_THIS_ORGANIZATION: modelEntry({
      text: "No tiene permiso para crear equipos en esta organización",
      sourceHash: "0961c71741b3a81122d5c92a7c62f42980b309afef1cdad22c1ffcde24fd2282",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_DELETE_TEAMS_IN_THIS_ORGANIZATION: modelEntry({
      text: "No tiene permiso para eliminar equipos en esta organización.",
      sourceHash: "f6e1fd142a8ad02f8d1a687c0a047144a132a70fdf199ee37fac5092d6e8739f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_TEAM: modelEntry({
      text: "No tiene permiso para actualizar este equipo.",
      sourceHash: "83e6a4453a79dde7000aecc6c2415842d09a05f9cc71e35d4a3e3a24a1b23701",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_DELETE_THIS_TEAM: modelEntry({
      text: "No tiene permiso para eliminar este equipo.",
      sourceHash: "205edac4cbaa0cb66501acc294abe9ea5379c724976e128c65455a64ff52ec22",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    INVITATION_LIMIT_REACHED: modelEntry({
      text: "Se ha alcanzado el límite de invitaciones.",
      sourceHash: "f11ea108db7afcd986a006044d42018b51552a97e361033349e97fdb2d477b75",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    TEAM_MEMBER_LIMIT_REACHED: modelEntry({
      text: "Se ha alcanzado el límite de miembros del equipo.",
      sourceHash: "9c74a5d615c43cb4d2aebbc79dfdc56b50f6b6531001f0a7c828072c55d269ec",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    USER_IS_NOT_A_MEMBER_OF_THE_TEAM: modelEntry({
      text: "El usuario no es miembro del equipo.",
      sourceHash: "658f0c3607f3d230d068abdcb8da6b239d720d485921c0c12c7df138933e0366",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_CAN_NOT_ACCESS_THE_MEMBERS_OF_THIS_TEAM: modelEntry({
      text: "No tiene permiso para ver los miembros de este equipo.",
      sourceHash: "8697f4198d796479d7bc29999c151956e0c167164b8f5f61598a887b10b07935",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_DO_NOT_HAVE_AN_ACTIVE_TEAM: modelEntry({
      text: "No tiene un equipo activo.",
      sourceHash: "e35a5bb71c51d21380d221ae17baa6a7bd6348dcea4650babf630ae7836a7ae1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_CREATE_A_NEW_TEAM_MEMBER: modelEntry({
      text: "No tiene permiso para crear un nuevo miembro del equipo.",
      sourceHash: "c21ea3e0ed93e1a25868dd75df002c14f6bfdb21971f30765627bfbcd800c3c5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_REMOVE_A_TEAM_MEMBER: modelEntry({
      text: "No tiene permiso para eliminar a un miembro del equipo.",
      sourceHash: "3efcd812400e1bb2f59da38250b7c5837615b99c1b706e2d9736f738387d71e9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_ACCESS_THIS_ORGANIZATION: modelEntry({
      text: "No tiene permiso para acceder a esta organización como propietario.",
      sourceHash: "bf2c39785e67582675d8d041d9fbe22a687c0989af4cfb0c744d421ed9d2acc7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_A_MEMBER_OF_THIS_ORGANIZATION: modelEntry({
      text: "No es miembro de esta organización.",
      sourceHash: "645ae26e8c2e725fa5ae395de4f46cd42c1df5eede5955ad46d220f86af0c2b2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    MISSING_AC_INSTANCE: modelEntry({
      text: "El Control de acceso dinámico requiere una instancia ac predefinida en el plugin de autenticación del servidor. Consulte los registros del servidor para obtener más información",
      sourceHash: "2621199b495baa173bb8a03465fdb4dca8655d03413baa2c8a2398d173ed61f2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_MUST_BE_IN_AN_ORGANIZATION_TO_CREATE_A_ROLE: modelEntry({
      text: "Debe pertenecer a una organización para crear un rol",
      sourceHash: "a868cbfea6292d4857126813e40eba2df9a30ef0919623a4f768a325c6bb0936",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_CREATE_A_ROLE: modelEntry({
      text: "No tiene permiso para crear un rol",
      sourceHash: "447b89964b1862f21098d41db19c48f8f5670c4c5c215a0372f8d63228e38cd7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_UPDATE_A_ROLE: modelEntry({
      text: "No tiene permiso para actualizar un rol",
      sourceHash: "c9ebafdf65dfa96f3e9d29ab9aeaba9f76633c46888b11ed56c7704e2e6b647b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_DELETE_A_ROLE: modelEntry({
      text: "No tiene permiso para eliminar un rol",
      sourceHash: "ac687f84c0e22dd7e92188c7d7ab030389596697ed407bcab220745a0fb4cda9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_READ_A_ROLE: modelEntry({
      text: "No tiene permiso para leer un rol",
      sourceHash: "c23e01087d768c5d81be9639b632f7b405337d33c7d7332774f9b0e10ee59e30",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_LIST_A_ROLE: modelEntry({
      text: "No tiene permiso para listar un rol",
      sourceHash: "b6099a1189536655c5cffb4adb329d2fadb99c0b93fab07a14b3a2d09892549a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    YOU_ARE_NOT_ALLOWED_TO_GET_A_ROLE: modelEntry({
      text: "No tiene permiso para obtener un rol",
      sourceHash: "1547c54d641ab4441c1b87bdda28bf51f392c7a988bd999c800243d70f031249",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    TOO_MANY_ROLES: modelEntry({
      text: "Esta organización tiene demasiados roles",
      sourceHash: "169a3721af26075d33aa1278833ef6be31ffd47b8d54ac4329a2000159e80190",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    INVALID_RESOURCE: modelEntry({
      text: "El permiso proporcionado incluye un recurso no válido",
      sourceHash: "456ad6d5c7a37f4274dc3418d09b8b991f50f9f2f046e5d25758a6b1541382f1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    ROLE_NAME_IS_ALREADY_TAKEN: modelEntry({
      text: "Ese nombre de rol ya está en uso",
      sourceHash: "f6dfdfb6925530b271a4873fb71457ac4f7d94fd3c919d7a9fa50771d13d3455",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    INVALID_ROLE_NAME: modelEntry({
      text: "El nombre del rol no es válido",
      sourceHash: "f9a183b7ab775f3a381ee58ddcdb22eb21dafa72b1a1bfc7293acb610d4c6ce4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    CANNOT_DELETE_A_PRE_DEFINED_ROLE: modelEntry({
      text: "No se puede eliminar un rol predefinido.",
      sourceHash: "03217506a76a2cfe045431c34d4f266f31c35573c15a60b2d424f3d9d3199685",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    ROLE_IS_ASSIGNED_TO_MEMBERS: modelEntry({
      text: "No se puede eliminar un rol que esté asignado a miembros. Reasigne primero los miembros a otro rol.",
      sourceHash: "68d6f6d50d0607433941a4eff7e6682d20839abbd0c0914ac2cd43a93b5f4057",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    INVALID_TEAM_ID: modelEntry({
      text: "El ID del equipo contiene un carácter reservado.",
      sourceHash: "762a8ede352cba4a8b784e86dc5a92043f3e0a306e5deb2573280b4ad9cef9ba",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    OTP_EXPIRED: modelEntry({
      text: "El código OTP ha caducado.",
      sourceHash: "2ac93a4302188a153d0f9bf5dd59bd6d03c1f7dafd80e4c22c259abdaf77e1ad",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    INVALID_OTP: modelEntry({
      text: "El código OTP no es válido.",
      sourceHash: "8d72ddf10ef7bf8d377003074a7eb0fd8350365eb335a4acd6193fdac2f7228c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    TOO_MANY_ATTEMPTS: modelEntry({
      text: "Demasiados intentos.",
      sourceHash: "91434030e947046006a49f7c74d381a502aeb76b46f40c8d306394a76be9a76a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    PASSWORD_COMPROMISED: modelEntry({
      text: "Esta contraseña aparece en filtraciones de datos conocidas, por lo que es fácil de adivinar. Elija una diferente.",
      sourceHash: "dea95a2a9ca102ad40722f6ba20b59847cf6a9f572b5b90218e6324865c0ed58",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-05",
      reviewed: false
    }),
    BANNED_USER: modelEntry({
      text: "Se le ha prohibido el acceso a esta aplicación.",
      sourceHash: "620bd50e8be4cc181fe35a72db450bde68e1fb806e4818463763dcdf3f8868ea",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof AuthRefusalCode>
