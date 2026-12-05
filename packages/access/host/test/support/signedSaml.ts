/**
 * A signed SAML response for the SSO tests, built from the service-provider metadata the app just published.
 *
 * @packageDocumentation
 */

import { execFileSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import { mkdtempSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { Constants, IdentityProvider, SamlLib, ServiceProvider, setSchemaValidator } from "samlify"

import { rejectedAuthCall } from "./authOptions.ts"

setSchemaValidator({
  validate: (xml) =>
    xml.length > 0 ? Promise.resolve("SUCCESS_VALIDATE_XML") : Promise.reject(new Error("invalid xml"))
})

const binding = "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect"
const nameId = "urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress"

const responseTemplate = [
  '<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol"',
  ' xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion"',
  ' ID="{ID}" Version="2.0" IssueInstant="{IssueInstant}" Destination="{Destination}"',
  ' InResponseTo="{InResponseTo}">',
  "<saml:Issuer>{Issuer}</saml:Issuer>",
  '<samlp:Status><samlp:StatusCode Value="{StatusCode}"/></samlp:Status>',
  '<saml:Assertion ID="{AssertionID}" Version="2.0" IssueInstant="{IssueInstant}">',
  "<saml:Issuer>{Issuer}</saml:Issuer>",
  '<saml:Subject><saml:NameID Format="{NameIDFormat}">{NameID}</saml:NameID>',
  '<saml:SubjectConfirmation Method="urn:oasis:names:tc:SAML:2.0:cm:bearer">',
  '<saml:SubjectConfirmationData NotOnOrAfter="{SubjectConfirmationDataNotOnOrAfter}"',
  ' Recipient="{SubjectRecipient}" InResponseTo="{InResponseTo}"/>',
  "</saml:SubjectConfirmation></saml:Subject>",
  '<saml:Conditions NotBefore="{ConditionsNotBefore}" NotOnOrAfter="{ConditionsNotOnOrAfter}">',
  "<saml:AudienceRestriction><saml:Audience>{Audience}</saml:Audience></saml:AudienceRestriction>",
  "</saml:Conditions>{AttributeStatement}</saml:Assertion></samlp:Response>"
].join("")

const material = () => {
  const directory = mkdtempSync(join(tmpdir(), "sso-saml-"))
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-keyout",
      join(directory, "key.pem"),
      "-out",
      join(directory, "cert.pem"),
      "-days",
      "30",
      "-nodes",
      "-subj",
      "/CN=prairie-idp"
    ],
    { stdio: "ignore" }
  )
  const key = readFileSync(join(directory, "key.pem"), "utf8")
  const certificate = readFileSync(join(directory, "cert.pem"), "utf8")
  const body = certificate
    .replaceAll("-----BEGIN CERTIFICATE-----", "")
    .replaceAll("-----END CERTIFICATE-----", "")
    .replaceAll(/\s+/g, "")
  return { key, certificate, body }
}

const metadataFor = (issuer: string, body: string) =>
  [
    `<md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${issuer}">`,
    '<md:IDPSSODescriptor protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">',
    '<md:KeyDescriptor use="signing"><ds:KeyInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#">',
    `<ds:X509Data><ds:X509Certificate>${body}</ds:X509Certificate></ds:X509Data>`,
    "</ds:KeyInfo></md:KeyDescriptor>",
    `<md:NameIDFormat>${nameId}</md:NameIDFormat>`,
    `<md:SingleSignOnService Binding="${binding}" Location="${issuer}/sso"/>`,
    "</md:IDPSSODescriptor></md:EntityDescriptor>"
  ].join("")

/**
 * The identity-provider material an admin registers, and a function that signs a response for one redirect.
 *
 * @category constructors
 */
export const samlFixture = Effect.fnUntraced(function* (): Effect.fn.Return<{
  readonly issuer: string
  readonly certificate: string
  readonly metadata: string
  readonly sign: (input: {
    readonly serviceProvider: string
    readonly redirect: string
    readonly email: string
  }) => Promise<string>
}> {
  const issuer = "https://idp.prairie.test/saml"
  const { key, certificate, body } = yield* Effect.try({ try: material, catch: rejectedAuthCall })
  const metadata = metadataFor(issuer, body)
  const identity = IdentityProvider({
    entityID: issuer,
    privateKey: key,
    signingCert: certificate,
    isAssertionEncrypted: false,
    wantAuthnRequestsSigned: false,
    nameIDFormat: [nameId],
    singleSignOnService: [{ Binding: binding, Location: `${issuer}/sso` }],
    metadata,
    loginResponseTemplate: {
      context: responseTemplate,
      attributes: [
        {
          name: "email",
          valueTag: "attrEmail",
          nameFormat: "urn:oasis:names:tc:SAML:2.0:attrname-format:basic",
          valueXsiType: "xs:string"
        }
      ]
    }
  })
  const sign = async (input: {
    readonly serviceProvider: string
    readonly redirect: string
    readonly email: string
  }) => {
    const provider = ServiceProvider({ metadata: input.serviceProvider })
    const redirect = new URL(input.redirect)
    const query = Object.fromEntries(redirect.searchParams)
    const parsed = await identity.parseLoginRequest(provider, "redirect", { query })
    const requestId = parsed.extract.request?.id
    const now = new Date()
    const later = new Date(now.getTime() + 5 * 60 * 1000)
    const audience = provider.entityMeta.getEntityID()
    const recipient = provider.entityMeta.getAssertionConsumerService(Constants.wording.binding.post)
    const filled = identity.createLoginResponse(
      provider,
      parsed,
      Constants.wording.binding.post,
      { email: input.email },
      (template) => ({
        id: `_${randomUUID()}`,
        context: SamlLib.replaceTagsByValue(template, {
          ID: `_${randomUUID()}`,
          AssertionID: `_${randomUUID()}`,
          Destination: recipient,
          Audience: audience,
          SubjectRecipient: recipient,
          Issuer: issuer,
          IssueInstant: now.toISOString(),
          StatusCode: "urn:oasis:names:tc:SAML:2.0:status:Success",
          ConditionsNotBefore: now.toISOString(),
          ConditionsNotOnOrAfter: later.toISOString(),
          SubjectConfirmationDataNotOnOrAfter: later.toISOString(),
          NameIDFormat: nameId,
          NameID: input.email,
          InResponseTo: typeof requestId === "string" ? requestId : "",
          attrEmail: input.email
        })
      })
    )
    const context = (await filled).context
    return typeof context === "string" ? context : ""
  }
  return { issuer, certificate, metadata, sign }
})

/** The relay state on an identity-provider redirect, when it has one. */
export const relayState = (redirect: string): O.Option<string> =>
  O.fromNullishOr(new URL(redirect).searchParams.get("RelayState"))
