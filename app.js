import { appConfig } from "./app-config.js";

const MAX_LENGTH = 500;
const STOP_WORDS = new Set([
  "a", "about", "above", "after", "again", "all", "am", "an", "and", "any", "are", "as", "at", "be",
  "because", "been", "before", "being", "below", "between", "both", "but", "by", "can", "could", "did", "do",
  "does", "doing", "down", "during", "each", "few", "for", "from", "further", "had", "has", "have", "having",
  "he", "her", "here", "hers", "herself", "him", "himself", "his", "how", "i", "if", "in", "into", "is", "it",
  "its", "itself", "just", "me", "more", "most", "my", "myself", "no", "nor", "not", "of", "off", "on", "once",
  "only", "or", "other", "our", "ours", "ourselves", "out", "over", "own", "same", "she", "should", "so", "some",
  "such", "than", "that", "the", "their", "theirs", "them", "themselves", "then", "there", "these", "they", "this",
  "those", "through", "to", "too", "under", "until", "up", "very", "was", "we", "were", "what", "when", "where",
  "which", "while", "who", "whom", "why", "will", "with", "would", "you", "your", "yours", "yourself", "yourselves",
  "word", "means", "mean", "meaning", "i'm", "it's", "that's", "don't", "can't", "you're", "we're", "they're"
]);
const PALETTE = ["#1f684f", "#974f34", "#596c98", "#805c1b", "#72598f", "#286b6a"];

const elements = Object.fromEntries([
  "page-title", "page-description", "word-label", "word-prompt", "response-count",
  "response-status", "saved-answer", "saved-text", "edit-button", "delete-button",
  "answer-form", "answer-input", "character-count", "cancel-button", "submit-button",
  "response-message", "word-cloud", "answer-list"
].map(id => [id, document.getElementById(id)]));

const form = elements["answer-form"];
const input = elements["answer-input"];
const submit = elements["submit-button"];
const edit = elements["edit-button"];
const cancel = elements["cancel-button"];
const deleteButton = elements["delete-button"];
const ignoredWords = new Set([...STOP_WORDS, ...wordsIn(appConfig.word)]);
const formatDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

let answers = new Map();
let answersLoaded = false;
let readFailed = false;
let connected = false;
let hasConnected = false;
let uid;
let database;
let db;
let editing = false;
let pending = "";

document.title = appConfig.title;
elements["page-title"].textContent = appConfig.title;
elements["page-description"].textContent = appConfig.description;
elements["word-label"].textContent = appConfig.word;
elements["word-prompt"].textContent = appConfig.prompt;
input.maxLength = MAX_LENGTH;

input.addEventListener("input", () => {
  updateCount();
  input.removeAttribute("aria-invalid");
  setMessage("");
});

edit.addEventListener("click", () => {
  const answer = answers.get(uid);
  if (!answer || pending) return;
  editing = true;
  input.value = answer.text;
  updateCount();
  setMessage("");
  renderForm();
  input.focus();
});

cancel.addEventListener("click", () => {
  resetDraft();
  setMessage("");
  renderForm();
  if (!edit.disabled) edit.focus();
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (!canWrite() || (answers.has(uid) && !editing)) return;
  const text = input.value.trim();
  if (!text || text.length > MAX_LENGTH) {
    input.setAttribute("aria-invalid", "true");
    setMessage(text ? "Use 500 characters or fewer." : "Enter a response before submitting.", true);
    input.focus();
    return;
  }
  const createdAt = answers.get(uid)?.createdAt ?? db.serverTimestamp();
  await writeResponse("Saving…", "Saved", "Couldn’t save your response. Please try again.", () =>
    db.set(ownAnswerRef(), { text, createdAt })
  );
});

deleteButton.addEventListener("click", async () => {
  if (!canWrite() || !answers.has(uid)) return;
  await writeResponse("Deleting…", "Deleted", "Couldn’t delete your response. Please try again.", () =>
    db.remove(ownAnswerRef())
  );
});

function updateCount() {
  elements["character-count"].textContent = input.value.length + " / " + MAX_LENGTH;
}

function resetDraft() {
  editing = false;
  input.value = "";
  input.removeAttribute("aria-invalid");
  updateCount();
}

function ownAnswerRef() {
  return db.ref(database, "answers/" + appConfig.surveyKey + "/" + uid);
}

function canWrite() {
  return Boolean(uid && answersLoaded && connected && !readFailed && !pending);
}

async function writeResponse(progress, success, failure, write) {
  pending = progress;
  setMessage(progress);
  renderForm();

  let confirmed = false;
  try {
    await write();
    confirmed = true;
    resetDraft();
    setMessage(success);
  } catch (error) {
    console.error(failure, error);
    setMessage(failure, true);
  } finally {
    pending = "";
    renderForm();
    if (confirmed) {
      const nextControl = answers.has(uid) ? edit : input;
      nextControl.focus();
    } else {
      const retryControl = form.hidden ? deleteButton : input;
      retryControl.focus();
    }
  }
}

function renderForm() {
  // Firebase emits local updates before the server acknowledges a write.
  // Keep the current controls and draft in place until the write settles.
  if (!pending) {
    const saved = answers.get(uid);
    elements["saved-answer"].hidden = !saved || editing;
    elements["saved-text"].textContent = saved?.text ?? "";
    form.hidden = Boolean(saved) && !editing;
    cancel.hidden = !editing;
  }
  input.disabled = !uid || !answersLoaded || Boolean(pending);
  submit.disabled = deleteButton.disabled = !canWrite();
  edit.disabled = !uid || Boolean(pending);
  cancel.disabled = Boolean(pending);
  submit.textContent = pending === "Saving…" ? pending : editing ? "Save changes" : "Submit";
}

