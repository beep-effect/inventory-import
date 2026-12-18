/**
 * Draw the TOTP code with a manual setup key beside it.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/two-factor/enable-two-factor-dialog.tsx#L293-L345

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import { readerWording } from "@inventory/client/Reader.atoms"

import { AuthenticatorCopy as Copy, authenticatorBook } from "./Authenticator.catalog.ts"
import { AuthenticatorCopy } from "./AuthenticatorCopy.component.tsx"
import { authenticatorQr, setupKey } from "./AuthenticatorQr.rules.ts"

type AuthenticatorQrProps = { readonly uri: Redacted.Redacted<string> }

const copy = Copy.cases

/**
 * Render the code locally with {@link authenticatorQr} and offer the same setup as text through {@link setupKey}
 * for manual entry.
 *
 * @category constructors
 */
export function AuthenticatorQr({ uri }: AuthenticatorQrProps) {
  const say = useAtomValue(readerWording).say(authenticatorBook)
  const key = setupKey(uri)
  const qr = authenticatorQr(uri)
  if (O.isNone(key)) return <p role="alert">{say(copy.SetupUnavailable.make({}))}</p>
  return (
    <div className="grid justify-items-start gap-2">
      {O.isSome(qr) ? (
        <>
          <p>{say(copy.Scan.make({}))}</p>
          <svg
            aria-hidden="true"
            width="192"
            height="192"
            viewBox={`0 0 ${qr.value.size} ${qr.value.size}`}
            shapeRendering="crispEdges"
          >
            <rect
              width={qr.value.size}
              height={qr.value.size}
              fill="var(--color-popover)"
              className="dark:fill-foreground"
            />
            <path d={Redacted.value(qr.value.path)} fill="var(--color-foreground)" className="dark:fill-background" />
          </svg>
        </>
      ) : null}
      <p>{say(copy.ManualKey.make({}))}</p>
      <code className="font-mono break-all select-all">{Redacted.value(key.value)}</code>
      <AuthenticatorCopy secret={key.value} label={say(copy.CopyKey.make({}))} />
    </div>
  )
}
