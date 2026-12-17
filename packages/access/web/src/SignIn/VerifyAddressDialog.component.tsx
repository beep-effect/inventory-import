/**
 * Address verification in a dialog, opened from the account menu.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"

import { readerWording } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@inventory/ui/components/dialog"

import { codeStepBook } from "./CodeStep.catalog.ts"
import { verifyAddressOpen } from "./VerifyAddress.atoms.ts"
import { VerifyAddress } from "./VerifyAddress.screen.tsx"

/**
 * Open address verification from the account menu.
 *
 * @category constructors
 */
export function VerifyAddressDialog() {
  const words = useAtomValue(readerWording)
  const [open, setOpen] = useAtom(verifyAddressOpen)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{words.say("VerifyTitle", codeStepBook)}</DialogTitle>
          <DialogDescription>{words.say("VerifyDescription", codeStepBook)}</DialogDescription>
        </DialogHeader>
        {open ? <VerifyAddress primary={false} /> : null}
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" size="touch" />}>{words.say("Close", codeStepBook)}</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
