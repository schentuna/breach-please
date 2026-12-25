# Supabase, Postgres RLS and multi-tenancy

Read this if the project uses Supabase or Postgres RLS, or if several customers share one database.

When the browser connects directly to the database, RLS is the real security boundary (A01, API1).

- **Is RLS on:** every table in a schema exposed through the API must have RLS enabled. In migrations, look for `enable row level security` for each `create table`. Live settings can differ from migrations, so verify them in the database if you have access.
- **Is the policy right:** `using (true)` is acceptable only for public data. Being signed in is not enough, the policy must check that the row belongs to that user or tenant. For INSERT and UPDATE, `with check` must stop a record from being moved to another tenant.
- **Can users raise their own role (CWE-269):** a policy such as `id = auth.uid()` on a profile table also lets users change their own `role` column. Make role changes admin-only, or grant UPDATE only on safe columns. Check signup triggers too: a role read from `raw_user_meta_data` lets a new account choose to be an admin. The trigger should set a fixed, lowest role.
- **Write policies:** "signed in" is often too broad for writes. Can ordinary staff edit prices, change or delete closed orders, insert payments, or write audit log rows in someone else's name? Audit rows should take the user from `auth.uid()`, not from the request.
- **Where the tenant identity comes from:** do not trust a `tenant_id` taken directly from the request body or URL. Verify membership on the server or in the policy. Do not trust a role stored in `user_metadata`, because users can change it themselves.
- **Keys:** a publishable/anon key in the browser is normal and is not a finding on its own. A `service_role` or secret key bypasses RLS and may exist only on the server. Every endpoint that uses it must do its own authorization check.
- **Paths around RLS:** views bypass RLS by default, so look for `security_invoker = true`. `security definer` functions need an authorization check and a fixed `search_path`. In Postgres, everyone can execute a new function by default, so `grant execute ... to service_role` restricts nothing on its own. Look for a matching `revoke execute ... from public, anon, authenticated`. Check Storage buckets and Realtime channels too.
- **Testing:** create two tenants in the user's own test environment. With A's session, try to read, change and delete B's record, and to insert a record on behalf of B. All four must fail. An empty result can mislead, so confirm that B really has a record.
- **Without a test environment:** load the schema into a throwaway local Postgres (such as PGlite), create the `anon` and `authenticated` roles and a stand-in for `auth.uid()`, then run the same attempts as each role. Match Supabase's default grants, and say in the report that this was a local copy, not the live database.
- When moving from RLS to a separate backend (such as .NET), match every rule in the policies to its equivalent in the new API, one by one. A rule lost silently in the move leaks data.

## Starter commands

Output is a candidate to investigate, not a finding.

```bash
# Open policies, definer functions and views
git grep -niE 'using \(true\)|security definer|create (or replace )?view' -- '*.sql'

# Role escalation and function permissions
git grep -niE 'raw_user_meta_data|user_metadata' -- '*.sql' '*.ts' '*.tsx' '*.js'
git grep -niE '(grant|revoke).*execute' -- '*.sql'

# Supabase writes whose result is not used
git grep -nE '^[[:space:]]*await .*\.(insert|update|upsert|delete|rpc)\(' -- '*.ts' '*.tsx' '*.js'
```

## Sources

- Supabase RLS: https://supabase.com/docs/guides/database/row-level-security
- Postgres function privileges: https://www.postgresql.org/docs/current/sql-createfunction.html
