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

No scored run yet.
