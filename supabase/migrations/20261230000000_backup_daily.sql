-- Daily backups when something changed: a "daily" kind and a fingerprint of what was sent.

alter table public.backup_log drop constraint if exists backup_log_kind_check;
alter table public.backup_log add constraint backup_log_kind_check
  check (kind in ('keepalive', 'weekly', 'daily', 'manual'));

-- sha256 of the backed-up data, so the daily job can skip days with no changes.
alter table public.backup_log add column if not exists digest text;
