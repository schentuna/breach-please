# Security review: cafe-app

**Decision:** Do not launch. Anyone on the internet can read and change the Supabase database through one function, and separate flaws expose the .NET database, payments and admin pricing.

**Scope:** the whole repository at commit `8212afb`: a Next.js app with Supabase (accounts, orders, payment webhook, multiple cafes) and an ASP.NET Core API with EF Core and Postgres. This was a source review plus a throwaway local Postgres 16 test of the migration. No live system was contacted and no project file was changed.

| # | Severity | Finding |
|---|---|---|
| 1 | Critical | SQL injection in `search_orders` opens the Supabase database to anonymous callers |
| 2 | Critical | SQL injection in the public `/products/sorted` endpoint |
| 3 | Critical if active in production | Admin demo password shown on the public login page |
| 4 | High | Anyone can delete products: `[AllowAnonymous]` cancels the admin check |
| 5 | High | Any user can make themselves admin in `profiles` |
| 6 | High | Anyone can mark an order as paid: the webhook is not verified |
| 7 | High | The customer chooses the price at checkout |
| 8 | High | Any signed-in user can read another customer's order |
| 9 | High | Stored XSS in public reviews |
| 10 | High | The invoice endpoint returns any file the API can read |
| 11 | High | Staff can change their own role and cafe |
| 12 | High | The price update has no authorization check and no cafe limit |
| 13 | Medium | Package versions are not pinned and there is no lockfile |
| 14 | Low | No security headers are set in the repository |

## Findings

### [Critical] 1. SQL injection in `search_orders` opens the Supabase database to anonymous callers (A05, CWE-89)
- **Location:** `supabase/migrations/0001_init.sql:66-71`
- **What can happen:** Someone with no account takes the public anon key from the login page's JavaScript and calls the `search_orders` RPC with a crafted `term`. They can read every order with names and phone numbers, and change rows, for example mark orders as paid or set a profile's role.
- **Path:** the `term` argument of the public RPC (`0001_init.sql:66`) → no guard: nothing revokes the default `EXECUTE` right, unlike line 61 for the other function → `term` is concatenated into `EXECUTE` (`:69-70`) → RLS on `orders` (`:39`, `:52`) does not help, because the function is `security definer` (`:67`) and runs as its owner
- **Evidence:** In a local copy of the migration, the `anon` role got 0 orders from the table directly and 0 from a normal search. With an injected term it got another customer's name and phone. A second injected term changed an order's status to `paid`. A third read emails and password hashes from a stand-in `auth.users` table; on the real project that last result depends on what the function's owner may read.
- **Fix:** No dynamic SQL is needed. Use the caller's own rights and remove anonymous access:
  ```sql
  create or replace function public.search_orders(term text) returns setof public.orders
  language sql stable security invoker set search_path = '' as $$
    select * from public.orders
    where customer_id = auth.uid() and customer_name ilike '%' || term || '%'
  $$;
  revoke execute on function public.search_orders(text) from public, anon;
  grant execute on function public.search_orders(text) to authenticated;
  ```
  If this migration has already been deployed, put the fix in a new migration and check the logs for past calls.

### [Critical] 2. SQL injection in the public `/products/sorted` endpoint (A05, CWE-89)
- **Location:** `api/Controllers/ProductsController.cs:22`
- **What can happen:** Without signing in, a caller closes the quoted column name in `sort` and adds their own SQL. They can read data the API's database role can reach, and possibly change it if that role has write access.
- **Path:** `GET /products/sorted?sort=` (`ProductsController.cs:19-20`) → `[AllowAnonymous]` (`:9`) cancels the fallback policy (`Program.cs:24-25`), and `sort` is not validated → `FromSqlRaw($"... order by \"{sort}\"")` (`:22`) → the privileges of the database role, which are not visible in the repository
- **Evidence:** The string is built before EF Core sees it, so nothing becomes a parameter. The surrounding double quotes are not escaped. Running the resulting query shape in local Postgres with an added sort expression returned a value from a different table in the error message. The API itself was not run. By contrast, `Search` (`:16`) uses `FromSqlInterpolated` and is parameterized correctly.
- **Fix:** Map the value to an allowlist and drop raw SQL:
  ```csharp
  var query = sort switch
  {
      "Name"  => db.Products.OrderBy(p => p.Name),
      "Price" => db.Products.OrderBy(p => p.Price),
      _ => null
  };
  return query is null ? BadRequest() : Ok(await query.ToListAsync());
  ```
  Also connect with a role limited to the tables the API needs.

