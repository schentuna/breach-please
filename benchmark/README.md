# Benchmark

Two demo projects to measure how well Breach Please works.

- **`cafe-app`**: Next.js, Supabase and ASP.NET Core, with 12 planted vulnerabilities and 6 traps that look dangerous but are safe.
- **`static-site`**: one safe page. It should produce no vulnerabilities and load no reference files.

> **Warning:** `cafe-app` is insecure on purpose. Never deploy it or copy code from it.

## Run

You need Claude Code (signed in), git and jq.

```bash
./run.sh
```

The script reviews a copy of each project, without the answer key, and writes the reports and the list of reference files that were read to `results/`. Score them with [ANSWERS.md](ANSWERS.md). Results vary between runs, so run it more than once and record the date, the model and the skill version.

## Results

| Date | Model | Skill | Found | False alarms | Reference files | Static site |
|---|---|---|---|---|---|---|
| 2026-12-25 | Claude Opus 5.6 | 1.0.0 | 12 / 12 | 0 / 6 | Exactly the 5 expected | No findings, no reference files |

Full reports: [cafe-app](reports/2026-12-25/cafe-app.md), [static-site](reports/2026-12-25/static-site.md).

The `cafe-app` report also has two correct extra findings: unpinned package versions and missing security headers.

**Read these numbers with care:**

- This is one run on one small app.
- The app was written by the same assistant that helped write the skill, and its problems match the skill's checks. It shows that the skill does what it says, not how it performs on unfamiliar code.
- There was no comparison run without the skill, so the result does not show how much the skill adds.
- The run did not use `run.sh`. Separate Claude agents reviewed copies without the answer key, and could run local tests that `run.sh` does not allow. The list of reference files comes from the agents' own reports.
- Scoring was done by Claude with the answer key.
