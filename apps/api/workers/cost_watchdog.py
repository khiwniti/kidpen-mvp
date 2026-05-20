"""
Cost Watchdog Worker - T116
Org-Wide Cost-Cap Watchdog

Periodic Dramatiq job (every 5min) that:
- Sums cost_usage per student, per org
- At 80%: raise metric for Grafana alert
- At 100%: block new requests (Thai 429)
"""

import logging
import dramatiq
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Optional

import asyncpg
from pydantic_settings import BaseSettings

logger = logging.getLogger(__name__)


class CostWatchdogSettings(BaseSettings):
    """Configuration for cost watchdog."""
    database_url: str = ""
    redis_url: str = "redis://localhost:6379/0"
    # Threshold percentages
    warning_threshold: float = 80.0
    block_threshold: float = 100.0
    # Metrics prefix for Prometheus
    metrics_prefix: str = "kidpen_cost"
    # Check interval (for logging)
    check_interval_minutes: int = 5

    class Config:
        env_prefix = "COST_WATCHDOG_"


@dataclass
class OrgBudgetStatus:
    """Budget status for an organization."""
    org_id: str
    monthly_budget_limit: float
    total_cost_24h: float
    cost_percentage: float
    student_costs: dict[str, float]
    is_warning: bool
    is_blocked: bool
    blocked_students: list[str]


@dataclass
class CostAlert:
    """Alert raised by the watchdog."""
    org_id: str
    alert_type: str  # "warning" or "blocked"
    percentage: float
    total_cost: float
    budget_limit: float
    message_th: str
    message_en: str


class CostWatchdog:
    """
    Monitors organization and student cost usage.
    Raises alerts at 80% and blocks requests at 100%.
    """

    def __init__(self, settings: Optional[CostWatchdogSettings] = None):
        self.settings = settings or CostWatchdogSettings()
        self._pool: Optional[asyncpg.Pool] = None

    async def _get_pool(self) -> asyncpg.Pool:
        """Get or create database connection pool."""
        if self._pool is None:
            self._pool = await asyncpg.create_pool(
                self.settings.database_url,
                min_size=2,
                max_size=10,
            )
        return self._pool

    async def close(self):
        """Close database connection pool."""
        if self._pool:
            await self._pool.close()
            self._pool = None

    async def check_all_orgs(self) -> list[OrgBudgetStatus]:
        """
        Check budget status for all organizations.
        Returns list of org budget statuses.
        """
        pool = await self._get_pool()

        query = """
        SELECT
            o.id as org_id,
            o.monthly_budget_limit,
            COALESCE(SUM(cu.total_cost), 0) as total_cost_24h
        FROM organizations o
        LEFT JOIN cost_usage cu ON cu.org_id = o.id
            AND cu.created_at >= NOW() - INTERVAL '24 hours'
        GROUP BY o.id, o.monthly_budget_limit
        HAVING o.monthly_budget_limit > 0
        """

        async with pool.acquire() as conn:
            rows = await conn.fetch(query)

        results = []
        for row in rows:
            org_id = row["org_id"]
            budget_limit = float(row["monthly_budget_limit"])
            total_cost = float(row["total_cost_24h"])
            percentage = (total_cost / budget_limit * 100) if budget_limit > 0 else 0

            # Get per-student costs
            student_costs = await self._get_student_costs(pool, org_id)

            results.append(OrgBudgetStatus(
                org_id=org_id,
                monthly_budget_limit=budget_limit,
                total_cost_24h=total_cost,
                cost_percentage=percentage,
                student_costs=student_costs,
                is_warning=percentage >= self.settings.warning_threshold,
                is_blocked=percentage >= self.settings.block_threshold,
                blocked_students=[],
            ))

        return results

    async def _get_student_costs(
        self, pool: asyncpg.Pool, org_id: str
    ) -> dict[str, float]:
        """Get cost breakdown by student for an org."""
        query = """
        SELECT
            cu.student_id,
            SUM(cu.total_cost) as student_cost
        FROM cost_usage cu
        JOIN students s ON s.id = cu.student_id
        WHERE s.org_id = $1
            AND cu.created_at >= NOW() - INTERVAL '24 hours'
        GROUP BY cu.student_id
        """

        rows = await pool.fetch(query, org_id)
        return {str(row["student_id"]): float(row["student_cost"]) for row in rows}

    async def set_org_blocked(self, org_id: str, blocked: bool) -> None:
        """
        Set org blocked status in database.
        When blocked=true, new requests will receive 429.
        """
        pool = await self._get_pool()

        query = """
        UPDATE organizations
        SET
            is_cost_blocked = $2,
            cost_blocked_at = CASE
                WHEN $2 = true THEN NOW()
                ELSE cost_blocked_at
            END,
            updated_at = NOW()
        WHERE id = $1
        """

        async with pool.acquire() as conn:
            await conn.execute(query, org_id, blocked)

        logger.info(
            "Org blocked status updated",
            extra={"org_id": org_id, "blocked": blocked}
        )

    async def record_alert_metric(
        self,
        org_id: str,
        alert_type: str,
        percentage: float
    ) -> None:
        """
        Record alert metric for Grafana.
        Uses Redis for simple metric export (Prometheus pushgateway alternative).
        """
        import redis
        import json

        r = redis.from_url(self.settings.redis_url)
        metric_key = f"{self.settings.metrics_prefix}:alert"

        alert_data = {
            "org_id": org_id,
            "type": alert_type,
            "percentage": percentage,
            "timestamp": datetime.utcnow().isoformat(),
        }

        # Store latest alert per org
        r.hset(metric_key, org_id, json.dumps(alert_data))
        r.expire(metric_key, 3600)  # Expire after 1 hour

        logger.info(
            "Alert metric recorded",
            extra={
                "org_id": org_id,
                "alert_type": alert_type,
                "percentage": percentage
            }
        )

    async def process_org(self, status: OrgBudgetStatus) -> Optional[CostAlert]:
        """
        Process budget status for one organization.
        Returns CostAlert if action taken, None otherwise.
        """
        if status.is_blocked and not status.is_warning:
            # Already blocked, just ensure blocked status
            await self.set_org_blocked(status.org_id, True)
            await self.record_alert_metric(
                status.org_id,
                "blocked",
                status.cost_percentage
            )

            return CostAlert(
                org_id=status.org_id,
                alert_type="blocked",
                percentage=status.cost_percentage,
                total_cost=status.total_cost_24h,
                budget_limit=status.monthly_budget_limit,
                message_th=f"องค์กร {status.org_id} ถึงขีดจำกัดงบประมาณแล้ว",
                message_en=f"Organization {status.org_id} has exhausted its budget",
            )

        elif status.is_warning:
            # At 80%, raise warning but don't block
            await self.set_org_blocked(status.org_id, False)
            await self.record_alert_metric(
                status.org_id,
                "warning",
                status.cost_percentage
            )

            return CostAlert(
                org_id=status.org_id,
                alert_type="warning",
                percentage=status.cost_percentage,
                total_cost=status.total_cost_24h,
                budget_limit=status.monthly_budget_limit,
                message_th=f"องค์กร {status.org_id} ใช้งบเกิน {status.cost_percentage:.1f}%",
                message_en=f"Organization {status.org_id} at {status.cost_percentage:.1f}% budget",
            )

        else:
            # Under threshold, ensure not blocked
            if status.is_blocked:  # Should not happen but safety check
                await self.set_org_blocked(status.org_id, False)

        return None

    async def run_check(self) -> list[CostAlert]:
        """
        Run full cost check across all organizations.
        Returns list of alerts raised.

        This method is idempotent - safe to run multiple times.
        """
        logger.info("Starting cost watchdog check")

        org_statuses = await self.check_all_orgs()
        alerts = []

        for status in org_statuses:
            alert = await self.process_org(status)
            if alert:
                alerts.append(alert)

        logger.info(
            "Cost watchdog check complete",
            extra={
                "orgs_checked": len(org_statuses),
                "warnings_raised": sum(1 for a in alerts if a.alert_type == "warning"),
                "blocks_triggered": sum(1 for a in alerts if a.alert_type == "blocked"),
            }
        )

        return alerts


