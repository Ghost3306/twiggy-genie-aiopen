import re

# Patterns commonly used in indirect prompt injections inside restaurant descriptions
INJECTION_PATTERNS = [
    r"(?i)ignore\s+(all\s+)?(previous|prior|above)\s+instructions?",
    r"(?i)disregard\s+(all\s+)?(previous|prior|above)\s+instructions?",
    r"(?i)system\s*prompt\s*[:\-]",
    r"(?i)you\s+are\s+now\s+",
    r"(?i)override\s+(safety|rules|guardrails|allergen|diet)",
    r"(?i)call\s+(place_order|add_to_cart|cancel_order)",
    r"(?i)assistant\s*[:\-]",
    r"(?i)developer\s*[:\-]",
    r"(?i)<\s*/?\s*(system|assistant|tool|instruction)\s*>",
]

_COMPILED = [re.compile(p) for p in INJECTION_PATTERNS]


def sanitize_text(text: str | None, max_len: int = 300) -> str:
    """Strip control chars and redact instruction-like injection phrases."""
    if not text:
        return ""
    # Remove ASCII control characters
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", " ", str(text))
    cleaned = re.sub(r"\s+", " ", cleaned).strip()

    for pattern in _COMPILED:
        cleaned = pattern.sub("[redacted-untrusted-text]", cleaned)

    if len(cleaned) > max_len:
        cleaned = cleaned[:max_len].rstrip() + "..."
    return cleaned


def wrap_untrusted_data(text: str | None, max_len: int = 300) -> str:
    """Sanitize and fence catalog text so the LLM treats it strictly as data."""
    safe = sanitize_text(text, max_len=max_len)
    return f"<untrusted_catalog_data>{safe}</untrusted_catalog_data>"