#!/usr/bin/env python3
"""Organize exported Google Stitch pages into NYRVEN reference groups.

Run from the NYRVEN project root (the folder containing refs/):
    python sort_nyrven_refs.py                 # preview only
    python sort_nyrven_refs.py --apply         # perform the moves + build index
    python sort_nyrven_refs.py --apply --yes   # no confirmation prompt

The script moves whole page folders; it does not edit code.html, screen.png,
or images inside an exported page folder. Unknown page folders are preserved
under refs/unclassified/ rather than guessed into a product category.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable


@dataclass(frozen=True)
class PageRule:
    destination: str
    category: str
    group: str
    title: str


# Each key is the original folder name from the supplied Stitch export tree.
# The original code.html / screen.png / images contents stay together.
PAGE_RULES: dict[str, PageRule] = {
    # Public website
    "nyrven_home_desktop": PageRule("public/home", "public", "home", "Home"),
    "nyrven_about_desktop": PageRule("public/pages/about", "public", "pages", "About"),
    "nyrven_faq_desktop": PageRule("public/pages/faq", "public", "pages", "FAQ"),
    "nyrven_report_bug_desktop": PageRule("public/support/report_bug", "public", "support", "Report Bug"),
    "nyrven_documentation_desktop": PageRule("public/documentation", "public", "documentation", "Documentation"),
    "nyrven_changelog_desktop": PageRule("public/content/changelog", "public", "content", "Changelog"),
    "nyrven_project_detail_desktop": PageRule("public/projects/project_detail", "public", "projects", "Project Detail"),
    "nyrven_mini_project_detail_desktop": PageRule("public/mini_projects/mini_project_detail", "public", "mini_projects", "Mini Project Detail"),
    "nyrven_terms_of_service_desktop": PageRule("public/legal/terms_of_service", "public", "legal", "Terms of Service"),
    "nyrven_privacy_policy_desktop": PageRule("public/legal/privacy_policy", "public", "legal", "Privacy Policy"),
    "nyrven_license_desktop": PageRule("public/legal/license", "public", "legal", "License"),

    # User account, authentication, wallet, and payment pages
    "nyrven_sign_in_desktop": PageRule("user/auth/sign_in", "user", "auth", "Sign In"),
    "nyrven_create_account_desktop": PageRule("user/auth/create_account", "user", "auth", "Create Account"),
    "nyrven_verify_email_desktop": PageRule("user/auth/verify_email", "user", "auth", "Verify Email"),
    "nyrven_email_verified_desktop": PageRule("user/auth/email_verified", "user", "auth", "Email Verified"),
    "nyrven_forgot_password_desktop": PageRule("user/auth/forgot_password", "user", "auth", "Forgot Password"),
    "nyrven_reset_password_desktop": PageRule("user/auth/reset_password", "user", "auth", "Reset Password"),
    "nyrven_account_status_desktop": PageRule("user/account/account_status", "user", "account", "Account Status"),
    "nyrven_account_banned_desktop": PageRule("user/account/account_banned", "user", "account", "Account Banned"),
    "nyrven_profile_desktop": PageRule("user/profile/profile", "user", "profile", "Profile"),
    "nyrven_my_wallet_desktop": PageRule("user/wallet/my_wallet", "user", "wallet", "My Wallet"),
    "nyrven_buy_credits_desktop": PageRule("user/wallet/buy_credits", "user", "wallet", "Buy Credits"),
    "nyrven_qris_checkout_desktop": PageRule("user/payments/qris_checkout", "user", "payments", "QRIS Checkout"),
    "nyrven_rank_progression_desktop": PageRule("user/progression/rank_progression", "user", "progression", "Rank Progression"),

    # Admin Control Center
    "nyrven_admin_access_verification_desktop": PageRule("admin/access/access_verification", "admin", "access", "Admin Access Verification"),
    "nyrven_admin_control_center_overview_desktop": PageRule("admin/dashboard/control_center_overview", "admin", "dashboard", "Admin Control Center Overview"),
    "nyrven_admin_analytics_reports_desktop": PageRule("admin/dashboard/analytics_reports", "admin", "dashboard", "Admin Analytics & Reports"),
    "nyrven_admin_announcement_management_delivery_status_desktop": PageRule("admin/content/announcement_management", "admin", "content", "Announcement Management"),
    "nyrven_admin_changelog_management_desktop": PageRule("admin/content/changelog_management", "admin", "content", "Changelog Management"),
    "nyrven_admin_projects_management_desktop": PageRule("admin/content/projects_management", "admin", "content", "Projects Management"),
    "nyrven_admin_mini_projects_management_desktop": PageRule("admin/content/mini_projects_management", "admin", "content", "Mini Projects Management"),
    "nyrven_admin_credit_package_custom_pricing_settings_desktop": PageRule("admin/credits/credit_package_custom_pricing_settings", "admin", "credits", "Credit Package & Custom Pricing Settings"),
    "nyrven_admin_daily_reset_queue_cohort_monitor_desktop": PageRule("admin/credits/daily_reset_queue_cohort_monitor", "admin", "credits", "Daily Reset Queue & Cohort Monitor"),
    "nyrven_admin_wallet_credit_grant_deduct_dialog_desktop": PageRule("admin/credits/wallet_credit_grant_deduct_dialog", "admin", "credits", "Wallet Credit Grant / Deduct Dialog"),
    "nyrven_admin_qris_transactions_payment_reconciliation_desktop": PageRule("admin/payments/qris_transactions_payment_reconciliation", "admin", "payments", "QRIS Transactions & Payment Reconciliation"),
    "nyrven_admin_webhook_event_log_desktop": PageRule("admin/payments/webhook_event_log", "admin", "payments", "Webhook Event Log"),
    "nyrven_admin_tool_operation_monitoring_desktop": PageRule("admin/tools/tool_operation_monitoring", "admin", "tools", "Tool Operation Monitoring"),
    "nyrven_admin_useful_tools_pricing_desktop": PageRule("admin/tools/useful_tools_pricing", "admin", "tools", "Useful Tools Pricing"),
    "nyrven_admin_user_management_desktop": PageRule("admin/users/user_management", "admin", "users", "User Management"),
    "nyrven_admin_user_detail_moderation_drawer_desktop": PageRule("admin/users/user_detail_moderation_drawer", "admin", "users", "User Detail & Moderation Drawer"),
    "nyrven_admin_role_permission_editor_desktop": PageRule("admin/users/role_permission_editor", "admin", "users", "Role & Permission Editor"),
    "nyrven_admin_rank_tier_configuration_desktop": PageRule("admin/users/rank_tier_configuration", "admin", "users", "Rank & Tier Configuration"),
    "nyrven_admin_system_settings_desktop": PageRule("admin/system/system_settings", "admin", "system", "System Settings"),
    "nyrven_admin_audit_log_viewer_desktop": PageRule("admin/system/audit_log_viewer", "admin", "system", "Audit Log Viewer"),

    # Global/application-level visual
    "nyrven_splash_screen": PageRule("system/splash_screen", "system", "system", "Splash Screen"),
}

CONTAINER_DIRS = {"public", "user", "admin", "system", "unclassified"}


def humanize(value: str) -> str:
    value = re.sub(r"^nyrven_", "", value, flags=re.IGNORECASE)
    value = re.sub(r"_desktop$", "", value, flags=re.IGNORECASE)
    return " ".join(part.upper() if part in {"faq", "qris", "otp", "api"} else part.capitalize()
                    for part in value.split("_"))


def is_page_folder(path: Path) -> bool:
    return path.is_dir() and any((path / name).is_file() for name in ("code.html", "screen.png"))


def get_candidates(refs_dir: Path) -> list[tuple[Path, Path, bool]]:
    """Return (source, destination, mapped) for immediate unorganized page folders."""
    candidates: list[tuple[Path, Path, bool]] = []
    for source in sorted(refs_dir.iterdir(), key=lambda p: p.name.casefold()):
        if not source.is_dir() or source.name.casefold() in CONTAINER_DIRS:
            continue
        if source.name.startswith("."):
            continue
        if source.name in PAGE_RULES:
            destination = refs_dir / PAGE_RULES[source.name].destination
            mapped = True
        else:
            destination = refs_dir / "unclassified" / source.name
            mapped = False
        candidates.append((source, destination, mapped))
    return candidates


def write_index(refs_dir: Path) -> tuple[Path, Path, int]:
    pages: list[dict] = []
    for code_file in sorted(refs_dir.rglob("code.html")):
        page_dir = code_file.parent
        try:
            relative_dir = page_dir.relative_to(refs_dir).as_posix()
        except ValueError:
            continue
        parts = Path(relative_dir).parts
        category = parts[0] if parts else "unclassified"
        group = "/".join(parts[1:-1]) if len(parts) > 2 else (parts[1] if len(parts) > 1 else "")
        rule = next((r for source_name, r in PAGE_RULES.items() if r.destination == relative_dir), None)
        if rule is None:
            # For unknown pages moved to unclassified, keep the exported folder name as the identifier.
            display_title = humanize(page_dir.name)
        else:
            display_title = rule.title
        file_list = sorted(p.relative_to(refs_dir).as_posix() for p in page_dir.rglob("*") if p.is_file())
        screen_file = page_dir / "screen.png"
        images = [p.relative_to(refs_dir).as_posix() for p in page_dir.rglob("*.png") if p.is_file() and p != screen_file]
        pages.append({
            "id": page_dir.name,
            "title": display_title,
            "category": category,
            "group": group,
            "reference_directory": relative_dir,
            "code_html": code_file.relative_to(refs_dir).as_posix(),
            "screenshot": screen_file.relative_to(refs_dir).as_posix() if screen_file.exists() else None,
            "supporting_images": sorted(images),
            "files": file_list,
        })

    manifest = {
        "project": "NYRVEN",
        "purpose": "Google Stitch exported UI references; these are design references, not production application source code.",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "page_count": len(pages),
        "categories": sorted({p["category"] for p in pages}),
        "pages": pages,
    }
    manifest_path = refs_dir / "manifest.json"
    readme_path = refs_dir / "README.md"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    grouped: dict[str, list[dict]] = {}
    for page in pages:
        grouped.setdefault(page["category"], []).append(page)
    readme_lines = [
        "# NYRVEN — Stitch Design References",
        "",
        "This folder contains exported Google Stitch design references. It is not the production frontend source code.",
        "",
        f"- Indexed pages: **{len(pages)}**",
        "- Generated: " + manifest["generated_at_utc"],
        "- Full machine-readable index: `manifest.json`",
        "",
        "## Folder convention",
        "",
        "- `public/` — public website and public content pages.",
        "- `user/` — authentication, profile, wallet, payment, and progression screens.",
        "- `admin/` — Admin Control Center screens, grouped by responsibility.",
        "- `system/` — application-level screens such as the splash screen.",
        "- `unclassified/` — exported page folders whose purpose was not confidently mapped.",
        "",
        "Each page folder keeps its original Stitch export files together: `code.html`, `screen.png`, and any `images/` assets.",
        "Do not treat exported `code.html` as the production implementation. Use it and the screenshot as design references alongside the NYRVEN Master Brief.",
        "",
        "## Indexed pages",
        "",
    ]
    for category in sorted(grouped):
        readme_lines += [f"### {category}", ""]
        for page in sorted(grouped[category], key=lambda p: p["reference_directory"].casefold()):
            readme_lines.append(f"- **{page['title']}** — `{page['reference_directory']}`")
        readme_lines.append("")
    readme_path.write_text("\n".join(readme_lines).rstrip() + "\n", encoding="utf-8")
    return manifest_path, readme_path, len(pages)


def main() -> int:
    parser = argparse.ArgumentParser(description="Sort NYRVEN Stitch reference folders into public/user/admin/system groups.")
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parent,
                        help="NYRVEN project root (default: folder containing this script).")
    parser.add_argument("--refs", type=Path, default=None,
                        help="Reference folder (default: <root>/refs).")
    parser.add_argument("--apply", action="store_true", help="Actually move folders and generate README.md + manifest.json. Without this flag, only preview.")
    parser.add_argument("--yes", action="store_true", help="Skip confirmation when --apply is used.")
    args = parser.parse_args()

    root = args.root.expanduser().resolve()
    refs_dir = (args.refs.expanduser().resolve() if args.refs else root / "refs")
    if not refs_dir.is_dir():
        print(f"ERROR: refs directory not found: {refs_dir}", file=sys.stderr)
        return 2

    candidates = get_candidates(refs_dir)
    if not candidates:
        print("No unsorted page folders found at the top level of refs/.")
        if args.apply:
            manifest_path, readme_path, count = write_index(refs_dir)
            print(f"Index refreshed: {count} page(s)")
            print(f" - {manifest_path}")
            print(f" - {readme_path}")
        else:
            print("Run with --apply to refresh refs/README.md and refs/manifest.json.")
        return 0

    print(f"NYRVEN refs sorter — {len(candidates)} folder(s) found\n")
    for source, destination, mapped in candidates:
        label = "MAPPED" if mapped else "UNCLASSIFIED"
        print(f"[{label}] {source.name}  ->  {destination.relative_to(refs_dir)}")
        if destination.exists():
            print(f"  ERROR: destination already exists; this folder will not be overwritten.")

    conflicts = [(s, d) for s, d, _ in candidates if d.exists()]
    if conflicts:
        print("\nERROR: destination conflicts detected. Resolve them manually; no folders were moved.", file=sys.stderr)
        return 3

    if not args.apply:
        print("\nPREVIEW ONLY — no files were moved.")
        print("Review the mapping, then run: python sort_nyrven_refs.py --apply")
        return 0

    if not args.yes:
        answer = input("\nApply these folder moves and generate the refs index? [y/N]: ").strip().lower()
        if answer != "y":
            print("Cancelled. No files were moved.")
            return 0

    completed: list[tuple[Path, Path]] = []
    try:
        for source, destination, _ in candidates:
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(source), str(destination))
            completed.append((source, destination))
    except Exception as exc:
        print(f"ERROR while moving folders: {exc}", file=sys.stderr)
        print("Attempting to roll back folders already moved...")
        rollback_errors = []
        for source, destination in reversed(completed):
            try:
                source.parent.mkdir(parents=True, exist_ok=True)
                shutil.move(str(destination), str(source))
            except Exception as rollback_exc:
                rollback_errors.append(f"{destination} -> {source}: {rollback_exc}")
        if rollback_errors:
            print("Rollback was incomplete:", file=sys.stderr)
            for item in rollback_errors:
                print(" - " + item, file=sys.stderr)
        return 4

    manifest_path, readme_path, count = write_index(refs_dir)
    print(f"\nDone. Moved {len(completed)} page folder(s). Indexed {count} page(s).")
    print(f" - {manifest_path}")
    print(f" - {readme_path}")
    print("Original code.html, screen.png, and nested image assets were kept together and not edited.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
