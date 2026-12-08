const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const newman = require('newman');
const collection = require('../postman/collection.json');
const { createPostsServer } = require('./posts-server');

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
    return await new Promise((resolve, reject) => {
      newman.run(options, (error, summary) => error ? reject(error) : resolve(summary.run));
    });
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
      assert.equal(result.stats.requests.total, collection.item.length);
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
  assert.equal(result.stats.requests.total, collection.item.length);
  assert.equal(result.failures.length, 0, 'Newman reported failures');
  assert.ok(fs.statSync(path.join(dir, 'newman.xml')).size > 0);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
