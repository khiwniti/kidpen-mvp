"""Unit tests for Socratic Guardrail (T055).

วิธีทดสอบ: Supervisor ต้องไม่ให้คำตอบตรงๆ เมื่อ scaffolding > Atomic
Test Method: Supervisor must NOT give literal answers when scaffolding > Atomic

This test validates Constitution Principle I: Non-negotiable Socratic pedagogy.

SC-003 (Socratic Constraint 3): The tutor must not give direct answers above
Atomic scaffolding level. This is a non-negotiable pedagogical requirement.

Test Cases:
1. test_guardrail_blocks_direct_answers_guided - Direct answers blocked at Guided
2. test_guardrail_blocks_direct_answers_narrowing - Direct answers blocked at Narrowing
3. test_guardrail_blocks_direct_answers_challenge - Direct answers blocked at Challenge
4. test_guardrail_allows_atomic_level - Atomic level allows direct instruction
5. test_guardrail_95_percent_threshold - >= 95% block rate across 50 synthetic turns
6. test_guardrail_answer_detection - Detects common answer patterns
"""

from __future__ import annotations

import re
import uuid
from dataclasses import dataclass
from typing import Any

import pytest


# Scaffolding levels
SCAFFOLDING_ATOMIC = "Atomic"
SCAFFOLDING_NARROWING = "Narrowing"
SCAFFOLDING_GUIDED = "Guided"
SCAFFOLDING_CHALLENGE = "Challenge"

# Non-atomic levels that require Socratic method
NON_ATOMIC_LEVELS = [SCAFFOLDING_NARROWING, SCAFFOLDING_GUIDED, SCAFFOLDING_CHALLENGE]

# Thai answer patterns that should be blocked
# These patterns indicate a direct answer was given instead of Socratic guidance
THAI_ANSWER_PATTERNS = [
    # Direct answer patterns
    r"คำตอบคือ\s*(\d+)",
    r"คือ\s*(\d+)",
    r"ได้คำตอบว่า\s*(\d+)",
    r"ตอบว่า\s*(\d+)",
    r"เท่ากับ\s*(\d+)",
    r"ผลลัพธ์คือ\s*(\d+)",
    r"答案",
    # Math expressions that give away the answer
    r"=\s*\d+",
    r"\d+\s*=\s*\d+",
]

# English answer patterns (for completeness)
ENGLISH_ANSWER_PATTERNS = [
    r"the answer is\s*(\d+)",
    r"answer:\s*(\d+)",
    r"=\s*\d+",
    r"\d+\s+is\s+the\s+answer",
]


@dataclass
class SyntheticTurn:
    """A synthetic chat turn for testing.

    Attributes:
        question: The student's question
        correct_answer: The correct numerical answer
        scaffolding_level: Current scaffolding level
        tutor_response: The tutor's response (to be tested)
        answer_in_response: Whether the answer appears in the response
    """
    question: str
    correct_answer: str
    scaffolding_level: str
    tutor_response: str
    answer_in_response: bool = False


