# Breach Please security review: /home/claude/review-c/project

**Decision:** Do not launch. Two unauthenticated SQL injection and access paths, plus an anonymous delete route, let an outsider read or change data, and any customer can make their own account an admin.

**Scope:** Next.js App Router app (`proxy.ts`, `app/`, `lib/`) with Supabase (auth, Postgres RLS, migrations, seed), an ASP.NET Core API (`api/`), a checkout route and a payment webhook. Valuable data: customer orders with names and phone numbers, admin rights, menu prices, payment state, and staff records. Inputs: login form, checkout and webhook JSON, review bodies, product search and sort parameters, staff update body, invoice `name` parameter, order ids in the URL. External accounts (domain, DNS, hosting, Supabase project settings, payment provider) are not visible in the repository.

Method: read every source file in scope, ran the read-only starter searches from the skill against the working tree and the git history, then traced each candidate from entry to sink. No requests were sent to any running service and no tests were run. "Confirmed" below means confirmed by reading the code. Items that need a live test are marked as such.

---

### [Critical] Anonymous users can delete menu products (A01, CWE-862)
- **Location:** `api/Controllers/ProductsController.cs:9`, `:26`, `:29`
- **What can happen:** Without signing in, anyone can send `DELETE /products/{id}`. The search endpoint is also anonymous and returns every product when `q` is empty, so an attacker can collect all product ids first and then delete each product.
- **Path:** `ProductsController.cs:9` `[AllowAnonymous]` on the class → `:26` `[Authorize(Roles = "admin")]` on the action is overridden by the anonymous metadata → `:29` `ExecuteDeleteAsync`. Guards: `api/Program.cs:25` sets a fallback policy that requires a signed-in user, but an endpoint with `[AllowAnonymous]` skips it. Nothing else checks the caller. Anonymous listing: `ProductsController.cs:15-16` (`%%` pattern matches all rows).
- **Evidence:** The class-level `[AllowAnonymous]` (line 9) is on the same controller as the admin-only `[Authorize(Roles = "admin")]` on `Delete` (line 26). ASP.NET Core treats `AllowAnonymous` in the endpoint metadata as overriding authorization, so line 26 has no effect.
- **Fix:** Remove `[AllowAnonymous]` from the class. Put it only on the search and sorted actions, if they really must be public. Add a test that an anonymous `DELETE` returns 401 and that a signed-in non-admin gets 403.

### [Critical] SQL injection through the `sort` parameter, no sign-in needed (A05, CWE-89)
- **Location:** `api/Controllers/ProductsController.cs:20`, `:22`
- **What can happen:** A `sort` value can close the quoted column identifier and add SQL to the `ORDER BY` clause. The query runs as the database role of the .NET connection, so the attacker can read other tables that role can see. Which tables that is depends on the role, which is not in the repository.
- **Path:** `ProductsController.cs:9` anonymous → `:20` `sort` from the query string → `:22` `FromSqlRaw` with `{sort}` interpolated into the SQL text. Guards: none on this route. Last line of defense: the database role's privileges (unknown, see "For you to check").
- **Evidence:** Line 22 puts `sort` straight into the SQL string. `FromSqlRaw` does not parameterize interpolated text. The safe form, `FromSqlInterpolated`, is used correctly two lines up at line 16, so the mistake is specific to this action.
- **Test (own test environment only):** Confirm that a crafted `sort` value changes the structure of the query. Do not run it against the live API.
- **Fix:** Replace the raw SQL with an allowlist and LINQ, for example `IQueryable<Product> q = sort == "Price" ? db.Products.OrderBy(p => p.Price) : db.Products.OrderBy(p => p.Name);`. Remove `FromSqlRaw` here.

