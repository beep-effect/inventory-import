---
type: History
title: Independent readings of the eight early packages
description: How the reviewers checked the merged edits and settled four disagreements.
---

# Independent readings of the eight early packages

The [package merges](2026-12-22-package-merges.md) recorded destination checks and earlier readings.
The saved inventories did not establish two final verdicts for each of these edits. We recovered no
matching pairs for the full review input, so two independent readers examined each current block.

## Selection

At `bc62725ba3` the eight packages contained 183 changed blocks in 41 files. The comparison starts
before the first sweep change in each package and ends at the last retained edit. This counts the
[host](2026-12-20-agent-briefings-host.md) and [kit](2026-12-21-merged-links.md) changes once even
when the second pass revised the same text. Two GitHub commands links had already reverted to plain
code, leaving 18 changed blocks in that package.

| Package | Original pull requests | Fresh pairs | Disagreements | Blocks revised |
| --- | --- | ---: | ---: | ---: |
| Agent briefings host | #2190, #2237 | 6 | 0 | 0 |
| Kit description | #2198, #2240 | 9 | 1 | 1 |
| IRI | #2250 | 9 | 0 | 0 |
| N3 | #2242 | 19 | 1 | 2 |
| Usage contract | #2246 | 30 | 0 | 0 |
| Semantic web | #2251 | 58 | 2 | 4 |
| GitHub commands | #2248 | 18 | 0 | 3 |
| Agent record ingest | #2241 | 34 | 0 | 3 |
| Total | | 183 | 4 | 13 |

## What the source settled

- The status pill test inspects the encoded label. It never decodes that output, so the header now
  describes encoding only.
- The N3 adapter passes a value, datatype and optional language to the literal constructor. The
  [parser test](../../../packages/drivers/n3/test/N3TurtleCodec.test.ts) establishes the narrower
  claim that parsing `"x"@en--ltr` yields `ParseFailed`.
- The fingerprint schema checks the digest format. The driver must compute the digest of the
  canonical text. That distinction explains why the example accepts a placeholder.
- Drivers must match the SPARQL result to the requested profile. The union permits any member. A single
  request does not produce one result for each possible profile.

Both readers requested the other seven corrections. N3 can supply a generic failure message.
Canonicalization requests require an explicit algorithm. The SHACL engine applies the decoded
result limit. The GitHub test helper detects prefixes, so the two helper comments now use the
same terms as their introduction. Ingest checks the configured erase credentials, measures silence
from enrollment or a qualifying receipt and distinguishes admin authorization from reader grants.

## Final readings

Two isolated GPT-6.3 Astra readers examined each block at `bc62725ba3` without seeing earlier ballots.
The first pass produced seven joint requests for edits and four split decisions. The corrections
also brought the two GitHub helper descriptions into line with the prefix check.

Two new readers examined all 13 revised blocks at `ea74476148`. Both kept 12 and asked for a
clearer distinction between the SPARQL driver's obligation and the result type. Two independent
readers kept the corrected header at `e759f1f24b`. That makes 394 individual judgments across
the three rounds. The final 183 blocks have 366 Keep decisions and no open findings.

The comparison matched each block by file, declaration or block kind, occurrence and SHA-256
of the text at its final UTF-16 offsets. The saved inputs and ballots stay outside the repository.
The paired report for `e759f1f24b` has SHA-256
`210f2f34ed5adef15628895e439ac026175ecea0c13c6c75990bc5f555bbc1eb`.
