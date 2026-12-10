# AI setup

Built with Claude Code (the app itself uses Gemini) in the VS Code extension. Standing rules are in [CLAUDE.md](CLAUDE.md).

## Main prompts
1. The take-home brief pasted verbatim, then "need to build this".
2. "First give the architecture" (I reviewed the design, with the user concerns mapped to mechanisms, before any code).
3. "Create a folder and do it there" (own git repo so only this folder is submitted).

## Where the AI was wrong, and how I caught it
- **Isolation test that asserted the wrong thing.** The first versioning test asserted that *every* retrieved chunk contained "30 days". It failed because the same user's other document (`secret.txt`) was legitimately retrieved. The product behaviour was right; the test was wrong. Caught by running the suite; fixed by scoping the assertion to `policy.txt`.
- **Design flaw caught in review of the plan:** the first sketch flipped the old version to "superseded" at upload time, so a failed ingestion of the new version would have left the user with *no* current version. Changed so the swap happens in the same transaction that marks the new version ready.
- **Superuser bypasses RLS.** Row-level security alone does nothing when the app connects as the Postgres superuser (the default in the compose file). Fixed by `SET LOCAL ROLE docchat_app` inside every request transaction, and a test (`SELECT * FROM chunks` as user B returns 0 rows) that fails if this regresses.

- **Provider assumption.** I first built the LLM layer on Anthropic's SDK; you only had a Gemini key, so I swapped it (schema-constrained JSON instead of a forced tool call). The live run then exposed a bug the typecheck couldn't: Gemini returned transient 503s that surfaced to users as a generic 500. Added retry with backoff and a friendly error.

(Add your own, e.g. anything you catch while testing with real PDFs.)