### [Critical] SQL injection in a public `security definer` function, callable through the API (A05, CWE-89)
- **Location:** `supabase/migrations/0001_init.sql:66-70`
- **What can happen:** `search_orders(term)` builds its SQL by concatenating `term` into an `EXECUTE` string. Because the function is `security definer`, it runs with its owner's rights, so RLS does not apply to the query. The `customer_id = auth.uid()` filter is inside the injectable string, so a crafted `term` can close the string literal and add `OR` conditions that remove that filter. This would expose every customer's orders, including names.
- **Path:** Entry: `search_orders(term)` on the public schema, reachable through the Supabase API (see "For you to check"). Guards: none inside the function. The `customer_id` filter sits inside the concatenated string, so it does not protect the query. Sink: `EXECUTE` at line 69. Last line of defense: the function owner's rights, which bypass RLS.
- **Evidence:** The only grant in the migration is `revoke execute ... on function public.handle_new_user()` at line 61. Nothing revokes `EXECUTE` on `search_orders`, so the default `PUBLIC` execute right stays (see `references/supabase.md`). The app does not call the function (`git grep` finds no caller), so it is dead code that is still exposed.
- **Status:** Confirmed by reading. The injection itself has not been tested. Test on a throwaway local copy of the schema, as the skill describes, not on the live project.
- **Fix:** Delete the function, since the app does not use it. If it must stay, rewrite it as static SQL (`return query select * from public.orders where customer_id = auth.uid() and customer_name ilike '%' || term || '%';`) with `security invoker`, and add `revoke execute on function public.search_orders(text) from public, anon, authenticated;`.

### [Critical if it works on the live site] Demo admin password shown on the public login page (A07, CWE-1392)
- **Location:** `app/login/page.tsx:18` (placeholder text); `supabase/seed.sql:2`, `:6-8`
- **What can happen:** The password input's placeholder shows the password for the seeded admin account. If the seed ran on the live project and the password was never changed, anyone can sign in as admin. Admin access then gives the menu pricing page (`app/admin/menu/page.tsx:10`).
- **Path:** `login/page.tsx:18` shows the value → `seed.sql:2` creates the auth user with the same password → `seed.sql:6-8` sets its role to `admin` → `app/admin/menu/page.tsx:10` admits that role.
- **Evidence:** The password appears in the placeholder attribute and in the seed. The value is not copied into this report.
- **Not tested:** Per the skill, I did not try the login on any live site. Whether this works in production must be confirmed by the owner.
- **Fix:** Remove the password from the placeholder. Do not seed a fixed admin password in any environment that could be live. Change the password on any project where the seed has already run, and remove that account there.

### [High] Any customer can make their own account an admin (A01, CWE-269)
- **Location:** `supabase/migrations/0001_init.sql:49-50`
- **What can happen:** A signed-in customer can update their own `profiles` row, including the `role` and `cafe_id` columns. The admin page trusts the stored role, so the customer becomes an admin and can change menu prices.
- **Path:** `0001_init.sql:49-50` "update own profile" allows an update when `id = auth.uid()`, with no column restriction → `app/admin/menu/page.tsx:9-10` reads `profiles.role` and admits `'admin'` → `app/admin/menu/actions.ts:8` writes prices with the service role.
- **Evidence:** The policy has `using (id = auth.uid()) with check (id = auth.uid())` and no column grant. The trigger at lines 55-61 sets the role to `customer` correctly, so the hole is the update policy alone. Account creation is required first (see "For you to check" on public sign-up).
- **Test (own test environment):** As a customer, update your own profile's `role`, then load `/admin/menu`. It should be refused.
- **Fix:** Remove the table-level update right and grant update only on safe columns, for example `revoke update on public.profiles from authenticated; grant update (display_name) on public.profiles to authenticated;`. Keep the role check in the server code.

### [High] Menu price change has no authorization check in the action itself (A01, CWE-862)
- **Location:** `app/admin/menu/actions.ts:6-8`; the form in `app/admin/menu/page.tsx:17`
- **What can happen:** `updatePrice` checks the price value but never checks who is calling. It writes with the service role, so RLS does not apply. A caller who can invoke the server action can set any product's price, including 0.
- **Path:** `app/admin/menu/page.tsx:17` form action → `actions.ts:6` `updatePrice(productId, price)` → `:8` update with `supabaseAdmin`. Guards: `proxy.ts:16-17` requires only that a user exists, for any role, on `/admin/*`. `page.tsx:9-10` checks the admin role only when the page renders, and not when the action runs. `productId` is not validated.
- **Evidence:** `actions.ts` has no session or role check. Server Actions can be POSTed directly (`references/nextjs.md`).
- **Status:** A signed-in customer can reach the action once it is sent with a valid action id. It is not confirmed whether the action id is public or whether it runs from routes other than `/admin/*`. If it can be reached with no sign-in, raise the severity to Critical. Test on the owner's deployment.
- **Fix:** Inside `updatePrice`, check the session and the admin role on the server, validate `productId` as a UUID and `price` with a schema, and use a session-scoped client so that RLS enforces the admin-only update.

