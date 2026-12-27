#!/usr/bin/env python3
"""Safely commit and push the NYRVEN project to its GitHub repository.

Place this script in the project root (next to refs/), then run:
    python commit_nyrven_to_github.py             # preflight + confirmation
    python commit_nyrven_to_github.py --dry-run   # preflight only; no commit/push

The script uses the installed Git CLI and your normal GitHub authentication
(Git Credential Manager, browser login, or configured SSH). No token is stored
in this file. If the GitHub repository already contains commits and this local
folder is not a clone of it, the script stops rather than creating unrelated
history or overwriting the remote.
"""

from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
from pathlib import Path

DEFAULT_REMOTE = "https://github.com/nyrven-commits/NyrvenWebsite.git"
DEFAULT_BRANCH = "main"
DEFAULT_MESSAGE = "Add NYRVEN Stitch design references and project handoff"

GITIGNORE_TEMPLATE = """# Dependencies and local environments
node_modules/
.venv/
venv/
__pycache__/
*.py[cod]

# Local secrets and credentials
.env
.env.*
!.env.example
*.pem
*.key
*.p12
*.pfx
firebase-adminsdk*.json
*service-account*.json
secrets/

# Build and temporary output
dist/
build/
coverage/
.cache/
*.log
*.zip
.DS_Store
Thumbs.db
"""

BLOCKED_NAMES = {
    ".env", "id_rsa", "id_ed25519", "credentials.json", "service-account.json",
    "private_key.json", "token.json", "secrets.json",
}
BLOCKED_SUFFIXES = {".pem", ".key", ".p12", ".pfx"}
MAX_FILE_BYTES = 95 * 1024 * 1024  # keep under GitHub's 100 MB single-file limit


class GitError(RuntimeError):
    pass


def run_git(args: list[str], cwd: Path, *, check: bool = True, capture: bool = True) -> subprocess.CompletedProcess:
    command = ["git", *args]
    result = subprocess.run(
        command,
        cwd=str(cwd),
        text=True,
        encoding="utf-8",
        errors="replace",
        stdout=subprocess.PIPE if capture else None,
        stderr=subprocess.PIPE if capture else None,
        shell=False,
    )
    if check and result.returncode != 0:
        detail = (result.stderr or result.stdout or "").strip()
        raise GitError(f"Command failed: {' '.join(command)}\n{detail}")
    return result


def git_output(args: list[str], cwd: Path, *, allow_failure: bool = False) -> str:
    result = run_git(args, cwd, check=not allow_failure)
    return (result.stdout or "").strip()


def ensure_gitignore(root: Path, dry_run: bool) -> None:
    path = root / ".gitignore"
    if not path.exists():
        print(".gitignore: not found; a safe starter .gitignore will be created." if not dry_run
              else ".gitignore: missing; would create a starter file to exclude secrets and generated files.")
        if not dry_run:
            path.write_text(GITIGNORE_TEMPLATE, encoding="utf-8")
    else:
        print(".gitignore: found; existing rules will be preserved (not overwritten).")


