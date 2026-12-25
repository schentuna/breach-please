<p align="center"><img src="assets/banner.svg" alt="Breach Please: a security review skill for web projects" width="100%"></p>

**Breach Please** is a security review skill for Claude. It checks your web project while you design, code or launch it, and reports every problem with its location, evidence and fix.

## Why?

Long security checklists hide the real problem. This skill asks one question about every candidate finding:

**Who, with what input, reaches what?** No answer, no finding.

## Install

**Claude Code**

```bash
claude plugin marketplace add schentuna/breach-please
claude plugin install breach-please@schentuna
```

<details>
<summary>Manual install</summary>

```bash
git clone https://github.com/schentuna/breach-please.git
mkdir -p ~/.claude/skills
cp -r breach-please/skills/breach-please ~/.claude/skills/
```

</details>

**Claude app:** zip the `skills/breach-please` folder and upload it as a skill.

## Use

```text
Do a security review of this project
Is this API safe?
Check this before I launch
Review my Supabase policies
```

The skill is written in English. Reports follow your language.

## What it checks

| Area | Example checks |
|---|---|
| Every project | Leaked keys, default passwords, packages, XSS, security headers |
| APIs and databases | Authorization, SQL injection, mass assignment, path traversal, SSRF, CSRF, webhook signatures |
| Supabase and multi-tenancy | RLS, policies, role escalation, function permissions, tenant isolation |
| ASP.NET Core and Postgres | Open endpoints, JWT validation, `FromSqlRaw`, dynamic `EXECUTE`, database roles |
| Next.js | Server Actions, `proxy.ts`, data sent to the browser, CSP |
| Payments and business rules | Prices sent by the browser, ignored errors, skipped steps |
| AI and agents | Prompt injection, tool permissions, cost limits |
| Moving off a hacked site | Hidden spam, old accounts, DNS |

It skips anything your project does not have. A static site gets no SQL injection warning.

## How it works

- **Loads only what it needs.** `SKILL.md` holds the main flow. Checks for Supabase, ASP.NET Core, Next.js, payments and AI live in `references/` and are read only when your project uses them.
- **Traces the path.** A High or Critical finding must show the way from the entry point, through the guards, to the query or command, with file and line numbers.
- **Says what it did not check.** Other stacks, such as Django, Spring or Go, get the general server checks, and the report says so.

## Example finding

```markdown
### [High] One cafe can read another cafe's orders (A01, CWE-639)
- **Location:** lib/orders.ts:21
- **What can happen:** Any signed-in user can change the id in the URL
  and see another business's order.
- **Path:** app/api/orders/[id]/route.ts:9 takes the id → proxy.ts:12 checks
  only that a session exists → lib/orders.ts:21 runs the query
- **Evidence:** The query filters only by `id`.
- **Fix:** Add a `tenant_id` filter taken from the session.
```

This example is fictional.

## Benchmark

[`benchmark/`](benchmark/) has two demo apps with 16 planted vulnerabilities and 8 traps, plus a safe static site. One command runs the skill on all of them and lists the reference files it read.

On 2026-12-25, Haiku, Sonnet and Opus each found 12 of 12 problems in the first app, and Opus found 4 of 4 in the second, with no false alarms. These are single runs on apps built around the skill's own checks, so read the [limits](benchmark/README.md#results) and a [full example report](benchmark/reports/2026-12-25/cafe-app.md).

## Standards

[OWASP Top 10:2025](https://top10.owasp.org/2025/) · [ASVS 5.0.0](https://owasp.org/www-project-application-security-verification-standard/) · [WSTG](https://owasp.org/www-project-web-security-testing-guide/) · [API Security Top 10:2023](https://owasp.org/API-Security/editions/2023/en/0x11-t10/) · [LLM Top 10 2026](https://genai.owasp.org/resource/owasp-genai-llm-top-10-2026/) · [CWE](https://cwe.mitre.org/)

## Limits

- It does not replace a penetration test or a formal audit, and it does not certify compliance.
- Use it only on your own projects or on systems you have permission to test.
- The project is new. If a check is wrong or missing, open an issue, but never post real keys or customer data.

Not affiliated with OWASP or MITRE.

## License

[MIT](LICENSE)
