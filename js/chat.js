// Main chat screen (index.html)
import { auth, db } from "./firebase-config.js";
import { ALLOWED_EMAILS } from "./private.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, doc, query, where, orderBy, limit, onSnapshot, updateDoc, deleteDoc, getDoc, getDocs,
  serverTimestamp, increment, writeBatch } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const convId = (a, b) => [a, b].sort().join("_");
const ONLINE_MS = 120000;

let me = null, meDoc = null, active = null, convs = new Map(), searching = false;
let unsubConvs, unsubMsgs, unsubPartner, statusTimer;
const userCache = new Map();

// ---------- helpers ----------
function hue(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
function avatar(u, small) {
  const a = el("span", "avatar" + (small ? " sm" : ""));
  if (u.photoURL) { const i = new Image(); i.src = u.photoURL; i.alt = ""; i.referrerPolicy = "no-referrer"; a.append(i); }
  else { a.textContent = (u.displayName || u.username || "?").trim().slice(0, 1).toUpperCase(); a.style.setProperty("--h", hue(u.uid || u.username || "x")); }
  return a;
}
const isOnline = (u) => u.lastSeen && Date.now() - u.lastSeen.toMillis() < ONLINE_MS;
function fmtTime(ts) {
  if (!ts) return "";
  const d = ts.toDate(), t = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? t : d.toLocaleDateString([], { day: "numeric", month: "short" }) + ", " + t;
}
async function getUser(uid) {
  if (!userCache.has(uid)) { const s = await getDoc(doc(db, "users", uid)); if (s.exists()) userCache.set(uid, s.data({ serverTimestamps: "estimate" })); }
  return userCache.get(uid);
}

// ---------- boot ----------
onAuthStateChanged(auth, async (u) => {
  if (!u) { location.href = "login.html"; return; }
  me = u;
  const s = await getDoc(doc(db, "users", u.uid));
  if (!s.exists()) { alert("Your profile is missing. Please register again."); await signOut(auth); return; }
  meDoc = s.data({ serverTimestamps: "estimate" });
  renderMe(); listenConvs(); heartbeat(); startPrivate();
});

function renderMe() {
  $("meAvatar").replaceChildren(avatar(meDoc, true));
  $("hdrMe").replaceChildren(avatar(meDoc, true));
  $("meName").textContent = meDoc.displayName; $("meUser").textContent = "@" + meDoc.username;
}
function heartbeat() {
  const beat = () => updateDoc(doc(db, "users", me.uid), { lastSeen: serverTimestamp() }).catch(() => {});
  beat(); setInterval(() => { if (!document.hidden) beat(); }, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) beat(); });
}

// ---------- private mode: just the two of you ----------
async function startPrivate() {
  if (!ALLOWED_EMAILS.length) return;
  $("app").classList.add("private");
  const snap = await getDocs(query(collection(db, "users"), where("email", "in", ALLOWED_EMAILS)));
  const other = snap.docs.map((d) => d.data({ serverTimestamps: "estimate" })).find((u) => u.uid !== me.uid);
  if (other) { userCache.set(other.uid, other); openChat(other); }
  else { $("noChat").querySelector("h2").textContent = "Waiting for your person"; $("noChat").querySelector("p").textContent = "They haven't created their account yet. Once they do, your chat opens here."; }
}

// ---------- conversation list ----------
function listenConvs() {
  // No orderBy here on purpose: array-contains + orderBy would need a manual index. We sort in the browser.
  const q = query(collection(db, "conversations"), where("participants", "array-contains", me.uid));
  unsubConvs = onSnapshot(q, (snap) => {
    convs = new Map(snap.docs.map((d) => [d.id, d.data({ serverTimestamps: "estimate" })]));
    if (!searching) renderConvs();
    clearUnread();
  }, (e) => { $("list").replaceChildren(el("li", "hint", "Couldn't load conversations: " + e.code)); });
}
async function renderConvs() {
  const rows = [...convs.entries()].filter(([, c]) => c.lastMessage)
    .sort((a, b) => (b[1].updatedAt?.toMillis() || 0) - (a[1].updatedAt?.toMillis() || 0));
  const list = $("list");
  if (!rows.length) { list.replaceChildren(el("li", "hint", "No conversations yet. Search for a username above.")); return; }
  const items = await Promise.all(rows.map(async ([id, c]) => {
    const p = await getUser(c.participants.find((x) => x !== me.uid));
    return p ? { id, c, p } : null;
  }));
  if (searching) return;
  list.replaceChildren(...items.filter(Boolean).map(({ id, c, p }) => {
    const li = el("li"), b = el("button", "item" + (active && convId(me.uid, active.uid) === id ? " active" : ""));
    const av = avatar(p); if (isOnline(p)) av.append(el("i", "dot"));
    const txt = el("span", "txt"); txt.append(el("b", "", p.displayName), el("span", "", (c.lastSenderId === me.uid ? "You: " : "") + c.lastMessage));
    b.append(av, txt);
    const n = c.unread?.[me.uid] || 0;
    if (n > 0) b.append(el("span", "badge", n > 99 ? "99+" : String(n)));
    b.onclick = () => openChat(p);
    li.append(b); return li;
  }));
}

