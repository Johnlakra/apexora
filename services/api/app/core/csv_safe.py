"""CSV export hardening: neutralise spreadsheet formula injection (=, +, -, @, tab, CR at the start of a cell)."""
from typing import Any

FORMULA_START = ("=", "+", "-", "@", "\t", "\r")


def safe_cell(v: Any) -> Any:
    if v is None:
        return ""
    if isinstance(v, str) and v.startswith(FORMULA_START):
        return "'" + v
    return v


def safe_row(values: list[Any]) -> list[Any]:
    return [safe_cell(v) for v in values]
