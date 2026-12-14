import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildDemoReport } from "../src/auditor.js";
import { filterFindings, loadBaseline, loadToolConfig, saveBaseline } from "../src/baseline.js";
import { renderMarkdown } from "../src/reporter.js";

describe("graphlint v0.2.0 baseline, config & markdown", () => {
  it("saves and applies baseline PR diffing and rule ignore filters", () => {
    const rep = buildDemoReport();
    expect(rep.findings.length).toBeGreaterThan(0);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "graphlint-v020-"));
    try {
      const bFile = path.join(tmp, "baseline.json");
      saveBaseline(bFile, rep.findings);
      const loaded = loadBaseline(bFile);
      const afterBaseline = filterFindings(rep.findings, { baseline: loaded });
      expect(afterBaseline.findings.length).toBe(0);
      expect(afterBaseline.suppressedCount).toBe(rep.findings.length);

      const firstRule = rep.findings[0].rule;
      const afterIgnore = filterFindings(rep.findings, { ignoreRules: [firstRule] });
      expect(afterIgnore.findings.every((f) => f.rule !== firstRule)).toBe(true);

      fs.writeFileSync(path.join(tmp, ".graphlintrc.json"), JSON.stringify({ failOn: "high", ignoreRules: [firstRule] }));
      const cfg = loadToolConfig(tmp);
      expect(cfg.failOn).toBe("high");
      expect(cfg.ignoreRules).toEqual([firstRule]);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("renders GitHub PR Markdown summary table", () => {
    const md = renderMarkdown(buildDemoReport());
    expect(md).toContain("### graphlint Audit Summary");
    expect(md).toContain("| Severity | Rule | Location | Message |");
  });
});
