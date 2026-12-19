/**
 * A password strength hint with words and a segmented indicator.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/password-strength-meter.tsx

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"

import { readerWording } from "@inventory/client/Reader.atoms"

import { passwordStrengthBook } from "./PasswordStrength.catalog.ts"
import type { PasswordStrength as Strength } from "./PasswordStrength.rules.ts"

const segments = A.range(1, 4)
const hints = {
  1: { word: "Weak", color: "bg-danger" },
  2: { word: "Fair", color: "bg-warning" },
  3: { word: "Good", color: "bg-info" },
  4: { word: "Strong", color: "bg-success" }
} as const

interface PasswordStrengthProps {
  readonly id: string
  readonly strength: Strength
}

/** Announce changed advice from {@link passwordStrengthBook} and paint the {@link Strength} rating with theme
 * tokens.
 * @category constructors
 */
export function PasswordStrength({ id, strength }: PasswordStrengthProps) {
  const words = useAtomValue(readerWording)
  if (strength === 0) return <p id={id} role="status" className="text-sm text-muted-foreground" />
  const hint = hints[strength]
  return (
    <div className="grid gap-1">
      <div aria-hidden="true" className="grid grid-cols-4 gap-1">
        {A.map(segments, (segment) => (
          <span key={segment} className={`h-1 rounded-full ${segment <= strength ? hint.color : "bg-muted"}`} />
        ))}
      </div>

      <p id={id} role="status" className="text-sm text-muted-foreground">
        {words.say(hint.word, passwordStrengthBook)}
      </p>
    </div>
  )
}
