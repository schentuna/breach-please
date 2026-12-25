# Server, API, database, login and uploads

Read this if the project has a server, an API, a database, a login, an admin panel or file uploads. Apply only the parts that exist.

## Server, API and database

- **Authorization (A01):** every endpoint must check "is the user signed in?" and "may the user access this record?" separately. Does changing the id in the URL return someone else's data?
- **Injection (A05):** look for string concatenation in SQL, NoSQL and shell commands. Use parameterized queries and validate input against a schema.
- **SQL injection in detail (A05, CWE-89):**
  - **.NET / EF Core:** look for variables placed into `FromSqlRaw`, `ExecuteSqlRaw` or `SqlQueryRaw` with `$"..."` or `+`. `FromSql`, `FromSqlInterpolated` and `ExecuteSqlInterpolated` turn values into parameters, but they cannot rescue text that was already concatenated. Apply the same check to Dapper and `NpgsqlCommand`.
  - **Postgres functions:** look for dynamic SQL concatenated for `EXECUTE`. Pass values with `USING`, and table and column names with `%I` in `format()`. In a `security definer` function, this flaw can also get past RLS.
  - **Supabase filters:** look for user input placed inside `.or()` or `.filter()`. This is not classic SQL injection, but commas and parentheses can change the logic of the filter. Validate the input against a strict schema or use separate `.eq()` calls.
  - **Sort, column and table names:** the `ORDER BY` field and direction cannot be passed as parameters. Map the user's value to a fixed allowlist in the code.
  - **Database privileges:** the app should not connect as `postgres` or another admin role. Use a separate role that is limited to the tables and operations it needs and does not have `BYPASSRLS`. This does not fix the flaw, but it limits the damage.
  - **Testing:** test only in the user's test environment, with inputs that do not change data. An error caused by a single quote is not proof on its own. Show in the code that the input changes the structure of the query.
- **Mass assignment (API3, CWE-915):** look for a request body written straight to a record, such as `update({ ...body })`, an EF Core entity used as an action parameter, or `CurrentValues.SetValues(dto)`. A caller can add fields the form never shows, such as `role`, `tenant_id`, `price` or `isPaid`. Accept a dedicated input type that has only the editable fields, and set the rest on the server. Check responses too: return selected fields, not the whole record.
- **Path traversal (A01, CWE-22):** look for user input in file paths, including download names and archive entries. `../` or an absolute path can escape the folder, and `Path.Combine` in .NET drops the base folder when the second part is absolute. Prefer an id that maps to a stored path. Otherwise resolve the full path and confirm that it is still inside the allowed folder, comparing with a trailing separator so that `/files-old` does not pass as `/files`.
- **SSRF and redirects (A01):** use an allowlist when the server sends a request, or redirects, to a URL the user supplied.
- **CSRF and CORS (A01, A02):** check the Origin or a token on state-changing requests that use cookies. Never reflect the incoming Origin in CORS responses that allow credentials.
- **Errors (A10):** when an error occurs, the operation must be denied, not fall through to "continue". Do not show stack traces to users.
- **Ignored errors (A10, CWE-252):** some clients return errors instead of throwing them. `supabase-js` returns `{ error }`, so a bare `await` or a `Promise.all` hides a failed write. Check every write, above all when a second step depends on it. Steps that must succeed together, such as recording a payment and closing an order, belong in one database transaction.
- **Webhooks (A08):** verify the signature over the raw body, and make repeated delivery of the same event harmless.

## Login and admin panel

- Use an established, maintained authentication solution. If passwords are stored, they need a slow hash such as Argon2id.
- Session cookies must be `HttpOnly`, `Secure` and `SameSite`. Renew the session after login and invalidate it on the server at logout.
- Limit attempts for login and password reset, and do not reveal whether an account exists.
- Require two-factor authentication for admins, and log critical actions.

## File uploads

Limit the size, verify the type from the content, give the file a new name, and store it in a separate place where it cannot be executed. An SVG can contain scripts, so do not treat it as an ordinary image.

## Starter commands

Output is a candidate to investigate, not a finding.

```bash
# SQL injection candidates
git grep -nE 'FromSqlRaw|ExecuteSqlRaw|SqlQueryRaw|CommandText|NpgsqlCommand\(' -- '*.cs'
git grep -niE 'execute +(format|'"'"'|[a-z_]+ *\|\|)' -- '*.sql'
git grep -nE '\.(or|filter)\(.*\$\{' -- '*.ts' '*.tsx' '*.js' '*.jsx'
git grep -niE 'order by.*(\$\{|\{|\+)' -- '*.ts' '*.js' '*.cs'

# Mass assignment and path traversal candidates
git grep -nE 'TryUpdateModelAsync|CurrentValues\.SetValues|\.\.\.(req(uest)?\.)?body' -- '*.cs' '*.ts' '*.tsx' '*.js'
git grep -nE 'Path\.Combine|PhysicalFile|path\.(join|resolve)\(|sendFile\(' -- '*.cs' '*.ts' '*.js'
```

## Sources

- OWASP API Security Top 10:2023: https://owasp.org/API-Security/editions/2023/en/0x11-t10/
- OWASP SQL Injection Prevention: https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html
- OWASP Mass Assignment: https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html
