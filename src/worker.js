import { lintOpenApi, lintLlmsTxt, lintSkillMd } from './index.js';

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
