# graphlint

Zero-dependency local **GraphQL Schema (`.graphql`/`.gql`) & Server Security Auditor** — catches unbounded list DoS, circular self-references, exposed credential fields, positional-arg & scalar-returning mutations, missing descriptions, and unconditional production introspection in CI.

## Quick Start

```bash
npx @farryq/graphlint --demo
npx @farryq/graphlint . --sarif > graphlint.sarif
```

## Rules (8)
- `GQL001-UNBOUNDED-LIST-FIELD` (High) — `Query` list field missing pagination args (`first`/`limit`/`after`)
- `GQL002-SENSITIVE-FIELD-EXPOSED` (Critical) — `passwordHash`/`apiKey`/`secretKey`/`ssn` exposed on GraphQL type
- `GQL003-MUTATION-MISSING-INPUT-TYPE` (Medium) — mutation with > 3 positional arguments instead of `input` object
- `GQL004-DEPRECATED-WITHOUT-REASON` (Low) — `@deprecated` without explicit `reason:`
- `GQL005-MISSING-FIELD-DESCRIPTION` (Low) — root `Query`/`Mutation` field missing docstring
- `GQL006-CIRCULAR-SELF-REFERENCE` (High) — self-referential list field without pagination (nested DoS)
- `GQL007-MUTATION-RETURNS-SCALAR` (Medium) — mutation returning bare scalar instead of payload type
- `GQL008-INTROSPECTION-ENABLED-PROD` (High) — unconditional `introspection: true` / `playground: true`

## License
MIT

## CI Baseline Diffing & PR Markdown (v0.2.0)

```bash
# Snapshot existing findings once
npx @farryq/graphlint . --save-baseline .graphlint-baseline.json

# Fail PRs only on newly introduced issues + emit Markdown summary
npx @farryq/graphlint . --baseline .graphlint-baseline.json --fail-on high --markdown
```

Supports optional `.graphlintrc.json` config (`ignoreRules`, `failOn`, `baseline`).

## Inline Suppression & GitHub Action (v0.3.0)

Silence vetted exceptions right at the line of code:
```text
// graphlint-disable-next-line RULE_ID
# graphlint-disable-line
```

Write reports cleanly to disk with `--output report.sarif`, or use directly in GitHub Actions:
```yaml
- uses: farryq/graphlint@v0.3.0
  with:
    path: .
    fail-on: high
    sarif-file: graphlint.sarif
```