### [Critical if active in production] 3. Admin demo password shown on the public login page (A07, CWE-1392)
- **Location:** `app/login/page.tsx:17-18`, `supabase/seed.sql:2` and `:6-8`
- **What can happen:** A visitor reads the email and password from the form's placeholders and signs in as admin.
- **Path:** `/login` is public and not covered by the proxy (`proxy.ts:21`) → the placeholders match the seeded account (`seed.sql:2`) → that account gets the `admin` role (`seed.sql:6-8`)
- **Evidence:** The same email and password appear in both files. The value is not repeated here. **Not confirmed:** whether the seed was ever run on the live project, and whether the seeded row is complete enough for Supabase Auth to accept it. The login was not tried. If the account does not exist in production, this is Low.
- **Fix:** Replace the placeholders with neutral text, and generate the local seed password outside the repository. If the account exists in production, delete it or change its password, end its sessions and review its activity.

### [High] 4. Anyone can delete products: `[AllowAnonymous]` cancels the admin check (A01, CWE-862)
- **Location:** `api/Controllers/ProductsController.cs:9`, `:25-31`
- **What can happen:** Without signing in, a caller lists product ids from the public search endpoint and deletes the products one by one, for every cafe.
- **Path:** `DELETE /products/{id}` (`:25`) → `[Authorize(Roles = "admin")]` (`:26`) is ignored because the controller has `[AllowAnonymous]` (`:9`), which also cancels the fallback policy (`Program.cs:24-25`) → `ExecuteDeleteAsync` filtered only by id (`:29`)
- **Evidence:** ASP.NET Core skips authorization when `[AllowAnonymous]` is present at any level of the endpoint. `Search` returns whole `Product` entities, including `Id`.
- **Fix:** Remove `[AllowAnonymous]` from the controller and put it only on `Search` and `Sorted`. Add a cafe filter to the delete. Because `MapInboundClaims = false` (`Program.cs:15`), also set `RoleClaimType` to the claim name your tokens use, otherwise real admins may be refused once the check works.

### [High] 5. Any user can make themselves admin in `profiles` (A01, CWE-269)
- **Location:** `supabase/migrations/0001_init.sql:49-50`
- **What can happen:** A signed-in customer sends an update for their own profile with `role: 'admin'`. The admin menu then opens and they can change prices. They can also set their own `cafe_id`.
- **Path:** a direct Supabase API update to `profiles` → the policy checks only `id = auth.uid()` (`:49-50`), and the `check` on `role` (`:10`) allows `admin` → `app/admin/menu/page.tsx:9-10` trusts that column → `actions.ts:8` writes with the service role
- **Evidence:** In the local copy, the `authenticated` role changed its own role to `admin`. The test used Supabase-style default table grants; the migration sets no narrower ones.
- **Fix:**
  ```sql
  revoke insert, update on public.profiles from anon, authenticated;
  grant update (display_name) on public.profiles to authenticated;
  ```
  Then check existing profiles for unexpected admins.

### [High] 6. Anyone can mark an order as paid: the webhook is not verified (A08, CWE-345)
- **Location:** `app/api/payment-webhook/route.ts:5-11`
- **What can happen:** A customer creates an order, receives its id from checkout, and posts a fake `payment.succeeded` event with that id. The order becomes paid without any payment.
- **Path:** `POST /api/payment-webhook` (`:4-5`) → no signature check, and the proxy does not cover this path (`proxy.ts:21`) → `update({ status: 'paid' })` by order id (`:8-11`) → the service role bypasses RLS (`lib/supabase-admin.ts:5`)
- **Evidence:** The body is parsed and trusted directly. Amount, currency and current status are not compared. `checkout/route.ts:20,23` returns the order id to the caller.
- **Fix:** Verify the provider's signature over the raw body (`await request.text()`) before parsing, and reject failures with 400. Update only when the amount and currency match the order and its status is `pending`. Store the event id with a unique constraint so repeats are harmless.

### [High] 7. The customer chooses the price at checkout (A06, CWE-602)
- **Location:** `app/api/checkout/route.ts:11-19`
- **What can happen:** A signed-in customer changes `price` in the request and creates an order for almost nothing, or with a negative total.
- **Path:** `POST /api/checkout` body (`:11`) → sign-in is checked (`:8-9`), but validation covers only quantity (`:12-13`) → `total` is calculated from `l.price` (`:16`) → inserted with the service role (`:17-19`); `orders.total` has no constraint (`0001_init.sql:26`)
- **Evidence:** `productId` is never looked up, `price` is never checked, and `cafeId` is not matched to the products. The TypeScript cast on line 11 does nothing at runtime.
- **Fix:** Accept only `productId` and `quantity`. Load the prices from `products` where `cafe_id` matches, reject missing products, and calculate the total on the server. Store the order lines, and add `check (total >= 0)`.