function renderAnswers() {
  const list = elements["answer-list"];
  const count = answers.size;
  elements["response-count"].textContent = count + (count === 1 ? " response" : " responses");
  if (!count) {
    showEmpty(list, "No responses yet. Add the first one.");
    return;
  }
  const ordered = [...answers.values()].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const items = document.createDocumentFragment();
  for (const answer of ordered) {
    const item = document.createElement("article");
    item.className = "answer-item";
    const body = document.createElement("span");
    body.className = "answer-text";
    body.textContent = answer.text;
    item.append(body);
    const date = new Date(answer.createdAt);
    if (typeof answer.createdAt === "number" && Number.isFinite(date.getTime())) {
      const time = document.createElement("time");
      time.className = "answer-item-meta";
      time.dateTime = date.toISOString();
      time.textContent = formatDate.format(date);
      item.append(time);
    }
    items.append(item);
  }
  list.replaceChildren(items);
}

function wordsIn(text) {
  return text.normalize("NFKC").toLowerCase().replaceAll("’", "'")
    .match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['-][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu) ?? [];
}

function renderCloud() {
  const cloud = elements["word-cloud"];
  const counts = new Map();
  for (const answer of answers.values()) {
    const terms = new Set(wordsIn(answer.text));
    for (const term of terms) {
      if (!ignoredWords.has(term) && /\p{L}/u.test(term)) {
        counts.set(term, (counts.get(term) ?? 0) + 1);
      }
    }
  }
  if (!counts.size) {
    showEmpty(cloud, answers.size ? "No words to show yet." : "The cloud will take shape as people respond.");
    return;
  }
  const entries = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const highestCount = entries[0][1];
  const terms = document.createDocumentFragment();
  for (const [index, [text, count]] of entries.entries()) {
    const term = document.createElement("span");
    term.className = "cloud-term";
    term.setAttribute("role", "listitem");
    const scale = highestCount === 1 ? 0.28 : Math.log(count) / Math.log(highestCount);
    term.style.setProperty("--term-size", (1 + scale * 1.5) + "rem");
    term.style.setProperty("--term-color", PALETTE[index % PALETTE.length]);
    term.textContent = text;
    const label = count + (count === 1 ? " response" : " responses");
    term.title = label;
    term.setAttribute("aria-label", text + ", " + label);
    terms.append(term);
  }
  cloud.replaceChildren(terms);
}

function showEmpty(container, message) {
  const item = document.createElement("p");
  item.className = "empty-state";
  item.textContent = message;
  if (container === elements["word-cloud"]) item.setAttribute("role", "listitem");
  container.replaceChildren(item);
}

function setStatus(text, kind = "") {
  const status = elements["response-status"];
  status.textContent = text;
  status.className = ("response-status " + kind).trim();
}

function setMessage(text, error = false) {
  const message = elements["response-message"];
  message.textContent = text;
  message.classList.toggle("error", error);
}

function showUnavailable(message) {
  readFailed = true;
  setStatus("Responses unavailable", "error");
  showEmpty(elements["word-cloud"], message);
  showEmpty(elements["answer-list"], "Responses are unavailable.");
  renderForm();
}

function updateConnectionStatus() {
  if (readFailed) return;
  if (connected && answersLoaded) {
    setStatus("Live updates on", "ready");
  } else {
    setStatus(hasConnected ? "Reconnecting…" : "Connecting…");
  }
}

async function initializeFirebase() {
  const config = appConfig.firebase;
  const required = ["apiKey", "projectId", "appId", "databaseURL"];
  const configured = required.every(key => config?.[key] && !/PASTE_|YOUR_/.test(config[key]));
  if (!configured || !appConfig.surveyKey || /[.#$[\]/\x00-\x1f\x7f]/.test(appConfig.surveyKey)) {
    showUnavailable("Shared responses will be available once Firebase is configured.");
    return;
  }

  let authApi;
  let firebaseApp;
  try {
    const [appApi, firebaseAuth, databaseApi] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/12.6.0/firebase-database.js")
    ]);
    authApi = firebaseAuth;
    db = databaseApi;
    firebaseApp = appApi.initializeApp(config);
    database = db.getDatabase(firebaseApp);

    db.onValue(db.ref(database, "answers/" + appConfig.surveyKey), snapshot => {
      const records = Object.entries(snapshot.val() ?? {});
      answers = new Map(records.filter(([, answer]) => typeof answer?.text === "string"));
      answersLoaded = true;
      renderCloud();
      renderAnswers();
      renderForm();
      updateConnectionStatus();
    }, error => {
      console.error("Could not read responses.", error);
      showUnavailable("Couldn’t load shared responses. Please reload to try again.");
    });

    db.onValue(db.ref(database, ".info/connected"), snapshot => {
      connected = snapshot.val() === true;
      hasConnected ||= connected;
      renderForm();
      updateConnectionStatus();
    });
  } catch (error) {
    console.error("Could not initialize Firebase.", error);
    showUnavailable("Couldn’t connect to the survey. Please reload to try again.");
    return;
  }

  try {
    // Firebase may fall back to in-memory persistence when storage is blocked.
    // Require working session storage so refreshing can preserve ownership.
    const storageProbe = "word-commons:session-check";
    sessionStorage.setItem(storageProbe, "1");
    sessionStorage.removeItem(storageProbe);
    const auth = authApi.initializeAuth(firebaseApp, { persistence: authApi.browserSessionPersistence });
    await auth.authStateReady();
    uid = (auth.currentUser ?? (await authApi.signInAnonymously(auth)).user).uid;
    renderForm();
  } catch (error) {
    console.error("Could not start an anonymous session.", error);
    setMessage("Couldn’t start your survey session. Check that this browser allows session storage, then reload to try again.", true);
  }
}

initializeFirebase();
