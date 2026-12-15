Closes #44.

Adds `docs/backup-restore.md`, a runbook for signer state, and links it from `README.md` and `docs/operations.md`.

It covers what the issue asks for:

- What to back up: the data dir (`decisions.log` and its rotations, `checkpoint.json` and its rotations) and the key dir, kept separate.
- Cadence, tied to `checkpoint_interval_secs` (default 300, 0 disables) and `checkpoint_backup_count` (default 3, env `NKLAVE_CHECKPOINT_BACKUP_COUNT`).
- Consistent snapshots three ways: stopped signer, live signer with a copy order that cannot produce a checkpoint ahead of its log, and a Kubernetes `VolumeSnapshot` of the StatefulSet's `data` PVC.
- Restore, including the rule for restoring an older backup: import the EIP-3076 interchange from the newest source first, and never sign below the last watermark.
- Migration to a new host and from Web3Signer via interchange import/export.

**Verification status, stated plainly:** the commands and paths were checked against the tree at `c593948`, and two defects found in review are fixed here: the first draft renamed the old PVC, which Kubernetes refuses (`metadata.name` is immutable), so the restore now snapshots the claim before deleting it; and the live-copy order in 3.2 was backwards, so the checkpoint is now copied first. The runbook has **not** been executed against a live signer with test keys, which is the issue's third acceptance point. I would rather flag that than claim it.

Written with model assistance from the code and the issue; reviewed and corrected before sending.
