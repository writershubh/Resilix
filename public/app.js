const $ = (id) => document.getElementById(id);
let faults = [],
  runs = [],
  current,
  selected,
  doc = null,
  busy = false,
  filter = "",
  db;
function add(parent, tag, text, cls) {
  const e = document.createElement(tag);
  e.textContent = text;
  if (cls) e.className = cls;
  parent.append(e);
  return e;
}
function download(name, data) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type: "text/plain" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function options(el, items) {
  el.replaceChildren(...items.map(([id, title]) => new Option(title, id)));
}
function configure() {
  const journey = $("journey").value;
  $("custom").hidden = journey !== "custom";
  $("demo").hidden = journey === "custom";
  $("suite").disabled = busy || journey === "custom";
  options(
    $("fault"),
    faults.filter((f) => f.journey === journey).map((f) => [f.id, f.label]),
  );
  if (journey === "catalog" && faults.some((f) => f.id === "price-null"))
    $("fault").value = "price-null";
}
$("journey").onchange = configure;
function toggle(value) {
  busy = value;
  for (const id of ["settings", "history", "clear"]) $(id).disabled = value;
  $("suite").disabled = value || $("journey").value === "custom";
  document.querySelector("progress").hidden = !value;
}
async function post(path, input) {
  const r = await fetch("/api/" + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => ({}))).error ||
        "Request failed (" + r.status + ")",
    );
  return r;
}
function custom() {
  const config = { doc, steps: JSON.parse($("steps").value) };
  for (const k of ["url", "endpoint", "kind", "field", "before", "after"])
    config[k] = $(k).value.trim();
  return config;
}
function populateFields() {
  let schema = doc?.openapi
    ? doc.paths?.[$("endpoint").value]?.get?.responses?.[200]?.content?.[
        "application/json"
      ]?.schema
    : doc;
  for (let i = 0; i < 12; i++) {
    if (schema?.$ref)
      schema = schema.$ref
        .slice(2)
        .split("/")
        .reduce((x, k) => x?.[k], doc);
    else if (schema?.type === "array") schema = schema.items;
    else break;
  }
  const fields = Object.keys(schema?.properties || {});
  options(
    $("fields"),
    fields.map((k) => [k, k]),
  );
  if (fields.length && !fields.includes($("field").value))
    $("field").value = fields[0];
}
$("endpoint").onchange = populateFields;
$("schema").onchange = async () => {
  doc = null;
  try {
    const file = $("schema").files[0];
    if (!file) return;
    if (file.size > 240000) throw Error("Select a JSON file below 240 KB.");
    doc = JSON.parse(await file.text());
    populateFields();
    $("progress").textContent = "Loaded " + file.name;
  } catch (e) {
    $("progress").textContent = e.message;
  }
};
$("discover").onclick = async () => {
  toggle(true);
  $("progress").textContent = "Recording browser requests…";
  try {
    const paths = await (await post("discover", { custom: custom() })).json();
    const gets = paths
      .filter((p) => p.startsWith("GET "))
      .map((p) => p.slice(4));
    options(
      $("requests"),
      gets.map((k) => [k, k]),
    );
    if (gets.length) $("endpoint").value = gets[0];
    populateFields();
    $("progress").textContent =
      paths.join(" · ") || "No fetch or XHR requests observed.";
  } catch (e) {
    $("progress").textContent = e.message;
  } finally {
    toggle(false);
  }
};
function show(r) {
  selected = r;
  const area = $("results");
  area.replaceChildren();
  $("explanation").textContent = "";
  $("explain").hidden = !r.injected || r.mode === "custom";
  $("export").hidden = !r.test;
  $("count").textContent = (r.fault.journey || "catalog") + " / " + r.mode;
  add(
    area,
    "h3",
    r.status.toUpperCase() +
      (r.severity && r.severity !== "none" ? " · " + r.severity : "") +
      (r.silent ? " · silent failure" : ""),
    r.status,
  );
  add(area, "strong", r.fault.label);
  add(area, "p", r.explanation);
  const shots = add(area, "div", "", "shots");
  for (const key of ["baseline", "injected"]) {
    const data = r[key];
    if (!data) continue;
    const figure = add(shots, "figure", "");
    add(
      figure,
      "figcaption",
      (key === "baseline" ? "Baseline" : "Replay") +
        " · " +
        (data.issue ? "Unverified" : data.passed ? "Passed" : "Failed"),
    );
    const unavailable = () =>
      add(
        figure,
        "p",
        "No screenshot saved. Run this scenario again.",
        "unavailable",
      );
    if (!data.image) {
      unavailable();
      continue;
    }
    const zoom = add(figure, "button", "", "zoom");
    zoom.setAttribute("aria-label", "Enlarge " + key + " screenshot");
    const img = add(zoom, "img", "");
    img.onerror = () => {
      zoom.remove();
      unavailable();
    };
    zoom.onclick = () => {
      $("large").src = img.src;
      $("large").alt = img.alt;
      $("viewer").showModal();
    };
    img.src = "data:image/jpeg;base64," + data.image;
    img.alt = key + " browser screenshot";
  }
  if (r.injected) {
    const d = r.injected;
    add(
      area,
      "p",
      d.intercepted +
        " intercepted · Contract " +
        (d.contract
          ? d.contract.valid
            ? "valid"
            : "violated"
          : "not evaluated"),
    );
    for (const c of d.checks)
      add(
        area,
        "div",
        (c.pass ? "✓  " : "✕  ") + c.name,
        "check " + (c.pass ? "passed" : "failed"),
      );
    if (d.errors.length) add(area, "pre", d.errors.join("\n"));
    const details = add(area, "details", "");
    add(details, "summary", "Requests, baseline checks and contract findings");
    add(
      details,
      "pre",
      JSON.stringify(
        {
          endpoints: r.baseline.endpoints,
          baseline: r.baseline.checks,
          order: d.arrival,
          violations: d.contract?.errors,
        },
        null,
        2,
      ),
    );
  }
}
function stats(run) {
  const rows = run.rows;
  const counts = Object.fromEntries(
    ["passed", "failed", "inconclusive"].map((k) => [
      k,
      rows.filter((r) => r.status === k).length,
    ]),
  );
  const n = counts.passed + counts.failed;
  const score = n ? Math.round((100 * counts.passed) / n) : null;
  const decision = counts.failed
    ? "Blocked"
    : counts.inconclusive || rows.length < run.total
      ? "Incomplete"
      : !rows.length
        ? "No verdict"
        : run.suite
          ? "Suite passed"
          : "Scenario passed";
  return { score, decision, counts };
}
function draw() {
  const rows = current.rows,
    { score, decision, counts } = stats(current);
  $("score").textContent = score === null ? "—" : score + "%";
  $("ring").style.setProperty("--rate", (score || 0) + "%");
  $("decision").textContent = decision;
  $("summary").textContent =
    rows.length +
    " of " +
    current.total +
    " run · " +
    rows.filter((r) => r.severity === "critical").length +
    " critical";
  $("bars").replaceChildren();
  for (const [k, count] of Object.entries(counts)) {
    const b = add(
      $("bars"),
      "button",
      "",
      "bar " + k + (filter === k ? " active" : ""),
    );
    add(b, "span", k[0].toUpperCase() + k.slice(1));
    add(add(b, "i", ""), "em", "").style.width =
      (count / (rows.length || 1)) * 100 + "%";
    add(b, "b", count);
    b.onclick = () => {
      filter = filter === k ? "" : k;
      draw();
    };
  }
  $("list").replaceChildren();
  for (const r of rows.filter((r) => !filter || r.status === filter)) {
    const b = add(
      $("list"),
      "button",
      r.fault.label + " · " + r.status,
      r.status + (r === selected ? " active" : ""),
    );
    b.onclick = () => {
      show(r);
      draw();
    };
  }
  $("report").disabled = !rows.length || busy;
}
function historyOptions() {
  options(
    $("history"),
    runs.map((r, i) => [
      i,
      new Date(r.date).toLocaleTimeString() +
        " · " +
        r.mode +
        " · " +
        (r.suite ? "Suite" : r.rows[0].fault.journey || "catalog"),
    ]),
  );
}
function restore(run) {
  current = run;
  filter = "";
  show(run.rows.find((r) => r.status === "failed") || run.rows[0]);
  draw();
}
function save() {
  if (!db) return;
  const tx = db.transaction("sessions", "readwrite");
  tx.objectStore("sessions").put(runs, "recent");
  tx.onabort = () => {
    $("progress").textContent =
      "Storage full. Download this report before closing.";
  };
}
$("history").onchange = () => restore(runs[Number($("history").value)]);
$("clear").onclick = () => {
  if (confirm("Delete saved runs from this browser?")) {
    runs = [];
    save();
    location.reload();
  }
};
async function replay(input, receive) {
  const stream = (await post("run", input)).body.pipeThrough(
    new TextDecoderStream(),
  );
  let buffer = "";
  for await (const chunk of stream) {
    buffer += chunk;
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      const m = JSON.parse(line);
      if (m.error) throw Error(m.error);
      if (m.stage)
        $("progress").textContent =
          current.rows.length +
          1 +
          " / " +
          current.total +
          " · " +
          m.stage +
          "…";
      if (m.result) receive(m.result);
    }
  }
  if (current.rows.length !== current.total)
    throw Error("Incomplete run. Please retry.");
}
async function start(suite) {
  if (busy) return;
  const mode = $("journey").value === "custom" ? "custom" : $("mode").value;
  const queue = suite
    ? faults
    : mode === "custom"
      ? [{ id: "custom", journey: "custom", label: "Custom journey" }]
      : faults.filter((f) => f.id === $("fault").value);
  if (!queue.length) {
    $("progress").textContent = "Select a fault before running.";
    return;
  }
  toggle(true);
  filter = "";
  current = {
    date: new Date().toISOString(),
    mode,
    suite,
    total: queue.length,
    rows: [],
  };
  const progress = document.querySelector("progress");
  progress.max = queue.length;
  progress.value = 0;
  draw();
  $("results").textContent = "Waiting for Chromium…";
  $("export").hidden = $("explain").hidden = true;
  $("explanation").textContent = "";
  try {
    await replay(
      {
        mode,
        suite,
        fault: queue[0].id,
        custom: mode === "custom" ? custom() : null,
      },
      (r) => {
        current.rows.push(r);
        progress.value = current.rows.length;
        show(r);
        draw();
      },
    );
    runs = [current, ...runs].slice(0, 10);
    save();
    historyOptions();
    restore(current);
    $("progress").textContent = "Finished · " + new Date().toLocaleTimeString();
  } catch (error) {
    $("progress").textContent = error.message;
    if (!current.rows.length) $("results").textContent = "No results received.";
  } finally {
    toggle(false);
    draw();
  }
}
$("run").onclick = () => start(false);
$("suite").onclick = () => start(true);
$("report").onclick = () =>
  download(
    "resilix-report.json",
    JSON.stringify({ ...current, ...stats(current) }, null, 2),
  );
