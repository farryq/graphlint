import { auditPath, buildDemoReport } from "./auditor.js";
import { filterFindings, loadBaseline, loadToolConfig, saveBaseline } from "./baseline.js";
import { renderMarkdown, renderSarif, renderTerminal } from "./reporter.js";

function argValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  return idx >= 0 ? args[idx + 1] : undefined;
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.includes("-h") || args.includes("--help")) {
    console.log(`graphlint v0.2.0 — Zero-dependency static security auditor

Usage:
  graphlint [path] [--json | --sarif | --markdown]
               [--save-baseline <file>] [--baseline <file>]
               [--ignore-rules R1,R2] [--fail-on critical|high|medium|low]
  graphlint --demo`);
    return;
  }

  const isDemo = args.includes("--demo");
  const isJson = args.includes("--json");
  const isSarif = args.includes("--sarif");
  const isMarkdown = args.includes("--markdown");
  const saveBaselinePath = argValue(args, "--save-baseline");
  const target = args.find((a, i) => !a.startsWith("-") && !["--save-baseline", "--baseline", "--ignore-rules", "--fail-on", "--expr", "--pattern", "--token"].includes(args[i - 1] ?? "")) ?? ".";

  const config = isDemo ? {} : loadToolConfig(process.cwd());
  const baselinePath = argValue(args, "--baseline") ?? config.baseline;
  const ignoreRules = [
    ...(config.ignoreRules ?? []),
    ...(argValue(args, "--ignore-rules")?.split(",").filter(Boolean) ?? []),
  ];
  const failOn = argValue(args, "--fail-on") ?? config.failOn;

  const report = isDemo ? buildDemoReport() : auditPath(target);

  if (saveBaselinePath) {
    saveBaseline(saveBaselinePath, report.findings);
  }

  if (baselinePath || ignoreRules.length > 0) {
    const baseline = baselinePath ? loadBaseline(baselinePath) : undefined;
    const filtered = filterFindings(report.findings, { baseline, ignoreRules });
    const bySeverity = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const f of filtered.findings) bySeverity[f.severity]++;
    report.findings = filtered.findings;
    report.totalFindings = filtered.findings.length;
    report.bySeverity = bySeverity;
  }

  if (isSarif) console.log(renderSarif(report));
  else if (isMarkdown) console.log(renderMarkdown(report));
  else if (isJson) console.log(JSON.stringify(report, null, 2));
  else console.log(renderTerminal(report));

  if (!isDemo && failOn) {
    const order = ["low", "medium", "high", "critical"];
    const threshold = order.indexOf(failOn);
    if (threshold >= 0 && report.findings.some((f) => order.indexOf(f.severity) >= threshold)) {
      process.exitCode = 1;
    }
  }
}

main();
