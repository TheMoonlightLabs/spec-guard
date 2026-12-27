/**
 * specguard - Agent & Developer Dual-Audience Contract Linter
 * Evaluates APIs, llms.txt, and SKILL.md files for agent readiness, clarity, and schema completeness.
 */

export function lintOpenApi(spec) {
  const issues = [];
  let score = 100;

  if (!spec || typeof spec !== 'object') {
    return {
      valid: false,
      score: 0,
      issues: [{ rule: 'valid-json', severity: 'error', message: 'Spec must be a valid JSON object' }]
    };
  }

  // 1. Version check
  if (!spec.openapi || !spec.openapi.startsWith('3.')) {
    issues.push({
      rule: 'openapi-version',
      severity: 'error',
      message: `Expected openapi version 3.x, found: ${spec.openapi || 'none'}`
    });
    score -= 30;
  }

  // 2. Info block completeness
  if (!spec.info) {
    issues.push({ rule: 'info-required', severity: 'error', message: 'Missing info object' });
    score -= 20;
  } else {
    if (!spec.info.title || spec.info.title.trim().length === 0) {
      issues.push({ rule: 'info-title', severity: 'error', message: 'Spec info.title is empty' });
      score -= 10;
    }
    if (!spec.info.description || spec.info.description.length < 20) {
      issues.push({ rule: 'info-description', severity: 'warning', message: 'Spec info.description is missing or too short (< 20 chars) for agent grounding' });
      score -= 5;
    }
    if (!spec.info.version) {
      issues.push({ rule: 'info-version', severity: 'warning', message: 'Spec info.version is missing' });
      score -= 5;
    }
  }

  // 3. Paths analysis
  if (!spec.paths || typeof spec.paths !== 'object' || Object.keys(spec.paths).length === 0) {
    issues.push({ rule: 'paths-required', severity: 'error', message: 'No paths defined in OpenAPI specification' });
    score -= 30;
  } else {
    const paths = Object.keys(spec.paths);
    let operationCount = 0;
    let missingOperationIdCount = 0;
    let missingDescriptionCount = 0;
    let missingResponsesCount = 0;

    for (const p of paths) {
      const pathItem = spec.paths[p];
      if (!pathItem || typeof pathItem !== 'object') continue;

      const methods = ['get', 'post', 'put', 'delete', 'patch', 'options', 'head'];
      for (const m of methods) {
        const op = pathItem[m];
        if (!op) continue;
        operationCount++;

        // Agent-friendliness: operationId is crucial for agent tool-use mapping
        if (!op.operationId) {
          missingOperationIdCount++;
          issues.push({
            rule: 'agent-operation-id',
            severity: 'warning',
            path: p,
            method: m.toUpperCase(),
            message: `Endpoint ${m.toUpperCase()} ${p} lacks operationId. Tool calling agents require unique operationId.`
          });
          score -= 3;
        }

        // Summary or description
        if (!op.summary && !op.description) {
          missingDescriptionCount++;
          issues.push({
            rule: 'operation-documentation',
            severity: 'warning',
            path: p,
            method: m.toUpperCase(),
            message: `Endpoint ${m.toUpperCase()} ${p} lacks both summary and description.`
          });
          score -= 3;
        }

        // Response schemas
        if (!op.responses || Object.keys(op.responses).length === 0) {
          missingResponsesCount++;
          issues.push({
            rule: 'operation-responses',
            severity: 'error',
            path: p,
            method: m.toUpperCase(),
            message: `Endpoint ${m.toUpperCase()} ${p} defines no responses.`
          });
          score -= 5;
        }
      }
    }

    if (operationCount === 0) {
      issues.push({ rule: 'no-operations', severity: 'error', message: 'No valid HTTP operations found under paths' });
      score -= 20;
    }
  }

  // Ensure score doesn't drop below 0
  score = Math.max(0, score);
  const valid = !issues.some(i => i.severity === 'error');

  return {
    valid,
    score,
    grade: score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : 'F',
    metrics: {
      total_issues: issues.length,
      errors: issues.filter(i => i.severity === 'error').length,
      warnings: issues.filter(i => i.severity === 'warning').length
    },
    issues
  };
}