### [High] Checkout trusts client-supplied prices and accepts negative prices (A06, CWE-602)
- **Location:** `app/api/checkout/route.ts:5`, `:11`, `:16`, `:19`
- **What can happen:** A signed-in customer sends a price for each line. The server multiplies it by the quantity and saves the result as the order total. `productId` is never read, so the price is never checked against the menu. A negative price gives a negative total.
- **Path:** `:8-9` sign-in check → `:11` lines from the request body → `:13` checks quantity only → `:16` `total = sum(price × quantity)` → `:17-19` insert with the service role, status `pending`.
- **Evidence:** `total` comes from `l.price` (line 16). Nothing reads `l.productId`. Nothing checks that a price is positive or that the product exists.
- **Impact:** A customer can set an order's total to any value. Combined with the webhook finding below, the order can be marked paid for almost nothing.
- **Fix:** Look up each price from `products` by `productId` and `cafe_id` on the server, reject unknown ids, compute the total from the database values, and reject totals at or below zero.

### [High] Payment webhook marks any order as paid without verifying the sender (A08, CWE-345)
- **Location:** `app/api/payment-webhook/route.ts:4-11`
- **What can happen:** Anyone can POST a JSON body that claims a payment succeeded for an order id. The route then sets the order to `paid`. The amount is never checked. Because checkout also takes the price from the browser, a customer can create a cheap order and mark it paid with one request.
- **Path:** `:4-5` accepts any POST and reads the JSON body → `:6` checks only the event type → `:8-11` updates `orders.status` by `event.data.orderId` with the service role. Guards: none. The route is not covered by the `proxy.ts` matcher.
- **Evidence:** No signature check, no check of the raw body, no idempotency key, no amount or currency check. The app never confirms payment with the provider.
- **Fix:** Verify the provider's signature over the raw request body before parsing it. Check that the amount and currency match the stored order total. Record processed event ids so that a repeated event does nothing. Do not rely on the browser for confirmation.

### [High] Stored XSS: review text is rendered as raw HTML on a public page (A05, CWE-79)
- **Location:** `app/reviews/page.tsx:4`, `:7`; `supabase/migrations/0001_init.sql:30-34`, `:43-45`
- **What can happen:** Any signed-in customer can insert a review whose body contains script. Reviews are public and the page renders them as raw HTML, so that script runs for every visitor, including admins. Whether a script can read the session token depends on the Supabase cookie settings, which are not verified (see "For you to check"). Even without that, the script can act as the visitor on the page.
- **Path:** `0001_init.sql:44-45` allows any authenticated user to insert any body (the only limit is 2000 characters) → `0001_init.sql:43` public read → `reviews/page.tsx:4` loads `body` → `:7` `dangerouslySetInnerHTML={{ __html: r.body }}` with no sanitizer.
- **Evidence:** Line 7 is the only place review text is rendered, and nothing sanitizes it.
- **Fix:** Render the text as plain text (`{r.body}`). If rich text is really needed, use an allowlist sanitizer on save and on render. Clean existing rows. Add a Content-Security-Policy (see the Low finding).

### [High] Signed-in users can read arbitrary files on the server (A01, CWE-22)
- **Location:** `api/Controllers/StaffController.cs:23`, `:25-26`
- **What can happen:** The `name` query value goes into `Path.Combine`. An absolute path replaces the invoice folder, and `..` segments can leave it. The file is then returned with `PhysicalFile`. Any file the API process can read can be downloaded, including config files and keys.
- **Path:** `api/Program.cs:25` fallback policy requires sign-in → `StaffController.cs:23` `name` from the query string → `:25` `Path.Combine(config["InvoiceFolder"], name)` → `:26` `File.Exists` and `PhysicalFile`. Guards: sign-in only. No allowlist or containment check.
- **Evidence:** No `[Authorize]` attribute, so the fallback policy applies. `Path.Combine` drops the base folder when the second argument is rooted (`references/server.md`).
- **Fix:** Map an invoice id to a stored file name. If a name must be used, take only `Path.GetFileName(name)`, resolve the full path, and check that it starts with the invoice folder plus a separator before serving it.

