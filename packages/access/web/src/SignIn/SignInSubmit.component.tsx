/**
 * The credential form's submit action, replaced by Reload when the required client chunk is unavailable.
 *
 * @packageDocumentation
 */

import type { ReactNode } from "react"

import { reloadAction } from "@inventory/client/Toast.browser"
import { Button } from "@inventory/ui/components/button"

type SignInSubmitProps = { readonly reload: boolean; readonly children: ReactNode }

/**
 * Offer the recovery action for a stale application build.
 *
 * @category constructors
 */
export function SignInSubmit({ reload, children }: SignInSubmitProps) {
  return reload ? (
    <Button type="button" onClick={reloadAction.onClick}>
      {reloadAction.label}
    </Button>
  ) : (
    children
  )
}
