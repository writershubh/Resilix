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
  actions();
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
  $("summary").textContent = !current.total
    ? "Run a test to start"
    : rows.length +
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
const initialView = $("results").innerHTML;
let writing = false;
function unsaved() {
  return !!current?.rows.length && !runs.includes(current);
}
function actions() {
  const visible = !!current?.rows.length && !busy;
  $("runInfo").hidden = $("saveRun").hidden = $("closeRun").hidden = !visible;
  $("saveRun").disabled = writing || !unsaved();
  $("saveRun").textContent = writing
    ? "Saving…"
    : unsaved()
      ? "Save run"
      : "Saved";
  $("closeRun").disabled = writing;
  $("run").disabled = writing;
  $("tryVideo").disabled = $("tryExample").disabled =
    busy || writing || $("settings").disabled;
  $("suite").disabled = busy || writing || $("journey").value === "custom";
  $("saveState").textContent = unsaved()
    ? "Unsaved run"
    : "Saved in this browser";
  $("history").disabled = busy || writing || !runs.length;
  $("clear").disabled = busy || writing || !runs.length;
  $("history").value = runs.includes(current) ? current.date : "";
}
// Older builds could store empty runs when no fault was selected.
// Skip unusable entries for display without rewriting the underlying history.
function readableRuns(records) {
  return Array.isArray(records)
    ? records.filter(
        (run) =>
          typeof run?.date === "string" &&
          Array.isArray(run.rows) &&
          run.rows.length > 0 &&
          run.rows.every(
            (row) =>
              typeof row?.fault?.label === "string" &&
              ["passed", "failed", "inconclusive"].includes(row.status),
          ),
      )
    : [];
}
function historyOptions() {
  options($("history"), [
    ["", runs.length ? "Choose a saved run" : "No saved runs"],
    ...runs.map((r) => [
      r.date,
      new Date(r.date).toLocaleString() +
        " · " +
        r.mode +
        " · " +
        (r.suite ? "Suite" : r.rows[0].fault.label),
    ]),
  ]);
  $("history").options[0].disabled = true;
  actions();
}
function restore(run) {
  current = run;
  filter = "";
  show(run.rows.find((r) => r.status === "failed") || run.rows[0]);
  draw();
  actions();
  insights();
}
function resetView() {
  selected = null;
  current = { rows: [], total: 0 };
  filter = "";
  $("results").innerHTML = initialView;
  $("count").textContent = $("explanation").textContent = "";
  $("explain").hidden = $("export").hidden = $("insights").hidden = true;
  $("progress").textContent = "Each test runs a baseline and a replay.";
  draw();
  actions();
}
function persist(run) {
  return new Promise((resolve, reject) => {
    if (!db)
      return reject(
        Error("Storage unavailable. Download a JSON report before closing."),
      );
    const tx = db.transaction("sessions", "readwrite");
    const store = tx.objectStore("sessions");
    let next = [];
    const read = store.get("recent");
    read.onsuccess = () => {
      if (run)
        next = [
          run,
          ...(Array.isArray(read.result) ? read.result : []).filter(
            (r) => r?.date !== run.date,
          ),
        ];
      store.put(next, "recent");
    };
    tx.oncomplete = () => resolve(next);
    tx.onabort = () =>
      reject(
        Error(
          "Could not save history. Check browser storage or download the JSON report.",
        ),
      );
  });
}
async function writeHistory(run) {
  if (writing) return false;
  writing = true;
  actions();
  try {
    runs = readableRuns(await persist(run));
    return true;
  } catch (e) {
    $("progress").textContent = e.message;
    $("saveError").textContent = e.message;
    return false;
  } finally {
    writing = false;
    historyOptions();
  }
}
async function canReplace() {
  if (writing || busy) return false;
  if (!unsaved()) return true;
  const dialog = $("confirmRun");
  $("saveError").textContent = "";
  const choice = await new Promise((resolve) => {
    const form = dialog.querySelector("form");
    function finish(value) {
      form.onsubmit = dialog.oncancel = null;
      dialog.close();
      resolve(value);
    }
    form.onsubmit = (event) => {
      event.preventDefault();
      finish(event.submitter?.value || "cancel");
    };
    dialog.oncancel = (event) => {
      event.preventDefault();
      finish("cancel");
    };
    dialog.showModal();
  });
  if (choice === "save") return writeHistory(current);
  return choice === "discard";
}
$("saveRun").onclick = () => writeHistory(current);
$("closeRun").onclick = async () => {
  if (await canReplace()) resetView();
};
$("history").onchange = async () => {
  const date = $("history").value;
  actions();
  if (await canReplace()) {
    const run = runs.find((r) => r.date === date);
    if (run) {
      restore(run);
      $("progress").textContent = "Viewing saved results";
    }
  }
};
$("clear").onclick = async () => {
  const viewingSaved = runs.includes(current);
  if (
    confirm("Delete all saved runs from this browser?") &&
    (await writeHistory(null)) &&
    viewingSaved
  )
    resetView();
};
window.addEventListener("beforeunload", (event) => {
  if (unsaved() || writing) {
    event.preventDefault();
    event.returnValue = true;
  }
});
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
  if (!(await canReplace())) return;
  toggle(true);
  $("insights").hidden = true;
  selected = null;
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
  actions();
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

    $("progress").textContent = "Finished · " + new Date().toLocaleTimeString();
  } catch (error) {
    $("progress").textContent = error.message;
    if (!current.rows.length) $("results").textContent = "No results received.";
  } finally {
    toggle(false);
    if (current.rows.length) restore(current);
    else {
      draw();
      actions();
    }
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
      saved.onsuccess = () => resolve(readableRuns(saved.result));
      saved.onerror = reject;
    });
  } catch {
    $("progress").textContent =
      "Local history unavailable. Download reports before closing.";
  }
  configure();
  toggle(false);
  historyOptions();
})().catch((e) => {
  $("progress").textContent = e.message;
});

