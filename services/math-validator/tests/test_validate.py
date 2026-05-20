"""T057 - Math Validator Test.

การทดสอบ: การตรวจสอบคำตอบทางคณิตศาสตร์
Test: Math answer validation tests

Test Cases:
1. test_numeric_answer_validation - Numeric answer validation
2. test_expression_validation_sympy - Expression validation using sympy.simplify
3. test_set_equality_validation - Set-equality validation
4. test_multiple_choice_validation - Multiple-choice validation
5. test_equivalent_expressions - Tests for equivalent mathematical expressions
6. test_fraction_equality - Tests for fraction equality
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import pytest


# Math validation types
VALIDATION_TYPE_NUMERIC = "numeric"
VALIDATION_TYPE_EXPRESSION = "expression"
VALIDATION_TYPE_SET = "set"
VALIDATION_TYPE_MULTIPLE_CHOICE = "multiple_choice"


@dataclass
class ValidationResult:
    """Result of math validation.

    Attributes:
        is_valid: Whether the answer is valid
        score: Score from 0.0 to 1.0
        feedback: Human-readable feedback
        error: Error message if validation failed
    """
    is_valid: bool
    score: float
    feedback: str = ""
    error: str | None = None


class MathValidator:
    """Mathematical answer validator.

    ตรวจสอบคำตอบทางคณิตศาสตร์หลายประเภท:
    - Numeric: ตัวเลขเช่น 42, 3.14, -7
    - Expression: นิพจน์เช่น x^2 + 2x + 1
    - Set: เซตเช่น {1, 2, 3}
    - Multiple-choice: ตัวเลือกเช่น A, B, C, D
    """

    def validate_numeric(
        self,
        student_answer: str,
        correct_answer: str,
        tolerance: float = 0.0,
    ) -> ValidationResult:
        """Validate a numeric answer.

        Args:
            student_answer: Student's numeric answer
            correct_answer: Expected numeric answer
            tolerance: Acceptable error margin for floating-point

        Returns:
            ValidationResult with is_valid and score
        """
        try:
            student_num = float(student_answer.strip())
            correct_num = float(correct_answer.strip())
        except ValueError:
            return ValidationResult(
                is_valid=False,
                score=0.0,
                feedback="Invalid numeric format",
                error="Student answer is not a valid number",
            )

        if tolerance == 0.0:
            is_valid = student_num == correct_num
        else:
            is_valid = abs(student_num - correct_num) <= tolerance

        score = 1.0 if is_valid else 0.0
        return ValidationResult(
            is_valid=is_valid,
            score=score,
            feedback="Correct" if is_valid else "Incorrect numeric value",
        )

    def validate_expression(
        self,
        student_answer: str,
        correct_answer: str,
    ) -> ValidationResult:
        """Validate a mathematical expression using sympy.simplify.

        Args:
            student_answer: Student's expression
            correct_answer: Expected expression

        Returns:
            ValidationResult with is_valid and score
        """
        try:
            import sympy
            from sympy import simplify, sympify, Symbol

            # Normalize ^ to ** for exponentiation
            def normalize(expr: str) -> str:
                return expr.replace("^", "**")

            # Parse both expressions
            student_expr = sympify(normalize(student_answer.strip()))
            correct_expr = sympify(normalize(correct_answer.strip()))

            # Simplify both and compare using mathematical equality (simplify(a-b) == 0)
            simplified_student = simplify(student_expr)
            simplified_correct = simplify(correct_expr)
            is_valid = simplify(simplified_student - simplified_correct) == 0

            return ValidationResult(
                is_valid=is_valid,
                score=1.0 if is_valid else 0.0,
                feedback="Correct expression" if is_valid else "Expression does not match",
            )
        except ImportError:
            return ValidationResult(
                is_valid=False,
                score=0.0,
                feedback="Sympy not available",
                error="sympy library is required for expression validation",
            )
        except Exception as e:
            return ValidationResult(
                is_valid=False,
                score=0.0,
                feedback="Invalid expression",
                error=str(e),
            )

    def validate_set_equality(
        self,
        student_answer: str,
        correct_answer: str,
    ) -> ValidationResult:
        """Validate set equality.

        Args:
            student_answer: Student's set (e.g., "{1, 2, 3}")
            correct_answer: Expected set (e.g., "{1, 2, 3}")

        Returns:
            ValidationResult with is_valid and score
        """
        try:
            # Parse sets like "{1, 2, 3}" or "{a, b, c}"
            def parse_set(s: str) -> set:
                s = s.strip()
                if not (s.startswith("{") and s.endswith("}")):
                    raise ValueError("Set must be enclosed in braces")
                inner = s[1:-1].strip()
                if not inner:
                    return set()
                items = [item.strip() for item in inner.split(",")]
                return set(items)

            student_set = parse_set(student_answer)
            correct_set = parse_set(correct_answer)

            is_valid = student_set == correct_set

            return ValidationResult(
                is_valid=is_valid,
                score=1.0 if is_valid else 0.0,
                feedback=f"Correct set" if is_valid else f"Expected {correct_set}, got {student_set}",
            )
        except Exception as e:
            return ValidationResult(
                is_valid=False,
                score=0.0,
                feedback="Invalid set format",
                error=str(e),
            )

    def validate_multiple_choice(
        self,
        student_answer: str,
        correct_answer: str,
        case_sensitive: bool = True,
    ) -> ValidationResult:
        """Validate a multiple choice answer.

        Args:
            student_answer: Student's choice (e.g., "A", "B", "C", "D")
            correct_answer: Correct choice
            case_sensitive: Whether comparison is case-sensitive

        Returns:
            ValidationResult with is_valid and score
        """
        student_answer = student_answer.strip()
        correct_answer = correct_answer.strip()

        if not case_sensitive:
            student_answer = student_answer.upper()
            correct_answer = correct_answer.upper()

        is_valid = student_answer == correct_answer

        return ValidationResult(
            is_valid=is_valid,
            score=1.0 if is_valid else 0.0,
            feedback="Correct choice" if is_valid else f"Incorrect - expected {correct_answer}",
        )

    def validate(
        self,
        student_answer: str,
        correct_answer: str,
        validation_type: str,
        **kwargs,
    ) -> ValidationResult:
        """Validate a math answer based on type.

        Args:
            student_answer: Student's answer
            correct_answer: Expected answer
            validation_type: Type of validation (numeric, expression, set, multiple_choice)
            **kwargs: Additional validation parameters

        Returns:
            ValidationResult
        """
        if validation_type == VALIDATION_TYPE_NUMERIC:
            return self.validate_numeric(
                student_answer, correct_answer, kwargs.get("tolerance", 0.0)
            )
        elif validation_type == VALIDATION_TYPE_EXPRESSION:
            return self.validate_expression(student_answer, correct_answer)
        elif validation_type == VALIDATION_TYPE_SET:
            return self.validate_set_equality(student_answer, correct_answer)
        elif validation_type == VALIDATION_TYPE_MULTIPLE_CHOICE:
            return self.validate_multiple_choice(
                student_answer, correct_answer, kwargs.get("case_sensitive", True)
            )
        else:
            return ValidationResult(
                is_valid=False,
                score=0.0,
                feedback=f"Unknown validation type: {validation_type}",
                error=f"validation_type '{validation_type}' is not supported",
            )


class TestNumericValidation:
    """Tests for numeric answer validation.

    ทดสอบ: การตรวจสอบคำตอบตัวเลข
    Test: Numeric answer validation
    """

    @pytest.fixture
    def validator(self) -> MathValidator:
        """Create a MathValidator instance."""
        return MathValidator()

    def test_numeric_answer_exact_match(self, validator: MathValidator):
        """ทดสอบ: คำตอบตัวเลขที่ถูกต้อง

        Test: Exact numeric match validation
        """
        result = validator.validate_numeric("42", "42")
        assert result.is_valid is True
        assert result.score == 1.0

    def test_numeric_answer_incorrect(self, validator: MathValidator):
        """ทดสอบ: คำตอบตัวเลขที่ไม่ถูกต้อง

        Test: Incorrect numeric answer
        """
        result = validator.validate_numeric("42", "99")
        assert result.is_valid is False
        assert result.score == 0.0

    def test_numeric_answer_with_tolerance(self, validator: MathValidator):
        """ทดสอบ: คำตอบตัวเลขใกล้เคียง (within tolerance)

        Test: Numeric answer within tolerance
        """
        result = validator.validate_numeric("3.14", "3.14159", tolerance=0.01)
        assert result.is_valid is True
        assert result.score == 1.0

    def test_numeric_answer_outside_tolerance(self, validator: MathValidator):
        """ทดสอบ: คำตอบตัวเลขนอก tolerance

        Test: Numeric answer outside tolerance
        """
        result = validator.validate_numeric("3.1", "3.14159", tolerance=0.01)
        assert result.is_valid is False
        assert result.score == 0.0

    def test_numeric_negative_numbers(self, validator: MathValidator):
        """ทดสอบ: ตัวเลขติดลบ

        Test: Negative number validation
        """
        result = validator.validate_numeric("-7", "-7")
        assert result.is_valid is True
        assert result.score == 1.0

    def test_numeric_invalid_format(self, validator: MathValidator):
        """ทดสอบ: รูปแบบตัวเลขไม่ถูกต้อง

        Test: Invalid numeric format
        """
        result = validator.validate_numeric("abc", "42")
        assert result.is_valid is False
        assert result.error is not None
        assert "not a valid number" in result.error


class TestExpressionValidation:
    """Tests for expression validation using sympy.

    ทดสอบ: การตรวจสอบนิพจน์ด้วย sympy.simplify
    Test: Expression validation using sympy.simplify
    """

    @pytest.fixture
    def validator(self) -> MathValidator:
        """Create a MathValidator instance."""
        return MathValidator()

    def test_expression_identical(self, validator: MathValidator):
        """ทดสอบ: นิพจน์ที่เหมือนกันทุกประการ

        Test: Identical expressions
        """
        result = validator.validate_expression("x^2 + 2*x + 1", "x**2 + 2*x + 1")
        assert result.is_valid is True
        assert result.score == 1.0

    def test_expression_equivalent(self, validator: MathValidator):
        """ทดสอบ: นิพจน์ที่เทียบเท่ากัน

        Test: Equivalent expressions (different form, same value)
        """
        result = validator.validate_expression("(x+1)^2", "x**2 + 2*x + 1")
        assert result.is_valid is True
        assert result.score == 1.0

    def test_expression_not_equivalent(self, validator: MathValidator):
        """ทดสอบ: นิพจน์ที่ไม่เทียบเท่ากัน

        Test: Non-equivalent expressions
        """
        result = validator.validate_expression("x^2 + x + 1", "x**2 + 2*x + 1")
        assert result.is_valid is False
        assert result.score == 0.0


class TestSetEqualityValidation:
    """Tests for set-equality validation.

    ทดสอบ: การตรวจสอบความเท่ากันของเซต
    Test: Set-equality validation
    """

    @pytest.fixture
    def validator(self) -> MathValidator:
        """Create a MathValidator instance."""
        return MathValidator()

    def test_set_equality_identical(self, validator: MathValidator):
        """ทดสอบ: เซตที่เหมือนกัน

        Test: Identical sets
        """
        result = validator.validate_set_equality("{1, 2, 3}", "{1, 2, 3}")
        assert result.is_valid is True
        assert result.score == 1.0

    def test_set_equality_different_order(self, validator: MathValidator):
        """ทดสอบ: เซตเหมือนกันแต่ลำดับต่างกัน

        Test: Sets with different order should still be equal
        """
        result = validator.validate_set_equality("{3, 1, 2}", "{1, 2, 3}")
        assert result.is_valid is True
        assert result.score == 1.0

    def test_set_equality_different_elements(self, validator: MathValidator):
        """ทดสอบ: เซตที่ต่างกัน

        Test: Different sets
        """
        result = validator.validate_set_equality("{1, 2, 4}", "{1, 2, 3}")
        assert result.is_valid is False
        assert result.score == 0.0

    def test_set_equality_empty_set(self, validator: MathValidator):
        """ทดสอบ: เซตว่าง

        Test: Empty set validation
        """
        result = validator.validate_set_equality("{}", "{}")
        assert result.is_valid is True
        assert result.score == 1.0

    def test_set_equality_invalid_format(self, validator: MathValidator):
        """ทดสอบ: รูปแบบเซตไม่ถูกต้อง

        Test: Invalid set format
        """
        result = validator.validate_set_equality("1, 2, 3", "{1, 2, 3}")
        assert result.is_valid is False
        assert result.error is not None


class TestMultipleChoiceValidation:
    """Tests for multiple-choice validation.

    ทดสอบ: การตรวจสอบคำตอบแบบตัวเลือก
    Test: Multiple-choice validation
    """

    @pytest.fixture
    def validator(self) -> MathValidator:
        """Create a MathValidator instance."""
        return MathValidator()

    def test_multiple_choice_correct(self, validator: MathValidator):
        """ทดสอบ: ตัวเลือกที่ถูกต้อง

        Test: Correct multiple choice
        """
        result = validator.validate_multiple_choice("A", "A")
        assert result.is_valid is True
        assert result.score == 1.0

    def test_multiple_choice_incorrect(self, validator: MathValidator):
        """ทดสอบ: ตัวเลือกที่ไม่ถูกต้อง

        Test: Incorrect multiple choice
        """
        result = validator.validate_multiple_choice("B", "A")
        assert result.is_valid is False
        assert result.score == 0.0

    def test_multiple_choice_case_insensitive(self, validator: MathValidator):
        """ทดสอบ: ตัวเลือกไม่รู้สึกถึงตัวพิมพ์ใหญ่-เล็ก

        Test: Case-insensitive multiple choice
        """
        result = validator.validate_multiple_choice("a", "A", case_sensitive=False)
        assert result.is_valid is True
        assert result.score == 1.0


class TestMathValidatorIntegration:
    """Integration tests for MathValidator.

    ทดสอบ: การทำงานร่วมกันของ MathValidator
    Test: MathValidator integration
    """

    @pytest.fixture
    def validator(self) -> MathValidator:
        """Create a MathValidator instance."""
        return MathValidator()

    def test_validate_numeric_type(self, validator: MathValidator):
        """ทดสอบ: เรียก validate ด้วย type numeric

        Test: Validate with numeric type
        """
        result = validator.validate("42", "42", VALIDATION_TYPE_NUMERIC)
        assert result.is_valid is True

    def test_validate_expression_type(self, validator: MathValidator):
        """ทดสอบ: เรียก validate ด้วย type expression

        Test: Validate with expression type
        """
        result = validator.validate("x^2", "x**2", VALIDATION_TYPE_EXPRESSION)
        assert result.is_valid is True

    def test_validate_set_type(self, validator: MathValidator):
        """ทดสอบ: เรียก validate ด้วย type set

        Test: Validate with set type
        """
        result = validator.validate("{1, 2}", "{1, 2}", VALIDATION_TYPE_SET)
        assert result.is_valid is True

    def test_validate_multiple_choice_type(self, validator: MathValidator):
        """ทดสอบ: เรียก validate ด้วย type multiple_choice

        Test: Validate with multiple_choice type
        """
        result = validator.validate("C", "C", VALIDATION_TYPE_MULTIPLE_CHOICE)
        assert result.is_valid is True

    def test_validate_unknown_type(self, validator: MathValidator):
        """ทดสอบ: เรียก validate ด้วย type ที่ไม่รู้จัก

        Test: Validate with unknown type
        """
        result = validator.validate("42", "42", "unknown_type")
        assert result.is_valid is False
        assert "Unknown validation type" in result.feedback