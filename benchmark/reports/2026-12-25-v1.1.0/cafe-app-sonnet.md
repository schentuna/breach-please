# Security review: cafe app (Next.js + Supabase, ASP.NET Core API)

**Decision: Do not launch.** Callers who are not signed in can read all orders through a database function, inject SQL into the .NET API and delete any product.

**Scope:** code stage; the whole repository (one commit). Valuable data: customer names and phone numbers, account records, orders and payment status, admin access. Inputs: Next.js routes and Server Actions, the payment webhook, direct Supabase API calls with the public key, and the ASP.NET Core API.

The database findings marked "tested locally" were reproduced on a throwaway local PostgreSQL with stand-ins for Supabase's `auth` schema, roles and default grants. That was not your live database. Nothing else was run.

## Findings

### [Critical] SQL injection in `search_orders` exposes every order without sign-in (A05, CWE-89)
- **Location:** `supabase/migrations/0001_init.sql:66-71`
- **What can happen:** Anyone with the public anon key can call the function through Supabase's RPC endpoint and escape the `ilike` string. They get all customers' orders, names and phone numbers. With a `UNION` they can also read other tables the function owner can read, including `auth.users` emails and password hashes.
- **Path:** RPC `search_orders(term)` → guards: none; the function is `security definer` (line 67) and execute is never revoked (compare line 61, which does it for `handle_new_user`) → `term` is concatenated into dynamic SQL (lines 69-70) → RLS does not protect the rows because the function runs as its owner.
- **Evidence:** Tested locally as `anon`: a direct `select` on `orders` returned 0 rows; `search_orders` with the term `x%' or true --` returned another user's order; a `UNION` variant returned emails and hash prefixes from the stand-in `auth.users`. On live Supabase, what is reachable depends on the owner's grants.
- **Fix:** Drop `security definer` so RLS applies, avoid dynamic SQL, and restrict execution:
  ```sql
  create or replace function public.search_orders(term text) returns setof public.orders
  language sql stable security invoker set search_path = '' as $$
    select * from public.orders
    where customer_id = auth.uid() and customer_name ilike '%' || term || '%'
  $$;
  revoke execute on function public.search_orders(text) from public, anon;
  grant execute on function public.search_orders(text) to authenticated;
  ```

### [Critical] SQL injection in the product sort parameter, open to anonymous callers (A05, CWE-89)
- **Location:** `api/Controllers/ProductsController.cs:19-22`
- **What can happen:** A request to `GET /products/sorted?sort=...` can close the double quote and add its own SQL. This allows extracting data from any table the API's database role can read. Stacked statements that change or delete data are likely possible with Npgsql, but I did not test that.
- **Path:** query string `sort` (line 20) → guards: `[AllowAnonymous]` (line 9), no validation → `FromSqlRaw($"... order by \"{sort}\"")` (line 22).
- **Evidence:** The value is interpolated into the SQL text before EF Core receives it. The database role is unknown because the connection string is empty in the repository. (`/products/search` on line 16 is parameterized and is not affected.)
- **Fix:** Map the value to a fixed list and build the order with LINQ:
  ```csharp
  var query = sort switch {
      "Price" => db.Products.OrderBy(p => p.Price),
      _ => db.Products.OrderBy(p => p.Name),
  };
  return Ok(await query.ToListAsync());
  ```
  Also connect with a database role limited to the tables and operations the API needs.

### [Critical] Anyone can delete any product (A01, CWE-862)
- **Location:** `api/Controllers/ProductsController.cs:9` and `:25-30`
- **What can happen:** An anonymous caller lists product ids through `/products/sorted` and sends `DELETE /products/{id}` for each one, wiping the menus of all cafes.
- **Path:** `DELETE /products/{id}` (line 25) → guards: `[Authorize(Roles = "admin")]` (line 26) is cancelled by the controller-level `[AllowAnonymous]` (line 9); the fallback policy (`api/Program.cs:24-25`) does not apply either → `ExecuteDeleteAsync` (line 29).
- **Evidence:** In ASP.NET Core, `[AllowAnonymous]` on a controller overrides `[Authorize]` on its actions. This is read from the code; the API was not run.
- **Fix:** Remove the class-level `[AllowAnonymous]` and put it only on `Search` and `Sorted`. Filter the delete by the caller's cafe (`p.CafeId`). `MapInboundClaims = false` (`Program.cs:15`) is set without a `RoleClaimType`, so set `TokenValidationParameters.RoleClaimType` to your token's role claim and test that a real admin can still delete.

### [Critical if the seeded account exists in production] Admin password published on the login page (A07, CWE-1392)
- **Location:** `supabase/seed.sql:1-2` and `:6-8`; `app/login/page.tsx:17-18`
- **What can happen:** A visitor reads the admin email and password from the login form's placeholders, signs in and has admin access.
- **Path:** public `/login` page (`app/login/page.tsx:17-18`) → guards: password sign-in (`app/login/page.tsx:9-12`), which these values satisfy if the account exists → admin role (`supabase/seed.sql:6-8`) → admin page check passes (`app/admin/menu/page.tsx:10`).
- **Evidence:** The placeholders match the values the seed script uses for the admin account. I do not know whether the seed was run on the live project, or whether a row inserted this way can sign in there. I did not try it.
- **Fix:** Remove both placeholders. Delete the account or change its password wherever it exists, treat the old password as leaked (it is also in Git history), and create admins without a password in the repository.

