#!/usr/bin/env python3
"""Điểm gọi tương thích cho bộ cài NSIS chuẩn qua electron-builder.

Cài dependency của repo rồi chạy npm run dist:setup. Cả lệnh đó lẫn
dist:win dùng installer/installer.nsh để chọn chế độ cài mới/cập nhật.
"""
import json
import os
from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parent.parent
version = json.loads((root / "package.json").read_text(encoding="utf-8"))["version"]
if len(sys.argv) > 2 or (len(sys.argv) == 2 and sys.argv[1] != version):
    sys.exit(f"Phiên bản phải khớp package.json ({version}).")

npm = "npm.cmd" if os.name == "nt" else "npm"
sys.exit(subprocess.call([npm, "run", "dist:setup"], cwd=root))
