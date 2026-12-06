#!/usr/bin/env python3
"""Export every source file of Hesba into all_codes.txt and all_codes.md (repo root).

Walks app/src, app/tests, the repo-root files and the app root config files
(extensions: .ts .tsx .css .json .md .py .bat .yml), skipping node_modules,
dist, .git and generated folders. Output is UTF-8 with a deterministic order.
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
EXTS = {".ts", ".tsx", ".css", ".json", ".md", ".py", ".bat", ".yml"}
SKIP_DIRS = {"node_modules", "dist", ".git", ".superpowers", "test-results",
             "playwright-report", "dev-dist", "coverage", "assets"}
SKIP_FILES = {"package-lock.json", "all_codes.txt", "all_codes.md"}
LANG = {".ts": "ts", ".tsx": "tsx", ".css": "css", ".json": "json", ".md": "markdown",
        ".py": "python", ".bat": "bat", ".yml": "yaml"}


def wanted(path: Path) -> bool:
    return path.suffix.lower() in EXTS and path.name not in SKIP_FILES


def walk(folder: Path):
    for p in folder.rglob("*"):
        rel_parts = p.relative_to(ROOT).parts
        if any(part in SKIP_DIRS for part in rel_parts[:-1]) or (p.is_dir() and p.name in SKIP_DIRS):
            continue
        if p.is_file() and wanted(p):
            yield p


def collect() -> list[Path]:
    found: set[Path] = set()
    for sub in ("app/src", "app/tests", ".github"):
        d = ROOT / sub
        if d.is_dir():
            found.update(walk(d))
    for base in (ROOT, ROOT / "app"):  # root files and app root config files (not recursive)
        for p in base.iterdir():
            if p.is_file() and wanted(p):
                found.add(p)
    return sorted(found, key=lambda p: p.relative_to(ROOT).as_posix())


def fence_for(text: str) -> str:
    """A backtick fence longer than any run of backticks inside the text."""
    longest = run = 0
    for ch in text:
        run = run + 1 if ch == "`" else 0
        longest = max(longest, run)
    return "`" * max(3, longest + 1)


def main() -> int:
    files = collect()
    txt, md = [], ["# Hesba: all code\n"]
    for p in files:
        rel = p.relative_to(ROOT).as_posix()
        text = p.read_text(encoding="utf-8", errors="replace").replace("\r\n", "\n")
        txt.append(f"{'=' * 80}\n{rel}\n{'=' * 80}\n{text}\n")
        fence = fence_for(text)
        md.append(f"\n## {rel}\n\n{fence}{LANG[p.suffix.lower()]}\n{text}\n{fence}\n")
    (ROOT / "all_codes.txt").write_text("\n".join(txt), encoding="utf-8", newline="\n")
    (ROOT / "all_codes.md").write_text("".join(md), encoding="utf-8", newline="\n")
    print(f"Exported {len(files)} files to all_codes.txt and all_codes.md")
    return 0


if __name__ == "__main__":
    sys.exit(main())
