import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

export type LogSummary = {
  totalLines: number;
  validCount: number;
  malformedCount: number;
  aborted: boolean;
  totalsByToken: Record<string, bigint>;
  errors: Array<{ line: number; code: string; detail: string }>;
};

type RawTx = {
  token?: unknown;
  amountWei?: unknown;
  status?: unknown;
};

export async function processJsonlFile(
  filePath: string,
  options: { signal?: AbortSignal; maxErrors?: number } = {}
): Promise<LogSummary> {
  const { signal, maxErrors = 20 } = options;

  const summary: LogSummary = {
    totalLines: 0,
    validCount: 0,
    malformedCount: 0,
    aborted: false,
    totalsByToken: {},
    errors: [],
  };

  const fileStream = createReadStream(filePath, { encoding: 'utf8' });
  const rl = createInterface({
    input: fileStream,
    crlfDelay: Infinity,
  });

  const onAbort = () => {
    summary.aborted = true;
    rl.close();
    fileStream.destroy();
  };

  if (signal) {
    if (signal.aborted) {
      onAbort();
      return summary;
    }
    signal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    for await (const rawLine of rl) {
      if (signal?.aborted) {
        summary.aborted = true;
        break;
      }

      const line = rawLine.trim();
      if (!line) continue;

      summary.totalLines += 1;

      let parsed: RawTx;
      try {
        parsed = JSON.parse(line) as RawTx;
      } catch {
        summary.malformedCount += 1;
        if (summary.errors.length < maxErrors) {
          summary.errors.push({
            line: summary.totalLines,
            code: 'INVALID_JSON',
            detail: line.slice(0, 80),
          });
        }
        continue;
      }

      if (
        typeof parsed.token !== 'string' ||
        parsed.token.length === 0 ||
        typeof parsed.amountWei !== 'string' ||
        !/^\d+$/.test(parsed.amountWei)
      ) {
        summary.malformedCount += 1;
        if (summary.errors.length < maxErrors) {
          summary.errors.push({
            line: summary.totalLines,
            code: 'SCHEMA_MISMATCH',
            detail: 'Expected string token and numeric string amountWei',
          });
        }
        continue;
      }

      // Only sum confirmed entries (ignore pending/failed without crashing)
      if (parsed.status === 'confirmed') {
        const token = parsed.token.toUpperCase();
        const prev = summary.totalsByToken[token] ?? 0n;
        summary.totalsByToken[token] = prev + BigInt(parsed.amountWei);
      }

      summary.validCount += 1;
    }
  } finally {
    signal?.removeEventListener('abort', onAbort);
    rl.close();
  }

  return summary;
}

export function serializeSummary(summary: LogSummary): string {
  // Deterministic key order + BigInt-safe JSON serialization
  const orderedTotals: Record<string, string> = {};
  for (const key of Object.keys(summary.totalsByToken).sort()) {
    orderedTotals[key] = summary.totalsByToken[key].toString();
  }

  return JSON.stringify(
    {
      ...summary,
      totalsByToken: orderedTotals,
    },
    null,
    2
  );
}