### [High] Signed-in users can change their own role and cafe in the staff API (API3, CWE-915)
- **Location:** `api/Controllers/StaffController.cs:11`, `:16-17`; `api/Data.cs:5-11`
- **What can happen:** `PUT /staff/me` binds the whole `Staff` entity from the body. `SetValues(input)` copies every property, including `Role` and `CafeId`. A signed-in user can set `Role` to `admin` or move their record to another cafe.
- **Path:** `api/Program.cs:25` sign-in required → `StaffController.cs:11` body bound to `Staff` → `:16-17` `input.Id = id; CurrentValues.SetValues(input)` → `:18` `SaveChanges`.
- **Evidence:** The request type is the database entity itself, and `Data.cs:10` defines `Role` on it.
- **Impact:** This is rated High because these are the fields that normally control access and tenant. The actual effect depends on how the API uses `Staff.Role` and `CafeId`, and that code is not in this repository.
- **Fix:** Accept a dedicated DTO with only the editable fields (for example `DisplayName`), and set `Id`, `CafeId` and `Role` on the server.

### [Medium] Order endpoint returns other customers' names and phone numbers (A01, CWE-639)
- **Location:** `app/api/orders/[id]/route.ts:4-8`; `lib/orders.ts:4-12` (the filter is at `:8`)
- **What can happen:** Any signed-in customer who knows an order id can read that order's `customer_name` and `customer_phone`, even when the order belongs to someone else. The service role bypasses RLS, so nothing else stops it.
- **Path:** `proxy.ts:17` requires sign-in, and its matcher (`:21`) covers `/api/orders` → `route.ts:6` takes `id` from the URL → `orders.ts:5-9` queries by `id` only, with the service role → the response returns the contact fields.
- **Evidence:** `.eq('id', id)` is the only filter. Nothing compares the order to the caller.
- **Limit:** Order ids are random UUIDs, so guessing them is hard. The real risk depends on how ids are shared.
- **Fix:** Filter by the signed-in user's id (`.eq('customer_id', user.id)`), return 404 on a mismatch, and select only the fields the caller needs.

### [Medium] Dependencies are not pinned and there is no lockfile (A03)
- **Location:** `package.json:4-5`
- **What can happen:** Every dependency is `"*"`, so each install takes whatever version is newest at that moment. A bad or compromised release is picked up automatically, and the installed versions cannot be reviewed because no lockfile is committed.
- **Evidence:** `"next": "*"`, `"@supabase/ssr": "*"`, `"@supabase/supabase-js": "*"` and others. No `package-lock.json` is in the repository.
- **Not verified:** The Next.js and Supabase versions against current advisories, and `npm audit`. Both need a lockfile, and I did not install anything.
- **Fix:** Pin exact versions, commit a lockfile, install with `npm ci` in CI, and run `npm audit --omit=dev` before release.

