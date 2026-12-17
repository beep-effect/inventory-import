/**
 * Address verification in a dialog, opened from the account menu.
 *
 * @packageDocumentation
 */

import { useAtom } from "@effect/atom-react"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@inventory/ui/components/dialog"

import { verifyAddressOpen } from "./VerifyAddress.atoms.ts"
import { VerifyAddress } from "./VerifyAddress.screen.tsx"

/**
 * Open address verification from the account menu.
 *
 * @category constructors
 */
export function VerifyAddressDialog() {
  const [open, setOpen] = useAtom(verifyAddressOpen)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Verify email</DialogTitle>
          <DialogDescription>A code goes to the address. It is verified when that code matches.</DialogDescription>
        </DialogHeader>
        {open ? <VerifyAddress primary={false} /> : null}
      </DialogContent>
    </Dialog>
  )
}
