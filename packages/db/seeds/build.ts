#!/usr/bin/env npx tsx
/**
 * packages/db/seeds/build.ts
 * Compile YAML KC bundles into SQL migration.
 *
 * CI fails on:
 *   - Schema mismatch (JSON Schema validation)
 *   - Missing IPST standard code
 *   - BKT params out of range [0, 1]
 *   - Invalid SymPy expressions
 *
 * Usage:
 *   npx tsx seeds/build.ts <bundle.yaml> [bundle2.yaml ...]
 *   npx tsx seeds/build.ts --all  # process all bundles in seeds/ directory
 */

import * as fs from "node:fs";
import * as path from "node:path";
import Ajv from "ajv";
import addFormats from "ajv-formats";
import * as yaml from "yaml";

// Schema for KC bundle validation
const schema = {
  $schema: "http://json-schema.org/draft-07/schema#",
  $id: "https://kidpen.space/schema/kc-bundle.json",
  title: "Knowledge Component Bundle",
  type: "object",
  required: ["kc", "lessons", "quizzes", "metadata"],
  additionalProperties: false,
  properties: {
    kc: {
      type: "object",
      required: ["ipst_standard_code", "name_th", "bkt_params", "prerequisites"],
      properties: {
        ipst_standard_code: { type: "string", pattern: "^[A-Z]{1,2}[0-9]+\\.[0-9]+$" },
        name_th: { type: "string", minLength: 1, maxLength: 200 },
        name_en: { type: "string", maxLength: 200 },
        description_th: { type: "string", maxLength: 1000 },
        description_en: { type: "string", maxLength: 1000 },
        grade_level: { type: "integer", minimum: 1, maximum: 12 },
        prerequisites: { type: "array", items: { type: "string" } },
        bkt_params: {
          type: "object",
          required: ["prior", "learn", "slip", "guess"],
          properties: {
            prior: { type: "number", minimum: 0, maximum: 1 },
            learn: { type: "number", minimum: 0, maximum: 1 },
            slip: { type: "number", minimum: 0, maximum: 1 },
            guess: { type: "number", minimum: 0, maximum: 1 },
          },
        },
        difficulty: { type: "number", minimum: 0, maximum: 1 },
      },
    },
    lessons: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        required: ["body_md", "widget_refs"],
        properties: {
          body_md: { type: "string", minLength: 10 },
          widget_refs: { type: "array", items: { type: "string" }, minItems: 1 },
        },
      },
    },
    quizzes: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        required: ["template", "answer_kind", "answer_validator"],
        properties: {
          template: {
            type: "object",
            required: ["question_template", "param_ranges"],
            properties: {
              question_template: { type: "string", minLength: 5 },
              param_ranges: { type: "object" },
            },
          },
          answer_kind: { type: "string", enum: ["numeric", "expression", "multiple_choice", "set_construction"] },
          answer_validator: { type: "object", required: ["type"] },
          difficulty: { type: "number", minimum: 0, maximum: 1 },
        },
      },
    },
    metadata: {
      type: "object",
      required: ["author", "sign_off_required"],
      properties: {
        author: { type: "string" },
        sign_off_required: { type: "boolean" },
        reviewer: { type: "string" },
        reviewer_signoff_at: { type: "string" },
        notes: { type: "string" },
      },
    },
  },
};

// Initialize AJV with formats
const ajv = new Ajv({ allErrors: true });
addFormats(ajv);
const validate = ajv.compile(schema);

interface KCBundle {
  kc: {
    ipst_standard_code: string;
    name_th: string;
    name_en?: string;
    description_th?: string;
    description_en?: string;
    grade_level?: number;
    prerequisites: string[];
    bkt_params: {
      prior: number;
      learn: number;
      slip: number;
      guess: number;
    };
    difficulty?: number;
  };
  lessons: Array<{
    body_md: string;
    widget_refs: string[];
  }>;
  quizzes: Array<{
    template: {
      question_template: string;
      param_ranges: Record<string, [number, number]>;
    };
    answer_kind: string;
    answer_validator: Record<string, unknown>;
    difficulty?: number;
  }>;
  metadata: {
    author: string;
    sign_off_required: boolean;
    reviewer?: string;
    reviewer_signoff_at?: string;
    notes?: string;
  };
}

function validateBKTParams(bktParams: KCBundle["kc"]["bkt_params"], fileName: string): string[] {
  const errors: string[] = [];
  const { prior, learn, slip, guess } = bktParams;

  if (prior < 0 || prior > 1) {
    errors.push(`${fileName}: BKT prior (${prior}) must be in range [0, 1]`);
  }
  if (learn < 0 || learn > 1) {
    errors.push(`${fileName}: BKT learn (${learn}) must be in range [0, 1]`);
  }
  if (slip < 0 || slip > 1) {
    errors.push(`${fileName}: BKT slip (${slip}) must be in range [0, 1]`);
  }
  if (guess < 0 || guess > 1) {
    errors.push(`${fileName}: BKT guess (${guess}) must be in range [0, 1]`);
  }

  return errors;
}

