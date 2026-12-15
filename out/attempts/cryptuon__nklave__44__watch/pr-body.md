Closes #44.

Adds `docs/backup-restore.md`, a runbook for signer state, and links it from `README.md` and `docs/operations.md`.

It covers what the issue asks for:

- What to back up: the data dir (`decisions.log` and its rotations, `checkpoint.json` and its rotations) and the key dir, kept separate.
- Cadence, tied to `checkpoint_interval_secs` (default 300, 0 disables) and `checkpoint_backup_count` (default 3, env `NKLAVE_CHECKPOINT_BACKUP_COUNT`).
- Consistent snapshots three ways: stopped signer, live signer with a copy order that cannot produce a checkpoint ahead of its log, and a Kubernetes `VolumeSnapshot` of the StatefulSet's `data` PVC.
- Restore, including the rule for restoring an older backup: import the EIP-3076 interchange from the newest source first, and never sign below the last watermark.
- Migration to a new host and from Web3Signer via interchange import/export.

**Verification status, stated plainly:** the stopped-signer backup and restore path was walked against a live signer built from this tree at `c593948`, with keys from `generate-test-keys` and `--network none`: checkpoint created, signer stopped, backup copied in the documented order, data dir destroyed, restored, signer restarted, and `/admin/state` read back with the same `sequence_number` as before. The full output is in the patch's notes. Two defects found in review are fixed here: the first draft renamed the old PVC, which Kubernetes refuses (`metadata.name` is immutable), so the restore now snapshots the claim before deleting it; and the live-copy order in 3.2 was backwards, so the checkpoint is now copied first.

What the walk does **not** prove: nothing signed during the run, so the watermark stayed at sequence 0 and the EIP-3076 import path was not exercised. The Kubernetes steps (4.2) were checked against the API rules but not run against a cluster.

Written with model assistance from the code and the issue; reviewed and corrected before sending.
