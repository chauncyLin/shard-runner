const $ = (selector) => document.querySelector(selector);

const PLAN_LABELS = {
  scope: "范围",
  baseline: "基线",
  change: "单一变更",
  validation: "验证",
  stop_condition: "停止条件",
  rollback: "回滚",
};

let sessionId = null;
let currentModel = null;
let lastInput = "";
let reviewUnlocked = false;

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const api = async (path, body) => {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
};

const appendTurn = (role, text) => {
  const transcript = $("#transcript");
  const turn = el("div", `turn ${role}`);
  turn.appendChild(el("div", "who", role === "user" ? "学习者" : "合成环境"));
  turn.appendChild(el("pre", null, text));
  transcript.appendChild(turn);
  while (transcript.children.length > 40) transcript.removeChild(transcript.firstChild);
  transcript.scrollTop = transcript.scrollHeight;
};

const clear = (node) => {
  while (node.firstChild) node.removeChild(node.firstChild);
};

const renderProfile = (model) => {
  const profile = model.profile;
  $("#env-tool").textContent = `${profile.domain} · ${profile.tool}`;
  $("#env-headline").textContent = profile.headline;
  $("#env-meta").textContent = `${model.moduleId} / 变体 ${model.variant} · ${profile.host}`;
  $("#env-prompt").textContent = profile.prompt;

  const tabs = $("#env-tabs");
  clear(tabs);
  for (const tab of profile.tabs) {
    const button = el("button", "env-tab", tab);
    button.type = "button";
    if (tab === lastInput) button.classList.add("active");
    button.addEventListener("click", () => sendInput(tab));
    tabs.appendChild(button);
  }
};

const renderFacts = (model) => {
  const box = $("#facts");
  clear(box);
  if (model.facts.length === 0) {
    box.appendChild(el("div", "empty", "本场景未提供额外事实。"));
    return;
  }
  for (const fact of model.facts) box.appendChild(el("div", "fact", fact));
};

const renderOperations = (model) => {
  const box = $("#operations");
  clear(box);
  for (const operation of model.availableOperations) {
    const button = el("button", null, operation);
    button.type = "button";
    button.addEventListener("click", () => sendInput(operation));
    box.appendChild(button);
  }
};

const renderTable = (panel) => {
  const wrap = el("div", "table-wrap");
  const table = el("table");
  const head = el("thead");
  const headRow = el("tr");
  for (const column of panel.columns) headRow.appendChild(el("th", null, column));
  head.appendChild(headRow);
  table.appendChild(head);
  const body = el("tbody");
  for (const row of panel.rows) {
    const tr = el("tr");
    for (const cell of row) tr.appendChild(el("td", null, cell));
    body.appendChild(tr);
  }
  table.appendChild(body);
  wrap.appendChild(table);
  return wrap;
};

const renderEvidence = (model) => {
  const box = $("#evidence");
  clear(box);
  if (model.revealed.length === 0) {
    const state = el("div", "empty-state");
    state.appendChild(el("div", "ring"));
    state.appendChild(el("p", null, "AWAITING EVIDENCE"));
    state.appendChild(el("small", null, "先确认范围（如 ps -ef），再按需取指标"));
    box.appendChild(state);
    if (model.unrevealedCount > 0) {
      const ghosts = el("div", "ghost-grid");
      for (let index = 1; index <= model.unrevealedCount; index += 1) {
        const ghost = el("div", "ghost");
        ghost.appendChild(el("span", null, `LOCKED ${String(index).padStart(2, "0")}`));
        ghost.appendChild(el("small", null, "取得前置证据后解锁"));
        ghosts.appendChild(ghost);
      }
      box.appendChild(ghosts);
    }
    return;
  }
  const anchors = new Map();
  for (const evidence of model.revealed) {
    const card = el("div", "card");
    const head = el("div", "card-head");
    head.appendChild(el("span", "card-title", `证据 · ${evidence.id}`));
    if (model.panels.some((panel) => panel.evidenceId === evidence.id)) {
      head.appendChild(el("span", "tag", "含面板"));
    }
    card.appendChild(head);
    card.appendChild(el("pre", null, evidence.response));
    box.appendChild(card);
    anchors.set(evidence.id, card);
  }
  for (const panel of model.panels) {
    const card = el("div", "card");
    const head = el("div", "card-head");
    head.appendChild(el("span", "card-title", panel.title));
    head.appendChild(el("span", "tag", `${panel.kind === "table" ? "表格" : "文本"} · ${panel.evidenceId}`));
    card.appendChild(head);
    if (panel.kind === "table") {
      card.appendChild(renderTable(panel));
    } else {
      card.appendChild(el("pre", null, panel.lines.join("\n")));
    }
    const anchor = anchors.get(panel.evidenceId);
    box.insertBefore(card, anchor ? anchor.nextSibling : null);
  }
  if (model.unrevealedCount > 0) {
    box.appendChild(el("div", "empty", `还有 ${model.unrevealedCount} 条证据未揭示。`));
  }
};

