# Known Limitations

## Current Status (Sprints 1–16 Complete)

- **Multi-threaded Student Programs:** `JdiTraceExecutor` traces the `main` thread cleanly and emits explicit `UNSUPPORTED_OPERATION` trace events if secondary user threads invoke student methods.
- **Static Complexity Estimates:** `mentor.service.ts` reports measured runtime directly from `java-tracer`, while Big-O time complexity is a static heuristic labeled `observed_static_estimate` until multi-size empirical runs are performed. Optional external LLM enrichment uses `GEMINI_API_KEY`/`OPENAI_API_KEY` when provided and otherwise runs the deterministic trace-grounded analyzer.
- **Partial Code Recovery Scope:** `PartialCodeRecovery.java` handles missing trailing braces and bare main-less statement blocks via JavaParser validation; severely malformed trailing tokens (e.g., `int x = ;`) return `422 PARTIAL_UNRECOVERABLE` honestly rather than fabricating behavior.
- **Local vs Container Sandbox:** Local macOS dev relies on `SecurityPolicyGuard`, temp directory isolation, `-Xmx` heap bounds, proxy blackholing (`127.0.0.1:0`), and strict timeouts; full kernel namespace/cgroup isolation is configured for Docker Linux deployments (`docker-compose.prod.yml`).
- **Google OAuth & SMTP:** Require `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` and `SMTP_*` env vars in production `.env`.
