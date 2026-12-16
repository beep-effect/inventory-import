---
type: History
title: "Twenty passing pushes and the reference checks on December 15"
description: "The queue and ruleset evidence for each merge, the checks behind the settled criteria and the two recent nightly failures."
---

# Twenty passing pushes and the reference checks on December 15

## Twenty consecutive main pushes

The twenty consecutive push runs of CI after `86ade14957` through reference
`f462562d19cf75495017ac468a536a57eb4403bb` all passed. They cover 27 first-parent merges.
The rows follow Git history, oldest first. A repeated push means GitHub advanced main by more than
one merge in that push. It counts once.

For each merge I matched its full commit ID to a passing merge-group run and to the after SHA of a
passing GitHub rule suite. The before SHA matched the base in the queue branch name. Each of the
27 suites recorded pass for required status checks, pull request and deletion. None reported a bypass.

| Main push | PR | Merged commit | Merge group | Rule suite |
| --- | --- | --- | --- | --- |
| [49540032140](https://github.com/beep-effect/inventory-import/actions/runs/49540032140) | #1839 | `686f97528b` | [49537390546](https://github.com/beep-effect/inventory-import/actions/runs/49537390546) | [5835362402](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5835362402) |
| [49540082358](https://github.com/beep-effect/inventory-import/actions/runs/49540082358) | #1838 | `79fab319de` | [49537671718](https://github.com/beep-effect/inventory-import/actions/runs/49537671718) | [5835397084](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5835397084) |
| [49541666702](https://github.com/beep-effect/inventory-import/actions/runs/49541666702) | #1841 | `fb6b89ede1` | [49539106369](https://github.com/beep-effect/inventory-import/actions/runs/49539106369) | [5835580130](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5835580130) |
| [49542520253](https://github.com/beep-effect/inventory-import/actions/runs/49542520253) | #1827 | `8fbe717307` | [49539225735](https://github.com/beep-effect/inventory-import/actions/runs/49539225735) | [5835595841](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5835595841) |
| [49542520253](https://github.com/beep-effect/inventory-import/actions/runs/49542520253) | #1840 | `456943cd8e` | [49539773658](https://github.com/beep-effect/inventory-import/actions/runs/49539773658) | [5835673316](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5835673316) |
| [49544242624](https://github.com/beep-effect/inventory-import/actions/runs/49544242624) | #1836 | `920706a070` | [49540760048](https://github.com/beep-effect/inventory-import/actions/runs/49540760048) | [5835802039](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5835802039) |
| [49544242624](https://github.com/beep-effect/inventory-import/actions/runs/49544242624) | #1845 | `7c72138e83` | [49541801430](https://github.com/beep-effect/inventory-import/actions/runs/49541801430) | [5835933940](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5835933940) |
| [49544484476](https://github.com/beep-effect/inventory-import/actions/runs/49544484476) | #1847 | `372f1b68aa` | [49541919131](https://github.com/beep-effect/inventory-import/actions/runs/49541919131) | [5835946870](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5835946870) |
| [49546229035](https://github.com/beep-effect/inventory-import/actions/runs/49546229035) | #1849 | `9973158f59` | [49542525101](https://github.com/beep-effect/inventory-import/actions/runs/49542525101) | [5835958420](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5835958420) |
| [49546229035](https://github.com/beep-effect/inventory-import/actions/runs/49546229035) | #1846 | `39b41f1ca4` | [49542529501](https://github.com/beep-effect/inventory-import/actions/runs/49542529501) | [5835983658](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5835983658) |
| [49547472724](https://github.com/beep-effect/inventory-import/actions/runs/49547472724) | #1844 | `417f0394e0` | [49544248235](https://github.com/beep-effect/inventory-import/actions/runs/49544248235) | [5836038631](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5836038631) |
| [49547646635](https://github.com/beep-effect/inventory-import/actions/runs/49547646635) | #1851 | `49f32d71b3` | [49544254060](https://github.com/beep-effect/inventory-import/actions/runs/49544254060) | [5836253679](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5836253679) |
| [49548801103](https://github.com/beep-effect/inventory-import/actions/runs/49548801103) | #1843 | `360cef1826` | [49544732687](https://github.com/beep-effect/inventory-import/actions/runs/49544732687) | [5836314351](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5836314351) |
| [49548897185](https://github.com/beep-effect/inventory-import/actions/runs/49548897185) | #1853 | `597d6e378c` | [49545905305](https://github.com/beep-effect/inventory-import/actions/runs/49545905305) | [5836328244](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5836328244) |
| [49549000928](https://github.com/beep-effect/inventory-import/actions/runs/49549000928) | #1854 | `a86e806ecc` | [49546233876](https://github.com/beep-effect/inventory-import/actions/runs/49546233876) | [5836474593](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5836474593) |
| [49551880213](https://github.com/beep-effect/inventory-import/actions/runs/49551880213) | #1842 | `8aeb6bcc4b` | [49547480909](https://github.com/beep-effect/inventory-import/actions/runs/49547480909) | [5836481958](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5836481958) |
| [49554409573](https://github.com/beep-effect/inventory-import/actions/runs/49554409573) | #1852 | `356113143d` | [49551889573](https://github.com/beep-effect/inventory-import/actions/runs/49551889573) | [5836517999](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5836517999) |
| [49555120222](https://github.com/beep-effect/inventory-import/actions/runs/49555120222) | #1818 | `8333ec9d01` | [49551893621](https://github.com/beep-effect/inventory-import/actions/runs/49551893621) | [5836542233](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5836542233) |
| [49555120222](https://github.com/beep-effect/inventory-import/actions/runs/49555120222) | #1857 | `6ca181a23b` | [49551898277](https://github.com/beep-effect/inventory-import/actions/runs/49551898277) | [5836859240](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5836859240) |
| [49555885221](https://github.com/beep-effect/inventory-import/actions/runs/49555885221) | #1858 | `acaa532ac1` | [49551901852](https://github.com/beep-effect/inventory-import/actions/runs/49551901852) | [5836983261](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5836983261) |
| [49555885221](https://github.com/beep-effect/inventory-import/actions/runs/49555885221) | #1856 | `705aa12b05` | [49551903904](https://github.com/beep-effect/inventory-import/actions/runs/49551903904) | [5837004176](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5837004176) |
| [49558412625](https://github.com/beep-effect/inventory-import/actions/runs/49558412625) | #1860 | `907bda3819` | [49554417388](https://github.com/beep-effect/inventory-import/actions/runs/49554417388) | [5837006943](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5837006943) |
| [49558412625](https://github.com/beep-effect/inventory-import/actions/runs/49558412625) | #1859 | `c399578858` | [49554421353](https://github.com/beep-effect/inventory-import/actions/runs/49554421353) | [5837009700](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5837009700) |
| [49559768516](https://github.com/beep-effect/inventory-import/actions/runs/49559768516) | #1850 | `8f1e51a773` | [49555128091](https://github.com/beep-effect/inventory-import/actions/runs/49555128091) | [5837195501](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5837195501) |
| [49564444067](https://github.com/beep-effect/inventory-import/actions/runs/49564444067) | #1848 | `159dc04cbd` | [49559777988](https://github.com/beep-effect/inventory-import/actions/runs/49559777988) | [5837701482](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5837701482) |
| [49566376155](https://github.com/beep-effect/inventory-import/actions/runs/49566376155) | #1865 | `85bc62a22d` | [49559782879](https://github.com/beep-effect/inventory-import/actions/runs/49559782879) | [5837837553](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5837837553) |
| [49566376155](https://github.com/beep-effect/inventory-import/actions/runs/49566376155) | #1829 | `f462562d19` | [49559972294](https://github.com/beep-effect/inventory-import/actions/runs/49559972294) | [5838323883](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5838323883) |

## Checks behind the acceptance entries

At `8b0ab2c76b`, the [failure table](../PLAN.md#step-2-why-main-failed) traces the baseline
through the jobs that failed and the changes that fixed them. It separates a workstation limit
and a Node version difference from CI failures. The [hosted readback](2026-12-04-hosted-readback.md)
records the passing fold after the two fixes for the missing actor met.

- [Errors](../../../docs/standards/errors.md) names the permitted defects. The die law checks the
  argument and the or-die law refused unnamed conversions in its regression cases. The production
  scan passed and Git listed no or-die ledger.
- The [seven packages](2026-12-03-step-8-done.md) still declare `mutants:sample`. They are the
  access, catalog and usage contracts and domains, plus review. The proof task list includes the
  sample. The model inputs check traced 791 starts to 799 files. The most recent
  [full hosted night](https://github.com/beep-effect/inventory-import/actions/runs/49470695520) passed.
- The [generated map](../../../docs/map.md) links both indexes and lists the laws and standards
  with their reach. Eight kinds say “none yet”. No tracked source in apps or packages has those
  endings. The [map design](2026-12-03-step-10-map.md) names a file when one exists.
- The [Alchemy exit procedure](../../../vendor/alchemy/README.md#the-way-out) and
  [release comparison](2026-12-03-step-12-alchemy-ceiling.md) remain in place. This checks the
  existence and behavior of the signal. It makes no claim that the current release can replace the pin.

The scoped Vitest run passed 45 tests in Map, RuleChecks, OrDie, ModelInputs and AlchemyCeiling.
They include the planted stale map, a missing rule ending, missing reach and missing release exports.
No full local gate ran.

## Scheduled proof runs

The [December 9 job](https://github.com/beep-effect/inventory-import/actions/runs/48431661783/job/148759592733)
lost the expected rule witness for undo-seal and undo-stepundone-below.
[Level.seal changed](https://github.com/beep-effect/inventory-import/commit/37d476d6bc)
and the [manual run](https://github.com/beep-effect/inventory-import/actions/runs/48458874835) passed.
The [December 13 job](https://github.com/beep-effect/inventory-import/actions/runs/49045005305/job/150860152473)
stopped row-same-matching after 3,600 seconds.
[RowState.onItsMatching changed](https://github.com/beep-effect/inventory-import/commit/34b74a5f2e)
and the [manual run](https://github.com/beep-effect/inventory-import/actions/runs/49053671997) passed.

The next two scheduled runs [49181698384](https://github.com/beep-effect/inventory-import/actions/runs/49181698384)
and [49470695520](https://github.com/beep-effect/inventory-import/actions/runs/49470695520) passed.
The manual runs used different commits. The streak of scheduled passes stands at two as of this read.
