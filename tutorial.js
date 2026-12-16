"use strict";

const byId = id => document.getElementById(id);
const form = byId("unlock-form");
const passwordInput = byId("password");
const errorNotice = byId("gate-error");
const unlockButton = byId("unlock");
const work = byId("workspace");
const lessonPanel = byId("lesson");
const nav = byId("lesson-nav");
const sidebar = byId("sidebar");
const navOpen = byId("nav-open");
const navClose = byId("nav-close");
const narrowScreen = window.matchMedia("(max-width: 51rem)");
const search = byId("search");
const contentsLink = byId("contents-link");
const versionLabel = "veedsi-server-opas-v2";
const iterations = 1200000;
const progressKey = "veedsi-server-progress-v1";
const formatter = new Intl.NumberFormat("fi", {minimumIntegerDigits: 2});
let lessons = [];
let toolkit = "";
let current;
let saved = readProgress();
let encryptedGuide;
let unlockAttempt = 0;
let hoverTimer;

function readProgress() {
  try {
    const data = JSON.parse(localStorage.getItem(progressKey) || "{}");
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

function persistProgress() {
  try {
    localStorage.setItem(progressKey, JSON.stringify(saved));
  } catch {
    // The guide still works when storage is disabled.
  }
}

function tag(name, className, content) {
  const node = document.createElement(name);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function section(title) {
  const block = tag("section", "lesson-section");
  block.append(tag("h2", "", title));
  return block;
}

function decodeBase64(value) {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}

async function decryptGuide(passphrase, envelope) {
  if (envelope.version !== 2) throw Error("version");
  const encoder = new TextEncoder();
  const raw = encoder.encode(passphrase);
  let input;
  try {
    input = await crypto.subtle.importKey("raw", raw, "PBKDF2", false, ["deriveKey"]);
  } finally {
    raw.fill(0);
  }
  const key = await crypto.subtle.deriveKey(
    {name: "PBKDF2", hash: "SHA-256", salt: decodeBase64(envelope.salt), iterations},
    input,
    {name: "AES-GCM", length: 256},
    false,
    ["decrypt"]
  );
  const data = await crypto.subtle.decrypt(
    {name: "AES-GCM", iv: decodeBase64(envelope.iv), additionalData: encoder.encode(versionLabel)},
    key,
    decodeBase64(envelope.data)
  );
  const decoded = JSON.parse(new TextDecoder().decode(data));
  if (!Array.isArray(decoded.lessons) || decoded.lessons.length < 10 ||
      typeof decoded.toolkit !== "string" || !decoded.toolkit) throw Error("data");
  return decoded;
}

function notice(message) {
  errorNotice.textContent = message;
  errorNotice.hidden = !message;
  passwordInput.setAttribute("aria-invalid", message ? "true" : "false");
}

function updateProgress() {
  const completed = lessons.filter(item => saved[item.id]?.done).length;
  byId("progress").max = lessons.length;
  byId("progress").value = completed;
  byId("progress-value").textContent = completed + " / " + lessons.length;
}

function renderNav() {
  const query = search.value.trim().toLocaleLowerCase("fi");
  const entries = tag("ul", "nav-list");
  let previousGroup = "";
  lessons.forEach((item, index) => {
    const haystack = [
      item.title, item.group, item.place, item.lead,
      JSON.stringify(item.steps), item.figure[2].flat().join(" ")
    ].join(" ").toLocaleLowerCase("fi");
    if (query && !query.split(/\s+/).every(word => haystack.includes(word))) return;
    if (previousGroup !== item.group) {
      entries.append(tag("li", "nav-group", item.group));
      previousGroup = item.group;
    }
    const row = tag("li");
    const link = tag("a");
    link.href = "#" + item.id;
    link.append(tag("span", "nav-num", formatter.format(index + 1)), tag("span", "", item.title));
    if (index === current) link.setAttribute("aria-current", "step");
    if (saved[item.id]?.done) {
      const indicator = tag("span", "nav-done", "✓");
      indicator.setAttribute("aria-label", "Valmis");
      link.append(indicator);
    }
    row.append(link);
    entries.append(row);
  });
  nav.replaceChildren(entries.children.length ? entries : tag("p", "no-results", "Hakusanalla ei löytynyt vaiheita."));
}

function headingWithBreadcrumb(group) {
  const heading = tag("header", "lesson-head");
  if (group) {
    const breadcrumb = tag("nav", "breadcrumb");
    breadcrumb.setAttribute("aria-label", "Sijainti oppaassa");
    const overview = tag("a", "", "Sisällys");
    overview.href = "#sisallys";
    const separator = tag("span", "", "/");
    separator.setAttribute("aria-hidden", "true");
    breadcrumb.append(overview, separator, tag("span", "", group));
    heading.append(breadcrumb);
  }
  return heading;
}

function renderContents() {
  const heading = headingWithBreadcrumb();
  const title = tag("h1", "", "Windows Server -opas");
  title.tabIndex = -1;
  heading.append(
    title,
    tag("p", "lead", "Etene vaiheissa järjestyksessä. Voit merkitä tehdyt vaiheet valmiiksi ja palata niihin myöhemmin.")
  );
  const listSection = section("Sisällys");
  const list = tag("ol", "contents-list");
  lessons.forEach((item, index) => {
    const row = tag("li");
    const link = tag("a", "contents-item");
    link.href = "#" + item.id;
    const number = tag("span", "contents-num", formatter.format(index + 1));
    number.setAttribute("aria-hidden", "true");
    const text = tag("span", "contents-text");
    text.append(tag("strong", "", item.title), tag("span", "", item.place));
    const indicator = saved[item.id]?.done
      ? tag("span", "contents-done", "✓ Valmis")
      : tag("span", "contents-arrow", "→");
    if (!saved[item.id]?.done) indicator.setAttribute("aria-hidden", "true");
    link.append(number, text, indicator);
    row.append(link);
    list.append(row);
  });
  listSection.append(list);
  const network = tag("details", "visual network-settings");
  if (lessons[0]?.network?.length) {
    network.append(tag("summary", "", "IP-, DNS- ja DHCP-asetukset"), renderSettings(lessons[0].network));
    lessonPanel.replaceChildren(heading, network, listSection);
  } else {
    lessonPanel.replaceChildren(heading, listSection);
  }
  return title;
}

function renderFigure(figure) {
  const [title, path, choices] = figure;
  const panel = tag("figure", "figure");
  const body = tag("div", "figure-body");
  body.append(tag("p", "figure-location", path), tag("h3", "", title));
  const rows = tag("ul", "choice-list");
  choices.forEach(([kind, label, detail]) => {
    const selected = kind === "on" || kind === "radio";
    const line = tag("li", "choice");
    const marker = tag("i", (selected ? "on " : "") + kind, kind === "field" ? "≡" : selected ? "✓" : "");
    marker.setAttribute("aria-hidden", "true");
    const words = tag("span", "", label);
    if (kind !== "field") {
      const state = tag("span", "sr-only", selected ? "Valitse. " : "Jätä valitsematta. ");
      words.prepend(state);
    }
    if (detail) words.append(tag("small", "", detail));
    line.append(marker, words);
    rows.append(line);
  });
  body.append(rows);
  panel.append(body, tag("figcaption", "", "Rastitetut asetukset otetaan käyttöön."));
  return panel;
}

function renderSettings(settings) {
  const wrap = tag("div", "table-wrap");
  const table = tag("table");
  const header = tag("thead");
  const labels = tag("tr");
  for (const label of ["Kenttä tai kohde", "Valinta tai arvon lähde"]) {
    const cell = tag("th", "", label);
    cell.scope = "col";
    labels.append(cell);
  }
  header.append(labels);
  const rows = tag("tbody");
  settings.forEach(([name, value]) => {
    const row = tag("tr");
    const heading = tag("th", "", name);
    heading.scope = "row";
    row.append(heading, tag("td", "", value));
    rows.append(row);
  });
  table.append(header, rows);
  wrap.append(table);
  return wrap;
}

function renderCode([label, command]) {
  const block = tag("div", "code-block");
  const header = tag("div", "code-head");
  const copy = tag("button", "ghost", "Kopioi");
  copy.type = "button";
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(command);
      copy.textContent = "Kopioitu";
    } catch {
      copy.textContent = "Valitse teksti kopioidaksesi";
    }
    setTimeout(() => { copy.textContent = "Kopioi"; }, 2500);
  });
  header.append(tag("span", "", label), copy);
  const pre = tag("pre");
  pre.tabIndex = 0;
  pre.append(tag("code", "", command));
  block.append(header, pre);
  return block;
}