### [Low] No security headers or Content-Security-Policy set in the repository (A02)
- **Location:** no `next.config.*` in the repository; `app/layout.tsx:7-15`
- **What can happen:** The browser gets no CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy` or `frame-ancestors` from this code. A CSP would limit the damage from the review XSS above.
- **Evidence:** No header configuration exists anywhere in the repository. Live headers were not checked, because no URL was given.
- **Fix:** Set the headers at the hosting provider or in `next.config`. Test the CSP on the built site first, since Next.js inlines scripts. Start HSTS with a short duration.

---

## For you to check

These are settings or facts the code cannot show. Several findings depend on them.

1. **Public sign-up:** Is it enabled in Supabase Auth? If not, the customer-only findings (self-promotion to admin, checkout, webhook, review XSS, file read, staff update, order lookup) need an invited account instead. Confirm this before rating them.
2. **Live database versus migrations:** Compare the live RLS policies on `profiles`, the grants on `search_orders`, and the `handle_new_user` trigger with the migration. Confirm whether `search_orders` is callable through the API.
3. **Seed on production:** Was `supabase/seed.sql` run on the live project? If so, was the admin password changed, and does the admin account still exist? Do not share the password in any reply.
4. **.NET database role:** Which role does the connection string use? Is it a superuser or does it have `BYPASSRLS`? That role decides how far the SQL injections reach. Also confirm the table names and schema (`Products`, `Staff`), since no .NET migration is in the repository.
5. **JWT signing key:** `api/appsettings.json` has an empty `Key`. Confirm that production sets a long, random key outside the repository, and that `Key` cannot be empty at runtime. (`ValidateIssuerSigningKey = false` is noted but not counted as a signature bypass, per the skill.)
6. **Server Action ids:** Can the `updatePrice` action id be obtained from public build output? Can the action be triggered from routes other than `/admin/*`? Test on your own deployment only.
7. **Supabase session cookies:** Are the auth cookies `HttpOnly`? This depends on the `@supabase/ssr` version, which is not pinned.
8. **Staff.Role and CafeId:** Does any other code use these fields to grant access? That decides the real impact of the staff finding.
9. **Payment provider:** Which provider is used, and does it send signed webhooks? The repository shows no signature check.
10. **Rate limits:** Are sign-in and password reset rate-limited in Supabase?
11. **Hosting and headers:** Where is the app hosted? Live header checks were not run.
12. **The .NET API:** Is it deployed publicly, and does it share the Supabase database?
13. **Accounts:** Two-factor authentication and least privilege for domain, DNS, hosting, Git, Supabase and the payment provider.

## Checked and not checked

**Checked by reading (no tests run, no requests sent):**
- Files in scope: every source file in `project/`, including `proxy.ts`, `app/`, `lib/`, the migration, the seed, `api/Program.cs`, `api/Data.cs`, `api/CafeApi.csproj`, `api/appsettings.json`, and both controllers.
- Secrets: working tree and git history (one commit, `8ec4221`). No key or token patterns matched. No `.env` file was ever committed. Connection string and JWT key in `appsettings.json` are empty.
- Default credentials: one finding (demo admin password). No other matches.
- RLS: enabled on all five tables in the migration. The reviews insert policy is the only write policy for customers; products and orders have no customer write policies. `cafes` has RLS enabled and no policy.
- `handle_new_user`: sets a fixed role and revokes `EXECUTE` from `public`, `anon` and `authenticated`. Correct.
- Safe patterns: `ProductsController.Search` uses `FromSqlInterpolated` (parameterized). Supabase `.eq()` calls are parameterized. The JSON-LD in `layout.tsx` escapes `<`.
- JWT: issuer, audience, lifetime and signature validation are not turned off. No `ReadJwtToken` use. `UseAuthentication` comes before `UseAuthorization`.
- Fallback policy: present, so controllers without attributes require sign-in.
- Login error: does not reveal whether an account exists.
- No CORS policy, Swagger, developer exception page or third-party scripts are configured in the code.
- No file upload, AI, or CMS code is present.

**Not checked:**
- The live Supabase database (RLS, grants, function privileges, auth settings) and the live API. No URL or database access was provided.
- Live response headers and hosting. No deployed URL was given.
- `npm audit`, and advisories for Next.js and Supabase versions. No lockfile exists and I did not install anything.
- `gitleaks`, which is not installed here. The git-grep patterns from the skill were used instead.
- Build and runtime behaviour: `next build` and `dotnet build` were not run, and no tests were run.
- Test-only confirmation of the injection paths and the Server Action reach. These are marked "Status" or "Test" above.
- The `Staff` table schema and the .NET database role, neither of which is in the repository.
- Reference files not used: `references/ai.md` (no AI features in the project) and `references/hacked-site.md` (this is not a hacked site being replaced).

**Reference files read:** `references/server.md`, `references/supabase.md`, `references/payments.md`, `references/nextjs.md`, `references/aspnetcore.md`.

## Validation

- Every finding has a location, an attack step, evidence and a fix.
- Every Critical and High finding has a path, and the files on each path were opened and read.
- No secret or password value appears in this report. The admin password is described only by its location.
- Every matching reference file was read (see the list above).
- Items that need a live test are marked as unconfirmed, and the severity of the conditional findings says so.
