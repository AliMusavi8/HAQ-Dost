const $ = (s) => document.querySelector(s);
let token = sessionStorage.getItem("hd_admin") || new URLSearchParams(location.search).get("token") || "";
if (!token) token = prompt("Coordinator token (printed in the server log):") || "";
sessionStorage.setItem("hd_admin", token);
history.replaceState(null, "", "/admin");

async function api(path, body) {
  const res = await fetch(path, { method: body ? "POST" : "GET", headers: { "x-admin-token": token, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401) { sessionStorage.removeItem("hd_admin"); alert("Wrong token"); location.reload(); }
  return res.json();
}
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ago = (t) => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)}m ago` : new Date(t).toLocaleString(); };

document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll("[data-tab]").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
  document.querySelectorAll("[id^=tab-]").forEach((p) => (p.hidden = p.id !== "tab-" + b.dataset.tab));
}));
$("#logout").onclick = () => { sessionStorage.removeItem("hd_admin"); location.reload(); };

let selected = null;
async function load() {
  const d = await api("/api/admin/overview");
  $("#modeBadge").textContent = `Agent: ${d.mode === "claude" ? "Claude " + d.model : "guided"} · SMS: ${d.sms.connected ? "Android" : "mock"}`;
  const pending = d.actions.filter((a) => a.status === "pending");
  $("#qCount").textContent = pending.length ? `(${pending.length})` : "";
  $("#queue").innerHTML = pending.length ? pending.map(actionRow).join("") : '<p class="small">Nothing waiting. 🎉</p>';
  $("#recent").innerHTML = table(["#", "Type", "Summary", "Status", "By", "When"], d.actions.filter((a) => a.status !== "pending").slice(0, 30).map((a) =>
    [a.id, a.type, esc(a.summary) + (a.result?.reply ? `<pre class="json">${esc(a.result.reply)}</pre>` : "") + (a.result?.error ? `<div class="small">${esc(a.result.error)}</div>` : ""), `<span class="status ${a.status}">${a.status}</span>`, a.decidedBy || "", ago(a.createdAt)]));
  $("#cases").innerHTML = table(["Case", "Ch.", "Province", "Goal", "Pending", "Seen"], d.users.map((u) =>
    [`<a href="#" data-case="${u.id}">${u.id.slice(0, 6)}</a>`, u.channel, u.province || "–", esc(u.goal || "–"), u.pending || "", ago(u.lastSeen)]));
  document.querySelectorAll("[data-case]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); selected = a.dataset.case; loadCase(); }));
  document.querySelectorAll("[data-decide]").forEach((b) => (b.onclick = async () => {
    const id = b.dataset.decide, approve = b.dataset.approve === "1";
    const note = document.querySelector(`#note-${id}`)?.value || "";
    b.disabled = true;
    const r = await api(`/api/admin/actions/${id}/decision`, { approve, note });
    if (!r.ok) alert(r.error);
    load(); if (selected) loadCase();
  }));
  $("#gw").innerHTML = `Mode: <b>${d.sms.mode}</b> ${d.sms.connected ? "✅ connected" : "— set SMS_MODE=android, SMS_GATEWAY_URL, SMS_GATEWAY_USER, SMS_GATEWAY_PASS"}`;
  $("#outbox").innerHTML = table(["#", "To", "Text", "Purpose", "Status", "When"], d.outbox.map((o) => [o.id, esc(o.to_mask), esc(o.text), o.purpose, `<span class="status ${o.status === "sent" ? "done" : o.status}">${o.status}</span>${o.error ? `<div class="small">${esc(o.error)}</div>` : ""}`, ago(o.created_at)]));
  $("#inbox").innerHTML = table(["#", "From", "Text", "Matched", "When"], d.inbox.map((i) => [i.id, esc(i.from_mask), esc(i.text), i.matched_action ? "#" + i.matched_action : "", ago(i.created_at)]));
}

function actionRow(a) {
  const isHandoff = a.type === "volunteer_help";
  return `<div class="card ${a.risk === "high" ? "approval" : ""}" style="margin-bottom:12px">
    <h3>#${a.id} · ${esc(a.type)} <span class="status pending">pending</span> ${a.params?.urgency === "urgent" ? '<span class="status failed">URGENT</span>' : ""}</h3>
    <p class="q">${esc(a.summary)}</p>${a.why ? `<p class="small">Why: ${esc(a.why)}</p>` : ""}
    <p class="small">Case <a href="#" data-case="${a.userId}">${a.userId.slice(0, 6)}</a> · ${ago(a.createdAt)}</p>
    ${isHandoff ? `<textarea class="tx" id="note-${a.id}" rows="2" placeholder="Message to the user (Roman Urdu)"></textarea>` : ""}
    <div class="btnrow">
      <button class="btn" data-decide="${a.id}" data-approve="1">${isHandoff ? "Send note & close" : "Approve & execute"}</button>
      ${isHandoff ? "" : `<button class="btn red" data-decide="${a.id}" data-approve="0">Reject</button>`}
    </div></div>`;
}

async function loadCase() {
  const c = await api(`/api/admin/users/${selected}`);
  const prof = Object.entries(c.profile).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("");
  $("#caseDetail").innerHTML = `
    <h2>Case ${c.id.slice(0, 6)} <span class="small">(${c.channel}) · phone ${esc(c.phone || "–")} · CNIC ${esc(c.cnic || "–")}</span></h2>
    <p><a class="btn ghost" href="/api/admin/users/${c.id}/runlog?token=${encodeURIComponent(token)}">⬇ Download run log (JSON)</a></p>
    <h3>Plan: ${esc(c.plan?.goal || "–")}</h3>
    <ol class="steps">${(c.plan?.steps || []).map((s) => `<li class="${s.status}"><span class="ic">${s.status === "done" ? "✓" : s.status === "doing" ? "…" : "·"}</span>${esc(s.text)}</li>`).join("")}</ol>
    <h3>Profile</h3><table>${prof || '<tr><td class="small">empty</td></tr>'}</table>
    <h3>Run log</h3>
    <ul class="timeline">${c.events.map((e) => `<li><span>${new Date(e.at).toLocaleTimeString()}</span><span class="k">${esc(e.kind)}</span><span>${esc(JSON.stringify(e.data))}</span></li>`).join("")}</ul>`;
}

function table(head, rows) {
  if (!rows.length) return '<p class="small">Empty</p>';
  return `<table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

$("#regHook").onclick = async () => { const r = await api("/api/admin/sms/register-webhook", { publicUrl: $("#pubUrl").value }); $("#regOut").hidden = false; $("#regOut").textContent = JSON.stringify(r, null, 2); };
$("#simSend").onclick = async () => { await api("/api/admin/simulate-sms", { from: $("#simFrom").value, text: $("#simText").value }); $("#simText").value = ""; setTimeout(load, 800); };

load();
setInterval(() => { load(); if (selected) loadCase(); }, 5000);