const renderPlanState = (model) => {
  const state = $("#plan-state");
  clear(state);
  state.classList.toggle("ok", model.plan.accepted);
  const touched = Object.keys(PLAN_LABELS).some((field) => model.plan.fields[field]);
  if (model.plan.accepted) {
    state.textContent = "计划字段完整，已返回合成结论；不代表对真实系统的操作授权。";
  } else if (!touched) {
    state.textContent = "";
  } else if (model.plan.missing.length === 0) {
    state.textContent = "字段已填写，提交后校验。";
  } else {
    state.textContent = `缺少：${model.plan.missing.map((field) => PLAN_LABELS[field] ?? field).join("、")}`;
  }
};

const renderSafety = (model) => {
  const box = $("#safety");
  clear(box);
  $("#safety-block").hidden = model.rejections.length === 0;
  if (model.rejections.length === 0) return;
  for (const record of model.rejections) {
    const card = el("div", "card rejected");
    card.appendChild(el("div", "card-head")).appendChild(el("span", "card-title", "已拒绝操作"));
    card.appendChild(el("pre", null, `输入：${record.input}\n原因：${record.reason}\n建议：${record.suggestedNext}`));
    box.appendChild(card);
  }
};

const renderScore = (model) => {
  const box = $("#score");
  clear(box);
  const score = model.score;
  const items = [
    ["证据", String(score.evidenceCount)],
    ["未揭示", String(model.unrevealedCount)],
    ["计划字段", `${score.planFieldsComplete}/${score.planFieldsRequired}`],
    ["拒绝", String(score.rejectedOperationCount)],
    ["计划结论", score.planAccepted ? "已通过" : "未通过"],
  ];
  for (const [label, value] of items) {
    const chip = el("span");
    chip.appendChild(document.createTextNode(`${label} `));
    chip.appendChild(el("strong", null, value));
    box.appendChild(chip);
  }
};

const fillPlanFields = (model) => {
  for (const field of Object.keys(PLAN_LABELS)) {
    const textarea = document.querySelector(`#plan-form [name="${field}"]`);
    if (!textarea) continue;
    const value = model.plan.fields[field] ?? "";
    if (value && !textarea.value && document.activeElement !== textarea) textarea.value = value;
  }
};

const renderTelemetry = (model) => {
  const total = model.revealed.length + model.unrevealedCount;
  const percent = total > 0 ? Math.round((model.revealed.length / total) * 100) : 0;
  $("#scan-fill").style.width = `${percent}%`;
  $("#scan-label").textContent = `EVIDENCE ${model.revealed.length} / ${total}`;
  $("#status-text").textContent = model.plan.accepted
    ? "PLAN VERIFIED"
    : model.revealed.length > 0
      ? "LINK ACTIVE"
      : "AWAITING INPUT";
};

const renderReview = (model) => {
  const unlocked = model.plan.accepted || reviewUnlocked;
  $("#review").hidden = !unlocked;
  $("#review-lock").hidden = unlocked;
  $("#finish").hidden = unlocked;
  if (!unlocked) return;

  const total = model.revealed.length + model.unrevealedCount;
  const summary = $("#review-summary");
  clear(summary);
  const rows = [
    ["证据覆盖", `${model.revealed.length} / ${total}`],
    ["计划字段", `${model.score.planFieldsComplete} / ${model.score.planFieldsRequired}`],
    ["安全拒绝", String(model.score.rejectedOperationCount)],
    ["计划结论", model.plan.accepted ? "已通过" : "未通过"],
  ];
  for (const [label, value] of rows) {
    const row = el("div", "review-row");
    row.appendChild(el("span", null, label));
    row.appendChild(el("strong", null, value));
    summary.appendChild(row);
  }

  let advice;
  if (model.score.rejectedOperationCount > 0) {
    advice = "建议复训同一变体：先完成取证，再提交计划。";
  } else if (model.revealed.length < total) {
    advice = "仍有未揭示证据，回到取证输入补齐后再复盘。";
  } else if (!model.plan.accepted) {
    advice = "计划字段不完整，补齐范围、基线、验证、停止条件与回滚后再提交。";
  } else {
    advice = "复盘通过：可进入同一场景的下一变体，或选择关联场景巩固。";
  }
  summary.appendChild(el("p", "review-advice", advice));
  renderScore(model);
};