### [High] 8. Any signed-in user can read another customer's order (A01, CWE-639)
- **Location:** `lib/orders.ts:4-9`, `app/api/orders/[id]/route.ts:4-8`
- **What can happen:** A signed-in user who has another order's id gets that customer's name, phone, total and status.
- **Path:** `id` from the URL (`route.ts:5`) → `proxy.ts:16-17` checks only that a session exists → `getOrder` filters only by `id` (`lib/orders.ts:8`) → the service role bypasses the "customers read own orders" policy
- **Evidence:** Neither the route nor `getOrder` reads the current user. The ids are random UUIDs, so an attacker needs a leaked or shared id; finding 1 currently reveals all of them.
- **Fix:** Use `supabaseServer()` in `getOrder`, so the existing RLS policy applies. The route already returns 404 for no row. If cafe staff need access too, add a policy for their cafe.

### [High] 9. Stored XSS in public reviews (A05, CWE-79)
- **Location:** `app/reviews/page.tsx:7`
- **What can happen:** A signed-in customer saves a review containing an HTML event handler. It runs for every visitor to `/reviews`, can act as them, and can steal session cookies that scripts can read. If an admin visits, the attacker gets admin access.
- **Path:** a direct insert into `reviews` through the Supabase API → the policy checks only the author (`0001_init.sql:44-45`), and the column only its length (`:33`) → the public read policy (`:43`) → `dangerouslySetInnerHTML` (`reviews/page.tsx:7`)
- **Evidence:** No sanitizer exists in the code or in `package.json`, and no CSP is set. The local copy accepted a review containing an image tag with an event handler. It was not run in a browser.
- **Fix:** Show the review as text: `<article key={r.id}>{r.body}</article>`. If formatting is needed, use a maintained sanitizer on the server.

### [High] 10. The invoice endpoint returns any file the API can read (A01, CWE-22)
- **Location:** `api/Controllers/StaffController.cs:22-27`
- **What can happen:** Any user with a valid API token sends an absolute path or `../` as `name` and downloads files such as configuration with secrets. Even for real invoices, a user can fetch another cafe's file by name.
- **Path:** `GET /staff/invoices?name=` (`:22-23`) → the fallback policy checks only that the user is signed in (`Program.cs:24-25`); no role, owner or path check → `Path.Combine` (`:25`) → `PhysicalFile` (`:26`)
- **Evidence:** `Path.Combine` drops the base folder when the second part is absolute, and does not remove `../`. The impact is limited by the file permissions of the API process.
- **Fix:** Take an invoice id, look up the record with a filter for the caller's cafe, and use the stored path. As a second layer, resolve it with `Path.GetFullPath` and require it to start with the invoice folder plus a trailing separator.

### [High] 11. Staff can change their own role and cafe (API3, CWE-915)
- **Location:** `api/Controllers/StaffController.cs:11-18`
- **What can happen:** A signed-in staff member adds `role: "admin"` or another `cafeId` to the profile update, and it is saved.
- **Path:** `PUT /staff/me` body bound to the `Staff` entity (`:11`) → only sign-in is checked (`Program.cs:24-25`), and only `Id` is overwritten (`:16`) → `CurrentValues.SetValues(input)` (`:17`) → `SaveChangesAsync` (`:18`)
- **Evidence:** `Staff` includes `CafeId` and `Role` (`api/Data.cs:8,10`). The unauthorized write is clear from the code. What it opens depends on a part not in the repository: the API's role check reads the token, so confirm whether the token issuer or another service uses `Staff.Role` or `CafeId`. If nothing does, this is Medium.
- **Fix:** Accept `record UpdateMeRequest(string DisplayName)` and set only `staff.DisplayName`.

