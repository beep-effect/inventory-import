---
type: History
title: "Step 1, the beep-agents GitHub App"
description: "Registration, installation and key storage of the organization's agent App, and the witness of a narrowed one-hour token."
---

# Step 1, the beep-agents GitHub App

## Account changes

| When (UTC) | Where | Change |
| --- | --- | --- |
| 2026-12-06 00:39 | GitHub, organization `beep-effect` | Registered the private App `beep-agents` (App ID 6078965, client ID `Iv23liWlbr9PPcoGo2OX`) from a manifest. No webhook (inactive), no events. |
| 2026-12-06 00:40 | 1Password `BEEP_SECRETS` | Created `beep-agents GitHub App` (item `dbmhztrp7k4q4qluzmvzsaz7da`): `app_id`, `client_id`, `slug`, concealed `private_key`, `client_secret`, `webhook_secret`, and later `installation_id`. |
| 2026-12-06 00:41 | GitHub, organization `beep-effect` | Installed `beep-agents` on the selected repository `beep-effect/inventory-import` only (installation 189532413). |
| 2026-12-06 00:42 | 1Password `BEEP_SECRETS` | `beep-agents witness token 2026-12-05` (item `hiik72j33e4gneq2wzzqmyjjxi`): created empty by the vault-write fault below. Its note now says so; deleting it is Benjamin's. |
| 2026-12-06 00:45 | 1Password `BEEP_SECRETS` | `beep-agents witness token 2026-12-05 (2)` (item `r3bh3wsko5scnzddu6skvhfre4`): the witness token, revoked at 00:46. |

The App's permissions, the union the later steps need; each mint asks for a subset:

| Permission | Level | For |
| --- | --- | --- |
| metadata | read | every token |
| contents | read | reading workflow and config files |
| administration | write | repository rulesets, branch and merge settings (step 3) |
| environments | write | GitHub environments (step 3) |
| actions_variables | write | cache variables (step 3) |
| secrets | write | cache read secret (step 3) |
| actions | read | cache and run readback (step 3) |
| merge_queues | read | queue readback (step 3) |
| organization_administration | read | organization settings readback |

## How it was done

The manifest flow: in the hidden agent profile, signed in as `kriegcloud`, a form posted the manifest to
`github.com/organizations/beep-effect/settings/apps/new` with a random state. GitHub asked for sudo mode ("Confirm
access", "Signed in as @kriegcloud"); "Use your password" was chosen and the password pasted with `op-clip` on display
:97, per the agent-sign-in skill. The "Create GitHub App" page showed owner `beep-effect` and the same state; its
submit redirected to the repository with a one-time code. `POST /app-manifests/{code}/conversions` returned the key and
secrets, which `jq` turned into an item template piped to `op item create`; only the ID, slug, owner, permissions and
three "present" booleans were printed. `op read … | openssl pkey -noout` confirmed the stored key parses. The install
page offered "Only select repositories"; `inventory-import` (repository ID 1463229716) was chosen and Install clicked.
The page that followed was "Installed GitHub App - beep-agents".

## The vault-write fault, found and fixed

The first witness mint printed a receipt (length 390, prefix `ghs_`), but `op read` of the item gave an empty value.
`secrets`' vault write passed `op item create -` its template on a runtime stream, which `op` does not read as a
template, so the item was created with an empty field; the read-back checked only `op`'s exit code. The fix runs the
create as `sh -c 'cat | exec op "$@"'` and compares the read-back with the value written. Every value the
`capture-page`, `paste`, `import-qr` and `mint-github` commands stored before this fix is likely empty; only
`generate-password`, which 1Password fills itself, was unaffected.

## Witness

`bun run beep secrets mint-github --app-id 6078965 --installation-id 189532413 --repository inventory-import --key-ref
"op://BEEP_SECRETS/dbmhztrp7k4q4qluzmvzsaz7da/private_key" --permission administration=read --permission
metadata=read --vault BEEP_SECRETS --title "beep-agents witness token 2026-12-05 (2)"` printed
`{"reference":"op://7gj26u2jtosev67q7vwgtpwu34/r3bh3wsko5scnzddu6skvhfre4/password","length":390,"prefix":"ghs_","hash":"31e42ca4"}`;
the hash of the value read back from the vault matched.

With that token, at 2026-12-06 00:45 UTC:

| Request | Answer |
| --- | --- |
| `GET /repos/beep-effect/inventory-import/rulesets` (administration read, granted) | 200: `main`, `merge queue branches`, `reference point`, `release branches` (branch) and `release tags` (tag), all active |
| `GET /repos/beep-effect/inventory-import/actions/variables` (not granted) | 403 "Resource not accessible by integration" |
| `PATCH /repos/beep-effect/inventory-import` `delete_branch_on_merge` (administration write, not granted) | 403 "Resource not accessible by integration" |
| `DELETE /installation/token` | 204 |
| `GET …/rulesets` after revocation | 401 |

The token's claims (read without printing the token): `exp - iat` = 3600 seconds, one hour.

Not verified: a write through the App (step 3 does the first), and a request to a private repository outside the
installation (`beep-effect/beep-effect` is public, so its rulesets answered 200).