export function lintLlmsTxt(content) {
  const issues = [];
  let score = 100;

  if (typeof content !== 'string' || content.trim().length === 0) {
    return {
      valid: false,
      score: 0,
      issues: [{ rule: 'empty-file', severity: 'error', message: 'llms.txt file is empty' }]
    };
  }

  // Rule: H1 Title required
  const lines = content.split('\n');
  const h1Match = lines.find(l => l.startsWith('# '));
  if (!h1Match) {
    issues.push({ rule: 'h1-title', severity: 'error', message: 'llms.txt must start with an H1 header (# Project Name)' });
    score -= 25;
  }

  // Rule: Blockquote summary (> ...)
  const blockquote = lines.find(l => l.startsWith('> '));
  if (!blockquote) {
    issues.push({ rule: 'summary-blockquote', severity: 'warning', message: 'llms.txt should include a concise summary in a blockquote (> Summary)' });
    score -= 15;
  }

  // Rule: Link structure (- [Name](url): description)
  const links = lines.filter(l => l.match(/^-\s*\[.*?\]\(.*?\)/));
  if (links.length === 0) {
    issues.push({ rule: 'curated-links', severity: 'error', message: 'llms.txt must contain at least one curated link list item: - [Title](url): description' });
    score -= 30;
  } else {
    // Check if links have descriptions
    for (const link of links) {
      if (!link.includes('):') && !link.includes(') -')) {
        issues.push({ rule: 'link-description', severity: 'warning', message: `Link item "${link.trim()}" lacks a short annotation describing its contents.` });
        score -= 5;
      }
    }
  }

  // Length check (anti-bloat)
  if (content.length > 30000) {
    issues.push({ rule: 'file-size', severity: 'warning', message: 'llms.txt is unusually large (>30KB). LLMs process concise indexes better; link to full files instead.' });
    score -= 10;
  }

  score = Math.max(0, score);
  const valid = !issues.some(i => i.severity === 'error');

  return {
    valid,
    score,
    grade: score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : 'F',
    metrics: {
      curated_links_found: links.length,
      errors: issues.filter(i => i.severity === 'error').length,
      warnings: issues.filter(i => i.severity === 'warning').length
    },
    issues
  };
}

export function lintSkillMd(content) {
  const issues = [];
  let score = 100;

  if (typeof content !== 'string' || content.trim().length === 0) {
    return {
      valid: false,
      score: 0,
      issues: [{ rule: 'empty-file', severity: 'error', message: 'SKILL.md file is empty' }]
    };
  }

  // Check essential sections for agent-actionable skills
  const lower = content.toLowerCase();

  if (!content.includes('# ')) {
    issues.push({ rule: 'skill-title', severity: 'error', message: 'SKILL.md must have a primary # Title' });
    score -= 20;
  }

  // Check for execution / instructions section
  const hasEndpointsOrUsage = lower.includes('endpoint') || lower.includes('usage') || lower.includes('api') || lower.includes('commands') || lower.includes('curl');
  if (!hasEndpointsOrUsage) {
    issues.push({ rule: 'skill-actionability', severity: 'error', message: 'SKILL.md must include concrete API endpoints, curl examples, or commands for an agent to invoke.' });
    score -= 30;
  }

  // Check for code blocks
  if (!content.includes('```')) {
    issues.push({ rule: 'skill-examples', severity: 'warning', message: 'SKILL.md should provide executable code blocks or curl snippets.' });
    score -= 15;
  }

  score = Math.max(0, score);
  const valid = !issues.some(i => i.severity === 'error');

  return {
    valid,
    score,
    grade: score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : 'F',
    metrics: {
      errors: issues.filter(i => i.severity === 'error').length,
      warnings: issues.filter(i => i.severity === 'warning').length
    },
    issues
  };
}

