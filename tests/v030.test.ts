import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildDemoReport } from "../src/auditor.js";
import { applyInlineSuppressions, collectInlineSuppressions } from "../src/baseline.js";

describe("graphlint v0.3.0 inline suppression & GitHub Action", () => {
  it("suppresses findings via graphlint-disable-next-line and graphlint-disable-line", () => {
    const rep = buildDemoReport();
    expect(rep.findings.length).toBeGreaterThan(0);
    const target = rep.findings[0];

    const lines = Array.from({ length: Math.max(5, target.line + 2) }, () => "safe");
    if (target.line > 1) {
      lines[target.line - 2] = `// graphlint-disable-next-line ${target.rule}`;
    } else {
      lines[0] = `safe // graphlint-disable-line ${target.rule}`;
    }
    const content = lines.join("\n");
    const sup = collectInlineSuppressions(content);
    expect(sup.has(target.line)).toBe(true);

    const res = applyInlineSuppressions([target], new Map([[target.file, content]]));
    expect(res.findings.length).toBe(0);
    expect(res.suppressedCount).toBe(1);
  });

  it("ships a valid GitHub Composite Action (action.yml)", () => {
    const actionPath = path.resolve(process.cwd(), "action.yml");
    expect(fs.existsSync(actionPath)).toBe(true);
    const yml = fs.readFileSync(actionPath, "utf8");
    expect(yml).toContain("@farryq/graphlint");
    expect(yml).toContain("sarif-file");
  });
});
