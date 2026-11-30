---
type: Decision
title: "where a sign-up refusal about one box is said"
date: 2026-11-29
state: answered
---

A product decision of `goals/forms`, step 4 (sign-in and sign-up). Asked by dialog, the recommended option first.

- Question: "User already exists" is about the email box and the breached-password refusal about the password box.
  Both are said under the whole form, since the app reads the service's sentence and not its error code. Do they
  move onto their boxes?
- Options: on their boxes, in a follow-up after this step; on their boxes, inside this step; all kept on the form.
- Answer: "On their boxes, later". I chose; the agent recommended the same.

Step 4 keeps them on the form. A follow-up step of `goals/forms` makes the driver read the error code; then the box
is marked and takes focus. "Invalid email or password" stays on the form always. No stored data changes.
