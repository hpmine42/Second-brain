# Data model (experimental, not wired to UI)

The initial Dexie schema uses `second-brain-app-v1`. Notes have UUIDs, timestamps, revisions, a soft-delete timestamp and optional unique `activeDailyDate`. Note bodies are separate from metadata. Versions hold document snapshots. Writes, snapshots and body updates are transacted; an expected revision is checked inside the transaction. Daily creation uses a transaction and a unique active date index. A daily in trash has no active date key; restoring it is rejected if another active daily exists for the same day.

This is an incomplete schema and has never been released. It lacks the other tables, migrations, backups, restore UI, persistence handling and many safety features. Version pruning is not implemented; this prototype snapshots every save. No migration compatibility is claimed.