def check_git_available() -> None:
    try:
        subprocess.run(["git", "--version"], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    except (FileNotFoundError, subprocess.CalledProcessError) as exc:
        raise GitError("Git CLI is not installed or is not available on PATH. Install Git for Windows/macOS/Linux first.") from exc


def inspect_candidate_files(root: Path) -> tuple[list[str], list[str]]:
    """Return (blocked secret-like paths, oversized paths) from non-ignored project files."""
    listing = git_output(["ls-files", "--others", "--cached", "--exclude-standard"], root)
    paths = [line for line in listing.splitlines() if line.strip()]
    blocked: list[str] = []
    oversized: list[str] = []
    for relative in paths:
        p = Path(relative)
        name = p.name.lower()
        if (name in BLOCKED_NAMES or (name.startswith(".env") and name != ".env.example")
                or name.endswith(tuple(BLOCKED_SUFFIXES))):
            blocked.append(relative)
            continue
        if ("firebase-adminsdk" in name or "service-account" in name
                or ("credential" in name and name.endswith(".json"))):
            blocked.append(relative)
            continue
        full = root / p
        try:
            if full.is_file() and full.stat().st_size > MAX_FILE_BYTES:
                oversized.append(f"{relative} ({full.stat().st_size / (1024 * 1024):.1f} MB)")
        except OSError:
            pass
    return sorted(set(blocked)), sorted(set(oversized))


def ensure_repo(root: Path, remote: str, branch: str, dry_run: bool) -> None:
    git_dir = root / ".git"
    if not git_dir.exists():
        if dry_run:
            print("DRY RUN: no local .git folder; would inspect the remote first, then initialize only if it has no branch history.")
            return
        # Do not initialize a new history over a repository that already has commits.
        remote_refs = subprocess.run(
            ["git", "ls-remote", "--heads", remote],
            cwd=str(root), text=True, encoding="utf-8", errors="replace",
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, shell=False,
        )
        if remote_refs.returncode != 0:
            raise GitError(f"Cannot inspect GitHub remote. Check URL/network/authentication.\n{remote_refs.stderr.strip()}")
        if remote_refs.stdout.strip():
            raise GitError(
                "This folder is not a Git clone, but the GitHub repository already has branch history.\n"
                "To protect existing remote files/history, first clone the repository, copy your NYRVEN project files into that clone,\n"
                f"then place/run this script inside the clone:\n  git clone {remote}"
            )
        print("No local .git folder found and remote has no branches: a new local Git repository can be initialized.")
        if not dry_run:
            run_git(["init"], root)
            run_git(["branch", "-M", branch], root)
            run_git(["remote", "add", "origin", remote], root)
        return

    top = Path(git_output(["rev-parse", "--show-toplevel"], root)).resolve()
    if top != root.resolve():
        raise GitError(f"Script root is not the Git repository root. Git root is: {top}")

    current_remote = git_output(["remote", "get-url", "origin"], root, allow_failure=True)
    if not current_remote:
        print(f"No origin remote found; it will be added: {remote}")
        if not dry_run:
            run_git(["remote", "add", "origin", remote], root)
    elif current_remote.rstrip("/") != remote.rstrip("/"):
        raise GitError(
            f"Existing origin URL does not match the requested repository.\n"
            f"Current: {current_remote}\nExpected: {remote}\n"
            "Review it manually; this script will not silently replace an existing remote."
        )

    current_branch = git_output(["branch", "--show-current"], root, allow_failure=True)
    local_branch_exists = bool(git_output(["branch", "--list", branch], root, allow_failure=True))
    if current_branch != branch:
        if local_branch_exists:
            print(f"Switching to existing local branch '{branch}'.")
            if not dry_run:
                run_git(["switch", branch], root)
        elif not git_output(["rev-parse", "--verify", "HEAD"], root, allow_failure=True):
            print(f"Renaming the unborn branch to '{branch}'.")
            if not dry_run:
                run_git(["branch", "-M", branch], root)
        else:
            raise GitError(
                f"Current branch is '{current_branch or '(detached)'}' and '{branch}' does not exist.\n"
                "Switch/rename the branch intentionally, then run this script again."
            )


def check_remote_history(root: Path, branch: str, dry_run: bool) -> None:
    if dry_run:
        print("Remote-history check: skipped in --dry-run mode (no network operation).")
        return
    run_git(["fetch", "origin", branch], root, check=False)
    remote_ref = f"refs/remotes/origin/{branch}"
    exists = run_git(["show-ref", "--verify", "--quiet", remote_ref], root, check=False).returncode == 0
    if not exists:
        print(f"Remote branch origin/{branch} does not exist yet; first push will create it.")
        return
    head_exists = bool(git_output(["rev-parse", "--verify", "HEAD"], root, allow_failure=True))
    if not head_exists:
        raise GitError(
            f"Remote branch origin/{branch} already has commits, while this local repository has no commit.\n"
            "Clone the repository first, copy your project files into the clone, then rerun this script."
        )
    ancestor = run_git(["merge-base", "--is-ancestor", remote_ref, "HEAD"], root, check=False)
    if ancestor.returncode != 0:
        raise GitError(
            f"The remote branch origin/{branch} contains commits not present in your local branch, or the histories differ.\n"
            "No push was attempted. Integrate the remote history first (for example: git pull --rebase origin main),\n"
            "resolve any conflicts, then rerun this script."
        )


def main() -> int:
    parser = argparse.ArgumentParser(description="Commit and push the NYRVEN project to GitHub safely.")
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parent,
                        help="Project root (default: folder containing this script).")
    parser.add_argument("--remote", default=DEFAULT_REMOTE, help=f"Git remote URL (default: {DEFAULT_REMOTE}).")
    parser.add_argument("--branch", default=DEFAULT_BRANCH, help=f"Target branch (default: {DEFAULT_BRANCH}).")
    parser.add_argument("--message", default=DEFAULT_MESSAGE, help="Commit message.")
    parser.add_argument("--dry-run", action="store_true", help="Run local preflight only; do not initialize, commit, or push.")
    parser.add_argument("--yes", action="store_true", help="Skip the final confirmation prompt.")
    args = parser.parse_args()

    root = args.root.expanduser().resolve()
    if not root.is_dir():
        print(f"ERROR: project root does not exist: {root}", file=sys.stderr)
        return 2
    if not (root / "refs").is_dir():
        print(f"ERROR: refs/ folder not found in project root: {root}", file=sys.stderr)
        return 2

    try:
        check_git_available()
        ensure_gitignore(root, args.dry_run)
        blocked, oversized = inspect_candidate_files(root) if (root / ".git").exists() else ([], [])
        if blocked:
            raise GitError("Potential secrets/credentials were found by filename; remove them or add them to .gitignore before committing:\n  - " + "\n  - ".join(blocked))
        if oversized:
            raise GitError("Files exceed the safe 95 MB preflight limit. Use Git LFS or exclude them:\n  - " + "\n  - ".join(oversized))

        ensure_repo(root, args.remote, args.branch, args.dry_run)
        if not args.dry_run:
            check_remote_history(root, args.branch, args.dry_run)

        if args.dry_run:
            print("\nDRY RUN COMPLETE — no repository files were staged, committed, or pushed.")
            print(f"Project root: {root}")
            print(f"Remote:       {args.remote}")
            print(f"Branch:       {args.branch}")
            print("Run without --dry-run to continue with Git staging, review, commit, and push.")
            return 0

        # Re-check after possible .gitignore creation and repository initialization.
        blocked, oversized = inspect_candidate_files(root)
        if blocked:
            raise GitError("Potential secrets/credentials were found; refusing to stage:\n  - " + "\n  - ".join(blocked))
        if oversized:
            raise GitError("Files exceed the safe 95 MB preflight limit:\n  - " + "\n  - ".join(oversized))

        run_git(["add", "-A"], root)
        staged = git_output(["diff", "--cached", "--name-only"], root)
        if not staged:
            print("No new changes to commit.")
        else:
            print("\nFiles staged for commit:")
            print(git_output(["diff", "--cached", "--stat"], root) or staged)

        status = git_output(["status", "--short"], root)
        if status:
            print("\nGit status:")
            print(status)

        print(f"\nTarget repository: {args.remote}")
        print(f"Target branch:    {args.branch}")
        print("No GitHub token is embedded in this script; Git will use your configured authentication.")
        if not args.yes:
            answer = input("\nCommit (when there are staged changes) and push these project files now? [y/N]: ").strip().lower()
            if answer != "y":
                print("Cancelled. Staged files remain local; no commit or push was performed.")
                return 0

        if staged:
            run_git(["commit", "-m", args.message], root, capture=False)
        run_git(["push", "-u", "origin", args.branch], root, capture=False)
        print("\nSUCCESS: NYRVEN project pushed to GitHub.")
        print(f"Repository: {args.remote}")
        print(f"Branch:     {args.branch}")
        print("Next: import/refresh this GitHub repository in Google AI Studio Build mode.")
        return 0

    except (GitError, OSError, subprocess.SubprocessError) as exc:
        print(f"\nERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