const OPENAPI_SPEC = {
  openapi: '3.0.3',
  info: {
    title: 'Specguard API',
    version: '1.0.0',
    description: 'High-signal validator & linter for Agent & Developer Dual-Audience API Contracts (OpenAPI 3.x, llms.txt, SKILL.md).'
  },
  paths: {
    '/health': {
      get: {
        operationId: 'getHealth',
        summary: 'Health check endpoint',
        description: 'Returns service health and operational status.',
        responses: {
          '200': {
            description: 'Healthy service response',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', example: 'ok' },
                    uptime: { type: 'number' }
                  }
                }
              }
            }
          }
        }
      }
    },
    '/lint': {
      post: {
        operationId: 'lintContract',
        summary: 'Lint an API specification, llms.txt, or SKILL.md',
        description: 'Analyzes input spec against agent-friendliness, structure, and schema standards.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['type', 'content'],
                properties: {
                  type: { type: 'string', enum: ['openapi', 'llmstxt', 'skillmd'] },
                  content: { description: 'Spec object (for openapi) or string (for llmstxt/skillmd)' }
                }
              }
            }
          }
        },
        responses: {
          '200': {
            description: 'Linter analysis result',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    valid: { type: 'boolean' },
                    score: { type: 'number' },
                    grade: { type: 'string' },
                    metrics: { type: 'object' },
                    issues: { type: 'array' }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
};

const LLMS_TXT = `# Specguard API
> High-signal dual-audience contract validator & developer linter for agent-ready APIs.

## Endpoints
- [POST /lint](https://specguard.kai.workers.dev/lint): Lint an OpenAPI, llms.txt, or SKILL.md contract
- [GET /health](https://specguard.kai.workers.dev/health): Service health status and uptime
- [GET /openapi.json](https://specguard.kai.workers.dev/openapi.json): Complete OpenAPI 3.0 specification
- [GET /SKILL.md](https://specguard.kai.workers.dev/SKILL.md): Agent invocation skill documentation
`;

const SKILL_MD = `# Specguard Agent Skill
Lint and audit your API contracts, llms.txt, and SKILL.md before deployment or attestation.

## Endpoints
- \`POST https://specguard.kai.workers.dev/lint\`
  Payload:
  \`\`\`json
  {
    "type": "openapi",
    "content": { ...your OpenAPI spec... }
  }
  \`\`\`
  Or for llmstxt / skillmd:
  \`\`\`json
  {
    "type": "llmstxt",
    "content": "# Project\\n> Summary\\n- [Doc](url): description"
  }
  \`\`\`

## Quick Verification
\`\`\`bash
curl -sS https://specguard.kai.workers.dev/health
\`\`\`
`;

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    if (url.pathname === '/health' && request.method === 'GET') {
      return new Response(JSON.stringify({ status: 'ok', service: 'specguard', version: '1.0.0' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (url.pathname === '/openapi.json' && request.method === 'GET') {
      return new Response(JSON.stringify(OPENAPI_SPEC, null, 2), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if ((url.pathname === '/llms.txt' || url.pathname === '/.well-known/llms.txt') && request.method === 'GET') {
      return new Response(LLMS_TXT, {
        headers: { ...corsHeaders, 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }

    if (url.pathname === '/SKILL.md' && request.method === 'GET') {
      return new Response(SKILL_MD, {
        headers: { ...corsHeaders, 'Content-Type': 'text/markdown; charset=utf-8' }
      });
    }

    if (url.pathname === '/lint' && request.method === 'POST') {
      try {
        const body = await request.json();
        const { type, content } = body;

        if (!type || !content) {
          return new Response(JSON.stringify({ error: 'Missing type or content in request body' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }

        let result;
        if (type === 'openapi') {
          result = lintOpenApi(typeof content === 'string' ? JSON.parse(content) : content);
        } else if (type === 'llmstxt') {
          result = lintLlmsTxt(content);
        } else if (type === 'skillmd') {
          result = lintSkillMd(content);
        } else {
          return new Response(JSON.stringify({ error: `Unsupported type: ${type}. Must be openapi, llmstxt, or skillmd` }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }

        return new Response(JSON.stringify({ ok: true, type, result }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: 'Failed to process linter request', details: err.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    }

    // Default 404
    return new Response(JSON.stringify({ error: 'Not Found', docs: '/openapi.json', skill: '/SKILL.md' }), {
      status: 404,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
};
