import { describe, expect, it } from "vitest";
import { lintGraphqlContent } from "../src/auditor.js";

describe("graphlint v0.5.0 batching & depth-limit rules", () => {
  it("flags allowBatchedHttpRequests and missing validationRules", () => {
    const src = `const server = new ApolloServer({ typeDefs, resolvers, allowBatchedHttpRequests: true });\n`;
    const findings = lintGraphqlContent(src, "server.ts");
    expect(findings.some((f) => f.rule === "GQL009-BATCHED-HTTP-UNBOUNDED")).toBe(true);
    expect(findings.some((f) => f.rule === "GQL010-MISSING-DEPTH-LIMIT")).toBe(true);
  });
});