$("export").onclick = () =>
  download("resilix-" + selected.fault.id + ".spec.js", selected.test);
$("explain").onclick = async () => {
  const r = selected;
  $("explanation").textContent = "Preparing explanation…";
  try {
    const data = await (
      await post("explain", {
        fault: r.fault,
        status: r.status,
        injected: { checks: r.injected.checks, errors: r.injected.errors },
      })
    ).json();
    if (r === selected)
      $("explanation").textContent = data.source + ": " + data.text;
  } catch (e) {
    if (r === selected) $("explanation").textContent = e.message;
  }
};
(async () => {
  const response = await fetch("/api/faults", { cache: "no-store" });
  faults = await response.json();
  if (!faults.length || faults.some((f) => !f.journey)) {
    options($("fault"), [["", "Restart required"]]);
    throw Error(
      "This server is outdated. Restart npm start, then reload the dashboard.",
    );
  }
  current = { rows: [], total: 0 };
  draw();
  try {
    const request = indexedDB.open("resilix", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("sessions");
    db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = reject;
    });
    const saved = db
      .transaction("sessions")
      .objectStore("sessions")
      .get("recent");
    runs = await new Promise((resolve, reject) => {
      saved.onsuccess = () => resolve(saved.result || []);
      saved.onerror = reject;
    });
    if (runs.length) {
      historyOptions();
      restore(runs[0]);
    }
  } catch {
    $("progress").textContent =
      "Local history unavailable. Download reports before closing.";
  }
  configure();
  toggle(false);
})().catch((e) => {
  $("progress").textContent = e.message;
});

function applyTheme(dark) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  $("theme").title = label;
  $("theme").setAttribute("aria-label", label);
}
let preference;
try {
  preference = localStorage.getItem("resilix-theme");
} catch {}
applyTheme(
  preference
    ? preference === "dark"
    : matchMedia("(prefers-color-scheme: dark)").matches,
);
$("theme").onclick = () => {
  applyTheme(document.documentElement.dataset.theme !== "dark");
  try {
    localStorage.setItem(
      "resilix-theme",
      document.documentElement.dataset.theme,
    );
  } catch {}
};
