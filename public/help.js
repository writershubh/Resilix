(() => {
  const byId = (id) => document.getElementById(id);
  const panel = byId("helpPanel"),
    toggle = byId("helpToggle"),
    scroll = byId("chatScroll");
  const log = byId("conversation"),
    form = byId("askHelp"),
    question = byId("question");
  const owner = byId("contactOwner"),
    contact = byId("contactForm");
  const chosen = new Set();
  let topics = [],
    loading = false,
    pending = false;
  function bottom() {
    scroll.scrollTop = scroll.scrollHeight;
  }
  function bubble(text, role = "answer") {
    const el = document.createElement("div");
    el.className = "bubble " + role;
    el.textContent = text;
    log.append(el);
    bottom();
    return el;
  }
  function offerContact() {
    const button = document.createElement("button");
    button.textContent = "Contact the owner";
    button.className = "contactLink";
    button.onclick = () => {
      contact.hidden = false;
      byId("thanks").hidden = true;
      owner.showModal();
      byId("subject").focus();
    };
    log.append(button);
    bottom();
  }
  function controls() {
    const other = chosen.has("other");
    byId("composer").hidden = !other;
    question.disabled = !other || pending;
    question.required = other;
    byId("answerHelp").disabled =
      pending || !chosen.size || (other && !question.value.trim());
    byId("answerHelp").textContent = pending
      ? "Finding an answer…"
      : other
        ? "Send"
        : "Get answers";
  }
  function topicButton(id, text) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.setAttribute("aria-pressed", "false");
    button.onclick = () => {
      if (chosen.has(id)) chosen.delete(id);
      else chosen.add(id);
      button.setAttribute("aria-pressed", String(chosen.has(id)));
      controls();
      if (id === "other" && chosen.has(id)) {
        question.focus();
        bottom();
      }
    };
    byId("topics").append(button);
  }
  async function load() {
    if (topics.length || loading) return;
    loading = true;
    try {
      const response = await fetch("/help.json");
      if (!response.ok) throw Error();
      topics = await response.json();
      byId("topics").replaceChildren();
      for (const topic of topics) topicButton(topic.id, topic.question);
      topicButton("other", "Other");
      form.hidden = false;
    } catch {
      bubble("Help topics could not load. Reopen chat to retry.");
      form.hidden = true;
      offerContact();
    } finally {
      loading = false;
    }
  }
  function show(open) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute(
      "aria-label",
      open ? "Hide help chat" : "Open help chat",
    );
    if (open) {
      load();
      byId("closeHelp").focus({ preventScroll: true });
    } else toggle.focus({ preventScroll: true });
  }
  toggle.onclick = () => show(panel.hidden);
  byId("closeHelp").onclick = () => show(false);
  document.addEventListener("keydown", (e) => {
    if (
      e.key === "Escape" &&
      !panel.hidden &&
      !document.querySelector("dialog[open]") &&
      panel.contains(document.activeElement)
    )
      show(false);
  });
  question.oninput = controls;
  question.onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (!byId("answerHelp").disabled) form.requestSubmit();
    }
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (pending || !chosen.size) return;
    pending = true;
    controls();
    byId("picker").hidden = true;
    for (const topic of topics.filter((t) => chosen.has(t.id))) {
      bubble(topic.question, "asked");
      bubble(topic.answer);
    }
    if (chosen.has("other")) {
      const text = question.value.trim();
      bubble(text, "asked");
      const waiting = bubble("Looking for the closest answer…");
      let match;
      try {
        const response = await fetch("/api/help", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ question: text }),
          signal: AbortSignal.timeout(16000),
        });
        if (response.ok) match = await response.json();
      } catch {}
      const topic = topics.find((t) => t.id === match?.id);
      waiting.remove();
      if (topic) {
        const answer = bubble(topic.answer);
        const source = document.createElement("small");
        source.textContent = match.source === "ai" ? "AI MATCH" : "LOCAL MATCH";
        answer.prepend(source);
      } else {
        bubble(
          match
            ? "I couldn’t match that question to a Resilix topic. You can rephrase it or contact the owner."
            : "The help service is unavailable. Try the topic list or contact the owner.",
        );
        offerContact();
      }
    }
    chosen.clear();
    for (const b of byId("topics").children)
      b.setAttribute("aria-pressed", "false");
    question.value = "";
    pending = false;
    controls();
    form.hidden = true;
    byId("moreTopics").hidden = false;
    bottom();
  };
  byId("moreTopics").onclick = () => {
    byId("moreTopics").hidden = true;
    form.hidden = byId("picker").hidden = false;
    bottom();
    byId("topics").firstElementChild.focus({ preventScroll: true });
  };
  byId("cancelContact").onclick = byId("doneContact").onclick = () =>
    owner.close();
  for (const field of [byId("subject"), byId("message")]) {
    field.oninput = () =>
      field.setCustomValidity(
        field.value.trim() ? "" : "Please enter some text.",
      );
  }
  contact.onsubmit = (event) => {
    event.preventDefault();
    // Demo only. Do not persist or transmit any contact details.
    contact.reset();
    contact.hidden = true;
    byId("thanks").hidden = false;
    byId("doneContact").focus();
  };
})();
