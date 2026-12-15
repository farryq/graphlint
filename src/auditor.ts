import fs from "node:fs";
import path from "node:path";

export type Severity = "critical" | "high" | "medium" | "low";

export interface GraphFinding {
  file: string;
  line: number;
  rule: string;
  severity: Severity;
  message: string;
  fix: string;
}

export interface GraphReport {
  scannedFiles: number;
  totalFindings: number;
  bySeverity: Record<Severity, number>;
  findings: GraphFinding[];
}

const SKIP_DIRS = new Set([".git", "node_modules", "dist", "build", ".venv", "__pycache__", ".next"]);
const TARGET_EXTS = new Set([".graphql", ".gql", ".ts", ".js", ".mjs", ".cjs"]);

export function lintGraphqlContent(content: string, fileLabel = "schema.graphql"): GraphFinding[] {
  const findings: GraphFinding[] = [];
  const lines = content.split(/\r?\n/);
  const isSchemaFile = /\.(?:graphql|gql)$/i.test(fileLabel);

  let currentType: string | null = null;
  let prevWasDoc = false;

  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("#")) return;

    if (/\b(?:introspection|playground)\s*:\s*true\b/.test(trimmed)) {
      findings.push({
        file: fileLabel,
        line: lineNo,
        rule: "GQL008-INTROSPECTION-ENABLED-PROD",
        severity: "high",
        message: "GraphQL introspection or playground is unconditionally enabled.",
        fix: 'Guard with process.env.NODE_ENV !== "production" to prevent schema reconnaissance in prod.',
      });
    }

    if (/\ballowBatchedHttpRequests\s*:\s*true\b/.test(trimmed)) {
      findings.push({
        file: fileLabel,
        line: lineNo,
        rule: "GQL009-BATCHED-HTTP-UNBOUNDED",
        severity: "high",
        message: "Unbounded GraphQL HTTP query batching (allowBatchedHttpRequests: true) enables rate-limit bypass and DoS.",
        fix: "Disable batching or enforce strict batch size and per-operation complexity caps.",
      });
    }

    if (/\b(?:new\s+ApolloServer|createYoga)\s*\(/.test(trimmed) && !/validationRules|depthLimit|complexity/i.test(content)) {
      findings.push({
        file: fileLabel,
        line: lineNo,
        rule: "GQL010-MISSING-DEPTH-LIMIT",
        severity: "high",
        message: "GraphQL server instantiation omits query depth/complexity validationRules.",
        fix: "Add graphql-depth-limit or query-complexity validation rules to prevent nested DoS queries.",
      });
    }

    if (!isSchemaFile) return;

    if (trimmed.startsWith('"""') || trimmed.startsWith('"')) {
      prevWasDoc = true;
      return;
    }

    const typeMatch = trimmed.match(/^(?:extend\s+)?type\s+([A-Za-z_][A-Za-z0-9_]*)\b/);
    if (typeMatch) {
      currentType = typeMatch[1];
      prevWasDoc = false;
      return;
    }
    if (trimmed === "}") {
      currentType = null;
      prevWasDoc = false;
      return;
    }

    if (!currentType) return;

    // Parse GraphQL field line: fieldName(args): ReturnType @directives
    const fieldMatch = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*(?:\(([^)]*)\))?\s*:\s*([[\]A-Za-z0-9_!]+)/);
    if (!fieldMatch) {
      prevWasDoc = false;
      return;
    }

    const [, fieldName, argsStr = "", returnType] = fieldMatch;

    if (/^(?:password|passwordHash|secret|secretKey|apiKey|privateKey|ssn|accessToken)$/i.test(fieldName)) {
      findings.push({
        file: fileLabel,
        line: lineNo,
        rule: "GQL002-SENSITIVE-FIELD-EXPOSED",
        severity: "critical",
        message: `Sensitive field "${currentType}.${fieldName}" is exposed directly on a GraphQL object type.`,
        fix: "Remove sensitive credential/PII fields from public GraphQL types.",
      });
    }

    const isList = returnType.startsWith("[");
    const hasPaginationArg = /\b(?:first|last|limit|take|offset|after|before|page|pageSize)\s*:/.test(argsStr);

    if (currentType === "Query" && isList && !hasPaginationArg) {
      findings.push({
        file: fileLabel,
        line: lineNo,
        rule: "GQL001-UNBOUNDED-LIST-FIELD",
        severity: "high",
        message: `Query field "${fieldName}: ${returnType}" returns an unbounded list without pagination arguments.`,
        fix: "Add pagination arguments (e.g. first: Int = 20, after: String) or return a Connection type.",
      });
    }

    const innerType = returnType.replace(/[[\]!]/g, "");
    if (isList && innerType === currentType && !hasPaginationArg) {
      findings.push({
        file: fileLabel,
        line: lineNo,
        rule: "GQL006-CIRCULAR-SELF-REFERENCE",
        severity: "high",
        message: `Self-referential list "${currentType}.${fieldName}: ${returnType}" without pagination invites nested-query DoS.`,
        fix: "Add pagination arguments and enforce query depth/complexity limits.",
      });
    }

    if (currentType === "Mutation") {
      const argCount = argsStr.trim() ? argsStr.split(",").filter((a) => a.trim()).length : 0;
      if (argCount > 3 && !/\binput\s*:/.test(argsStr)) {
        findings.push({
          file: fileLabel,
          line: lineNo,
          rule: "GQL003-MUTATION-MISSING-INPUT-TYPE",
          severity: "medium",
          message: `Mutation "${fieldName}" takes ${argCount} positional arguments instead of a single input object.`,
          fix: `Wrap arguments into a dedicated input type (e.g. input: ${fieldName[0].toUpperCase()}${fieldName.slice(1)}Input!).`,
        });
      }
      if (/^(?:Boolean|String|Int|Float|ID)!?$/.test(returnType)) {
        findings.push({
          file: fileLabel,
          line: lineNo,
          rule: "GQL007-MUTATION-RETURNS-SCALAR",
          severity: "medium",
          message: `Mutation "${fieldName}" returns bare scalar "${returnType}" instead of a structured payload type.`,
          fix: "Return a dedicated Payload object type so future fields/errors can be added without breaking clients.",
        });
      }
    }

    if (/@deprecated\b/.test(trimmed) && !/@deprecated\s*\(\s*reason\s*:/.test(trimmed)) {
      findings.push({
        file: fileLabel,
        line: lineNo,
        rule: "GQL004-DEPRECATED-WITHOUT-REASON",
        severity: "low",
        message: `Field "${currentType}.${fieldName}" uses @deprecated without an explicit reason.`,
        fix: 'Provide a migration hint: @deprecated(reason: "Use newField instead.").',
      });
    }

    if ((currentType === "Query" || currentType === "Mutation") && !prevWasDoc) {
      findings.push({
        file: fileLabel,
        line: lineNo,
        rule: "GQL005-MISSING-FIELD-DESCRIPTION",
        severity: "low",
        message: `Root ${currentType} field "${fieldName}" is missing a GraphQL description string.`,
        fix: 'Add a """Description""" docstring above root Query/Mutation fields.',
      });
    }

    prevWasDoc = false;
  });

  return findings;
}

