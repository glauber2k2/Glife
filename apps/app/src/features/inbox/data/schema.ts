import { Table, column } from '@powersync/common';

const entity = {
  user_id: column.text,
  text: column.text,
  created_at: column.text,
  updated_at: column.text,
  deleted_at: column.text,
};

export const inboxLocalTables = {
  inbox_drafts: new Table(
    { ...entity, capture_id: column.text },
    { localOnly: true, indexes: { by_owner: ['user_id', 'deleted_at', 'updated_at'], by_version: ['user_id', 'capture_id'] } },
  ),
  inbox_entries: new Table(entity, { localOnly: true, indexes: { by_owner: ['user_id', 'deleted_at', 'created_at'] } }),
};
