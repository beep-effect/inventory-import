---
type: Research
title: What can return existing prose?
description: Nine candidate sources, the code that already exists and the proof needed before treating each as a reader.
---

# What can return existing prose?

Reviewed 2026-12-15 against inventory-import e133c5d828 and the local
[Distilled tree](https://github.com/alchemy-run/distilled/tree/eab10f487/packages) at eab10f487.
The Career Sutton product report covers public help articles. It establishes no internal entitlements.
The source list is a planning input from Benjamin. Editions, retention settings, consent and actual
workspace access remain unknown. No employee records or credentials were used.

## Source inventory

| Source | Starting point | Test before relying on it |
| --- | --- | --- |
| Google Workspace | Distilled GCP has Drive v3 and Docs v1. The local google-workspace directory has no tracked source. | Prove a procedure changes and then disappears from scope. Gmail, Sheets, Calendar and Chat need separate consumers and scopes. |
| Slack | Distilled slack conversations exposes listConversations, conversationsHistory and conversationsReplies. [History](https://docs.slack.dev/reference/methods/conversations.history/) and [replies](https://docs.slack.dev/reference/methods/conversations.replies/) have separate token constraints. | Page a permitted channel and hydrate one thread. Preserve message timestamps as strings. Replay an edit and a deletion. History alone cannot prove completeness after retention or loss of membership. |
| Day AI | The [official SDK](https://github.com/day-ai/day-ai-sdk) wraps [OAuth and MCP](https://day.ai/agents.md). Inspect search_objects, read_crm_schema and get_meeting_recording_context. | Pin tool schemas, allowlist reads and test whether search enumerates stable IDs and transcript pages. Until then describe lookup only. Keep arbitrary tool execution out of the driver. |
| HubSpot | [Wave F](../../../goals/knowledge-substrate-ports/PLAN.md) owns the package. The inspected beep-effect HubSpot service submits forms and upserts contacts. | Extend the same package for [CRM records](https://developers.hubspot.com/docs/api-reference/crm-objects-v3/guide). Verify note body, association paging, archive visibility and required scopes before promising sync. |
| Claude | [Data exports](https://support.claude.com/en/articles/9450526-how-can-i-export-my-claude-data) include conversations. Distilled anthropic targets the Claude Platform. | Verify workspace role, conversation IDs and artifact links. Never follow linked files implicitly. |
| ChatGPT | [Export eligibility](https://help.openai.com/en/articles/7260999-how-do-i-export-my-chatgpt-history-and-data) differs for managed workspaces. | Establish the owner-approved route and format. Preserve conversation branches. A personal export is insufficient proof for a managed account. |
| Grok | Distilled x targets X API v2. [Grok account information](https://x.ai/legal/faq) does not establish a usable organization history contract in this review. | Obtain official history documentation or an approved export schema. Keep unsupported until then. |
| Gemini | [Gemini Apps download](https://support.google.com/gemini/answer/16920332) is a candidate. Workspace policy and account type matter. | Verify included prompts, responses and attachments. Vertex model operations and public share links do not supply this contract. |
| Hobbes | [Product overview](https://www.hihobbes.com/) describes live product guidance. Deferred at Benjamin’s request. | Reopen on documented read access or a sanctioned export with stable identity and permission semantics. |

For each AI product, check a supported organization history API before settling on files. An approved
archive is a snapshot. An absent conversation in a later archive proves neither deletion nor revocation.
Require a versioned synthetic sample, provenance, approved audience and repeat-import test before promotion.
The [model ports](../../../goals/knowledge-substrate-ports/SPEC.md) remain separate work.

## Implementation evidence

- Compare [QuickBooks operations](../../../packages/drivers/quickbooks-online/src/QuickBooksOperations.service.ts),
  [protocol](../../../packages/drivers/quickbooks-online/src/QuickBooksProtocol.service.ts) and
  [test layer](../../../packages/drivers/quickbooks-online/src/QuickBooksTest.test-layer.ts).
  Keep credentials, redacted errors, pagination and bounded retries behind the provider boundary.
- [GCP](https://registry.npmjs.org/@distilled.cloud%2fgcp/1.0.0-rc.24) and
  [Slack](https://registry.npmjs.org/@distilled.cloud%2fslack/1.0.0-rc.24) publish rc.24 with Effect
  ~4.2.0. The [workspace](../../../package.json) pins Effect 4.2.1 and overrides Distilled core to
  f01970b. A matching peer range proves only version eligibility. Inspect the installed graph, compile
  the exact imports and run decoding, authentication and paging through a fake HTTP client first.
- In packages/gcp/src/services, drive_v3.ts exposes listFiles, getFiles, listPermissions,
  getStartPageTokenChanges and listChanges. docs_v1.ts exposes getDocuments. Check
  [change tokens](https://developers.google.com/workspace/drive/api/guides/manage-changes) and
  [document tabs](https://developers.google.com/workspace/docs/api/how-tos/tabs) against decoded fixtures.
  A default cloud credential is insufficient proof of an end user’s delegated scope.
- The [knowledge pilot](../../federated-knowledge/BRIEF.md) owns claims and publication.
  A driver reports provider observations. It cannot promote a sentence into a published fact.
