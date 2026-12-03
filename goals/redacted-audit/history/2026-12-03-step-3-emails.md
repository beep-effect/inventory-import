---
type: History
title: Step 3, email from the boundary to the screen
description: The JSON logger, published access document, local People screen, sign-in and invitation settings checked after access adopted the kit's redacted email.
from: goals/redacted-audit
date: 2026-12-03
---

The access schemas and Better Auth driver decode the kit's normalized email. The People lookup uses value equality
in memory and the schema's encoded string at the SQL bind. The failed lookup's sentence also decodes to a
Redacted. The form opens that sentence for the admin. The JSON logger test logs a session, a person and the actual
failed lookup and checks all three lines for the redaction and the absence of an at sign.

The access OpenAPI document from the two groups matched the baseline byte for byte, including field descriptions.
The SHA-256 of the compact JSON with a trailing newline was
`67e7057326199e64b796e6862bf4cca01d13d6281621723e915f2e62aab4d6ea`. The access OpenAPI test was unchanged.

On the local seeded app, the People table and account menu showed Dana's email. Searching People by Marcus's
email left only Marcus's row. Submitting an unknown mixed-case address in Add a person showed the existing
sentence with the normalized address. After sign-out, signing in again with Dana's address in capitals returned
to her organization. The run used the local database and public development accounts.

The Worker and deploy reader validate every nonempty token of SIGN_UP. A bad entry is named by position. The
[words](../../../explorations/ideal-architecture/decisions/2026-12-03-sign-up-names-the-invalid-entry-and-the-fix.md)
and [bare-word handling](../../../explorations/ideal-architecture/decisions/2026-12-03-sign-up-refuses-unknown-words.md)
were chosen by Benjamin by dialog. The deploy reader's test checks that a valid list retains its original bytes.

The kit's mixed-case email generator exhausted its discard allowance when generating values for enclosing schemas.
The vendor sync applies a recorded patch to the generator's pattern so it constructs lowercase examples. Runtime
validation still uses the kit's full pattern.
