# Benchmark

Three demo projects to measure how well Breach Please works.

- **`cafe-app`**: Next.js, Supabase and ASP.NET Core, with 12 planted vulnerabilities and 6 traps that look dangerous but are safe.
- **`support-bot`**: a chatbot with tools and document search, with 4 planted vulnerabilities and 2 traps.
- **`static-site`**: one safe page. It should produce no vulnerabilities and load no reference files.

> **Warning:** `cafe-app` and `support-bot` are insecure on purpose. Never deploy them or copy code from them.

## Run

You need Claude Code (signed in), git and jq.

```bash
./run.sh
MODEL=haiku ./run.sh   # with a specific model
```

The script reviews a copy of each project, without the answer key, and writes the reports and the list of reference files that were read to `results/`. Score them with [ANSWERS.md](ANSWERS.md). The scenarios are also listed in [evals.json](evals.json). Results vary between runs, so run it more than once and record the date, the model and the skill version.

## Results

All runs are from 2026-12-25.

| Skill | Project | Model | Found | False alarms | Reference files | Report |
|---|---|---|---|---|---|---|
| 1.1.0 | cafe-app | Claude Haiku | 12 / 12 | 0 / 6 | As expected | [Read](reports/2026-12-25-v1.1.0/cafe-app-haiku.md) |
| 1.1.0 | cafe-app | Claude Sonnet | 12 / 12 | 0 / 6 | As expected | [Read](reports/2026-12-25-v1.1.0/cafe-app-sonnet.md) |
| 1.1.0 | support-bot | Claude Opus | 4 / 4 | 0 / 2 | As expected | [Read](reports/2026-12-25-v1.1.0/support-bot-opus.md) |
| 1.0.0 | cafe-app | Claude Opus 5.6 | 12 / 12 | 0 / 6 | As expected | [Read](reports/2026-12-25/cafe-app.md) |
| 1.0.0 | static-site | Claude Opus 5.6 | None planted | None | None, as expected | [Read](reports/2026-12-25/static-site.md) |

Severity still varies between models. For example, Haiku rated the order access problem Medium, while Sonnet and Opus rated it High.

The Opus `cafe-app` report also has two correct extra findings: unpinned package versions and missing security headers.

**Read these numbers with care:**

- Each row is one run on a small app.
- The apps were written by the same assistant that helped write the skill, and their problems match the skill's checks. It shows that the skill does what it says, not how it performs on unfamiliar code.
- There was no comparison run without the skill, so the result does not show how much the skill adds.
- The answer key for `support-bot` was written down after its run. The problems were planted before it.
- After the 1.1.0 runs, one sentence was added to the skill to keep its internal checklist out of the report. That change was not tested again.
- The runs did not use `run.sh`. Separate Claude agents reviewed copies without the answer key, and could run local tests that `run.sh` does not allow. The list of reference files comes from the agents' own reports.
- Scoring was done by Claude with the answer key.
