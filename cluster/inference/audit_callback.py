"""LiteLLM usage audit. Prompts, completions, and keys stay out of the record."""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone

from litellm.integrations.custom_logger import CustomLogger


def _utcnow() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


class AuditLogger(CustomLogger):
    def _emit(self, kwargs, response_obj, start_time, end_time, decision: str) -> None:
        usage = {}
        if response_obj is not None:
            usage = getattr(response_obj, "usage", None) or {}
            if hasattr(usage, "model_dump"):
                usage = usage.model_dump()
            elif not isinstance(usage, dict):
                usage = {
                    "prompt_tokens": getattr(usage, "prompt_tokens", None),
                    "completion_tokens": getattr(usage, "completion_tokens", None),
                    "total_tokens": getattr(usage, "total_tokens", None),
                }
        latency_ms = None
        try:
            latency_ms = int((end_time - start_time).total_seconds() * 1000)
        except Exception:
            latency_ms = None
        record = {
            "red-rover.record": "audit",
            "red-rover.action": "model.usage",
            "red-rover.decision": decision,
            "red-rover.model": kwargs.get("model") or "",
            "red-rover.prompt_tokens": usage.get("prompt_tokens"),
            "red-rover.completion_tokens": usage.get("completion_tokens"),
            "red-rover.total_tokens": usage.get("total_tokens"),
            "red-rover.latency_ms": latency_ms,
            "at": _utcnow(),
        }
        sys.stdout.write(json.dumps({k: v for k, v in record.items() if v is not None and v != ""}, sort_keys=True) + "\n")
        sys.stdout.flush()

    def log_success_event(self, kwargs, response_obj, start_time, end_time):
        self._emit(kwargs, response_obj, start_time, end_time, "allow")

    def log_failure_event(self, kwargs, response_obj, start_time, end_time):
        self._emit(kwargs, response_obj, start_time, end_time, "error")

    async def async_log_success_event(self, kwargs, response_obj, start_time, end_time):
        self._emit(kwargs, response_obj, start_time, end_time, "allow")

    async def async_log_failure_event(self, kwargs, response_obj, start_time, end_time):
        self._emit(kwargs, response_obj, start_time, end_time, "error")


audit_logger = AuditLogger()