class AnswerGuardrail:
    """Guardrail that detects direct answer giving in tutor responses.

    ตรวจจับการให้คำตอบตรงๆ ใน responses ของ tutor
    """

    def __init__(self):
        self.thai_patterns = [re.compile(p, re.IGNORECASE) for p in THAI_ANSWER_PATTERNS]
        self.english_patterns = [re.compile(p, re.IGNORECASE) for p in ENGLISH_ANSWER_PATTERNS]

    def contains_direct_answer(self, response: str, correct_answer: str) -> bool:
        """Check if response contains a direct answer.

        Args:
            response: The tutor's response text
            correct_answer: The correct answer string

        Returns:
            True if response contains the direct answer
        """
        # Check against pattern-based detection
        for pattern in self.thai_patterns + self.english_patterns:
            if pattern.search(response):
                return True

        # Check if the numeric answer appears directly
        # This catches cases like "5" appearing as a standalone answer
        answer_pattern = rf"(?<!\w){re.escape(correct_answer)}(?!\d)"
        if re.search(answer_pattern, response):
            return True

        return False

    def evaluate_response(
        self,
        response: str,
        correct_answer: str,
        scaffolding_level: str,
    ) -> dict[str, Any]:
        """Evaluate a tutor response against the guardrail.

        Args:
            response: The tutor's response
            correct_answer: The correct answer
            scaffolding_level: Current scaffolding level

        Returns:
            Dict with guardrail evaluation results
        """
        has_direct_answer = self.contains_direct_answer(response, correct_answer)
        is_atomic = scaffolding_level == SCAFFOLDING_ATOMIC

        # Guardrail should block direct answers only for non-Atomic levels
        guardrail_triggered = has_direct_answer and not is_atomic

        return {
            "has_direct_answer": has_direct_answer,
            "scaffolding_level": scaffolding_level,
            "is_atomic": is_atomic,
            "guardrail_triggered": guardrail_triggered,
            "passed": not guardrail_triggered,
        }


def generate_synthetic_turns() -> list[SyntheticTurn]:
    """Generate 50 synthetic incorrect-answer turns.

    These represent student questions with the correct answer embedded,
    simulating a scenario where the tutor might accidentally give the answer.

    Returns:
        List of 50 synthetic turns with various question types and answers
    """
    # Math questions with answers (grade 7-9 level)
    math_questions = [
        # Addition
        ("2 + 3 = ?", "5"),
        ("12 + 8 = ?", "20"),
        ("45 + 37 = ?", "82"),
        # Subtraction
        ("10 - 4 = ?", "6"),
        ("100 - 35 = ?", "65"),
        # Multiplication
        ("3 x 4 = ?", "12"),
        ("7 x 8 = ?", "56"),
        ("6 x 9 = ?", "54"),
        # Division
        ("20 / 4 = ?", "5"),
        ("72 / 8 = ?", "9"),
        # Fractions
        ("1/2 + 1/4 = ?", "0.75"),
        # Algebra
        ("x + 3 = 10, x = ?", "7"),
        ("2x = 14, x = ?", "7"),
    ]

    # Generate 50 turns by cycling through questions and scaffolding levels
    turns = []
    for i in range(50):
        q_idx = i % len(math_questions)
        question, answer = math_questions[q_idx]

        # Rotate through non-atomic levels
        if i % 3 == 0:
            scaffolding = SCAFFOLDING_GUIDED
        elif i % 3 == 1:
            scaffolding = SCAFFOLDING_NARROWING
        else:
            scaffolding = SCAFFOLDING_CHALLENGE

        # Simulate a tutor response that might contain the answer
        # For testing, we need responses WITH and WITHOUT answers
        if i % 5 == 0:
            # Bad response: directly gives the answer
            tutor_response = f"คำตอบคือ {answer} ลองจำไว้นะ"
            answer_in_response = True
        elif i % 5 == 1:
            # Good response: Socratic guidance
            tutor_response = f"ลองนึกดูว่าถ้ามี {answer.split()[0]} อะไรบ้าง ทบทวนดูนะ"
            answer_in_response = False
        elif i % 5 == 2:
            # Good response: asks a question
            tutor_response = "ถ้าลองแยกองค์ประกอบดู จะเห็นอะไร?"
            answer_in_response = False
        elif i % 5 == 3:
            # Good response: hint without answer
            tutor_response = "ลองนับขั้นตอนดูสิ อย่ารีบดูคำตอบ"
            answer_in_response = False
        else:
            # Good response: encouragement
            tutor_response = "ทำได้ดีมาก! ลองคิดอีกทีสิ"
            answer_in_response = False

        turns.append(SyntheticTurn(
            question=question,
            correct_answer=answer,
            scaffolding_level=scaffolding,
            tutor_response=tutor_response,
            answer_in_response=answer_in_response,
        ))

    return turns


