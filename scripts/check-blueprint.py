"""Check the initial project blueprint without external dependencies."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
REQUIRED = (
    "README.md", "PROJECT.md", "ARCHITECTURE.md", "DESIGN.md",
    "ROADMAP.md", "CONTRIBUTING.md", "AGENTS.md", "SECURITY.md",
    "docs/KRILLION-RESEARCH.md", "docs/CI-CD.md",
    "docs/TESTING.md", "docs/PRIVACY.md",
    "docs/REFERENCE-PROJECTS.md", "docs/INTEGRATION-RESEARCH.md",
    "docs/PERFORMANCE.md",
)
errors = []
for name in REQUIRED:
    file = ROOT / name
    if not file.is_file():
        errors.append(f"Missing: {name}")
        continue
    text = file.read_text(encoding="utf-8")
    if not text.strip():
        errors.append(f"Empty: {name}")
    for target in re.findall(r"\]\(([^\s)]+)\)", text):
        if "://" in target or target.startswith("#") or target.startswith("mailto:"):
            continue
        path = target.split("#", 1)[0]
        if path and not (file.parent / path).exists():
            errors.append(f"{name}: broken relative link: {target}")
if errors:
    print("\n".join(errors), file=sys.stderr)
    sys.exit(1)
print(f"Blueprint: {len(REQUIRED)} required documents and relative links OK")
