// Handles login.html and register.html
import { auth, db } from "./firebase-config.js";
import { ALLOWED_EMAILS } from "./private.js";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, updateProfile, deleteUser }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const page = document.body.dataset.page;
const $ = (id) => document.getElementById(id);
let busy = false;

const ERRORS = {
  "auth/invalid-credential": "Wrong email or password.",
  "auth/invalid-email": "That email address doesn't look right.",
  "auth/email-already-in-use": "An account with this email already exists. Try signing in.",
  "auth/weak-password": "Password must be at least 6 characters.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
  "auth/network-request-failed": "Can't reach the server. Check your connection.",
  "auth/operation-not-allowed": "Email/Password sign-in isn't enabled in Firebase yet.",
  "NOT_INVITED": "This space is private. Only two people can enter.",
  "USERNAME_TAKEN": "That username is taken. Pick another one.",
  "USERNAME_INVALID": "Username must be 3-20 characters: letters, numbers or underscore."
};
const say = (e) => { $("error").textContent = ERRORS[e.code] || ERRORS[e.message] || "Something went wrong: " + (e.code || e.message); };

onAuthStateChanged(auth, (u) => { if (u && !busy) location.href = "index.html"; });

$("form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  $("error").textContent = "";
  $("submit").disabled = true; busy = true;
  try {
    const email = $("email").value.trim(), password = $("password").value;
    if (ALLOWED_EMAILS.length && !ALLOWED_EMAILS.includes(email.toLowerCase())) throw new Error("NOT_INVITED");
    if (page === "login") {
      await signInWithEmailAndPassword(auth, email, password);
    } else {
      const username = $("username").value.trim().toLowerCase();
      const displayName = $("displayName").value.trim();
      if (!/^[a-z0-9_]{3,20}$/.test(username)) throw new Error("USERNAME_INVALID");
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      try {
        // Claim the username and create the profile in one all-or-nothing step
        await runTransaction(db, async (tx) => {
          const nameRef = doc(db, "usernames", username);
          if ((await tx.get(nameRef)).exists()) throw new Error("USERNAME_TAKEN");
          tx.set(nameRef, { uid: cred.user.uid });
          tx.set(doc(db, "users", cred.user.uid), {
            uid: cred.user.uid, username, usernameLower: username, displayName, email: email.toLowerCase(),
            photoURL: "", createdAt: serverTimestamp(), lastSeen: serverTimestamp()
          });
        });
        await updateProfile(cred.user, { displayName });
      } catch (e) {
        await deleteUser(cred.user).catch(() => {}); // undo the half-made account
        throw e;
      }
    }
    location.href = "index.html";
  } catch (e) {
    say(e);
  } finally {
    busy = false; $("submit").disabled = false;
  }
});
