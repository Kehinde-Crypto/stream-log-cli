import { parseArgs } from 'node:util';
import { processJsonlFile, serializeSummary } from './processor.ts';

const { values } = parseArgs({
  options: {
    file: { type: 'string', short: 'f' },
    'max-errors': { type: 'string', default: '20' },
  },
});

if (!values.file) {
  console.error('Usage: node src/index.ts --file <path-to-jsonl> [--max-errors 20]');
  process.exit(1);
}

const controller = new AbortController();
const handleSignal = (sig: NodeJS.Signals) => {
  console.error(`\n[signal] Received ${sig}, shutting down gracefully...`);
  controller.abort();
};

process.on('SIGINT', handleSignal);
process.on('SIGTERM', handleSignal);

try {
  const maxErrors = Number.parseInt(values['max-errors'], 10);
  const summary = await processJsonlFile(values.file, {
    signal: controller.signal,
    maxErrors: Number.isFinite(maxErrors) && maxErrors > 0 ? maxErrors : 20,
  });

  console.log(serializeSummary(summary));

  if (summary.aborted) {
    process.exitCode = 130;
  }
} catch (err) {
  const code = (err as NodeJS.ErrnoException)?.code ?? 'UNKNOWN_ERROR';
  console.error(JSON.stringify({ code, message: (err as Error).message }));
  process.exitCode = 1;
} finally {
  process.off('SIGINT', handleSignal);
  process.off('SIGTERM', handleSignal);
}