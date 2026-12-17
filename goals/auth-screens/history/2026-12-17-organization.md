---
type: History
title: Organization, People and access approvals
description: Local D1 browser observations at 1440 and 390 pixels, with separate evidence for domain proof and operator sessions.
---

# Organization, People and access approvals

## Local D1

Dana Whitfield opened Organization at `/organization`. Renaming Example Works (test) to Example Workshop
changed the sidebar and breadcrumb. I restored the original name at phone width. The sidebar showed EW.

People at `/people` counted three members. Teams at `/people?view=teams` let me create Warehouse, manage it
and confirm deletion. I removed the test team. Roles at `/people?view=roles` showed the base role and
permission choices. The checkboxes measured 16 px inside 44 px labels. I opened Add person without adding anyone.

The Add person, Manage team and delete confirmation dialogs centred at (720, 450) in a 1440 by 900 window
and (195, 422) in a 390 by 844 window. The first phone pass found 36 px search, filter, role and sort controls.
After the sizing fix, the six pages fit the 390 px window. I found no visible buttons or inputs below 44 px
on the phone pass.

Device and consent both named Dana's email address and Example Works (test) before a decision. I read
“Apruebe este dispositivo” and “Permitir el acceso” in Spanish, and “Organización”, “3 personas”, “Equipos”,
“Crear equipo”, “Conceder un rol” and “Solo administrador” on the organization and People pages. The shared
table's Sort, Filter, View and Calculate labels and some global navigation labels stayed in English.

## Stubbed browser replies

At both widths in English and Spanish, I registered a sample OpenID Connect connection named warehouse
for example.test with stubbed provider and DNS replies. The DNS copy controls measured 44 px. Verification
ended with “Domain verified” and “Dominio verificado”. No live domain record changed.

With a stubbed operator session, the banner appeared on Teams, Settings, Device and Consent. It read
“You’re acting on behalf of this account.” and “Está actuando en nombre de esta cuenta.” The 44 px Stop
or Detener button called the stop-impersonating endpoint. The stubbed reply cleared the banner.
A separate Better Auth integration test restored the original operator, removed the impersonated session
and refused a second Stop.

PostgreSQL stage, live DNS verification and a real operator session in the browser were not seen.