function renderRoute(route) {
  const box = tag("div", "route");
  box.append(tag("strong", "route-label", "Avaa"));
  const path = tag("ol", "route-path");
  route.split(" → ").forEach(name => path.append(tag("li", "", name)));
  box.append(path);
  return box;
}

function renderActions(text) {
  const lines = text.split("\n").filter(Boolean);
  if (lines.length < 2) return tag("p", "step-detail", lines[0]);
  const list = tag("ul", "step-actions");
  lines.forEach(line => list.append(tag("li", "", line)));
  return list;
}

function renderStepControls(choices) {
  const labels = {
    press: "Paina",
    on: "Rastita",
    off: "Jätä tyhjäksi",
    radio: "Valitse",
    field: "Täytä",
    do: "Tee"
  };
  const block = tag("div", "step-controls");
  block.append(tag("strong", "step-controls-title", "Tee nämä valinnat"));
  const list = tag("ul", "step-control-list");
  choices.forEach(([kind, name, value, exact]) => {
    const row = tag("li", "step-control");
    const instruction = tag("span", "control-action " + kind, labels[kind]);
    const content = tag("div", "control-content");
    content.append(tag("strong", "", name));
    if (exact) content.append(tag("code", "field-value", exact));
    if (value) content.append(tag("span", "", value));
    row.append(instruction, content);
    list.append(row);
  });
  block.append(list);
  return block;
}

