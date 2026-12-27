import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lintOpenApi, lintLlmsTxt, lintSkillMd } from '../src/index.js';

test('lintOpenApi: valid OpenAPI 3.0 spec', () => {
  const spec = {
    openapi: '3.0.3',
    info: {
      title: 'Sample Test API',
      version: '1.0.0',
      description: 'A comprehensive API for testing dual-audience compatibility and agent tool use.'
    },
    paths: {
      '/items': {
        get: {
          operationId: 'listItems',
          summary: 'List all items',
          responses: {
            '200': { description: 'Successful item list' }
          }
        }
      }
    }
  };

  const res = lintOpenApi(spec);
  assert.equal(res.valid, true);
  assert.equal(res.grade, 'A');
  assert.equal(res.metrics.errors, 0);
});

test('lintOpenApi: catches missing operationId and empty description', () => {
  const badSpec = {
    openapi: '3.0.0',
    info: {
      title: 'Bad API'
    },
    paths: {
      '/bad': {
        get: {
          responses: {}
        }
      }
    }
  };

  const res = lintOpenApi(badSpec);
  assert.equal(res.valid, false);
  assert.ok(res.issues.some(i => i.rule === 'agent-operation-id'));
  assert.ok(res.issues.some(i => i.rule === 'operation-responses'));
});

test('lintLlmsTxt: valid llms.txt structure', () => {
  const content = `# Specguard API Index
> High-signal dual-audience validator for agent and human developers.

## Endpoints
- [POST /lint](https://specguard.workers.dev/lint): Validate OpenAPI, llms.txt, or SKILL.md specs
- [GET /openapi.json](https://specguard.workers.dev/openapi.json): Full OpenAPI 3.0 specification
`;

  const res = lintLlmsTxt(content);
  assert.equal(res.valid, true);
  assert.equal(res.grade, 'A');
  assert.equal(res.metrics.curated_links_found, 2);
});

test('lintSkillMd: valid SKILL.md', () => {
  const content = `# Specguard Skill
Run automated checks on your API before launching.

## API Usage
Call the linter endpoint:
\`\`\`bash
curl -X POST https://specguard.workers.dev/lint -H "Content-Type: application/json" -d '{"type":"openapi","content":{}}'
\`\`\`
`;

  const res = lintSkillMd(content);
  assert.equal(res.valid, true);
  assert.equal(res.metrics.errors, 0);
});
