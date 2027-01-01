import test from 'node:test';
import assert from 'node:assert/strict';
import { processJsonlFile } from './processor.ts';

test('processes valid and malformed JSONL lines deterministically', async () => {
  const summary = await processJsonlFile('sample.jsonl');

  assert.equal(summary.totalLines, 5);
  assert.equal(summary.validCount, 3);
  assert.equal(summary.malformedCount, 2);
  assert.equal(summary.aborted, false);
  assert.equal(summary.totalsByToken.USDC, 1500000n);
  assert.equal(summary.totalsByToken.ETH, 1000000000000000000n);
  assert.equal(summary.errors[0]?.code, 'INVALID_JSON');
  assert.equal(summary.errors[1]?.code, 'SCHEMA_MISMATCH');
});