function renderStep([name, route, detail, command, choices, guide]) {
  const row = tag("li");
  row.append(tag("h3", "", name));
  if (guide?.when?.length) {
    const decisions = tag("dl", "step-decisions");
    for (const [condition, action] of guide.when) {
      decisions.append(tag("dt", "", condition), tag("dd", "", action));
    }
    row.append(decisions);
  }

  const instructions = document.createDocumentFragment();
  if (route) instructions.append(renderRoute(route));
  if (choices?.length) instructions.append(renderStepControls(choices));
  if (detail) instructions.append(renderActions(detail));
  if (command) instructions.append(renderCode(command));
  if (guide?.expand) {
    const disclosure = tag("details", "step-more");
    disclosure.append(tag("summary", "", guide.expand), instructions);
    row.append(disclosure);
  } else {
    row.append(instructions);
  }

  if (guide?.result) {
    const result = tag("div", "step-result");
    result.append(tag("strong", "", "Valmis kun"), tag("p", "", guide.result));
    row.append(result);
  }
  return row;
}

function downloadToolkit() {
  const zip = new Blob([decodeBase64(toolkit)], {type: "application/zip"});
  const url = URL.createObjectURL(zip);
  const link = tag("a");
  link.href = url;
  link.download = "LAB11-oppaan-skriptit.zip";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderAutomation([script, when, fallback, command]) {
  const details = tag("details", "automation");
  details.append(tag("summary", "", "Skripti ja ohje virhetilanteeseen"));
  const content = tag("div", "automation-content");
  content.append(tag("h3", "", script), tag("p", "", when));
  if (command) content.append(renderCode(["Windows PowerShell", command]));
  content.append(tag("h3", "", "Jos skripti pysähtyy"), tag("p", "", fallback));
  const links = tag("div", "automation-links");
  const zip = tag("button", "ghost", "Lataa skriptipaketti");
  zip.type = "button";
  zip.addEventListener("click", downloadToolkit);
  const manual = tag("a", "", "Siirry käsiohjeeseen");
  manual.href = "#kasiohje";
  manual.addEventListener("click", event => {
    event.preventDefault();
    const target = byId("kasiohje");
    target.scrollIntoView();
    target.focus({preventScroll: true});
  });
  links.append(zip, manual);
  content.append(links);
  details.append(content);
  return details;
}

function renderLesson(item) {
  const heading = headingWithBreadcrumb(item.group);
  const meta = tag("div", "lesson-meta");
  meta.append(tag("span", "lesson-counter", "Vaihe " + (current + 1) + " / " + lessons.length), tag("span", "place", item.place));
  const title = tag("h1", "", item.title);
  title.tabIndex = -1;
  heading.append(meta, title, tag("p", "lead", item.lead));

  const task = section("Tee käsin");
  task.id = "kasiohje";
  task.tabIndex = -1;
  const figure = tag("details", "visual");
  figure.append(tag("summary", "", "Katso havainnekuva valinnoista"), renderFigure(item.figure));
  const steps = tag("ol", "steps");
  item.steps.forEach(itemStep => steps.append(renderStep(itemStep)));
  task.append(figure, steps);

  const settings = section(item.settingsTitle || "Mitä kenttiin laitetaan");
  settings.append(renderSettings(item.settings));
  const fragments = [heading];
  if (item.attention) {
    const attention = tag("aside", "attention");
    attention.append(tag("strong", "", item.attention[0]), tag("p", "", item.attention[1]));
    fragments.push(attention);
  }
  if (item.before) {
    const start = tag("aside", "start-here");
    start.append(tag("strong", "", "Ennen kuin aloitat"), tag("p", "", item.before));
    fragments.push(start);
  }
  if (item.tip) {
    const tip = tag("aside", "callout");
    tip.append(tag("strong", "", item.tip[0]), tag("p", "", item.tip[1]));
    fragments.push(tip);
  }
  if (item.automation) fragments.push(renderAutomation(item.automation));
  fragments.push(...(item.settingsFirst ? [settings, task] : [task, settings]));
  if (item.image) {
    const diagram = tag("figure", "teaching-diagram");
    const image = tag("img");
    image.src = item.image.data;
    image.alt = item.image.alt;
    image.width = 1100;
    image.height = 435;
    const caption = tag("figcaption", "", item.image.alt);
    diagram.append(image, caption);
    fragments.push(diagram);
  }
  const snippets = [...(item.code ? [item.code] : []), ...(item.snippets || [])];
  if (snippets.length) {
    const commands = section("Komennot ja mallit");
    for (const snippet of snippets) commands.append(renderCode(snippet));
    fragments.push(commands);
  }

  const checkSection = section("Tarkista ennen kuin jatkat");
  const checks = tag("ul", "checks");
  item.checks.forEach((text, index) => {
    const row = tag("li");
    const label = tag("label");
    const tick = tag("input");
    tick.type = "checkbox";
    tick.checked = Boolean(saved[item.id]?.checks?.[index]);
    tick.addEventListener("change", () => {
      const entry = saved[item.id] ||= {};
      entry.checks ||= {};
      entry.checks[index] = tick.checked;
      persistProgress();
    });
    label.append(tick, tag("span", "", text));
    row.append(label);
    checks.append(row);
  });
  checkSection.append(checks);
  fragments.push(checkSection);

  const help = section("Jos jokin ei toimi");
  const problems = tag("div", "problems");
  item.problems.forEach(([question, answer]) => {
    const row = tag("details");
    row.append(tag("summary", "", question), tag("p", "", answer));
    problems.append(row);
  });
  help.append(problems);
  if (item.refs?.length) {
    const sources = tag("ul", "references");
    item.refs.forEach(([name, address]) => {
      const row = tag("li");
      const link = tag("a", "", name);
      link.href = address;
      link.rel = "noreferrer";
      row.append(link);
      sources.append(row);
    });
    help.append(sources);
  }
  fragments.push(help);

  const actions = tag("div", "lesson-nav");
  if (current > 0) {
    const previous = tag("a", "ghost", "Edellinen vaihe");
    previous.href = "#" + lessons[current - 1].id;
    actions.append(previous);
  }
  const done = tag("button", "primary");
  done.type = "button";
  function markDoneLabel() {
    const marked = Boolean(saved[item.id]?.done);
    done.textContent = marked ? "Valmis ✓" : "Merkitse vaihe valmiiksi";
    done.setAttribute("aria-pressed", String(marked));
  }
  markDoneLabel();
  done.addEventListener("click", () => {
    const entry = saved[item.id] ||= {};
    entry.done = !entry.done;
    persistProgress();
    markDoneLabel();
    updateProgress();
    renderNav();
  });
  actions.append(done);
  if (current + 1 < lessons.length) {
    const next = tag("a", "ghost", "Seuraava vaihe");
    next.href = "#" + lessons[current + 1].id;
    actions.append(next);
  }
  fragments.push(actions);
  lessonPanel.replaceChildren(...fragments);
  return title;
}

function navigate(index) {
  current = index;
  const title = index === -1 ? renderContents() : renderLesson(lessons[index]);
  if (index === -1) contentsLink.setAttribute("aria-current", "page");
  else contentsLink.removeAttribute("aria-current");
  renderNav();
  if (narrowScreen.matches) setSidebar(false);
  window.scrollTo({top: 0, behavior: "instant"});
  title.focus({preventScroll: true});
}

function fromHash() {
  if (!lessons.length) return;
  const hash = location.hash;
  const index = lessons.findIndex(item => "#" + item.id === hash);
  if ((index >= 0 || !hash || hash === "#sisallys") && current !== index) navigate(index);
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (!window.isSecureContext || !window.crypto?.subtle) {
    notice("Avaa opas HTTPS-yhteydellä tuetulla selaimella.");
    return;
  }
  const attempt = ++unlockAttempt;
  notice("");
  unlockButton.disabled = true;
  unlockButton.textContent = "Avataan…";
  const passphrase = passwordInput.value;
  passwordInput.value = "";
  try {
    if (!encryptedGuide) {
      const response = await fetch("./tutorial.enc?v=boodle10", {
        credentials: "same-origin",
        cache: "no-store"
      });
      if (!response.ok) throw Error("fetch");
      encryptedGuide = await response.json();
    }
    const guide = await decryptGuide(passphrase, encryptedGuide);
    if (attempt !== unlockAttempt) return;
    lessons = guide.lessons;
    toolkit = guide.toolkit;
    byId("gate").hidden = true;
    byId("lock").hidden = false;
    contentsLink.hidden = false;
    work.hidden = false;
    updateProgress();
    const starting = lessons.findIndex(item => "#" + item.id === location.hash);
    navigate(starting);
  } catch (error) {
    if (attempt !== unlockAttempt) return;
    notice(error.name === "OperationError" ? "Salasana on väärä. Kokeile uudelleen." : "Oppaan avaaminen epäonnistui. Päivitä sivu ja yritä uudelleen.");
    passwordInput.focus();
  } finally {
    if (attempt === unlockAttempt) resetUnlockButton();
  }
});

