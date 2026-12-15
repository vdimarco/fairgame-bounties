Follow-up to the first revision, after review. Two corrections and one removal.

**Corrected: the Tcl/Tk data collection.** The first revision looked for `tcl/` inside the `tkinter` package. A stock CPython install keeps no `tcl` directory there (only `.py` files); the script libraries live in `<base_prefix>/tcl/tcl8.6` and `<base_prefix>/tcl/tk8.6`, and the runtime DLLs in `<base_prefix>/DLLs`. That helper silently returned an empty list, so `datas` was empty and nothing was collected. `_tcl_tk_datas()` now globs those two locations, with the old package-relative lookup kept only as a last resort. The new test builds a fake CPython layout in a temp dir and asserts the four entries it must return.

**Removed: the default endpoint change.** This revision leaves `RUSTCHAIN_API` as it was. The thread does support the new endpoint, but PR #8678 already carries that change together with a TLS fallback, and a bare-IP HTTPS endpoint without one turns a timeout into an `SSLError` on Windows machines that do not trust the certificate. That belongs in one patch, not two.

**Removed: `--collect-data tkinter`** from the build script, which collected nothing for the same reason.

**What is left:**
- `build_windows_miner.ps1`: hidden imports for `tkinter`, `tkinter.ttk`, `tkinter.messagebox`, `tkinter.scrolledtext`.
- `rustchain_windows_miner.spec`: the corrected `_tcl_tk_datas()` wired into `Analysis(datas=...)`, plus the same hidden imports.
- `rustchain_miner_setup.bat`: after setup, run the built exe with `--help` and fail loudly if it cannot start.
- `tests/test_windows_miner_bundle.py`: four tests covering the tkinter-optional CLI, the spec's data helper against a real CPython layout, and the batch file's exit-code path.

Note on scope: the `TK_AVAILABLE` import guard is already on `main`, so this patch does not claim to add it. What it adds is the build configuration the bug report asks for ("PyInstaller hidden imports / hooks"), and a test that fails if that collection regresses.

Tests: `python -m pytest -q tests/test_windows_miner_bundle.py` gives 4 passed, run in `python:3.12-bookworm` after installing `pytest flask requests`. The repo's full suite is not green on this machine before the change either, so I am not claiming it.

Written with model assistance from the issue thread; reviewed and corrected before this revision.
