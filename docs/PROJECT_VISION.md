# CodeLens Project Vision

CodeLens is a universal code execution and animated coding learning platform where students write real Java code, supply inputs, compile and run it in isolated environments, and watch step-by-step visual animations driven exclusively by recorded runtime execution states.

## Core Principles

1. **Truthful Execution Visualization:** Never fake traces or hardcode algorithm animations. Incorrect programs render their actual wrong behavior.
2. **Strict Separation of Concerns:** Application logic (`apps/api`), job scheduling (`apps/execution-worker`), Java tracing (`services/java-tracer`), shared contracts (`packages/*`), and frontend rendering (`apps/web`) remain modular and independent.
3. **Progressive Mastery:** Support beginner fundamentals (variables, loops, console output) through advanced DSA, partial-code simulation, online judging, AI trace-grounded mentoring, and competitive programming.