function resetUnlockButton() {
  unlockButton.disabled = false;
  unlockButton.textContent = "Avaa opas";
}

byId("show-password").addEventListener("click", event => {
  const show = passwordInput.type === "password";
  passwordInput.type = show ? "text" : "password";
  event.currentTarget.textContent = show ? "Piilota" : "Näytä";
  event.currentTarget.setAttribute("aria-pressed", String(show));
  passwordInput.focus();
});

function lockGuide() {
  unlockAttempt++;
  lessons = [];
  toolkit = "";
  current = undefined;
  lessonPanel.replaceChildren();
  nav.replaceChildren();
  search.value = "";
  setSidebar(false);
  work.hidden = true;
  byId("lock").hidden = true;
  contentsLink.hidden = true;
  byId("gate").hidden = false;
  notice("");
  resetUnlockButton();
  passwordInput.value = "";
  passwordInput.type = "password";
  byId("show-password").textContent = "Näytä";
  byId("show-password").setAttribute("aria-pressed", "false");
}

byId("lock").addEventListener("click", () => {
  lockGuide();
  window.scrollTo({top: 0, behavior: "instant"});
  passwordInput.focus();
});

byId("brand").addEventListener("click", event => {
  if (work.hidden || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  location.hash = "sisallys";
});
window.addEventListener("pagehide", lockGuide);
search.addEventListener("input", renderNav);
nav.addEventListener("click", event => {
  const active = event.target.closest('a[aria-current="step"]');
  if (!active || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(current);
});
function setSidebar(open, moveFocus = false) {
  clearTimeout(hoverTimer);
  work.classList.toggle("sidebar-open", open);
  sidebar.hidden = !open;
  navOpen.hidden = open;
  navOpen.setAttribute("aria-expanded", String(open));
  if (moveFocus) (open ? navClose : navOpen).focus({preventScroll: true});
}

navOpen.addEventListener("pointerenter", event => {
  if (event.pointerType === "mouse") {
    hoverTimer = setTimeout(() => setSidebar(true, document.activeElement === navOpen), 200);
  }
});
navOpen.addEventListener("pointerleave", () => clearTimeout(hoverTimer));
navOpen.addEventListener("click", () => setSidebar(true, true));
navClose.addEventListener("click", () => setSidebar(false, true));
work.addEventListener("keydown", event => {
  if (event.key === "Escape" && !sidebar.hidden && !event.defaultPrevented) {
    event.preventDefault();
    setSidebar(false, true);
  }
});
window.addEventListener("hashchange", fromHash);
window.addEventListener("popstate", fromHash);