const systemTheme = matchMedia("(prefers-color-scheme: dark)");
const themeButtons = [...$("themeOptions").querySelectorAll("button")];
let preference = "device";
try {
  const saved = localStorage.getItem("resilix-theme");
  if (themeButtons.some((b) => b.dataset.choice === saved)) preference = saved;
} catch {}
function applyTheme() {
  const dark =
    preference === "dark" || (preference === "device" && systemTheme.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  for (const button of themeButtons) {
    const active = button.dataset.choice === preference;
    button.setAttribute("aria-pressed", String(active));
    if (active) $("theme").title = "Theme · " + button.textContent.trim();
  }
}
function themeMenu(open) {
  $("themeOptions").hidden = !open;
  $("theme").setAttribute("aria-expanded", String(open));
  if (open) themeButtons.find((b) => b.dataset.choice === preference).focus();
}
$("theme").onclick = () => themeMenu($("themeOptions").hidden);
for (const button of themeButtons) {
  button.onclick = () => {
    preference = button.dataset.choice;
    try {
      localStorage.setItem("resilix-theme", preference);
    } catch {}
    applyTheme();
    themeMenu(false);
    $("theme").focus();
  };
}
document.addEventListener("keydown", (e) => {
  if ($("themeOptions").hidden) return;
  if (e.key === "Escape") {
    themeMenu(false);
    $("theme").focus();
  }
  if (["ArrowUp", "ArrowDown"].includes(e.key)) {
    e.preventDefault();
    const i = themeButtons.indexOf(document.activeElement);
    themeButtons[
      (i + (e.key === "ArrowDown" ? 1 : -1) + themeButtons.length) %
        themeButtons.length
    ].focus();
  }
});
for (const event of ["pointerdown", "focusin"])
  document.addEventListener(event, (e) => {
    if (!e.target.closest(".theme-picker")) themeMenu(false);
  });
systemTheme.addEventListener("change", applyTheme);
applyTheme();

function routePage() {
  const guide = location.hash === "#about";
  const syncing = location.hash === "#sync";
  $("lab").hidden = guide || syncing;
  $("sync").hidden = !syncing;
  window.dispatchEvent(new Event("syncNavigation"));
  $("about").hidden = !guide;
  $("aboutLink").textContent = guide ? "Lab" : "About";
  $("aboutLink").href = guide ? "#lab" : "#about";
  document.title = syncing
    ? "ContractSync · Resilix"
    : guide
      ? "About Resilix"
      : "Resilix · Browser testing";
  if (guide || syncing) $("demoVideo").pause();
  if (location.hash === "#walkthrough") $("walkthrough").scrollIntoView();
  else window.scrollTo(0, 0);
}
$("home").onclick = (event) => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (location.hash)
    history.pushState(null, "", location.pathname + location.search);
  routePage();
};
window.addEventListener("hashchange", routePage);
routePage();