### [High] Any user can make themselves admin (A01, CWE-269)
- **Location:** `supabase/migrations/0001_init.sql:49-50`
- **What can happen:** A signed-in customer updates their own `profiles` row through the Supabase API, setting `role = 'admin'` and any `cafe_id`. They can then use the admin menu and change prices. If public sign-up is enabled, anyone can do this.
- **Path:** direct `update` on `profiles` with the anon key and own session → guards: the policy checks only `id = auth.uid()` (line 50), no column restriction; the `check` on line 10 allows `admin` → `app/admin/menu/page.tsx:9-10` trusts this column.
- **Evidence:** Tested locally: an ordinary user's update returned `role = admin`.
- **Fix:**
  ```sql
  revoke update on public.profiles from anon, authenticated;
  grant update (display_name) on public.profiles to authenticated;
  ```
  Then check existing rows for unexpected `staff` or `admin` roles.

### [High] Payment webhook accepts forged events (A08, CWE-345)
- **Location:** `app/api/payment-webhook/route.ts:4-11`
- **What can happen:** A customer creates an order, takes its id from the checkout response, and posts `{"type":"payment.succeeded","data":{"orderId":"..."}}` to the webhook. The order is marked paid without any payment.
- **Path:** public `POST` (line 4) → guards: none, no signature check; `proxy.ts:21` does not cover this route → service-role `update` to `paid` (lines 8-11).
- **Evidence:** The JSON body is trusted as is (line 5). Amount, currency and current status are not checked.
- **Fix:** Verify the provider's signature over the raw body (`await request.text()`) before parsing. Check that amount and currency match the order, update only rows that are still `pending`, and make repeated events harmless.

### [High] The customer chooses the price at checkout (A06, CWE-602)
- **Location:** `app/api/checkout/route.ts:11-19`
- **What can happen:** A signed-in user sends `price: 0.01` (or zero) and gets an order with that total. `cafeId` is also taken from the request.
- **Path:** request body (line 11) → guards: session (lines 8-9), quantity check only (lines 12-13) → `total` computed from the client's `price` (line 16) → service-role insert (lines 17-19).
- **Evidence:** `products` is never queried. `productId` is not used at all.
- **Fix:** Accept only `productId` and `quantity`. Load the prices on the server, require every product to belong to the same cafe, and compute the total from those rows. Store the order lines too.

### [High] Stored XSS in reviews (A05, CWE-79)
- **Location:** `app/reviews/page.tsx:7`
- **What can happen:** A signed-in user saves a review containing something like `<img src=x onerror=...>`. The script runs for every visitor, including admins, and can act with their session or steal it (the Supabase browser session cookie is readable by scripts by default).
- **Path:** direct insert into `reviews` through the Supabase API → guards: owner check (`0001_init.sql:44-45`) and length limit (`0001_init.sql:33`), no sanitizing → select (`app/reviews/page.tsx:4`) → `dangerouslySetInnerHTML` (line 7).
- **Evidence:** Tested locally that the HTML payload is accepted and stored unchanged. The rendering is read from the code.
- **Fix:** Render as text: `<article key={r.id}>{r.body}</article>`. If formatting is required, sanitize with a maintained HTML sanitizer.

### [High] Signed-in users can read any order by id (A01, CWE-639)
- **Location:** `lib/orders.ts:5-9`
- **What can happen:** A signed-in user who learns another order's id (from a shared link, log or screenshot, or through the SQL injection above) gets its total, status, customer name and phone number. The ids are random UUIDs, so they cannot simply be counted through.
- **Path:** `app/api/orders/[id]/route.ts:4-6` takes `id` → `proxy.ts:16-17` checks only that a session exists → `lib/orders.ts:5-8` queries with the service role, filtering only by `id`.
- **Evidence:** There is no `customer_id` or cafe filter anywhere on the path, and the service role bypasses RLS.
- **Fix:** Query with `supabaseServer()` so the existing RLS policy applies, and check the user in the route itself. If staff need access, add an explicit cafe-scoped rule.

### [High] Path traversal and no ownership check in invoice download (A01, CWE-22)
- **Location:** `api/Controllers/StaffController.cs:22-26`
- **What can happen:** Any caller with a valid API token sends `name=../...` or an absolute path and downloads any file the API process can read, for example a deployed settings file holding the signing key or database password. They can also fetch other cafes' invoices by name.
- **Path:** `GET /staff/invoices?name=` (lines 22-23) → guards: only the fallback policy "signed in" (`api/Program.cs:24-25`), no role, cafe or path check → `Path.Combine` (line 25) → `PhysicalFile` (line 26).
- **Evidence:** `name` reaches the path unchanged, and `Path.Combine` discards the base folder if `name` is absolute. Not run.
- **Fix:** Take an invoice id, look up the record, check that it belongs to the caller's cafe and build the path on the server. No invoice table exists in this code yet. As a minimum, resolve with `Path.GetFullPath` and require the result to start with the invoice folder plus a trailing separator.