function validateIPSTCode(ipstCode: string, fileName: string): string[] {
  const errors: string[] = [];
  const pattern = /^[A-Z]{1,2}[0-9]+\.[0-9]+$/;

  if (!ipstCode || ipstCode.trim() === "") {
    errors.push(`${fileName}: IPST standard code is required (NOT NULL)`);
  } else if (!pattern.test(ipstCode)) {
    errors.push(`${fileName}: Invalid IPST code format: ${ipstCode}. Expected format: M1.1, P2.3, etc.`);
  }

  return errors;
}

function validateSymPyExpression(expr: string, fileName: string): string[] {
  const errors: string[] = [];

  if (!expr || expr.trim() === "") {
    errors.push(`${fileName}: SymPy expression cannot be empty`);
    return errors;
  }

  // Check for balanced parentheses
  let parenCount = 0;
  for (const char of expr) {
    if (char === "(") parenCount++;
    if (char === ")") parenCount--;
    if (parenCount < 0) {
      errors.push(`${fileName}: Unbalanced parentheses in expression: ${expr}`);
      break;
    }
  }
  if (parenCount !== 0) {
    errors.push(`${fileName}: Unbalanced parentheses in expression: ${expr}`);
  }

  return errors;
}

// Generate a deterministic UUID from IPST code
function generateKCUUID(ipstCode: string): string {
  const hash = simpleHash(ipstCode);
  const hex = hash.toString(16).padStart(32, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function simpleHash(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash);
}

function extractGradeFromIPST(ipstCode: string): number {
  const match = ipstCode.match(/^([A-Z])(\d+)\./);
  if (match) {
    const gradeNum = parseInt(match[2], 10);
    return gradeNum + 6;
  }
  return 7;
}

function compileBundleToSQL(bundle: KCBundle, fileName: string): string {
  const ipstCode = bundle.kc.ipst_standard_code;

  // Generate deterministic UUID from IPST code
  const kcUuid = generateKCUUID(ipstCode);
  const gradeLevel = bundle.kc.grade_level ?? extractGradeFromIPST(ipstCode);
  const prereqsArray = bundle.kc.prerequisites.length > 0
    ? `ARRAY['${bundle.kc.prerequisites.join("','")}']::uuid[]`
    : "'{}'::uuid[]";

  const bktParamsJson = JSON.stringify(bundle.kc.bkt_params).replace(/'/g, "''");
  const difficulty = bundle.kc.difficulty ?? 0.5;

  const reviewerSignoff = bundle.metadata.reviewer_signoff_at
    ? `'${bundle.metadata.reviewer_signoff_at}'`
    : "NULL";

  // Build the KC insert
  const kcInsert = `-- KC: ${ipstCode} - ${bundle.kc.name_th}
INSERT INTO knowledge_components (
  id, ipst_standard_code, name_th, name_en, description_th,
  grade_level, prerequisite_kc_ids, bkt_params, difficulty,
  reviewer_signoff_at, reviewer_user_id
)
VALUES (
  '${kcUuid}',
  '${ipstCode}',
  '${bundle.kc.name_th.replace(/'/g, "''")}',
  ${bundle.kc.name_en ? `'${bundle.kc.name_en.replace(/'/g, "''")}'` : "NULL"},
  ${bundle.kc.description_th ? `'${bundle.kc.description_th.replace(/'/g, "''")}'` : "NULL"},
  ${gradeLevel},
  ${prereqsArray},
  '${bktParamsJson}'::jsonb,
  ${difficulty},
  ${reviewerSignoff},
  NULL
)
ON CONFLICT (id) DO NOTHING;`;

  // Build lesson inserts
  const lessonInserts = bundle.lessons.map((lesson, idx) => {
    const lessonId = generateLessonUUID(kcUuid, idx);
    const bodyMdEscaped = lesson.body_md.replace(/'/g, "''");
    const widgetRefsJson = JSON.stringify(lesson.widget_refs).replace(/'/g, "''");

    return `-- Lesson ${idx + 1} for KC ${ipstCode}
INSERT INTO lesson_templates (id, kc_id, body_md, widget_refs)
VALUES ('${lessonId}', '${kcUuid}', '${bodyMdEscaped}', '${widgetRefsJson}'::jsonb)
ON CONFLICT DO NOTHING;`;
  }).join("\n\n");

  // Build quiz inserts
  const quizInserts = bundle.quizzes.map((quiz, idx) => {
    const quizId = generateQuizUUID(kcUuid, idx);
    const templateJson = JSON.stringify(quiz.template).replace(/'/g, "''");
    const validatorJson = JSON.stringify(quiz.answer_validator).replace(/'/g, "''");
    const quizDifficulty = quiz.difficulty ?? 0.5;

    return `-- Quiz ${idx + 1} for KC ${ipstCode}