export function buildReport(findings: GraphFinding[], scannedFiles: number): GraphReport {
  const bySeverity: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) bySeverity[f.severity]++;
  return { scannedFiles, totalFindings: findings.length, bySeverity, findings };
}

export function auditPath(targetPath: string): GraphReport {
  const abs = path.resolve(targetPath);
  const stat = fs.statSync(abs);
  const files: string[] = [];

  if (stat.isFile()) {
    files.push(abs);
  } else {
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (SKIP_DIRS.has(entry.name)) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile() && TARGET_EXTS.has(path.extname(entry.name).toLowerCase())) files.push(full);
      }
    };
    walk(abs);
  }

  const baseDir = stat.isDirectory() ? abs : path.dirname(abs);
  const findings: GraphFinding[] = [];
  for (const fp of files.sort()) {
    const rel = path.relative(baseDir, fp) || path.basename(fp);
    findings.push(...lintGraphqlContent(fs.readFileSync(fp, "utf8"), rel));
  }
  return buildReport(findings, files.length);
}

export function buildDemoReport(): GraphReport {
  const demoSchema = `type User {
  id: ID!
  passwordHash: String!
  friends: [User!]!
  legacyName: String @deprecated
}

type Query {
  users: [User!]!
}

type Mutation {
  createUser(name: String!, email: String!, role: String!, org: String!): Boolean!
}
`;
  return buildReport(lintGraphqlContent(demoSchema, "schema.graphql"), 1);
}
