(function (global) {
  // Paste your Firebase Web App config from Firebase Console -> Project Settings -> Your apps
  const FIREBASE_CONFIG = {
    apiKey: "",
    authDomain: "",
    projectId: "",
    appId: "",
  };

  let auth = null;
  let db = null;
  let initialized = false;
  let currentUser = null;
  const listeners = new Set();

  function isConfigured() {
    return Boolean(
      FIREBASE_CONFIG.apiKey &&
        FIREBASE_CONFIG.authDomain &&
        FIREBASE_CONFIG.projectId &&
        FIREBASE_CONFIG.appId
    );
  }

  function init() {
    if (initialized) return Boolean(auth);
    initialized = true;

    if (!isConfigured() || !global.firebase) {
      return false;
    }

    try {
      if (!global.firebase.apps || !global.firebase.apps.length) {
        global.firebase.initializeApp(FIREBASE_CONFIG);
      }
      auth = global.firebase.auth();
      if (typeof global.firebase.firestore === "function") {
        db = global.firebase.firestore();
      }
      auth.onAuthStateChanged((user) => {
        currentUser = user || null;
        listeners.forEach((cb) => {
          try {
            cb(currentUser);
          } catch {
            // Ignore listener errors
          }
        });
      });
      return true;
    } catch {
      return false;
    }
  }

  function onAuthChange(cb) {
    if (typeof cb === "function") {
      listeners.add(cb);
      cb(currentUser);
    }
    return () => listeners.delete(cb);
  }

  async function signInWithGoogle() {
    if (!init() || !auth) {
      return {
        ok: false,
        reason: "not_configured",
        message: "Add your Firebase Web App config in auth.js to enable Google Sign-In.",
      };
    }
    try {
      const provider = new global.firebase.auth.GoogleAuthProvider();
      const result = await auth.signInWithPopup(provider);
      return { ok: true, user: result.user };
    } catch (err) {
      return {
        ok: false,
        reason: "auth_error",
        message: err && err.message ? err.message : "Google Sign-In was cancelled or failed.",
      };
    }
  }

  async function signOut() {
    if (!auth) return;
    await auth.signOut();
  }

  async function saveCloudProgress(uid, data) {
    if (!db || !uid) return;
    try {
      await db.collection("users").doc(uid).set(
        {
          ...data,
          updatedAt: global.firebase.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    } catch {
      // Keep localStorage as primary offline fallback
    }
  }

  async function loadCloudProgress(uid) {
    if (!db || !uid) return null;
    try {
      const doc = await db.collection("users").doc(uid).get();
      return doc.exists ? doc.data() : null;
    } catch {
      return null;
    }
  }

  global.FormulaQuestAuth = {
    init,
    isConfigured,
    onAuthChange,
    signInWithGoogle,
    signOut,
    saveCloudProgress,
    loadCloudProgress,
    getCurrentUser: () => currentUser,
  };
})(window);
