# Pedagogy Authoring Quickstart

Guide for pedagogy authors creating Knowledge Component (KC) bundles for kidpen.space.

## Overview

This document explains how to create, validate, and submit KC bundles for review. KC bundles define:
- A knowledge component (learning objective)
- Lesson content
- Quiz items with parameterized expressions

## KC Bundle Structure

A KC bundle is a YAML file with the following structure:

```yaml
kc:
  ipst_standard_code: "M2.1"       # Required: IPST standard code (e.g., M1.1, P2.3)
  name_th: "ชื่อวิชาไทย"            # Required: Thai name
  name_en: "English Name"          # Optional: English name
  description_th: "คำอธิบายภาษาไทย" # Optional: Thai description
  description_en: "English desc"   # Optional: English description
  grade_level: 8                   # Optional: Grade level (1-12), inferred from IPST code if omitted
  prerequisites: ["M1.6"]         # Optional: IPST codes of prerequisite KCs
  bkt_params:                      # Required: Bayesian Knowledge Tracing parameters
    prior: 0.1     # p_init: Initial probability of mastery [0, 1]
    learn: 0.2     # p_learn: Probability of learning from correct response [0, 1]
    slip: 0.1      # p_slip: Probability of incorrect response despite mastery [0, 1]
    guess: 0.2    # p_guess: Probability of correct response despite non-mastery [0, 1]
  difficulty: 0.5  # Optional: Difficulty rating [0, 1]

lessons:
  - body_md: "Lesson content in Markdown format"
    widget_refs: ["widget_id_1", "widget_id_2"]

quizzes:
  - template:
      question_template: "Question text with {param} placeholders"
      param_ranges:
        param_name: [min, max]  # Parameter range for random value generation
    answer_kind: "expression"  # numeric, expression, multiple_choice, set_construction
    answer_validator:
      type: "sympy_expression"  # sympy_expression, sympy_numeric, fraction
      expression: "x**2 + a*x + b"  # SymPy expression
      param_names: ["a", "b"]    # Parameters used in expression

metadata:
  author: "Author Name"
  sign_off_required: true        # Set to true if reviewer sign-off is needed
  notes: "Optional notes about this bundle"
```

## Creating a KC Bundle

### Step 1: Identify the IPST Standard Code

Each KC must have a valid IPST standard code in the format `[Subject][Grade].[Topic]`:
- `M` = Mathematics, `P` = Physics, `C` = Chemistry, `B` = Biology, `CS` = Computer Science
- `[Grade]` = Grade level (1-12)
- `[Topic]` = Topic number within that grade

Examples:
- `M2.1` = Grade 8 Mathematics, Topic 1
- `M1.3` = Grade 7 Mathematics, Topic 3
- `P3.2` = Grade 9 Physics, Topic 2

### Step 2: Define BKT Parameters

Bayesian Knowledge Tracing (BKT) parameters model student mastery:

| Parameter | Description | Typical Range |
|-----------|-------------|---------------|
| `prior` (p_init) | Initial probability of mastery | 0.05 - 0.30 |
| `learn` (p_learn) | Learning rate from correct answers | 0.10 - 0.40 |
| `slip` (p_slip) | Error rate despite mastery | 0.05 - 0.20 |
| `guess` (p_guess) | Lucky guess rate | 0.10 - 0.30 |

All values must be in the range [0, 1].

### Step 3: Write Lesson Content

Lessons are written in Markdown with widget references:

```yaml
lessons:
  - body_md: |
      # การแก้สมการเชิงเส้น

      สมการเชิงเส้นมีรูปแบบ $ax + b = c$

      ขั้นตอนการแก้:
      1. ย้ายข้างพจน์ที่มีตัวแปร
      2. หาค่าตัวแปร
    widget_refs: ["balance_scale", "equation_solver"]
```

### Step 4: Create Quiz Items

Quiz items use parameterized templates with SymPy expressions:

```yaml
quizzes:
  - template:
      question_template: "แก้สมการ {a}x + {b} = {c} หาค่า x"
      param_ranges:
        a: [1, 5]      # a will be random integer from 1 to 5
        b: [1, 10]     # b will be random integer from 1 to 10
        c: [5, 20]     # c will be random integer from 5 to 20
    answer_kind: "numeric"
    answer_validator:
      type: "sympy_numeric"
      expression: "(c-b)/a"  # Solution expression using SymPy syntax
      param_names: ["a", "b", "c"]
```

## SymPy Expression Reference

### Supported Expression Types

| Type | Description | Use Case |
|------|-------------|----------|
| `sympy_numeric` | Single numeric answer | Simple calculations |
| `sympy_expression` | Algebraic expression | Factorization, simplification |
| `sympy_system` | System of equations | Solving simultaneous equations |
| `sympy_inequality` | Inequality expression | Solution sets |
| `fraction` | Fixed fraction | Probability problems |

### Common SymPy Functions

- Basic: `+`, `-`, `*`, `/`, `**` (power)
- Math: `sqrt()`, `pi`, `E`
- Trig: `sin()`, `cos()`, `tan()`
- Algebra: `expand()`, `factor()`, `solve()`

## Validation

Before submitting, validate your bundle:

```bash
cd packages/db/seeds
npx tsx build.ts your_bundle.yaml
```

Common validation errors:
1. **Missing IPST code**: The `ipst_standard_code` field is required
2. **Invalid IPST format**: Must match pattern `^[A-Z]{1,2}[0-9]+\.[0-9]+$`
3. **BKT out of range**: All BKT parameters must be in [0, 1]
4. **Schema mismatch**: Check that all required fields are present

## Submitting for Review

1. Create a branch for your content
2. Add your YAML bundle to `packages/db/seeds/`
3. Run validation locally
4. Submit a pull request with the `pedagogy-review` label
5. Wait for CI checks to pass
6. If `sign_off_required: true`, a reviewer must approve

## Sample Bundle: ม.2 Mathematics - Sets (M2.5)

See `packages/db/seeds/sample_kc_bundle.yaml` for a complete example.

## Support

For questions or issues:
- Open an issue on GitHub
- Contact the kidpen.space team