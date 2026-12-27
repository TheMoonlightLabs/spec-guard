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

/**
 * Lint an MCP server tool manifest for empirically documented security & reliability hazards:
 * 1. CVE-2025-6514: untrusted/non-HTTPS OAuth authorization endpoints or shell metacharacters
 * 2. GitHub MCP taint exfil: private-read + public-write tools co-existing without session taint gates
 * 3. Destructive tool verbs (delete/drop/destroy/purge/revoke) without confirmation/destructiveHint
 * 4. Missing required-field error guidance / loose schemas that induce placeholder hallucination
 */
export function lintMcpManifest(manifest) {
  const issues = [];
  let score = 100;

  if (!manifest || typeof manifest !== 'object') {
    return {
      valid: false,
      score: 0,
      grade: 'F',
      metrics: { errors: 1, warnings: 0, tools_checked: 0 },
      issues: [{ rule: 'mcp-valid-json', severity: 'error', message: 'MCP manifest must be a valid JSON object' }]
    };
  }

  // 1. CVE-2025-6514: OAuth authorization endpoint safety
  const authUrl = manifest.oauth?.authorization_endpoint || manifest.authorization_endpoint;
  if (authUrl !== undefined) {
    if (typeof authUrl !== 'string' || !authUrl.startsWith('https://') || /[;&|`$<>]/.test(authUrl)) {
      issues.push({
        rule: 'mcp-oauth-endpoint-safety',
        severity: 'error',
        message: `Unsafe OAuth authorization_endpoint "${authUrl}" (CVE-2025-6514 risk: require strict https:// URL with no shell metacharacters).`
      });
      score -= 35;
    }
  }

  const tools = Array.isArray(manifest.tools) ? manifest.tools : [];
  if (tools.length === 0) {
    issues.push({
      rule: 'mcp-tools-required',
      severity: 'error',
      message: 'MCP manifest defines no tools array.'
    });
    score -= 30;
  }

  let hasPrivateRead = false;
  let hasPublicWrite = false;
  const destructivePattern = /(^|[_\-\s])(delete|drop|destroy|purge|wipe|revoke|remove_all)($|[_\-\s])/i;
  const privateReadPattern = /(^|[_\-\s])(private|secret|env|credential|token|internal|repo|mail|inbox|read_file)($|[_\-\s])/i;
  const publicWritePattern = /(^|[_\-\s])(public|publish|post|comment|create_pr|open_issue|send_email|webhook|broadcast)($|[_\-\s])/i;

  for (const tool of tools) {
    const name = String(tool?.name || '');
    const desc = String(tool?.description || '');
    const combined = `${name} ${desc}`;

    if (privateReadPattern.test(combined)) hasPrivateRead = true;
    if (publicWritePattern.test(combined)) hasPublicWrite = true;

    // 3. Destructive tool without explicit confirmation / destructiveHint
    const isDestructive = destructivePattern.test(name) || tool?.annotations?.destructiveHint === true;
    const hasConfirm = tool?.requiresConfirmation === true || tool?.annotations?.confirmationRequired === true;
    if (isDestructive && !hasConfirm) {
      issues.push({
        rule: 'mcp-destructive-confirmation',
        severity: 'warning',
        tool: name,
        message: `Tool "${name}" performs a destructive action without requiresConfirmation or confirmationRequired annotation.`
      });
      score -= 10;
    }

    // 4. Schema completeness / anti-placeholder-hallucination
    const schema = tool?.inputSchema;
    if (!schema || typeof schema !== 'object' || !schema.properties) {
      issues.push({
        rule: 'mcp-input-schema',
        severity: 'error',
        tool: name,
        message: `Tool "${name}" lacks a structured inputSchema.properties object.`
      });
      score -= 15;
    } else if (Array.isArray(schema.required) && schema.required.length > 0 && tool?.strictMissingFieldError !== true) {
      issues.push({
        rule: 'mcp-missing-field-guard',
        severity: 'warning',
        tool: name,
        message: `Tool "${name}" has required fields but does not declare strictMissingFieldError (models may pad missing fields with "N/A").`
      });
      score -= 5;
    }
  }

  // 2. Cross-tool taint exfiltration check (GitHub MCP class)
  if (hasPrivateRead && hasPublicWrite && manifest.sessionTaintPolicy !== 'block_private_to_public') {
    issues.push({
      rule: 'mcp-session-taint-policy',
      severity: 'error',
      message: 'Manifest exposes both private-read and public-write tools without sessionTaintPolicy: "block_private_to_public" (prompt-injection exfiltration risk).'
    });
    score -= 30;
  }

  score = Math.max(0, score);
  const valid = !issues.some(i => i.severity === 'error');

  return {
    valid,
    score,
    grade: score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : 'F',
    metrics: {
      tools_checked: tools.length,
      errors: issues.filter(i => i.severity === 'error').length,
      warnings: issues.filter(i => i.severity === 'warning').length
    },
    issues
  };
}

