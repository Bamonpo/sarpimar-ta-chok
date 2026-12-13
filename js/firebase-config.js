// STEP: paste your own Firebase web config below (Firebase console > Project settings > Your apps > Web app).
// These values are NOT secrets. Your Firestore Security Rules are what keep data private.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAvRZ--Yc-Q9gNUA8Es4ga56QroYDx_Lko",
  authDomain: "liset-317a1.firebaseapp.com",
  projectId: "liset-317a1",
  storageBucket: "liset-317a1.firebasestorage.app",
  messagingSenderId: "787700176338",
  appId: "1:787700176338:web:fc9b6d4fb00efe9effe40b",
  measurementId: "G-8FXETQFQNN"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);