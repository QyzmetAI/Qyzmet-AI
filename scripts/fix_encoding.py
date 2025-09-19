from __future__ import annotations

from pathlib import Path
import json
from typing import Iterable

try:
    from ftfy import fix_text  # type: ignore
except Exception:  # pragma: no cover
    fix_text = None  # will fallback below


TEXT_EXTS = {".md", ".json", ".yml", ".yaml", ".txt"}
SKIP_DIRS = {"node_modules", ".git", "dist", "build", "out", "coverage"}


REPLACEMENTS = {
    "вЂ”": "—",
    "вЂ“": "–",
    "вЂ™": "’",
    "вЂœ": "“",
    "вЂќ": "”",
    "вЂ¦": "…",
    "в€’": "−",
    "в„–": "№",
    "в‰¤": "≤",
    "в‰¥": "≥",
    "в†’": "→",
    "в†”": "↔",
    "в€¢": "•",
    "вЂ ": "†",
    "вЂ¡": "‡",
    "в€¼": "≈",
}


def iter_targets(root: Path) -> Iterable[Path]:
    for p in root.rglob("*"):
        if not p.is_file():
            continue
        if p.suffix.lower() not in TEXT_EXTS:
            continue
        if any(part in SKIP_DIRS for part in p.parts):
            continue
        yield p


def conservative_fix(text: str) -> str:
    """Apply conservative replacements for common mojibake artifacts."""
    out = text
    for k, v in REPLACEMENTS.items():
        out = out.replace(k, v)
    return out


def fix_content(text: str, is_json: bool) -> str | None:
    # Prefer ftfy if available
    fixed = fix_text(text) if fix_text else text
    if fixed == text:
        # Try conservative fix if nothing changed but artifacts may exist
        fixed = conservative_fix(text)
    if is_json:
        try:
            json.loads(fixed)
        except Exception:
            # As last resort, attempt conservative fix on original text
            fixed2 = conservative_fix(text)
            try:
                json.loads(fixed2)
                fixed = fixed2
            except Exception:
                return None
    return fixed if fixed != text else None


def main() -> int:
    root = Path(".")
    changed: list[str] = []
    for p in iter_targets(root):
        try:
            src = p.read_text(encoding="utf-8")
        except Exception:
            try:
                src = p.read_text(encoding="utf-8", errors="replace")
            except Exception:
                continue
        fixed = fix_content(src, p.suffix.lower() == ".json")
        if fixed is None:
            continue
        p.write_text(fixed, encoding="utf-8")
        changed.append(str(p))
    if changed:
        print("\n".join(changed))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