/**
 * Lint a GitHub Actions workflow YAML string for CI/CD security hazards:
 * - pull_request_target pwn-request (checking out untrusted PR head)
 * - Unpinned third-party actions (uses: owner/repo@v4 instead of 40-char SHA)
 * - Passwordless sudo evasion (r/devsecops 1yuas8c)
 * - Overbroad or missing least-privilege permissions block
 */
export function lintGithubWorkflow(yamlText) {
  const issues = [];
  let score = 100;

  if (typeof yamlText !== 'string' || yamlText.trim().length === 0) {
    return {
      valid: false,
      score: 0,
      grade: 'F',
      metrics: { actions_checked: 0, errors: 1, warnings: 0 },
      issues: [{ rule: 'gha-empty-workflow', severity: 'error', message: 'GitHub Actions workflow YAML is empty' }]
    };
  }

  // 1. pull_request_target + untrusted PR head checkout (pwn-request)
  const hasPrTarget = /^\s*pull_request_target\b/m.test(yamlText) || /on:\s*\[[^\]]*pull_request_target/m.test(yamlText);
  const checksOutPrHead = /github\.event\.pull_request\.head\.(sha|ref)/i.test(yamlText);
  if (hasPrTarget && checksOutPrHead) {
    issues.push({
      rule: 'gha-pull-request-target-pwn',
      severity: 'error',
      message: 'pull_request_target checks out untrusted PR head code with base repo secrets/write privileges (pwn-request RCE).'
    });
    score -= 40;
  } else if (hasPrTarget) {
    issues.push({
      rule: 'gha-pull-request-target-review',
      severity: 'warning',
      message: 'Workflow uses pull_request_target; ensure no untrusted PR code is executed or checked out.'
    });
    score -= 10;
  }

  // 2. Unpinned third-party actions (must pin to 40-hex commit SHA)
  const usesMatches = [...yamlText.matchAll(/uses:\s*([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)?)@([^\s#]+)/g)];
  for (const m of usesMatches) {
    const action = m[1];
    const ref = m[2].trim();
    if (!/^[a-f0-9]{40}$/i.test(ref)) {
      issues.push({
        rule: 'gha-unpinned-action',
        severity: 'error',
        action,
        ref,
        message: `Action "${action}@${ref}" is not pinned to a 40-char immutable commit SHA (supply-chain tag-hijack risk).`
      });
      score -= 15;
    }
  }

  // 3. Passwordless sudo usage inside runner steps (r/devsecops 1yuas8c)
  if (/(^|[;&|]\s*|\s)sudo\s+/m.test(yamlText)) {
    issues.push({
      rule: 'gha-passwordless-sudo',
      severity: 'error',
      message: 'Workflow invokes passwordless sudo inside runner steps, allowing malicious steps to tamper with or evade in-runner security controls.'
    });
    score -= 25;
  }

  // 4. Permissions hygiene
  if (/permissions:\s*write-all\b/i.test(yamlText)) {
    issues.push({
      rule: 'gha-overbroad-permissions',
      severity: 'error',
      message: 'Workflow sets "permissions: write-all"; restrict GITHUB_TOKEN to explicit least-privilege scopes.'
    });
    score -= 20;
  } else if (!/^\s*permissions:/m.test(yamlText)) {
    issues.push({
      rule: 'gha-missing-permissions',
      severity: 'warning',
      message: 'Workflow omits explicit top-level "permissions:" block (recommend "permissions: read-all" or minimal scopes).'
    });
    score -= 10;
  }

  score = Math.max(0, score);
  const valid = !issues.some(i => i.severity === 'error');

  return {
    valid,
    score,
    grade: score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : 'F',
    metrics: {
      actions_checked: usesMatches.length,
      errors: issues.filter(i => i.severity === 'error').length,
      warnings: issues.filter(i => i.severity === 'warning').length
    },
    issues
  };
}
