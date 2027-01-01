# Zero-Framework Streaming Transaction Log Processor

A Node.js streaming ingestion and aggregation CLI that processes large JSONL transaction logs in bounded memory, isolates malformed records, sums confirmed balances with `BigInt`, and handles graceful shutdowns (`SIGINT`/`SIGTERM`).

## Concept & Scope

- **What it is:** A streaming data reducer/parser for large transaction log files.
- **What it is not:** A full production backend (no HTTP API, auth, message broker, or database persistence wired in yet).
- **Why it matters for Web3:** Indexers, reconciliation scripts, and settlement auditors routinely hit multi-gigabyte logs where whole-file reads fail or floating-point math corrupts balances.

## Architecture & Flow

1. **Stream Reader (`node:fs` + `node:readline`):** Reads lines incrementally under backpressure instead of buffering the entire file in RAM.
2. **Abort Controller:** Binds `SIGINT` and `SIGTERM` to close the reader, destroy the stream, and mark the run as aborted.
3. **Validation Gate:** Separates JSON syntax failures (`INVALID_JSON`) from schema/type mismatches (`SCHEMA_MISMATCH`).
4. **Deterministic Aggregation:** Accumulates `confirmed` `amountWei` values using `BigInt` and serializes keys in sorted order.

## Failure & Edge-Case Matrix

| Scenario | Expected Behavior | Exit / Output Signal |
| :--- | :--- | :--- |
| Corrupted JSON line | Increment `malformedCount`, record capped error, continue | Run completes with error entry |
| Non-numeric or float `amountWei` | Reject in schema check; never coerce via `Number` | `SCHEMA_MISMATCH` |
| `pending` or `failed` status | Counted as valid syntax if shaped right, excluded from confirmed totals | Not added to `totalsByToken` |
| `Ctrl+C` (`SIGINT` / `SIGTERM`) | Stop intake, flush summary, avoid hanging handles | `aborted: true`, exit code `130` |
| Missing file / unreadable path | Surface structured error without silent success | Non-zero exit code (`1`) |

## Project Layout

```text
stream-log-cli/
├── package.json
├── sample.jsonl
└── src/
    ├── processor.ts
    ├── index.ts
    └── processor.test.ts