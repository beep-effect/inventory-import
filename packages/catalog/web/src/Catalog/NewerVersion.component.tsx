/**
 * What the person reads where code of the page did not load because a newer version is out: the words and the Reload
 * button `sayError` gives `ChunkNotLoaded`. The one thing a reader must not break: the page never reloads by itself;
 * the person presses Reload when they are ready.
 *
 * @packageDocumentation
 */

import { newerVersion } from "@inventory/client/SayError.rules"
import { reloadAction } from "@inventory/client/Toast.browser"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"

/**
 * "A newer version is out. Reload to carry on.", with its Reload button, in the place of what did not load.
 *
 * @category constructors
 */
export function NewerVersion() {
  return (
    <Alert aria-live="polite">
      <AlertTitle>{newerVersion.title}</AlertTitle>
      <AlertDescription>
        <p>{newerVersion.sentence}</p>
        <Button variant="outline" size="sm" onClick={reloadAction.onAction}>
          {reloadAction.label}
        </Button>
      </AlertDescription>
    </Alert>
  )
}