function meter(parent, label, value, total, tone) {
  const line = add(parent, "div", "", "meter");
  const caption = add(line, "div", "", "row");
  add(caption, "span", label);
  add(
    caption,
    "strong",
    total
      ? value + " / " + total + " · " + Math.round((value * 100) / total) + "%"
      : "No data",
  );
  const track = add(line, "div", "", "track");
  add(track, "i", "", tone).style.width =
    (total ? (value * 100) / total : 0) + "%";
}
function inspectRows(label, rows) {
  $("inspection").hidden = false;
  $("groupTitle").textContent = label + " · " + rows.length + " scenarios";
  const list = $("members");
  list.replaceChildren();
  for (const r of rows) {
    const b = add(list, "button", "", "row");
    add(b, "span", r.fault.label);
    add(b, "strong", r.status + " ↗", r.status);
    b.onclick = () => {
      filter = "";
      show(r);
      draw();
      document.querySelector(".evidence").scrollIntoView({ block: "start" });
    };
  }
  $("inspection").scrollIntoView({ block: "nearest" });
}
function outcomes() {
  $("inspection").hidden = true;
  const parent = $("outcomes");
  parent.replaceChildren();
  const groups = new Map();
  for (const r of current.rows) {
    const key = r.fault[$("group").value] || "Other";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  for (const [label, rows] of groups) {
    const counts = stats({ rows }).counts;
    const button = add(parent, "button", "", "stack");
    const line = add(button, "span", "", "row");
    add(line, "strong", label);
    add(
      line,
      "span",
      counts.passed +
        " passed · " +
        counts.failed +
        " failed · " +
        counts.inconclusive +
        " inconclusive",
    );
    const track = add(button, "span", "", "track");
    for (const [status, n] of Object.entries(counts))
      add(track, "i", "", status).style.width = (100 * n) / rows.length + "%";
    button.onclick = () => inspectRows(label, rows);
  }
}
function insights() {
  const rows = current.rows;
  $("insights").hidden = false;
  $("scanLabel").textContent =
    rows.length +
    (rows.length === 1 ? " scenario" : " scenarios") +
    " · " +
    new Date(current.date).toLocaleString();
  outcomes();
  const comparison = $("comparison");
  comparison.replaceChildren();
  for (const phase of ["baseline", "injected"]) {
    const checks = rows.flatMap((r) => r[phase]?.checks || []);
    meter(
      comparison,
      phase === "baseline" ? "Baseline" : "Replay",
      checks.filter((c) => c.pass).length,
      checks.length,
      phase === "baseline" ? "reference" : "passed",
    );
  }
  $("checkNote").textContent =
    "Each scenario contributes its own checks. The replay can have different expectations from the baseline.";
  const evaluated = rows.filter((r) => r.injected?.contract);
  const violations = evaluated.filter((r) => !r.injected.contract.valid);
  const contract = $("contractChart");
  contract.replaceChildren();
  const donut = add(contract, "div", "", "donut");
  if (!evaluated.length) donut.style.background = "var(--line)";
  donut.style.setProperty(
    "--portion",
    (evaluated.length ? (100 * violations.length) / evaluated.length : 0) + "%",
  );
  add(
    donut,
    "strong",
    evaluated.length ? violations.length + " / " + evaluated.length : "—",
  );
  const legend = add(contract, "div");
  for (const [label, n] of [
    ["Violated", violations.length],
    ["Valid", evaluated.length - violations.length],
    ["Not evaluated", rows.length - evaluated.length],
  ]) {
    const item = add(legend, "div", "", "row");
    add(item, "span", label);
    add(item, "strong", n);
  }
  $("contractNote").textContent = violations.length
    ? violations.filter((r) => r.status === "passed").length +
      " of " +
      violations.length +
      " invalid responses passed the browser checks."
    : "The ring shows violations among responses checked against a schema.";
  const failed = rows.filter((r) => r.status === "failed");
  const breakdown = $("breakdown");
  breakdown.replaceChildren();
  if (failed.length) {
    meter(
      breakdown,
      "Critical failures",
      failed.filter((r) => r.severity === "critical").length,
      failed.length,
      "failed",
    );
    meter(
      breakdown,
      "Silent failures",
      failed.filter((r) => r.silent).length,
      failed.length,
      "inconclusive",
    );
    $("failureNote").textContent =
      "A silent failure has no uncaught browser error. It can also be critical.";
  } else {
    const unresolved =
      rows.filter((r) => r.status === "inconclusive").length +
      Math.max(0, current.total - rows.length);
    add(
      breakdown,
      "h2",
      unresolved ? "Verification incomplete" : "No failed scenarios",
      unresolved ? "inconclusive" : "passed",
    );
    $("failureNote").textContent = unresolved
      ? unresolved + " unresolved. Check the baseline and request match."
      : "All configured scenarios passed. Try the original implementation to compare behavior.";
  }
}
$("jump").onclick = () => {
  $("insightTitle").focus({ preventScroll: true });
  $("insights").scrollIntoView();
};
$("group").onchange = outcomes;
$("hideGroup").onclick = () => {
  $("inspection").hidden = true;
};

const examples = {
  "price-null": [
    "GET /api/products",
    '"price": null',
    "Show “Price unavailable” and disable purchase.",
  ],
  "checkout-error": [
    "POST /api/checkout",
    "HTTP 500",
    "Offer a retry without confirming the order.",
  ],
  "search-race": [
    "GET /api/search",
    "Older results arrive last",
    "Keep the latest search results on screen.",
  ],
};
let previewId = "price-null";
for (const button of $("examples").querySelectorAll("button")) {
  button.onclick = () => {
    previewId = button.dataset.id;
    for (const option of $("examples").children)
      option.setAttribute("aria-pressed", String(option === button));
    const [request, fault, result] = examples[previewId];
    $("exampleRequest").textContent = request;
    $("exampleFault").textContent = fault;
    $("exampleResult").textContent = result;
  };
}
$("tryExample").onclick = () => {
  const example = faults.find((f) => f.id === previewId);
  if (!example) return;
  $("journey").value = example.journey;
  configure();
  $("fault").value = example.id;
  $("progress").textContent =
    "Selected " + example.label + ". Choose Run scenario to start.";
  $("labTitle").scrollIntoView({
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
  $("fault").focus({ preventScroll: true });
};

$("tryVideo").onclick = () => {
  $("demoVideo").pause();
  document.querySelector('[data-id="price-null"]').click();
  $("mode").value = "fragile";
  $("tryExample").click();
};
