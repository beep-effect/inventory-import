/**
 * The credential form's submit action, replaced by Reload ({@link reloadAction}) when the required client chunk
 * is unavailable.
 *
 * @packageDocumentation
 */

import type * as React from "react"

import { reloadAction } from "@inventory/client/Toast.browser"
import { Button } from "@inventory/ui/components/button"

type SignInSubmitProps = { readonly reload: boolean; readonly children: React.ReactNode }

/**
 * Offer {@link reloadAction} for a stale application build.
 *
 * @category constructors
 */
export function SignInSubmit({ reload, children }: SignInSubmitProps) {
  return reload ? (
    <Button type="button" size="touch" onClick={reloadAction.onAction}>
      {reloadAction.label}
    </Button>
  ) : (
    children
  )
}
