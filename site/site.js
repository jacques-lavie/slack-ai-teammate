// la.vie · the site. Five small things: a language that is remembered, sections that come in, commands that copy, the contact form, and the simulator.
(() => {
  const root = document.documentElement;

  // A language chosen here is remembered for a year, so that the front door stops sending this visitor to their browser's language.
  for (const link of document.querySelectorAll("a[data-lang]")) {
    link.addEventListener("click", () => {
      document.cookie = `lang=${link.dataset.lang}; path=/; max-age=31536000; samesite=lax`;
    });
  }
  const menu = document.querySelector("details.langs");
  if (menu) {
    document.addEventListener("click", (event) => {
      if (!menu.contains(event.target)) menu.open = false;
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") menu.open = false;
    });
  }

  // Sections come in as they are reached. What is already on screen is never hidden.
  const reveals = [...document.querySelectorAll(".reveal")];
  if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    for (const el of reveals) if (el.getBoundingClientRect().top < innerHeight) el.classList.add("in");
    root.classList.add("js");
    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("in");
          seen.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    for (const el of reveals) if (!el.classList.contains("in")) seen.observe(el);
  }

  // Commands that copy.
  for (const button of document.querySelectorAll(".copy")) {
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(button.dataset.copy || "");
        const label = button.textContent;
        button.textContent = button.dataset.done || label;
        setTimeout(() => (button.textContent = label), 1400);
      } catch {
        /* no clipboard: the command stays selectable */
      }
    });
  }

  // The contact form. The message leaves by mail from the server; the page never knows where to.
  const contact = document.getElementById("contact-form");
  if (contact) {
    const state = document.getElementById("contact-status");
    const button = contact.querySelector("button[type=submit]");
    const refused = JSON.parse(contact.dataset.refused || "{}");
    const min = Number(contact.dataset.min || 0);
    const field = (name) => contact.elements.namedItem(name);
    const tell = (message, kind) => {
      state.textContent = message;
      state.dataset.kind = kind || "";
    };
    const no = (reason) => tell((refused[reason] || refused.unavailable || "").replace("{min}", String(min)), "no");
    contact.hidden = false;
    contact.addEventListener("submit", async (event) => {
      event.preventDefault();
      const body = {
        language: contact.dataset.language,
        name: field("name").value.trim(),
        email: field("email").value.trim(),
        message: field("message").value.trim(),
        website: field("website").value,
      };
      if (!body.name || !body.email || !field("email").checkValidity() || body.message.length < min) return no("invalid");
      button.disabled = true;
      tell(contact.dataset.sending || "");
      try {
        const response = await fetch("/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        const answer = await response.json().catch(() => ({}));
        if (!response.ok || !answer.sent) throw new Error(answer.refused || "unavailable");
        contact.reset();
        tell(contact.dataset.sent || "", "yes");
      } catch (error) {
        no(refused[error.message] ? error.message : "unavailable");
      } finally {
        button.disabled = false;
      }
    });
  }

  // The simulator.
  const dataEl = document.getElementById("demo-data");
  const form = document.getElementById("demo-form");
  if (!dataEl || !form) return;
  const data = JSON.parse(dataEl.textContent);
  const w = data.words;
  const thread = document.getElementById("demo-thread");
  const status = document.getElementById("demo-status");
  const notice = document.getElementById("demo-notice");
  const who = form.elements.who;
  const other = form.elements.other;
  const question = form.elements.question;
  const submit = form.querySelector("button[type=submit]");
  const count = form.querySelector(".count");
  const otherField = other.closest("label");
  const whoCaption = who.closest("label").querySelector("span");
  const byId = new Map(data.participants.map((p) => [p.id, p]));
  const me = document.getElementById("demo-me");
  const meName = form.elements["me-name"];
  const meAbout = form.elements["me-about"];
  const ME = data.fantome.id;
  form.hidden = false;

  const fill = (select, chosen) => {
    const groups = new Map();
    for (const p of data.participants) {
      if (!groups.has(p.family)) groups.set(p.family, []);
      groups.get(p.family).push(p);
    }
    for (const family of data.order) {
      const list = groups.get(family);
      if (!list) continue;
      const group = document.createElement("optgroup");
      group.label = w.families[family] || family;
      for (const p of [...list].sort((a, b) => a.label.localeCompare(b.label, data.language))) {
        const option = document.createElement("option");
        option.value = p.id;
        option.textContent = p.label;
        group.append(option);
      }
      select.append(group);
    }
    select.value = chosen;
  };
  fill(who, "nietzsche");
  fill(other, "sun-tzu");

  const mode = () => form.elements.mode.value;
  // The visitor's own Fantôme IA: its fields show only when it is one of the speakers.
  const withMe = () => who.value === ME || (mode() === "two" && other.value === ME);
  const syncMe = () => (me.hidden = !withMe());
  who.addEventListener("change", syncMe);
  other.addEventListener("change", syncMe);
  const syncMode = () => {
    const two = mode() === "two";
    otherField.hidden = !two;
    syncMe();
    whoCaption.textContent = two ? w.first : w.who;
    submit.textContent = two ? w.debate : w.ask;
  };
  for (const radio of form.querySelectorAll("input[name=mode]")) radio.addEventListener("change", syncMode);
  const syncCount = () => (count.textContent = `${question.value.length} / ${data.maxQuestion}`);
  question.addEventListener("input", syncCount);

  for (const chip of form.querySelectorAll(".chip")) {
    chip.addEventListener("click", () => {
      const sample = w.chips[Number(chip.dataset.i)];
      form.elements.mode.value = sample.other ? "two" : "one";
      who.value = sample.who;
      if (sample.other) other.value = sample.other;
      question.value = sample.q;
      syncMode();
      syncCount();
      if (withMe() && !meName.value.trim()) meName.focus();
      else if (withMe() && meAbout.value.trim().length < data.fantome.minAbout) meAbout.focus();
      else question.focus();
    });
  }

  const showStatus = (state) => {
    if (!state) status.textContent = w.status.off;
    else if (!state.open) status.textContent = w.status.closed;
    else status.textContent = w.status.open.replace("{pct}", String(Math.max(1, Math.round(state.remaining * 100))));
  };
  fetch("/api/demo")
    .then((r) => (r.ok ? r.json() : null))
    .then(showStatus, () => showStatus(null));

  const escape = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  // The little formatting a reply may carry: bold, italics, an address, a line break.
  const format = (text) =>
    escape(text)
      .replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)»”])/g, '<a href="$1" rel="noopener nofollow" target="_blank">$1</a>')
      .replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>")
      .replace(/(^|[\s(«“])\*([^*\n]+)\*(?=$|[\s).,;:!?»”])/g, "$1<b>$2</b>")
      .replace(/(^|[\s(«“])_([^_\n]+)_(?=$|[\s).,;:!?»”])/g, "$1<i>$2</i>")
      .replace(/\n/g, "<br>");

  let notes = 0;
  const add = ({ name, kind, signature, html, wait, plain }) => {
    const li = document.createElement("li");
    li.className = `msg${kind === "human" ? "" : kind === "room" ? " room" : " ai"}${wait ? " wait" : ""}`;
    const letter = escape((name.match(/\p{L}/u) || ["·"])[0].toUpperCase());
    li.innerHTML =
      `<div class="av" aria-hidden="true">${letter}</div><div class="body"><div class="who"><b>${escape(name)}</b>` +
      // The plain word: what a hard reply means, behind a small "i" that opens on hover, on focus and on a tap.
      (plain ? `<span class="plain"><button type="button" class="i" aria-label="${escape(w.plain)}" aria-describedby="plain-${++notes}">i</button><span class="tip" role="tooltip" id="plain-${notes}"><b>${escape(w.plain)}</b> ${escape(plain)}</span></span>` : "") +
      `</div>` +
      (signature ? `<p class="sig">${escape(signature.replace(/^_|_$/g, ""))}</p>` : "") +
      // While a reply is being written: the line that says so, three dots that move, and a bar that fills while the model works.
      `<p class="text"${wait ? ' role="status"' : ""}>${wait ? html.replace(/[.…\s]+$/, "") + '<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>' : html}</p>` +
      (wait ? '<div class="bar" aria-hidden="true"><i></i></div>' : "") +
      `</div>`;
    thread.append(li);
    li.scrollIntoView({ block: "nearest", behavior: "smooth" });
    return li;
  };

  const say = (message) => {
    notice.textContent = message;
    notice.hidden = !message;
  };

  const ask = async (payload) => {
    const response = await fetch("/api/demo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    const body = await response.json().catch(() => ({ refused: "unavailable" }));
    if (!response.ok || body.refused) throw new Error(body.refused || "unavailable");
    return body;
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const q = question.value.trim();
    if (q.length < 3) return question.focus();
    const two = mode() === "two";
    if (two && who.value === other.value) return other.focus();
    const mine = withMe() ? { name: meName.value.trim(), about: meAbout.value.trim() } : null;
    if (mine && (mine.name.length < data.fantome.minName || mine.about.length < data.fantome.minAbout)) {
      say(w.missing.replace("{min}", String(data.fantome.minAbout)));
      return (mine.name.length < data.fantome.minName ? meName : meAbout).focus();
    }
    say("");
    submit.disabled = true;
    thread.textContent = "";
    const speakers = two ? [who.value, other.value] : [who.value];
    const first = (id) => escape(byId.get(id).label.split(" · ")[0]);
    add({ name: w.you, kind: "human", html: (two ? `<b>${first(speakers[0])} × ${first(speakers[1])}</b><br>` : "") + escape(q) });
    const said = [];
    const turns = two ? data.replies : 1;
    try {
      for (let i = 0; i < turns; i++) {
        const speaker = speakers[i % speakers.length];
        const label = byId.get(speaker).label.split(" · ")[0];
        const waiting = add({ name: label, kind: "ai", html: escape(w.writing.replace("{name}", label)), wait: true });
        let reply;
        try {
          reply = await ask({ language: data.language, who: speaker, ...(two ? { other: speakers[(i + 1) % 2] } : {}), question: q, said, naturalness: Number(form.elements.naturalness?.value ?? 50), ...(mine ? { fantome: mine } : {}) });
        } finally {
          waiting.remove();
        }
        showStatus({ open: reply.remaining > 0, remaining: reply.remaining });
        if (reply.text) {
          add({ name: reply.label, kind: reply.kind, signature: reply.signature, html: format(reply.text), plain: reply.plain });
          said.push({ who: speaker, text: reply.text });
        } else {
          add({ name: reply.label, kind: "room", html: escape(w.silent.replace("{name}", reply.label)) });
          if (two) break;
        }
        if (reply.closing) add({ name: "la.vie", kind: "room", html: escape(reply.closing) });
      }
    } catch (error) {
      const reason = w.refused[error.message] ? error.message : "unavailable";
      say(w.refused[reason].replace("{max}", String(data.maxQuestion)).replace("{n}", String(data.perVisitor)));
      if (reason === "cap") showStatus({ open: false, remaining: 0 });
    } finally {
      submit.disabled = false;
    }
  });

  syncMode();
  syncCount();
})();
