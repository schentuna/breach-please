# Security review: Example Bakery

**Decision:** Ready to launch. The project is a single static page, and I found no exploitable problem in its code or Git history. Hosting and accounts could not be seen from the code and are listed below.

## Scope

- **Type:** static HTML, one file (`index.html`, 15 lines). No JavaScript, server, build step, packages, login or payments.
- **What is valuable:** the site's content, reputation and domain. No personal data is collected.
- **Inputs:** none. There are no forms, URL parameters, uploads, APIs or third-party resources. The only link is the in-page anchor `#content` (`index.html:9`).

## Findings

None.

## For you to check

The code cannot show these:

- **Accounts:** two-factor authentication, individual logins and least privilege for the domain registrar, DNS, hosting, Git and email. For a site like this, a stolen account is the most realistic way to deface it.
- **Published files:** make sure the host serves only `index.html`, not the `.git` folder. The history holds no secrets today, but later commits could.
- **HTTPS and headers:** serve the site over HTTPS, and set these at the host if it allows it: HSTS (start with a short duration), `X-Content-Type-Options: nosniff`, `Referrer-Policy` and a CSP. This is optional hardening, since the page has no scripts or inputs. A suitable CSP is `default-src 'none'; style-src 'sha256-...'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-ancestors 'none'`. The hash is needed for the inline `<style>` block at `index.html:6`.
- **Recovery:** keep a copy of the repository somewhere other than the host, and decide who would notice an unexpected change.

## Checked and not checked

**Checked**

- The full content of `index.html`: scripts, unsafe HTML, external links, third-party resources, forms, credentials and personal data. The phone number is the business's public contact line.
- Git history: one commit (`211cc75`) on one branch, containing only `index.html`. No stashes, no dangling objects reported by `git fsck`, no remote and no credentials in the local Git config.

**Not checked**

- Live site, response headers, TLS and DNS: no address was provided.
- `gitleaks`: not installed. The whole file and its only commit were read directly instead.

**Not applicable**

- `npm audit`, lockfile and framework version: there are no packages or framework.
- Server, database, Supabase, payments, AI, Next.js, ASP.NET Core and hacked-site checks: the project has none of these, and nothing in it indicates that it replaces a hacked site.

This review covers only the scope above. It is not a certificate or compliance document.