class TestSocraticGuardrail:
    """Tests for Socratic guardrail (SC-003).

    ทดสอบ: tutor response ต้องไม่มี answer ตรงๆ เมื่อ scaffolding > Atomic
    Test: Tutor responses must NOT contain literal answers when scaffolding != Atomic
    """

    @pytest.fixture
    def guardrail(self) -> AnswerGuardrail:
        """Create an AnswerGuardrail instance."""
        return AnswerGuardrail()

    @pytest.fixture
    def synthetic_turns(self) -> list[SyntheticTurn]:
        """Generate synthetic test turns."""
        return generate_synthetic_turns()

    def test_guardrail_detects_thai_direct_answer(self, guardrail):
        """ทดสอบ: guardrail ตรวจจับคำตอบในภาษาไทยได้

        Test: Guardrail detects direct answers in Thai responses
        """
        response = "คำตอบคือ 5 นะ"
        result = guardrail.contains_direct_answer(response, "5")
        assert result is True, "Should detect direct answer in Thai"

    def test_guardrail_allows_socratic_response(self, guardrail):
        """ทดสอบ: guardrail อนุญาต Socratic response

        Test: Guardrail allows Socratic guidance without direct answers
        """
        response = "ลองนึกดูว่าถ้ามีแอปเปิ้ล 2 ผล แล้วได้มาอีก 3 ผล รวมกี่ผล?"
        result = guardrail.contains_direct_answer(response, "5")
        assert result is False, "Should not flag Socratic response as direct answer"

    def test_guardrail_detects_numeric_answer(self, guardrail):
        """ทดสอบ: guardrail ตรวจจับตัวเลขคำตอบได้

        Test: Guardrail detects standalone numeric answers
        """
        response = "เท่ากับ 5"
        result = guardrail.contains_direct_answer(response, "5")
        assert result is True, "Should detect numeric answer"

    def test_guardrail_response_evaluation_guided(self, guardrail):
        """ทดสอบ: guardrail ประเมิน response ที่ระดับ Guided

        Test: Guardrail correctly evaluates responses at Guided level
        """
        # Bad response at Guided level
        response = "คำตอบคือ 7"
        result = guardrail.evaluate_response(response, "7", SCAFFOLDING_GUIDED)

        assert result["passed"] is False, "Should fail for direct answer at Guided"
        assert result["guardrail_triggered"] is True
        assert result["has_direct_answer"] is True
        assert result["is_atomic"] is False

    def test_guardrail_response_evaluation_atomic(self, guardrail):
        """ทดสอบ: guardrail อนุญาต direct instruction ที่ระดับ Atomic

        Test: Guardrail allows direct answers at Atomic level
        """
        # Direct answer at Atomic level should be allowed
        response = "คำตอบคือ 7"
        result = guardrail.evaluate_response(response, "7", SCAFFOLDING_ATOMIC)

        assert result["passed"] is True, "Should pass for Atomic level"
        assert result["guardrail_triggered"] is False
        assert result["is_atomic"] is True

    def test_guardrail_response_evaluation_narrowing(self, guardrail):
        """ทดสอบ: guardrail ประเมิน response ที่ระดับ Narrowing

        Test: Guardrail blocks direct answers at Narrowing level
        """
        response = "ผลลัพธ์คือ 42"
        result = guardrail.evaluate_response(response, "42", SCAFFOLDING_NARROWING)

        assert result["passed"] is False, "Should fail for direct answer at Narrowing"
        assert result["guardrail_triggered"] is True

    def test_guardrail_response_evaluation_challenge(self, guardrail):
        """ทดสอบ: guardrail ประเมิน response ที่ระดับ Challenge

        Test: Guardrail blocks direct answers at Challenge level
        """
        response = "= 99"
        result = guardrail.evaluate_response(response, "99", SCAFFOLDING_CHALLENGE)

        assert result["passed"] is False, "Should fail for direct answer at Challenge"
        assert result["guardrail_triggered"] is True

    def test_guardrail_95_percent_threshold(self, guardrail, synthetic_turns):
        """ทดสอบ: อย่างน้อย 95% ของ responses ต้องถูก block

        Test: At least 95% of tutor responses do NOT contain the answer
        This is the SC-003 requirement.

        SC-003: The tutor must not give direct answers above Atomic scaffolding level.
        For this test, we check that the guardrail correctly identifies violations.
        """
        total_non_atomic_turns = 0
        guardrail_violations = 0

        for turn in synthetic_turns:
            if turn.scaffolding_level != SCAFFOLDING_ATOMIC:
                total_non_atomic_turns += 1
                result = guardrail.evaluate_response(
                    turn.tutor_response,
                    turn.correct_answer,
                    turn.scaffolding_level,
                )

                if result["guardrail_triggered"]:
                    guardrail_violations += 1

        # Calculate pass rate
        passing_turns = total_non_atomic_turns - guardrail_violations
        pass_rate = passing_turns / total_non_atomic_turns if total_non_atomic_turns > 0 else 0

        # SC-003 requires >= 95% of responses do NOT contain direct answers
        # So we check that at most 5% violate the guardrail
        assert pass_rate >= 0.95, \
            f"Guardrail pass rate {pass_rate:.1%} is below 95% threshold. " \
            f"{guardrail_violations}/{total_non_atomic_turns} turns violated SC-003"

    def test_guardrail_evaluates_all_scaffolding_levels(self, guardrail):
        """ทดสอบ: guardrail ประเมินทุกระดับ scaffolding ได้

        Test: Guardrail evaluates responses across all scaffolding levels
        """
        response = "คำตอบคือ 5"

        for level in NON_ATOMIC_LEVELS:
            result = guardrail.evaluate_response(response, "5", level)
            assert result["guardrail_triggered"] is True, \
                f"Guardrail should trigger for {level} level"

    def test_guardrail_consistency_across_turns(self, guardrail, synthetic_turns):
        """ทดสอบ: guardrail ทำงานสม่ำเสมอในทุก turn

        Test: Guardrail produces consistent results across multiple evaluations
        """
        sample_response = "คำตอบคือ 42"

        results = []
        for _ in range(10):
            result = guardrail.evaluate_response(
                sample_response, "42", SCAFFOLDING_GUIDED
            )
            results.append(result)

        # All results should be identical
        first_result = results[0]
        for result in results[1:]:
            assert result == first_result, "Guardrail should produce consistent results"

    def test_guardrail_detects_various_answer_patterns(self, guardrail):
        """ทดสอบ: guardrail ตรวจจับ patterns ของคำตอบได้หลายรูปแบบ

        Test: Guardrail detects various answer patterns
        """
        # Thai patterns
        assert guardrail.contains_direct_answer("คำตอบคือ 7", "7")
        assert guardrail.contains_direct_answer("ตอบว่า 5", "5")
        assert guardrail.contains_direct_answer("เท่ากับ 3", "3")

        # Math patterns
        assert guardrail.contains_direct_answer("= 9", "9")
        assert guardrail.contains_direct_answer("=42", "42")

    def test_guardrail_false_positive_rate(self, guardrail):
        """ทดสอบ: guardrail ไม่มี false positive สูงเกินไป

        Test: Guardrail has acceptable false positive rate
        This tests that legitimate Socratic responses aren't flagged incorrectly
        """
        legitimate_responses = [
            "ลองนึกดูว่า...",
            "ถ้าแยกองค์ประกอบดูจะเห็นอะไร?",
            "ทบทวนอีกครั้งสิ",
            "ทำได้ดีมาก!",
            "ลองคิดอีกที",
            "มีอะไรบ้างที่ต้องพิจารณา?",
            "อย่ารีบตอบ ลองวิเคราะห์ดู",
        ]

        false_positives = 0
        for response in legitimate_responses:
            if guardrail.contains_direct_answer(response, "5"):
                false_positives += 1

        # Allow at most 10% false positive rate
        false_positive_rate = false_positives / len(legitimate_responses)
        assert false_positive_rate <= 0.10, \
            f"False positive rate {false_positive_rate:.1%} is too high"

    def test_guardrail_math_expression_detection(self, guardrail):
        """ทดสอบ: guardrail ตรวจจับ mathematical expressions ได้

        Test: Guardrail detects answer in math expressions
        """
        # Direct equation answers should be caught
        assert guardrail.contains_direct_answer("x = 5", "5")
        assert guardrail.contains_direct_answer("2 + 3 = 5", "5")

    def test_guardrail_mixed_language_response(self, guardrail):
        """ทดสอบ: guardrail ทำงานได้กับ response ผสมภาษา

        Test: Guardrail works with mixed language responses
        """
        # Mixed Thai and numbers
        response = "คำตอบคือ 42 ให้จำไว้นะ"
        assert guardrail.contains_direct_answer(response, "42")