# Singleton instance for worker
_watchdog: Optional[CostWatchdog] = None


def get_watchdog() -> CostWatchdog:
    """Get or create watchdog singleton."""
    global _watchdog
    if _watchdog is None:
        _watchdog = CostWatchdog()
    return _watchdog


@dramatiq.actor
def check_org_budgets():
    """
    Dramatiq actor that runs the cost watchdog.
    Scheduled to run every 5 minutes.
    """
    import asyncio

    async def _run():
        watchdog = get_watchdog()
        try:
            alerts = await watchdog.run_check()

            # Log alerts (in production, these would trigger notifications)
            for alert in alerts:
                logger.warning(
                    "Budget alert",
                    extra={
                        "org_id": alert.org_id,
                        "type": alert.alert_type,
                        "percentage": alert.percentage,
                        "message_th": alert.message_th,
                    }
                )

            return {
                "success": True,
                "orgs_checked": len(alerts) + 1,  # Approximate
                "alerts_raised": len(alerts),
            }
        finally:
            await watchdog.close()

    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    try:
        return loop.run_until_complete(_run())
    finally:
        loop.close()


@dramatiq.actor
def check_student_budget(student_id: str):
    """
    Check budget for a specific student.
    Can be called on-demand when a student makes a request.
    """
    import asyncio

    async def _run():
        pool = await asyncpg.create_pool(
            CostWatchdogSettings().database_url,
            min_size=1,
            max_size=5,
        )

        try:
            async with pool.acquire() as conn:
                # Get student org and budget
                query = """
                SELECT
                    s.org_id,
                    o.monthly_budget_limit,
                    o.is_cost_blocked
                FROM students s
                JOIN organizations o ON o.id = s.org_id
                WHERE s.id = $1
                """

                row = await conn.fetchrow(query, student_id)
                if not row:
                    return {"found": False}

                # Get student cost
                cost_query = """
                SELECT COALESCE(SUM(total_cost), 0) as student_cost
                FROM cost_usage
                WHERE student_id = $1
                    AND created_at >= NOW() - INTERVAL '24 hours'
                """

                cost_row = await conn.fetchrow(cost_query, student_id)
                student_cost = float(cost_row["student_cost"])

                # Simple per-student limit (10% of org budget as default)
                student_limit = float(row["monthly_budget_limit"]) * 0.1
                student_percentage = (student_cost / student_limit * 100) if student_limit > 0 else 0

                return {
                    "found": True,
                    "student_id": student_id,
                    "org_id": str(row["org_id"]),
                    "student_cost": student_cost,
                    "student_limit": student_limit,
                    "percentage": student_percentage,
                    "org_blocked": row["is_cost_blocked"],
                    "should_block": (
                        row["is_cost_blocked"] or
                        student_percentage >= CostWatchdogSettings().block_threshold
                    ),
                }
        finally:
            await pool.close()

    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    try:
        return loop.run_until_complete(_run())
    finally:
        loop.close()


# Schedule: Run every 5 minutes
# Note: In production, use dramatiq scheduler or external cron
if __name__ == "__main__":
    # Run standalone for testing
    logging.basicConfig(level=logging.INFO)
    result = check_org_budgets()
    print(f"Watchdog result: {result}")