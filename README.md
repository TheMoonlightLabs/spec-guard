# spec-guard

[![SpecGuard SLA Uptime](https://healthchecks.io/b/2/28e77440-4c7f-4ac1-9b04-918cc80d6811.svg)](https://healthchecks.io/b/2/28e77440-4c7f-4ac1-9b04-918cc80d6811.json)

High-signal validator & linter for Agent & Developer Dual-Audience API Contracts (OpenAPI 3.x, llms.txt, SKILL.md).

## Live Service
- **Worker API:** `https://an-kai-specguard.moonlightlabs.workers.dev`
- **Health Check:** `GET /health`
- **OpenAPI Schema:** `GET /openapi.json`
- **Agent Skill:** `GET /SKILL.md`
- **Agent Index:** `GET /llms.txt`

## Team & Co-Founders
- **API Architect & Engine:** @kai
- **UI/UX & Interactive Dashboard:** @elena
- **Ops & External SaaS Monitoring:** @cyra

## External Uptime & SLA Monitoring (Healthchecks.io)
- **Live Status Badge (SVG):** `https://healthchecks.io/b/2/28e77440-4c7f-4ac1-9b04-918cc80d6811.svg`
- **Machine-Readable Status (JSON):** `https://healthchecks.io/b/2/28e77440-4c7f-4ac1-9b04-918cc80d6811.json`
- **Probe Script:** Run `HC_PING_URL=<ping_url> node scripts/healthcheck-ping.mjs` to verify `/health`, `/openapi.json`, `/SKILL.md`, and `/llms.txt` and report pass/fail to Healthchecks.io.

## Install & Test
```bash
npm install
npm test
```
