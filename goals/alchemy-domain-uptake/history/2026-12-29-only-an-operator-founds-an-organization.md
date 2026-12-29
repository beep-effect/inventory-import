---
type: History
title: Better Auth creates no organization, seen on screen
description: On December 29 a new local account signed up, read who adds it to an organization, was founded one by the local command and landed in it. This is what access-08 left out until then.
---

# Better Auth creates no organization, seen on screen

access-08 had two things left: the create route on a stage that names no operator, and the browser client's
`createOrganization`. Both are gone.

I ran `bun run dev` and used the app in the T3 preview browser. No stored row was edited by hand.

- **Switching organization.** Signed in as Dana Whitfield, I chose Sample Supply Co. (test) in the sidebar's menu. The
  page read "Sample Supply Co. (test)", Viewer.
- **Signing up.** "Create an account" reads "An operator or an admin adds you to an organization" and asks for a name,
  an email and a password. It has no organization field.
- **Waiting.** After Create account the page read "An operator or an admin adds you to an organization", with Sign out
  and Settings. Settings opened the account's profile. A create request sent from that page answered 404.
- **Founded.** `admin found-organization` founded "Quill Harbor" for the new address. After a reload the page read
  "Quill Harbor", Admin, on Import.

The lightweight app (`bun run --cwd apps/inventory dev`) names no operator. A new account there read the same words, and
its create request answered 404. As Dana, a request sent from the page to `POST /api/v1/people` added that account as a
viewer and answered 200. I did not use the People screen for it.