INSERT INTO quiz_items (id, kc_id, template, answer_kind, answer_validator, difficulty)
VALUES ('${quizId}', '${kcUuid}', '${templateJson}'::jsonb, '${quiz.answer_kind}', '${validatorJson}'::jsonb, ${quizDifficulty})
ON CONFLICT DO NOTHING;`;
  }).join("\n\n");

  return `-- ============================================================
-- KC Bundle: ${ipstCode}
-- Author: ${bundle.metadata.author}
-- Source: ${fileName}
-- Generated: ${new Date().toISOString()}
-- ============================================================

BEGIN;

${kcInsert}

${lessonInserts}

${quizInserts}

COMMIT;
`;
}

function generateLessonUUID(kcUuid: string, index: number): string {
  const base = kcUuid.slice(0, 18);
  const hex = (index + 1).toString(16).padStart(4, "0");
  return `${base}-${hex}-${String(999 + index).padStart(12, "0")}`.slice(0, 36);
}

function generateQuizUUID(kcUuid: string, index: number): string {
  const base = kcUuid.slice(0, 18);
  const hex = (index + 101).toString(16).padStart(4, "0");
  return `${base}-${hex}-${String(1999 + index).padStart(12, "0")}`.slice(0, 36);
}

function processFile(filePath: string): { success: boolean; sql?: string; errors: string[] } {
  const errors: string[] = [];
  const fileName = path.basename(filePath);

  console.log(`Processing: ${fileName}`);

  // Read and parse YAML
  let rawContent: string;
  try {
    rawContent = fs.readFileSync(filePath, "utf-8");
  } catch {
    errors.push(`Failed to read file: ${filePath}`);
    return { success: false, errors };
  }

  let bundle: KCBundle;
  try {
    bundle = yaml.parse(rawContent) as KCBundle;
  } catch (err) {
    errors.push(`YAML parse error in ${fileName}: ${err}`);
    return { success: false, errors };
  }

  // Validate against JSON Schema
  const valid = validate(bundle);
  if (!valid && validate.errors) {
    for (const err of validate.errors) {
      errors.push(`Schema validation ${fileName}: ${err.instancePath} ${err.message}`);
    }
  }

  // Validate IPST code
  errors.push(...validateIPSTCode(bundle.kc.ipst_standard_code, fileName));

  // Validate BKT params
  errors.push(...validateBKTParams(bundle.kc.bkt_params, fileName));

  // Validate SymPy expressions in answer validators
  for (let i = 0; i < bundle.quizzes.length; i++) {
    const quiz = bundle.quizzes[i];
    const validator = quiz.answer_validator as Record<string, unknown>;

    if (validator.expression && typeof validator.expression === "string") {
      errors.push(...validateSymPyExpression(validator.expression, `${fileName}[quiz${i}]`));
    }
    if (validator.expressions && Array.isArray(validator.expressions)) {
      for (let j = 0; j < validator.expressions.length; j++) {
        if (typeof validator.expressions[j] === "string") {
          errors.push(...validateSymPyExpression(validator.expressions[j] as string, `${fileName}[quiz${i}][expr${j}]`));
        }
      }
    }
  }

  if (errors.length > 0) {
    return { success: false, errors };
  }

  const sql = compileBundleToSQL(bundle, fileName);
  return { success: true, sql, errors: [] };
}

function main() {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.error("Usage: npx tsx build.ts <bundle.yaml> [bundle2.yaml ...]");
    console.error("       npx tsx build.ts --all");
    process.exit(1);
  }

  let files: string[];

  if (args[0] === "--all") {
    const seedsDir = path.join(__dirname);
    files = fs.readdirSync(seedsDir)
      .filter(f => f.endsWith(".yaml") && f !== "schema.json" && f !== "sample_kc_bundle.yaml")
      .map(f => path.join(seedsDir, f));
  } else {
    files = args;
  }

  let hasErrors = false;

  for (const file of files) {
    const result = processFile(file);

    if (!result.success) {
      console.error(`\nERRORS in ${file}:`);
      result.errors.forEach(e => console.error(`  - ${e}`));
      hasErrors = true;
      continue;
    }

    if (result.sql) {
      const outputPath = file.replace(/\.yaml$/, ".sql");
      fs.writeFileSync(outputPath, result.sql);
      console.log(`Generated: ${path.basename(outputPath)}`);
    }
  }

  if (hasErrors) {
    console.error("\nBuild failed due to validation errors.");
    process.exit(1);
  }

  console.log("\nBuild completed successfully.");
}

main();