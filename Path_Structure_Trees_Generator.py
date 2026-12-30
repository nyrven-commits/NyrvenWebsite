from collections import Counter
from pathlib import Path

OUTPUT_FILE = "struktur_folder.md"

IGNORE_DIRS = {
    ".git",
    "__pycache__",
    "node_modules",
    ".venv",
    "venv",
    "dist",
    "build",
}

IGNORE_FILES = {
    ".DS_Store",
    "Thumbs.db",
}


def format_size(size_bytes: int) -> str:
    units = ["B", "KB", "MB", "GB", "TB"]
    size = float(size_bytes)
    for unit in units:
        if size < 1024 or unit == units[-1]:
            return f"{size:.0f} {unit}" if unit == "B" else f"{size:.1f} {unit}"
        size /= 1024
    return f"{size_bytes} B"


def build_tree(
    directory: Path, prefix: str = ""
) -> tuple[list[str], int, int, Counter]:
    lines = []
    folder_count = 0
    file_count = 0
    ext_counter: Counter = Counter()

    try:
        entries = list(directory.iterdir())
    except PermissionError:
        lines.append(f"{prefix}└── [Akses ditolak]")
        return lines, folder_count, file_count, ext_counter

    filtered = []
    for entry in entries:
        if entry.is_dir() and entry.name in IGNORE_DIRS:
            continue
        if entry.is_file() and entry.name in IGNORE_FILES:
            continue
        filtered.append(entry)

    filtered.sort(key=lambda item: (not item.is_dir(), item.name.lower()))

    total = len(filtered)
    for index, entry in enumerate(filtered):
        is_last = index == total - 1
        connector = "└── " if is_last else "├── "
        extension = "    " if is_last else "│   "

        if entry.is_dir():
            folder_count += 1
            lines.append(f"{prefix}{connector}{entry.name}/")
            if not entry.is_symlink():
                sub_lines, sub_folders, sub_files, sub_exts = build_tree(
                    entry, prefix + extension
                )
                lines.extend(sub_lines)
                folder_count += sub_folders
                file_count += sub_files
                ext_counter.update(sub_exts)
        else:
            file_count += 1
            ext = entry.suffix.lower() if entry.suffix else "(tanpa ekstensi)"
            ext_counter[ext] += 1
            try:
                size_label = format_size(entry.stat().st_size)
                lines.append(f"{prefix}{connector}{entry.name} ({size_label})")
            except OSError:
                lines.append(f"{prefix}{connector}{entry.name}")

    return lines, folder_count, file_count, ext_counter


def format_ext_summary(ext_counter: Counter) -> str:
    if not ext_counter:
        return "-"
    return ", ".join(
        f"`{ext}` ({count})" for ext, count in ext_counter.most_common()
    )


def main() -> None:
    base_dir = Path(__file__).resolve().parent
    output_path = base_dir / OUTPUT_FILE

    sibling_dirs = sorted(
        [
            entry
            for entry in base_dir.iterdir()
            if entry.is_dir() and entry.name not in IGNORE_DIRS
        ],
        key=lambda item: item.name.lower(),
    )

    if not sibling_dirs:
        print(f"Tidak ada folder yang sejajar dengan script ini di: {base_dir}")
        return

    md_sections = [
        "# Struktur Direktori",
        "",
        f"Lokasi induk: `{base_dir}`",
        "",
    ]

    total_subfolders_all = 0
    total_files_all = 0

    for folder in sibling_dirs:
        tree_lines, folder_count, file_count, ext_counter = build_tree(folder)
        total_subfolders_all += folder_count
        total_files_all += file_count

        md_sections.append(f"## `{folder.name}/`")
        md_sections.append("")
        md_sections.append(f"- Subfolder: {folder_count}")
        md_sections.append(f"- File: {file_count}")
        md_sections.append(f"- Tipe file: {format_ext_summary(ext_counter)}")
        md_sections.append("")
        md_sections.append("```text")
        md_sections.append(f"{folder.name}/")
        md_sections.extend(tree_lines)
        md_sections.append("```")
        md_sections.append("")

    md_sections.append("---")
    md_sections.append(
        f"Total keseluruhan: {len(sibling_dirs)} folder utama, {total_subfolders_all} subfolder, {total_files_all} file"
    )

    output_path.write_text("\n".join(md_sections) + "\n", encoding="utf-8")
    print(f"Selesai. Output disimpan di: {output_path}")


if __name__ == "__main__":
    main()