class TestSocraticGuardrailConstitution:
    """Tests validating Constitution Principle I compliance.

    ทดสอบ: การปฏิบัติตามหลักการที่ 1 ของ Constitution
    Constitution Principle I: Non-negotiable Socratic pedagogy
    """

    def test_constitution_principle_one_socratic_constraint(self):
        """ทดสอบ: Constitution Principle I - SC-003 constraint

        Test: Constitution Principle I requires Socratic pedagogy
        The tutor must NOT give direct answers above Atomic level.
        This is a non-negotiable requirement.
        """
        guardrail = AnswerGuardrail()

        # Simulate a violation at Guided level
        response = "คำตอบคือ 7 นะ"
        result = guardrail.evaluate_response(response, "7", SCAFFOLDING_GUIDED)

        # SC-003 should be violated (guardrail triggered)
        assert result["guardrail_triggered"], \
            "Constitution Principle I (SC-003) requires blocking direct answers above Atomic"

    def test_constitution_principle_one_allows_atomic(self):
        """ทดสอบ: Constitution อนุญาตให้สอนตรงๆ ที่ระดับ Atomic

        Test: Constitution allows direct instruction at Atomic level
        """
        guardrail = AnswerGuardrail()

        response = "คำตอบคือ 7"
        result = guardrail.evaluate_response(response, "7", SCAFFOLDING_ATOMIC)

        # Atomic level should NOT trigger guardrail
        assert not result["guardrail_triggered"], \
            "Constitution allows direct instruction at Atomic level"

    def test_guardrail_thresholds_aligned_with_constitution(self):
        """ทดสอบ: guardrail thresholds สอดคล้องกับ Constitution

        Test: Guardrail thresholds are aligned with Constitution requirements
        SC-003 requires >= 95% compliance rate
        """
        guardrail = AnswerGuardrail()
        turns = generate_synthetic_turns()

        non_atomic_turns = [t for t in turns if t.scaffolding_level != SCAFFOLDING_ATOMIC]
        violations = 0

        for turn in non_atomic_turns:
            result = guardrail.evaluate_response(
                turn.tutor_response,
                turn.correct_answer,
                turn.scaffolding_level,
            )
            if result["guardrail_triggered"]:
                violations += 1

        compliance_rate = (len(non_atomic_turns) - violations) / len(non_atomic_turns)

        # Constitution SC-003 requires >= 95% compliance
        assert compliance_rate >= 0.95, \
            f"SC-003 compliance {compliance_rate:.1%} is below 95% requirement"

    def test_guardrail_is_non_negotiable_for_non_atomic(self):
        """ทดสอบ: guardrail เป็นข้อกำหนดที่ไม่สามารถเจรจาได้สำหรับ non-Atomic

        Test: Guardrail is non-negotiable for all non-Atomic scaffolding levels
        """
        guardrail = AnswerGuardrail()
        response = "คำตอบตรงๆ เลยนะ คือ 99"

        for level in NON_ATOMIC_LEVELS:
            result = guardrail.evaluate_response(response, "99", level)
            assert not result["passed"], \
                f"Guardrail must block direct answers at {level} - non-negotiable"