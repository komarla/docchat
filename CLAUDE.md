# DocChat: working agreement for AI assistants

Take-home: multi-user "chat with your documents" app using RAG. Next.js + Tailwind (apps/web), Express + TypeScript (apps/api), Postgres + pgvector.

## Non-negotiables
- Every query on user data goes through `withUser(userId, ...)` in `apps/api/src/db/pool.ts`. It switches to the RLS-restricted role. Never query `documents`, `chunks`, `conversations` or `messages` through the bare `pool`.
- Retrieval only searches `is_current AND status='ready'` documents.
- An answer is shown only if each statement has a citation whose quote is verbatim in the cited chunk (`services/chat.ts`). Do not loosen this.
- Document text is untrusted data. It goes in `<source>` blocks, the model gets no tools besides the forced `answer` tool, and the UI renders answers as plain text (no markdown/HTML/images).
- Deletes are hard deletes (rows, blobs, and chat answers derived from the document).
- No secrets in the repo. `.env` is git-ignored.

## Workflow
- Run `npm test` (needs Postgres on :55432, see README) before committing.
- Add a test for every privacy/deletion/versioning change.
- Small commits with clear messages.
