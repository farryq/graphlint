import { describe, expect, it } from "vitest";
import { buildDemoReport, lintGraphqlContent } from "../src/auditor.js";
import { renderSarif } from "../src/reporter.js";

describe("graphlint", () => {
  it("catches unbounded lists, exposed secrets, circular self-refs, scalar mutations, and missing descriptions", () => {
    const rep = buildDemoReport();
    const rules = new Set(rep.findings.map((f) => f.rule));
    expect(rules.has("GQL001-UNBOUNDED-LIST-FIELD")).toBe(true);
    expect(rules.has("GQL002-SENSITIVE-FIELD-EXPOSED")).toBe(true);
    expect(rules.has("GQL003-MUTATION-MISSING-INPUT-TYPE")).toBe(true);
    expect(rules.has("GQL004-DEPRECATED-WITHOUT-REASON")).toBe(true);
    expect(rules.has("GQL005-MISSING-FIELD-DESCRIPTION")).toBe(true);
    expect(rules.has("GQL006-CIRCULAR-SELF-REFERENCE")).toBe(true);
    expect(rules.has("GQL007-MUTATION-RETURNS-SCALAR")).toBe(true);
    const sarif = JSON.parse(renderSarif(rep));
    expect(sarif.version).toBe("2.1.0");
  });

  it("catches unconditional introspection: true in server setup", () => {
    const findings = lintGraphqlContent("const server = new ApolloServer({ typeDefs, introspection: true });", "server.ts");
    expect(findings.some((f) => f.rule === "GQL008-INTROSPECTION-ENABLED-PROD")).toBe(true);
  });
});
