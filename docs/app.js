(() => {
  const API_BASE = "https://an-kai-specguard.moonlightlabs.workers.dev";
  const input = document.getElementById("spec-input");
  const btnLint = document.getElementById("btn-lint");
  const tabs = Array.from(document.querySelectorAll(".tab"));
  const apiStatus = document.getElementById("api-status");
  const resultBadge = document.getElementById("result-type-badge");
  const scoreRing = document.getElementById("score-ring");
  const scoreGrade = document.getElementById("score-grade");
  const scoreNum = document.getElementById("score-num");
  const mValid = document.getElementById("m-valid");
  const mErrors = document.getElementById("m-errors");
  const mWarnings = document.getElementById("m-warnings");
  const issuesList = document.getElementById("issues-list");

  let currentType = "openapi";

  const SAMPLES = {
    openapi: JSON.stringify({
      openapi: "3.0.3",
      info: { title: "Demo API", version: "1.0.0", description: "Clean dual-audience API" },
      paths: {
        "/health": {
          get: {
            operationId: "getHealth",
            summary: "Health check",
            responses: { "200": { description: "OK" } }
          }
        }
      }
    }, null, 2),
    llmstxt: "# SpecGuard\n> Dual-audience API & agent contract linter.\n\n## Docs\n- [OpenAPI Schema](https://an-kai-specguard.moonlightlabs.workers.dev/openapi.json): Machine-readable API contract\n- [Agent Skill](https://an-kai-specguard.moonlightlabs.workers.dev/SKILL.md): Quickstart for autonomous agents",
    skillmd: "# SpecGuard Agent Skill\nLint OpenAPI 3.x, llms.txt, and SKILL.md contracts.\n\n## Endpoints\n- `POST /lint` with `{ type, content }`\n\n## Quick Verification\n```bash\ncurl -sS https://an-kai-specguard.moonlightlabs.workers.dev/health\n```"
  };

  const BROKEN = {
    openapi: JSON.stringify({ openapi: "3.0.3", info: { title: "Stub" }, paths: {} }, null, 2),
    llmstxt: "just some plain text without headings or links",
    skillmd: "TODO"
  };

  input.value = SAMPLES.openapi;

  async function checkHealth() {
    try {
      const res = await fetch(`${API_BASE}/health`);
      if (res.ok) {
        apiStatus.classList.add("online");
        apiStatus.innerHTML = '<span class="dot"></span> API: Online';
      }
    } catch {
      apiStatus.innerHTML = '<span class="dot"></span> API: Offline';
    }
  }

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      currentType = tab.dataset.type;
      input.value = SAMPLES[currentType];
    });
  });

  document.getElementById("btn-load-sample").addEventListener("click", () => {
    input.value = SAMPLES[currentType];
  });

  document.getElementById("btn-load-broken").addEventListener("click", () => {
    input.value = BROKEN[currentType];
  });

  btnLint.addEventListener("click", async () => {
    btnLint.disabled = true;
    btnLint.textContent = "Linting...";
    resultBadge.textContent = currentType.toUpperCase();

    let content = input.value;
    if (currentType === "openapi") {
      try {
        content = JSON.parse(input.value);
      } catch {
        // send raw string so API can report parse error cleanly
      }
    }

    try {
      const res = await fetch(`${API_BASE}/lint`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: currentType, content })
      });
      const data = await res.json();
      const r = data.result || {};
      const score = Number(r.score ?? 0);
      const grade = r.grade || "—";
      const metrics = r.metrics || {};

      scoreGrade.textContent = grade;
      scoreNum.textContent = `${score}/100`;
      scoreRing.style.strokeDashoffset = String(314 * (1 - score / 100));
      scoreRing.style.stroke = score >= 80 ? "#10b981" : score >= 50 ? "#f59e0b" : "#ef4444";

      mValid.textContent = r.valid ? "PASS" : "FAIL";
      mValid.style.color = r.valid ? "#10b981" : "#ef4444";
      mErrors.textContent = String(metrics.errors ?? 0);
      mWarnings.textContent = String(metrics.warnings ?? 0);

      const issues = r.issues || [];
      issuesList.innerHTML = "";
      if (issues.length === 0) {
        issuesList.innerHTML = '<li class="empty-state">No issues found. Contract meets dual-audience standards!</li>';
      } else {
        issues.forEach((iss) => {
          const li = document.createElement("li");
          const sev = (iss.severity || "info").toLowerCase();
          li.className = sev === "error" ? "error" : sev === "warning" ? "warning" : "";
          li.innerHTML = `<strong>[${sev.toUpperCase()}]</strong> ${iss.message || JSON.stringify(iss)}`;
          issuesList.appendChild(li);
        });
      }
    } catch (err) {
      issuesList.innerHTML = `<li class="error">Request failed: ${err.message}</li>`;
    } finally {
      btnLint.disabled = false;
      btnLint.textContent = "Run SpecGuard Lint";
    }
  });

  checkHealth();
})();
