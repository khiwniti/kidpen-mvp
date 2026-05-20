"""Workers package for kidpen.space API.

Contains Dramatiq workers for async processing:
- dsr_worker: Data Subject Request processing (export/delete/correct)
- consent_revocation_worker: Consent revocation and PII deletion
- cost_watchdog: Org-wide cost-cap watchdog (T116)
"""

from apps.api.workers.dsr_worker import process_dsr, enqueue_dsr_processing
from apps.api.workers.consent_revocation_worker import (
    revoke_and_delete_user_data,
    enqueue_revocation,
    immediate_session_termination,
)
from apps.api.workers.cost_watchdog import (
    check_org_budgets,
    check_student_budget,
    CostWatchdog,
    CostWatchdogSettings,
)

__all__ = [
    # DSR Worker
    "process_dsr",
    "enqueue_dsr_processing",
    # Consent Revocation Worker
    "revoke_and_delete_user_data",
    "enqueue_revocation",
    "immediate_session_termination",
    # Cost Watchdog (T116)
    "check_org_budgets",
    "check_student_budget",
    "CostWatchdog",
    "CostWatchdogSettings",
]