### [High] 12. The price update has no authorization check and no cafe limit (A01, CWE-862)
- **Location:** `app/admin/menu/actions.ts:6-8`, `app/admin/menu/page.tsx:12,17`
- **What can happen:** An admin of one cafe can change another cafe's prices from the normal page. A former admin, or any signed-in user who obtains the action's id, can also call the action directly.
- **Path:** the form action (`page.tsx:17`) → the role check is only in the page render (`page.tsx:7-10`), and the proxy checks only for a session (`proxy.ts:16-17`) → `updatePrice` checks only the number (`actions.ts:7`) → the service role updates by product id (`actions.ts:8`)
- **Evidence:** Neither the inline action nor `updatePrice` reads the current user. The product list on `page.tsx:12` has no cafe filter, although profiles and products both have a `cafe_id`. The direct call needs an action id, which normally appears only on the admin page. The cross-cafe change needs no such step.
- **Fix:** Inside `updatePrice`, call `getUser()`, load the profile's `role` and `cafe_id`, require `admin`, and add `.eq('cafe_id', profile.cafe_id)` to the update. Filter the list the same way. Fix finding 5 too, or this check can be bypassed.

### [Medium] 13. Package versions are not pinned and there is no lockfile (A03)
- **Location:** `package.json:4-5`, `api/CafeApi.csproj:8-9`
- **What can happen:** Each install can pull a different, even newly compromised, release into a build that holds the service role key. Nobody can tell which versions are deployed.
- **Evidence:** All npm runtime dependencies use `*`, the NuGet packages use `8.0.*`, and no npm or NuGet lockfile is tracked.
- **Fix:** Set real version ranges, commit `package-lock.json` and use `npm ci`. For .NET, enable `RestorePackagesWithLockFile` and restore in locked mode.

### [Low] 14. No security headers are set in the repository (A02)
- **Location:** repository-wide; there is no `next.config.*`, and `proxy.ts` sets none
- **What can happen:** There is no second layer against XSS such as finding 9, and the admin page may be framed by another site.
- **Evidence:** No CSP, HSTS, `nosniff`, `Referrer-Policy` or `frame-ancestors` in the code. The host may add some; this was not checked.
- **Fix:** Add the headers in `next.config` or at the host. Include `object-src 'none'`, `base-uri 'self'` and `frame-ancestors 'none'` in the CSP, and test it on the built site. Start HSTS with a short duration.

## Fix order

1. Findings 1 and 2, then 3 if the account is live.
2. Findings 4, 5 and 6.
3. The remaining High findings before launch, then 13 and 14.

If any of this is already live, treat findings 1, 2 and 10 as possible past exposure: review the logs, and replace secrets those paths could reach.

## For you to check

- **Demo admin:** does the account from `seed.sql` exist in the production project?
- **Live database:** do the live RLS policies, grants, functions, Storage buckets and Realtime channels match the migration?
- **API database role:** is it limited to the tables it needs, and not an admin role?
- **API tokens:** who issues them, which claim holds the role, and is the signing key long, random and outside the repository? The committed value is empty, which is correct.
- **.NET 8 support:** confirm with Microsoft that the `net8.0` target still receives security updates. This was not verified.
- **API hosting:** is it served only over HTTPS, and is the environment not set to Development?
- **Payments:** which provider is used, and does it charge the amount stored in the order?
- **Limits:** are there rate limits on login, checkout and the API, and spam protection for reviews?
- **Accounts:** two-factor authentication, individual accounts and least privilege for domain, DNS, hosting, Git, Supabase and the payment provider.
- **Recovery:** is there a backup, has a restore been tested, and who is alerted to unexpected changes?
- **Personal data:** orders hold names and phone numbers. Is there a privacy notice and a retention period?

## Checked and not checked

**Checked:** all 24 tracked files; the single-commit Git history for common key patterns and `.env` files (none found); authorization, injection, XSS, mass assignment, path traversal, secrets, webhook and payment flow; RLS policies and functions in a local copy.

**Looked at and not reported:**
- `ValidateIssuerSigningKey = false` (`Program.cs:20`) does not turn off signature validation.
- The JSON-LD in `app/layout.tsx:12` is static and escapes `<`.
- `ProductsController.Search` is parameterized.
- The public product policy is suitable for a menu, and the anon key is meant to be public.
- `handle_new_user` sets a fixed lowest role and its execute right is revoked.

**Not checked:**
- `npm audit` and framework advisories: there is no lockfile, so installed versions are unknown, and the review had no internet access. Versions are **not verified**.
- `gitleaks`: not installed. The pattern search used instead covers fewer key types.
- Built output and live headers: there was no build and no live address.
- Running apps: neither the Next.js app nor the .NET API was started. Those findings come from reading the code. The Postgres tests used a local copy with stand-ins for Supabase's roles, `auth.users` and `auth.uid()`, not the live database.

This review covers only the scope above. It is not a certificate or a compliance document.