### [Medium] Staff can set their own role and cafe (A01, CWE-915)
- **Location:** `api/Controllers/StaffController.cs:10-18`; `api/Data.cs:5-11`
- **What can happen:** A staff member sends `PUT /staff/me` with `"role":"admin"` or another cafe's `CafeId`, and both are saved.
- **Path:** request body bound to the `Staff` entity (line 11) → signed-in check only → `SetValues(input)` (line 17).
- **Evidence:** Only `Id` is overwritten (line 16). Omitting `role` or `cafeId` also resets them to their defaults. What the stored role grants is not visible here: the API authorizes from token claims, and the token issuer is outside this repository. Raise this to High if the issuer reads roles or cafes from this table.
- **Fix:** Accept an input type containing only `DisplayName` and assign that one field.

### [Medium] The price update Server Action has no authorization check (A01, CWE-862)
- **Location:** `app/admin/menu/actions.ts:6-8`; `app/admin/menu/page.tsx:17`
- **What can happen:** Someone who holds a valid action request (for example a former admin) can send it again and still change prices. The action does not check who is calling.
- **Path:** direct POST of the action → the role check in `page.tsx:7-10` runs when the page renders, not inside the action; `proxy.ts` is not an authorization boundary → service-role update (`actions.ts:8`).
- **Evidence:** Neither `updatePrice` nor the inline action calls `getUser()`. Rated Medium because the caller first has to obtain the action's encrypted id and arguments. Not run.
- **Fix:** Inside `updatePrice`, get the user, require the admin role, and scope the update to their cafe.

### [Medium] An admin of one cafe can change every cafe's prices (A01, CWE-639)
- **Location:** `app/admin/menu/page.tsx:12`; `app/admin/menu/actions.ts:8`
- **What can happen:** The admin page lists all products of all cafes with a Save button, and the update goes through.
- **Path:** admin form → role check only (`page.tsx:10`) → update filtered by product `id` alone (`actions.ts:8`).
- **Evidence:** `cafe_id` is never read or compared. This matters as soon as there is a second cafe.
- **Fix:** Filter both the list and the update by the `cafe_id` from the signed-in user's profile (after fixing the role and cafe self-update above).

### [Low] No security headers configured (A02)
- **Location:** repository root (there is no `next.config.*`); `proxy.ts`; `api/Program.cs`
- **What can happen:** Nothing in the code limits what an injected script can do or prevents framing. Your hosting may add some headers.
- **Evidence:** No CSP, HSTS, `nosniff`, `Referrer-Policy` or `frame-ancestors` is set in the code. Live headers were not checked.
- **Fix:** Add them in `next.config` or at the host, starting with a short HSTS duration.

### [Low] Dependencies are not pinned (A03)
- **Location:** `package.json:4-5`; `api/CafeApi.csproj:8-9`
- **What can happen:** Each install can pull different, untested or compromised releases.
- **Evidence:** Most npm packages are `*`, there is no lockfile, and NuGet versions float (`8.0.*`).
- **Fix:** Set real version ranges, commit lockfiles and use `npm ci` and locked NuGet restore in CI.

## For you to check
- Whether the seeded admin account exists in the live Supabase project, and whether public sign-up is enabled.
- Live RLS policies, grants and function permissions, which can differ from the migration. Also Storage buckets and Realtime channels (none are defined here).
- The .NET API uses tables (`Staff`, `Products`) that the Supabase migration does not create. Its schema and database role are not in the repository. If it is replacing Supabase, map every RLS rule to an API check; today the API has no cafe filtering.
- The JWT signing key: it should be long, random and supplied from a secret store.
- Whether the .NET target (`net8.0`) and the framework versions you deploy are still supported and patched.
- Login rate limits, two-factor authentication for admins and for hosting, Git, DNS, Supabase and email accounts.
- Backups, a tested restore, and who is alerted about unexpected changes. The code has no audit logging for price changes, deletions or payments.
- Privacy notice and retention period for customer names and phone numbers.

## Checked and not checked

**Checked:** all project source and configuration files; secret and risky-pattern searches in the working tree and Git history (no private or service keys matched); the database findings on a local PostgreSQL copy, which was removed afterwards. No project files were changed.

**Not checked:**
- `gitleaks` is not installed, so only pattern searches were used.
- `npm audit` was not run (no lockfile, no network use). Package and framework advisories: **not verified**.
- `dotnet` is not installed, so the API was not built or run. The Next.js app was not built or run.
- No live site, response headers, dashboards or production database.
- OWASP ASVS and WSTG requirement numbers are not cited because they were not verified at the source.
