import type { GraphFinding, GraphReport, Severity } from "./auditor.js";

const SEV_ICON: Record<Severity, string> = {
  critical: "[CRIT]",
  high: "[HIGH]",
  medium: "[MED ]",
  low: "[LOW ]",
};

export function renderTerminal(report: GraphReport): string {
  const lines = [
    `graphlint — ${report.scannedFiles} file(s), ${report.totalFindings} finding(s)`,
    `  critical=${report.bySeverity.critical}  high=${report.bySeverity.high}  medium=${report.bySeverity.medium}  low=${report.bySeverity.low}`,
    "",
  ];
  if (report.findings.length === 0) {
    lines.push("OK: No GraphQL schema security or design issues found.");
    return lines.join("\n");
  }
  for (const f of report.findings) {
    lines.push(`${SEV_ICON[f.severity]} ${f.rule}  ${f.file}:${f.line}`);
    lines.push(`       ${f.message}`);
    lines.push(`       Fix: ${f.fix}`);
  }
  return lines.join("\n");
}

export function renderSarif(report: GraphReport): string {
  const levelMap: Record<Severity, "error" | "warning" | "note"> = {
    critical: "error",
    high: "error",
    medium: "warning",
    low: "note",
  };
  return JSON.stringify(
    {
      $schema: "https://json.schemastore.org/sarif-2.1.0.json",
      version: "2.1.0",
      runs: [
        {
          tool: {
            driver: {
              name: "graphlint",
              version: "0.1.0",
              informationUri: "https://github.com/farryq/graphlint",
            },
          },
          results: report.findings.map((f: GraphFinding) => ({
            ruleId: f.rule,
            level: levelMap[f.severity],
            message: { text: `${f.message} Fix: ${f.fix}` },
            locations: [
              {
                physicalLocation: {
                  artifactLocation: { uri: f.file },
                  region: { startLine: Math.max(1, f.line) },
                },
              },
            ],
          })),
        },
      ],
    },
    null,
    2
  );
}
