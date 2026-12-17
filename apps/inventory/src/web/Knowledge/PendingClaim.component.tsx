/**
 * The claim a ruling signs, with its sources and its recorded checks. The one thing a reader must not break: the
 * digests shown are the ones the passkey signs, so the person sees what they sign.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import { readerFormatters, readerWording } from "@inventory/client/Reader.atoms"
import { authorshipBook } from "@inventory/knowledge-contract/Authorship.catalog"
import { probeAnswerBook } from "@inventory/knowledge-contract/ProbeAnswer.catalog"
import { reasonBook } from "@inventory/knowledge-contract/Reason.catalog"
import type { PendingProposalAnswer } from "@inventory/knowledge-contract/values/PendingProposalAnswer.value"
import { Code } from "@inventory/ui/Code.component"
import { StatusPill } from "@inventory/ui/StatusPill.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@inventory/ui/components/table"

import { signingWords } from "./Signing.data.ts"
import { authorshipTone, claimSentence, pointerText, probeText, probeTone, shortened } from "./Signing.rules.ts"

/**
 * What `PendingClaim` takes: the proposal waiting for a ruling.
 *
 * @category models
 */
type PendingClaimProps = { readonly pending: PendingProposalAnswer.Pending }

/**
 * Lets the person read the claim as the ruling signs it, its sources and its recorded checks.
 *
 * @category constructors
 */
export function PendingClaim(props: PendingClaimProps) {
  const { pending } = props
  const words = useAtomValue(readerWording)
  const { moment } = useAtomValue(readerFormatters)
  const sentence = claimSentence({
    pending,
    reason: words.say(reasonBook)(pending.reason),
    from: moment(pending.validFrom)
  })
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="text-base">{sentence}</p>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span>
            {signingWords.accept}: <Code>{shortened(pending.accept.digest)}</Code>
          </span>
          <span>
            {signingWords.rejectConfirm}: <Code>{shortened(pending.reject.digest)}</Code>
          </span>
        </p>
      </div>
      {pending.independent ? null : (
        <Alert>
          <AlertTitle>{signingWords.noIndependent.title}</AlertTitle>
          <AlertDescription>{signingWords.noIndependent.sentence}</AlertDescription>
        </Alert>
      )}
      <section className="flex flex-col gap-2" aria-label={signingWords.sources}>
        <h2 className="text-sm font-medium">{signingWords.sources}</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{signingWords.sources}</TableHead>
              <TableHead>{signingWords.digest}</TableHead>
              <TableHead>{signingWords.writtenBy}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {A.map(pending.support, (source, at) => (
              <TableRow key={at}>
                <TableCell className="whitespace-normal">{pointerText(source.pointer)}</TableCell>
                <TableCell>
                  {O.match(source.digest, {
                    onNone: () => <span className="text-muted-foreground">{signingWords.noDigest}</span>,
                    onSome: (digest) => <Code>{shortened(digest)}</Code>
                  })}
                </TableCell>
                <TableCell>
                  <StatusPill tone={authorshipTone(source.authorship)}>
                    {words.say(authorshipBook)(source.authorship)}
                  </StatusPill>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
      <section className="flex flex-col gap-2" aria-label={signingWords.checks}>
        <h2 className="text-sm font-medium">{signingWords.checks}</h2>
        {A.isReadonlyArrayEmpty(pending.probes) ? (
          <p className="text-sm text-muted-foreground">{signingWords.noChecks}</p>
        ) : (
          <Table>
            <TableBody>
              {A.map(pending.probes, (result, at) => (
                <TableRow key={at}>
                  <TableCell className="whitespace-normal">{probeText(result.probe)}</TableCell>
                  <TableCell>
                    <StatusPill tone={probeTone(result.answer)}>{words.say(probeAnswerBook)(result.answer)}</StatusPill>
                  </TableCell>
                  <TableCell>
                    <time className="text-muted-foreground" dateTime={DateTime.formatIso(result.at)}>
                      {moment(result.at)}
                    </time>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  )
}
