---
type: History
title: Two signing-secret descriptions stopped the Better Auth sweep
description: The identity fix left two files on the old composer because both describe the minimum length from a shared constant.
date: 2026-12-03
---

Row 5 began at `00fc777c9`. The census counted 26 covered declarations on
the old composer. A source search found 29 named declarations, including
three private schema constants outside rule 5 (SigningSecret, AuthSecretKind
and AuthBasePath).

After installing the package marker, the source fix changed four files and
the test fix changed two. The fixer left BetterAuth.errors.ts and
BetterAuth.schema.ts intact. BetterAuthConfigProblem and SigningSecret both
interpolate minimumSecretLength in their descriptions. The constant is 32
and is shared by validation and diagnostics. The fixer requires a quoted
description before replacing the old import.

After formatting, the identity law reported two R1 import findings, sixteen
R5 naming findings and three R6 class-record findings in those two files.
Row 5 predicted zero residuals, so the sweep stopped here. A repair needs to
retain the minimum-length validation and account for how its descriptions
stay accurate if the threshold changes.

## Resuming the sweep

SigningSecret and BetterAuthConfigProblem now describe the minimum-length
rule without embedding its current value. The settings field, configured
secret field, problem field and production diagnostic still take the exact
number from minimumSecretLength. The existing boundary tests use that same
constant to exercise a secret one character short, at the minimum and one
character longer.

With the minimum temporarily raised from 32 to 40, all five settings tests
passed, including the production error message. The configured secret and
problem field descriptions both reported 40. After restoring 32, all 91 fast
tests and three slow tests passed, as did both type checks, lint and the
identity law. The two previously skipped files converted with the normal
fixer. Every declaration kept its name.