// ---------- search ----------
let searchTimer;
$("search").addEventListener("input", (e) => {
  clearTimeout(searchTimer);
  const q = e.target.value.trim().toLowerCase();
  if (!q) { searching = false; renderConvs(); return; }
  searching = true;
  searchTimer = setTimeout(async () => {
    try {
      const snap = await getDocs(query(collection(db, "users"), where("usernameLower", ">=", q), where("usernameLower", "<=", q + "\uf8ff"), limit(8)));
      const found = snap.docs.map((d) => d.data({ serverTimestamps: "estimate" })).filter((u) => u.uid !== me.uid);
      found.forEach((u) => userCache.set(u.uid, u));
      $("list").replaceChildren(...(found.length ? found.map((u) => {
        const li = el("li"), b = el("button", "item"), txt = el("span", "txt");
        txt.append(el("b", "", u.displayName), el("span", "", "@" + u.username));
        b.append(avatar(u), txt);
        b.onclick = () => { $("search").value = ""; searching = false; renderConvs(); openChat(u); };
        li.append(b); return li;
      }) : [el("li", "hint", "No one found with that username.")]));
    } catch (err) { $("list").replaceChildren(el("li", "hint", "Search failed: " + err.code)); }
  }, 300);
});

// ---------- open a conversation ----------
function openChat(partner) {
  unsubMsgs?.(); unsubPartner?.(); clearInterval(statusTimer);
  active = partner;
  const cid = convId(me.uid, partner.uid);
  $("app").classList.add("chat-open");
  $("noChat").hidden = true; $("chatInner").hidden = false;
  $("pAvatar").replaceChildren(avatar(partner, true)); $("pName").textContent = partner.displayName;
  $("msgs").replaceChildren(el("p", "hint", "Loading messages…"));
  renderConvs();

  const setStatus = () => { $("pStatus").textContent = isOnline(active) ? "Online" : "Offline"; };
  unsubPartner = onSnapshot(doc(db, "users", partner.uid), (s) => {
    if (s.exists()) { active = { ...active, ...s.data({ serverTimestamps: "estimate" }) }; userCache.set(partner.uid, active); setStatus(); }
  });
  setStatus(); statusTimer = setInterval(setStatus, 30000);

  // Only the latest 50 messages are loaded
  const q = query(collection(db, "conversations", cid, "messages"), orderBy("createdAt", "desc"), limit(50));
  let first = true;
  unsubMsgs = onSnapshot(q, (snap) => {
    const box = $("msgs");
    if (snap.empty) { box.replaceChildren(el("p", "hint", "No messages yet. Say hello to " + partner.displayName + ".")); return; }
    box.replaceChildren(...snap.docs.slice().reverse().map((d) => {
      const m = d.data({ serverTimestamps: "estimate" }), mine = m.senderId === me.uid;
      const bubble = el("div", "msg" + (mine ? " mine" : "")); bubble.append(document.createTextNode(m.text));
      const meta = el("small", "", fmtTime(m.createdAt));
      if (mine) { const del = el("button", "", "Delete"); del.onclick = () => deleteDoc(doc(db, "conversations", cid, "messages", d.id)).catch(() => alert("Couldn't delete that message.")); meta.append(del); }
      bubble.append(meta); return bubble;
    }));
    if (!first) box.lastChild.classList.add("pop");
    first = false;
    box.scrollTop = box.scrollHeight;
    clearUnread();
  }, (e) => { $("msgs").replaceChildren(el("p", "hint", "Couldn't load messages: " + e.code)); });
  $("text").focus();
}
function clearUnread() {
  if (!active) return;
  const cid = convId(me.uid, active.uid);
  if ((convs.get(cid)?.unread?.[me.uid] || 0) > 0) updateDoc(doc(db, "conversations", cid), { ["unread." + me.uid]: 0 }).catch(() => {});
}
$("back").onclick = () => { $("app").classList.remove("chat-open"); };

// ---------- send ----------
$("composer").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("text").value.trim();
  if (!text || !active) return;
  $("text").value = "";
  const r = e.submitter?.getBoundingClientRect();
  if (r) document.dispatchEvent(new CustomEvent("love-burst", { detail: { x: r.left + r.width / 2, y: r.top } }));
  const cid = convId(me.uid, active.uid);
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "conversations", cid, "messages")), { senderId: me.uid, text, createdAt: serverTimestamp() });
  batch.set(doc(db, "conversations", cid), {
    participants: [me.uid, active.uid].sort(), lastMessage: text.slice(0, 80), lastSenderId: me.uid,
    updatedAt: serverTimestamp(), unread: { [active.uid]: increment(1) }
  }, { merge: true });
  try { await batch.commit(); }
  catch (err) { $("text").value = text; alert("Message not sent: " + err.code); }
});

// ---------- profile + logout ----------
$("meBtn").onclick = () => { $("pfName").value = meDoc.displayName; $("pfPhoto").value = meDoc.photoURL || ""; $("pfError").textContent = ""; $("profile").showModal(); };
$("pfCancel").onclick = () => $("profile").close();
$("profileForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const displayName = $("pfName").value.trim(), photoURL = $("pfPhoto").value.trim();
  if (photoURL && !/^https:\/\//.test(photoURL)) { $("pfError").textContent = "Photo link must start with https://"; return; }
  try {
    await updateDoc(doc(db, "users", me.uid), { displayName, photoURL });
    meDoc = { ...meDoc, displayName, photoURL }; renderMe(); $("profile").close();
  } catch (err) { $("pfError").textContent = "Couldn't save: " + err.code; }
});
$("logout").onclick = async () => { unsubConvs?.(); unsubMsgs?.(); unsubPartner?.(); await signOut(auth); };

$("hdrMe").onclick = () => $("meBtn").click();
$("hdrOut").onclick = () => $("logout").click();
