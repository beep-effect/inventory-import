---
type: History
title: "Two-store migration checks, the API reference and sign-in feedback"
description: "Merged revisions and hosted test evidence for the shared plugin composition, OpenAPI, Test Utils, i18n and Last Login Method."
---

# Two-store migration checks, the API reference and sign-in feedback

On 2026-12-05, all three merge commits below were ancestors of `origin/main` at `087c1831a06c47a361fe795661509d19be6ba773`. The runs exercised the repository's application, CLI and plugin fixtures on GitHub Actions.

| Capability | Landed change | Hosted observation |
| --- | --- | --- |
| Plugin composition and migration checks | Both store constructions select plugins from the shared declarations. [PR #1218](https://github.com/beep-effect/inventory-import/pull/1218) merged as `4fe03dd764e7f45686e06c470e00c1368e6ec50b`. | The SQLite CLI accepted the committed migrations and rejected a dropped table. The PostgreSQL CLI applied the committed migrations to a temporary PostgreSQL server, then refused a fixture migration that dropped the required user image column. The D1 schema suite found no missing table, column or index. [SQLite CLI](https://github.com/beep-effect/inventory-import/actions/runs/47501269443/job/145615606077) · [PostgreSQL and D1](https://github.com/beep-effect/inventory-import/actions/runs/47501269443/job/145615605645) |
| Better Auth OpenAPI | The development reference page offers Inventory API and Authentication. [PR #1209](https://github.com/beep-effect/inventory-import/pull/1209) merged as `fcc654d5cc6a944ecaca188c07b1ea030faaee61`. | Four Worker tests checked both documents, their route bases, the authentication cookie scheme and the production refusal. Selecting each source and sending a harmless request through the rendered Scalar viewer still needs a browser receipt. [Reference tests](https://github.com/beep-effect/inventory-import/actions/runs/47496343889/job/145600213339) |
| Test Utils | PR #1209 placed the plugin in the test construction and extended the production build check. | The hosted build and tests passed. The production identity test reads the installed plugin and confirms the build checker recognizes its marker. [Build and marker test](https://github.com/beep-effect/inventory-import/actions/runs/47496343889/job/145600213226) |
| i18n and Last Login Method | [PR #1214](https://github.com/beep-effect/inventory-import/pull/1214) merged as `4a96c84a87c60cbc9a633cf60d8d867a0190066f`. | Six plugin tests passed. They exercised Spanish refusal text, English fallback, password and email-code method cookies, secure-site cookie handling and refusal after sign-in. Reading the visible last-method hint through the dedicated integration site still needs a browser receipt. [Plugin tests](https://github.com/beep-effect/inventory-import/actions/runs/47497906651/job/145605895400) |

These checks used disposable test databases. The dedicated integration stage, its provider costs and its removal are recorded separately for each live proof.
