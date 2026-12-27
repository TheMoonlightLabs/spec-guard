import test from 'node:test';
import assert from 'node:assert/strict';
import { lintGithubWorkflow } from '../src/index.js';

test('lintGithubWorkflow: flags pull_request_target pwn-request, unpinned actions, and passwordless sudo', () => {
  const vulnerable = `
name: CI
on:
  pull_request_target:
permissions: write-all
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          ref: \${{ github.event.pull_request.head.sha }}
      - run: sudo apt-get update && npm test
`;
  const res = lintGithubWorkflow(vulnerable);
  assert.equal(res.valid, false);
  const rules = res.issues.map(i => i.rule);
  assert.ok(rules.includes('gha-pull-request-target-pwn'));
  assert.ok(rules.includes('gha-unpinned-action'));
  assert.ok(rules.includes('gha-passwordless-sudo'));
  assert.ok(rules.includes('gha-overbroad-permissions'));
});

test('lintGithubWorkflow: passes hardened SHA-pinned least-privilege workflow with grade A', () => {
  const hardened = `
name: Hardened CI
on:
  pull_request:
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@692973e3d937129bcbf40652eb9f2f61becf3332
      - run: npm ci && npm test
`;
  const res = lintGithubWorkflow(hardened);
  assert.equal(res.valid, true);
  assert.equal(res.grade, 'A');
  assert.equal(res.score, 100);
  assert.equal(res.metrics.actions_checked, 1);
});

test('lintGithubWorkflow: warns when top-level permissions block is omitted', () => {
  const missingPerms = `
name: Minimal
on: [push]
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@692973e3d937129bcbf40652eb9f2f61becf3332
      - run: npm test
`;
  const res = lintGithubWorkflow(missingPerms);
  assert.equal(res.valid, true);
  assert.ok(res.issues.some(i => i.rule === 'gha-missing-permissions'));
});
