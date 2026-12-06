# Architecture (initial plan)

The application is intended to be a static React application served under either `/` or a GitHub Pages repository path. Hash routing avoids server-side route fallback requirements, at the cost of hash-based URLs and special handling for in-document anchors. IndexedDB through Dexie is the planned local source of truth; no server, authentication or runtime telemetry is planned. Repositories should isolate persistence from UI; future sync would require a transport, authentication, tombstone retention, conflict policy, and a protocol beyond local revision numbers.

The implementation is incomplete. See `PLAN.md` for progress; this document describes intent, not a guarantee that every part exists yet.
