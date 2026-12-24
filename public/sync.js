(() => {
  const el = (id) => document.getElementById(id);
  let stream,
    sequence = -1,
    busy = false,
    demo = true;
  const labels = {
    ready: "Original catalog ready",
    checking: "Checking the storefront…",
    verified: "Verified in Chromium",
    review: "Review required",
  };
  function render(s) {
    if (!stream || s.sequence < sequence) return;
    sequence = s.sequence;
    demo = s.source === "demo";
    el("syncSource").textContent = s.source + " provider";
    el("syncChoice").hidden = el("rollback").hidden = !demo;
    if (!demo)
      el("syncNote").textContent =
        "Watching for changes every three seconds. Correct rejected revisions upstream.";
    el("applySync").textContent = demo ? "Publish revision" : "Check now";
    el("applySync").disabled = busy || s.status === "checking";
    el("rollback").disabled = el("applySync").disabled || !s.previous;
    el("syncStatus").textContent = labels[s.status];
    el("activeRevision").textContent =
      "Candidate · " + s.revision + "  /  Last accepted · " + s.active;
    const v = s.verification;
    el("syncMessage").textContent = v
      ? v.cards +
        " cards checked · Cart " +
        v.cart +
        " · " +
        s.elapsedMs +
        " ms"
      : s.reasons.length
        ? "Store paused. " + s.reasons.join(" ")
        : s.status === "checking"
          ? "New data stays private until checks finish."
          : "Publish a revision to compare the raw response with the adapted storefront.";
    const changes = (s.plan?.mappings || []).filter((m) => m.from !== m.to);
    el("bindings").replaceChildren(
      ...changes.map((m) => {
        const code = document.createElement("code");
        code.textContent = m.from + " → " + m.to;
        return code;
      }),
    );
    el("syncDiff").textContent = s.plan
      ? "Added · " +
        (s.plan.added.join(", ") || "none") +
        "    /    Removed · " +
        (s.plan.removed.join(", ") || "none")
      : "";
    el("advise").hidden = !(
      demo &&
      s.status === "review" &&
      s.revision === "ambiguous"
    );
    el("advice").textContent = "";
    el("syncProof").hidden = !v?.images?.before;
    if (!el("syncProof").hidden) {
      el("rawView").src = "data:image/jpeg;base64," + v.images.before;
      el("mappedView").src = "data:image/jpeg;base64," + v.images.after;
    }
    el("syncHistory").replaceChildren(
      ...s.history.map((item) => {
        const row = document.createElement("div");
        row.textContent = [
          new Date(item.at).toLocaleTimeString(),
          item.revision,
          labels[item.status],
          item.elapsedMs + " ms",
          ...item.reasons,
        ].join(" · ");
        return row;
      }),
    );
    if (!s.history.length)
      el("syncHistory").textContent = "No changes in this server session.";
  }
  async function read() {
    const current = stream;
    try {
      const r = await fetch("/api/sync");
      if (!r.ok) throw Error();
      const value = await r.json();
      if (current === stream) render(value);
    } catch {
      el("syncStatus").textContent =
        "Could not read provider status. Reopen ContractSync to retry.";
    }
  }
  function connect() {
    stream?.close();
    stream = null;
    sequence = -1;
    if (el("sync").hidden) return;
    stream = new EventSource("/api/sync/events");
    stream.onopen = () => (sequence = -1);
    stream.onmessage = (e) => {
      if (JSON.parse(e.data).sequence > sequence) read();
    };
    stream.onerror = () => {
      el("syncStatus").textContent = "Reconnecting…";
      el("applySync").disabled = el("rollback").disabled = true;
    };
  }
  async function change(revision) {
    busy = true;
    el("applySync").disabled = el("rollback").disabled = true;
    try {
      const r = await fetch("/api/sync/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision }),
      });
      const value = await r.json();
      busy = false;
      if (!r.ok) throw Error(value.error);
      render(value);
    } catch (e) {
      busy = false;
      await read();
      el("advice").textContent = e.message;
    }
  }
  el("applySync").onclick = () => change(demo ? el("revision").value : "retry");
  el("rollback").onclick = () => change("rollback");
  el("advise").onclick = async () => {
    const id = sequence;
    el("advise").disabled = true;
    try {
      const r = await fetch("/api/sync/advice", { method: "POST" });
      const value = await r.json();
      if (sequence === id)
        el("advice").textContent = value.message || value.error;
    } catch {
      el("advice").textContent = "Review the provider declaration manually.";
    } finally {
      el("advise").disabled = false;
    }
  };
  window.addEventListener("syncNavigation", connect);
  connect();
})();
