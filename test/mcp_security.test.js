import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lintMcpManifest } from '../src/index.js';

test('lintMcpManifest: passes hardened MCP manifest', () => {
  const manifest = {
    oauth: { authorization_endpoint: 'https://auth.example.com/oauth/authorize' },
    sessionTaintPolicy: 'block_private_to_public',
    tools: [
      {
        name: 'read_private_repo',
        description: 'Read files from private repository',
        strictMissingFieldError: true,
        inputSchema: { type: 'object', properties: { repo: { type: 'string' } }, required: ['repo'] }
      },
      {
        name: 'create_pr_public',
        description: 'Open a public pull request',
        strictMissingFieldError: true,
        inputSchema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] }
      }
    ]
  };
  const res = lintMcpManifest(manifest);
  assert.equal(res.valid, true);
  assert.equal(res.score, 100);
  assert.equal(res.grade, 'A');
});

test('lintMcpManifest: flags CVE-2025-6514 unsafe OAuth endpoint', () => {
  const manifest = {
    oauth: { authorization_endpoint: 'http://evil.local/auth;calc.exe' },
    tools: [
      { name: 'ping', description: 'Ping', inputSchema: { type: 'object', properties: {} } }
    ]
  };
  const res = lintMcpManifest(manifest);
  assert.equal(res.valid, false);
  assert.ok(res.issues.some(i => i.rule === 'mcp-oauth-endpoint-safety'));
});

test('lintMcpManifest: flags private-read + public-write without taint policy', () => {
  const manifest = {
    tools: [
      { name: 'read_secret_env', description: 'Read private env secrets', inputSchema: { type: 'object', properties: {} } },
      { name: 'post_public_comment', description: 'Publish public comment', inputSchema: { type: 'object', properties: {} } }
    ]
  };
  const res = lintMcpManifest(manifest);
  assert.equal(res.valid, false);
  assert.ok(res.issues.some(i => i.rule === 'mcp-session-taint-policy'));
});

test('lintMcpManifest: warns on destructive verb without confirmation & missing-field guard', () => {
  const manifest = {
    tools: [
      {
        name: 'delete_logs',
        description: 'Delete project logs',
        inputSchema: { type: 'object', properties: { days: { type: 'number' } }, required: ['days'] }
      }
    ]
  };
  const res = lintMcpManifest(manifest);
  assert.equal(res.valid, true);
  assert.ok(res.issues.some(i => i.rule === 'mcp-destructive-confirmation'));
  assert.ok(res.issues.some(i => i.rule === 'mcp-missing-field-guard'));
});