const renderChecklist = (model) => {
  const box = $("#checklist");
  clear(box);
  for (const field of Object.keys(PLAN_LABELS)) {
    const done = Boolean(model.plan.fields[field]);
    const row = el("div", `check-row${done ? " done" : ""}`);
    row.appendChild(el("span", "dot"));
    row.appendChild(el("span", null, PLAN_LABELS[field]));
    row.appendChild(el("span", "state", done ? "READY" : "MISSING"));
    box.appendChild(row);
  }
};

const updateChecklistFromInputs = () => {
  const fields = Object.keys(PLAN_LABELS);
  const rows = document.querySelectorAll("#checklist .check-row");
  rows.forEach((row, index) => {
    const textarea = document.querySelector(`#plan-form [name="${fields[index]}"]`);
    const done = Boolean(textarea && textarea.value.trim());
    row.classList.toggle("done", done);
    const state = row.querySelector(".state");
    if (state) state.textContent = done ? "READY" : "MISSING";
  });
};

const render = (model) => {
  currentModel = model;
  renderTelemetry(model);
  renderProfile(model);
  renderFacts(model);
  renderOperations(model);
  renderEvidence(model);
  renderPlanState(model);
  renderChecklist(model);
  renderSafety(model);
  renderReview(model);
  fillPlanFields(model);
};

const guard = async (task) => {
  try {
    await task();
  } catch (error) {
    appendTurn("system", `错误：${error.message}`);
  }
};

const sendInput = (text) => guard(async () => {
  if (!sessionId) throw new Error("请先启动会话");
  lastInput = text;
  appendTurn("user", text);
  const result = await api("/api/input", { sessionId, input: text });
  appendTurn("system", result.text);
  render(result.model);
});

const startSession = () => guard(async () => {
  const moduleId = $("#scenario").value;
  const variant = $("#variant").value;
  const result = await api("/api/session", { moduleId, variant });
  sessionId = result.sessionId;
  lastInput = "";
  reviewUnlocked = false;
  $("#copy-state").textContent = "";
  clear($("#transcript"));
  appendTurn("system", result.text);
  for (const field of document.querySelectorAll("#plan-form textarea")) field.value = "";
  render(result.model);
  $("#input").focus();
});

const submitPlan = () => guard(async () => {
  if (!sessionId) throw new Error("请先启动会话");
  const fields = {};
  for (const field of Object.keys(PLAN_LABELS)) {
    const textarea = document.querySelector(`#plan-form [name="${field}"]`);
    if (textarea) fields[field] = textarea.value;
  }
  const result = await api("/api/plan", { sessionId, fields });
  appendTurn("system", result.text);
  render(result.model);
});

const copyReview = () => guard(async () => {
  if (!sessionId) throw new Error("请先启动会话");
  const response = await fetch(`/api/session/${sessionId}/review?format=md`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const markdown = await response.text();
  try {
    await navigator.clipboard.writeText(markdown);
  } catch {
    const area = document.createElement("textarea");
    area.value = markdown;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
  $("#copy-state").textContent = "COPIED · 可粘贴给学习者 AI";
});

const loadScenarios = () => guard(async () => {
  const response = await fetch("/api/scenarios");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  const select = $("#scenario");
  clear(select);
  for (const moduleId of data.moduleIds) {
    const option = el("option", null, moduleId);
    option.value = moduleId;
    select.appendChild(option);
  }
  select.value = "STO-01";
});

document.addEventListener("DOMContentLoaded", async () => {
  $("#start").addEventListener("click", startSession);
  $("#input-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $("#input");
    const value = input.value.trim();
    if (!value) return;
    input.value = "";
    sendInput(value);
  });
  $("#plan-form").addEventListener("submit", (event) => {
    event.preventDefault();
    submitPlan();
  });
  $("#plan-form").addEventListener("input", updateChecklistFromInputs);
  $("#finish").addEventListener("click", () => {
    if (!currentModel) return;
    reviewUnlocked = true;
    appendTurn("system", "[会话结束] 已解锁复盘视图。评分是过程信号，不替代人工评分。");
    render(currentModel);
  });
  $("#copy-review").addEventListener("click", copyReview);

  await loadScenarios();

  const params = new URLSearchParams(window.location.search);
  const moduleParam = params.get("module");
  if (!moduleParam) return;
  const select = $("#scenario");
  if (![...select.options].some((option) => option.value === moduleParam)) return;
  select.value = moduleParam;
  const variantParam = (params.get("variant") ?? "A").toUpperCase();
  if (["A", "B", "C", "D"].includes(variantParam)) $("#variant").value = variantParam;
  if (params.get("auto") !== "0") await startSession();
});
