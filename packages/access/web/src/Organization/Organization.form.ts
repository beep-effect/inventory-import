/**
 * Before a request can leave the page, {@link readName} decodes the new organization name and
 * {@link readProvider} decodes an OIDC connection.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { readScalarForm } from "@inventory/form/ScalarForm.browser"

import { OrganizationNameField } from "../SignIn/SignIn.form.ts"

/** Read a nonblank, trimmed name from the submitted form with {@link readScalarForm}.
 * {@link OrganizationNameField} applies the same rule as sign-up.
 * @category constructors
 */
export const readName = readScalarForm(
  S.Struct({ name: OrganizationNameField.annotateKey({ description: "The new organization name" }) })
)

/** The DNS label includes a 19-character prefix and can hold at most 63 characters.
 * {@link readProvider} checks the provider ID against this pattern.
 * @category constants
 */
export const connectionPattern = "[a-z0-9][a-z0-9\\-]{0,43}"

/** A single email domain, with no scheme or mailbox.
 * {@link readProvider} checks the work email domain against this pattern.
 * @category constants
 */
export const domainPattern = "(?:[a-zA-Z0-9](?:[a-zA-Z0-9\\-]{0,61}[a-zA-Z0-9])?\\.)+[a-zA-Z]{2,63}"

const endpoint = S.String.check(S.isPattern(/^https:\/\/\S+$/))

/**
 * Read one OIDC connection from the submitted form with {@link readScalarForm}
 * and redact its secret before handing it to the driver.
 * {@link connectionPattern} checks the provider ID and {@link domainPattern} checks the work email domain.
 *
 * @category constructors
 */
export const readProvider = readScalarForm(
  S.Struct({
    providerId: S.String.check(S.isPattern(new RegExp(`^${connectionPattern}$`))).annotateKey({
      description: "The unique provider ID"
    }),
    domain: S.String.check(S.isPattern(new RegExp(`^${domainPattern}$`))).annotateKey({
      description: "The work email domain"
    }),
    issuer: endpoint.annotateKey({ description: "The issuer URL" }),
    authorizationEndpoint: endpoint.annotateKey({ description: "The authorization endpoint" }),
    tokenEndpoint: endpoint.annotateKey({ description: "The token endpoint" }),
    jwksEndpoint: endpoint.annotateKey({ description: "The issuer's public signing keys" }),
    userInfoEndpoint: endpoint.annotateKey({ description: "The account information endpoint" }),
    clientId: S.NonEmptyString.annotateKey({ description: "The registered client ID" }),
    clientSecret: S.RedactedFromValue(S.NonEmptyString).annotateKey({ description: "The provider's client secret" })
  })
)
