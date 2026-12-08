# Posts API contract tests

This learning project uses Postman and Newman to test a small, stateful posts API. A local Node.js fixture makes it possible to create, update and delete a post, read back its state, and check how the tests behave when the server returns incorrect data. The original project used JSONPlaceholder. The current fixture defines its own validation rules and stores changes in memory for the lifetime of the process.

## Run the functional suite

Use Node.js 24 and npm 11. The tested Node patch version is in `.nvmrc`. From the repository root run:

```sh
npm ci --engine-strict --ignore-scripts
npm test
npm run test:regression
```

Each automated run starts a fresh fixture on a temporary loopback port and closes it afterwards. Newman prints the functional results and writes a JUnit report under `artifacts/run-*/newman.xml` for local runs. An unexpected assertion or request failure makes the command exit unsuccessfully.

| Scenario | What the collection checks |
| --- | --- |
| List and read posts | JSON content type, status, post structure, positive integer IDs, seed ID and field values |
| Create | HTTP 201, assigned ID and submitted fields, followed by a GET using that ID |
| Update | HTTP 200, correct ID and all revised fields, followed by a GET to verify the stored update |
| Invalid input | A blank title returns HTTP 400 and the expected error object |
| Delete | HTTP 200 and an empty JSON object, followed by HTTP 404 on read and on repeated deletion |

The regression command runs the collection twice with controlled faults. One response returns ID 999 for the seed post. The other acknowledges an update with a stale title. Each run must fail exactly the assertion for that fault. A completely green collection also fails this regression check.

Both commands check that all 10 expected requests ran once and that each executed its three named assertions. Skipping an assertion or replacing it with a duplicate fails the run. When intentionally changing the contract, update the expected checks in `scripts/run-tests.js` alongside the collection.

For interactive use, run `npm run fixture`, then import [the collection](postman/collection.json) and [the local environment](postman/environment.json) into Postman. Select the local environment and run the entire collection in order. The create request sets the collection variable `createdId`. The standalone fixture listens on `127.0.0.1:3131`. Stop it with Ctrl+C to discard the data.

## Jenkins

Use a Pipeline from SCM or a multibranch Pipeline with a Unix agent, Git, Node.js 24, npm 11 and the JUnit plugin. The [Jenkinsfile](Jenkinsfile) uses the SCM revision selected by the job and installs from the lockfile. The functional stage publishes and archives only its own `artifacts/build-<BUILD_NUMBER>/newman.xml`. An existing build directory stops the stage before publication. Failed functional tests can still publish their freshly generated report. The regression stage checks the two deliberately incorrect responses.

## Separate JMeter exercise

The [JMeter 5.6.3 plan](jmeter/test_plan.jmx) sends two GET requests to the standalone fixture on loopback. Defaults are one thread, one iteration and a one-second ramp-up. Each sampler expects HTTP 200 and has a finite timeout. Timing is recorded separately from the functional assertions.

With JMeter 5.6.3 installed, start `npm run fixture` in one terminal. From the repository root in a second POSIX shell:

```sh
mkdir -p artifacts
sample_dir=$(mktemp -d artifacts/jmeter-XXXXXX)
jmeter -n -t jmeter/test_plan.jmx -l "$sample_dir/samples.jtl" -j "$sample_dir/jmeter.log"
```

Inspect the sample count, response codes, success flags and elapsed times in the JTL. Two samples against an in-memory service are a smoke measurement. They provide no estimate of production throughput or scalability.

## Dependency review

Newman is a pinned development dependency. Its built-in CLI and JUnit reporters replace the legacy HTML reporter, which required Newman 4. The lockfile overrides Lodash to 4.18.1 to address [GHSA-r5fr-rjxr-66jc](https://github.com/advisories/GHSA-r5fr-rjxr-66jc). Keep a full functional and fault-detection run when changing these pins.

An npm override pins Handlebars to 4.7.10 in the Postman Runtime dependency tree while keeping Newman at 6.1.3. To review remaining advisories, run `npm audit --include=dev` with registry access. Re-run both test commands after a dependency update.

On 8 December 2026, npm reported 0 critical, 10 high and 7 moderate findings for this lockfile, including development dependencies.

## Historical evidence

- The [archived Newman HTML report](reports/postman_test_report.html) records the August 2024 JSONPlaceholder run with 5 requests and 17 passing assertions.
- The [archived JMeter CSV](jmeter/results/jmeter_test_report.csv) contains five samples from the earlier exercise.

Both files are historical snapshots. Current reports are generated in the ignored `artifacts/` directory.
