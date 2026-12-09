alter table public.atbara_bridge_commands drop constraint atbara_bridge_commands_command_check;

alter table public.atbara_bridge_commands
add constraint atbara_bridge_commands_command_check
check (command = any (array[
  'ATBARA:PING',
  'ATBARA:STATUS',
  'ATBARA:DIFF',
  'ATBARA:BUILD',
  'ATBARA:FILE_READ',
  'ATBARA:FILE_READ_RANGE',
  'ATBARA:FILE_WRITE',
  'ATBARA:FILE_DELETE',
  'ATBARA:GIT_STATUS',
  'ATBARA:GIT_DIFF',
  'ATBARA:FILE_REPLACE',
  'ATBARA:GIT_STAGE',
  'ATBARA:GIT_UNSTAGE_BACKUPS',
  'ATBARA:GIT_COMMIT_PUSH',
  'ATBARA:GIT_VERIFY',
  'ATBARA:FILE_LIST',
  'ATBARA:GIT_COMMIT_PUSH_BATCH'
]::text[]));
