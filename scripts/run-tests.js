const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const newman = require('newman');
const collection = require('../postman/collection.json');
const { createPostsServer } = require('./posts-server');

// Independent of the collection so deleting a request or assertion cannot lower the baseline.
const expectedChecks = new Map([
  ['List posts', [200, 'List contains the seed and well-formed posts']],
  ['Read seed post', [200, 'Requested post identity and values']],
  ['Create post', [201, 'Created post has an assigned ID and submitted fields']],
  ['Read created post', [200, 'Created data persisted']],
  ['Update created post', [200, 'Updated post matches submitted fields']],
  ['Read updated post', [200, 'Updated data persisted']],
  ['Reject blank title', [400, 'Invalid payload error']],
  ['Delete created post', [200, 'Empty deletion acknowledgement']],
  ['Read deleted post', [404, 'Deleted resource is absent']],
  ['Delete again', [404, 'Repeated delete reports missing resource']],
]);

function verifyCoverage(executions) {
  const names = executions.map(execution => execution.item.name);
  assert.deepEqual(names.sort(), [...expectedChecks.keys()].sort(), 'Incomplete or unexpected request coverage');
  for (const { item, assertions = [] } of executions) {
    const [status, contract] = expectedChecks.get(item.name);
    for (const check of assertions) {
      assert.ok(!check.skipped, `Skipped assertion in ${item.name}: ${check.assertion}`);
    }
    assert.deepEqual(
      assertions.map(check => check.assertion).sort(),
      ['JSON response', `HTTP ${status}`, contract].sort(),
      `Unexpected assertion coverage in ${item.name}`,
    );
  }
}

async function run(fault, reportDir) {
  const server = createPostsServer(fault);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const options = {
      collection,
      envVar: [{ key: 'baseUrl', value: 'http://127.0.0.1:' + server.address().port }],
      ignoreRedirects: true,
      timeout: 60000,
      timeoutRequest: 5000,
      reporters: reportDir ? ['cli', 'junit'] : [],
      reporter: reportDir ? { junit: { export: path.join(reportDir, 'newman.xml') } } : {},
    };
    const result = await new Promise((resolve, reject) => {
      newman.run(options, (error, summary) => error ? reject(error) : resolve(summary.run));
    });
    verifyCoverage(result.executions);
    return result;
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

async function main() {
  if (process.argv.includes('--regression')) {
    for (const [fault, expected] of [
      ['wrong-id', 'Requested post identity and values'],
      ['stale-update', 'Updated post matches submitted fields'],
    ]) {
      const result = await run(fault);
      assert.deepEqual(result.failures.map(f => f.error.test), [expected]);
      console.log(fault + ' detected by: ' + expected);
    }
    return;
  }
  fs.mkdirSync('artifacts', { recursive: true });
  const dir = process.env.BUILD_NUMBER
    ? path.join('artifacts', 'build-' + process.env.BUILD_NUMBER)
    : fs.mkdtempSync(path.join('artifacts', 'run-'));
  if (process.env.BUILD_NUMBER) fs.mkdirSync(dir);
  const result = await run('none', dir);
  console.log('JUnit report: ' + path.join(dir, 'newman.xml'));
  assert.equal(result.failures.length, 0, 'Newman reported failures');
  assert.ok(fs.statSync(path.join(dir, 'newman.xml')).size > 0);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
