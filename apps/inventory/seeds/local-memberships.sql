-- Local development only. The persistent stacks, plain Vite and the disposable offline preview have no seed operator.
-- Run after organizations and accounts.
-- Leave existing links, changed roles and removed people alone, including Dana's second membership.
UPDATE OR IGNORE member SET userId = 'usr_dana' WHERE organizationId = 'org_prairie' AND id = 'mem_dana' AND userId IS NULL AND removedAt IS NULL;
UPDATE OR IGNORE member SET userId = 'usr_marcus' WHERE organizationId = 'org_prairie' AND id = 'mem_marcus' AND userId IS NULL AND removedAt IS NULL;
UPDATE OR IGNORE member SET userId = 'usr_priya' WHERE organizationId = 'org_prairie' AND id = 'mem_priya' AND userId IS NULL AND removedAt IS NULL;
UPDATE OR IGNORE member SET userId = 'usr_elena' WHERE organizationId = 'org_northline' AND id = 'mem_elena' AND userId IS NULL AND removedAt IS NULL;
UPDATE OR IGNORE member SET userId = 'usr_tom' WHERE organizationId = 'org_northline' AND id = 'mem_tom' AND userId IS NULL AND removedAt IS NULL;
UPDATE OR IGNORE member SET userId = 'usr_dana' WHERE organizationId = 'org_northline' AND id = 'mem_dana_northline' AND userId IS NULL AND removedAt IS NULL;
