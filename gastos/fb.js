// Firebase (login Google + Firestore). Carregado só quando há configuração.
// A config do Firebase é pública por natureza; quem protege os dados são as regras do Firestore.
const V = '12.6.0';
const BASE = `https://www.gstatic.com/firebasejs/${V}/`;
let A, AU, FS, app, auth, db;

export async function initFirebase(cfg) {
  [A, AU, FS] = await Promise.all([import(BASE + 'firebase-app.js'), import(BASE + 'firebase-auth.js'), import(BASE + 'firebase-firestore.js')]);
  app = A.getApps().length ? A.getApp() : A.initializeApp(cfg);
  auth = AU.getAuth(app);
  auth.languageCode = 'pt';
  await AU.setPersistence(auth, AU.browserLocalPersistence);
  db = FS.getFirestore(app);
  try { await AU.getRedirectResult(auth); } catch (e) { console.warn('redirect', e); }
}
export const onUser = (cb) => AU.onAuthStateChanged(auth, cb);
export async function login() {
  const p = new AU.GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  try { return await AU.signInWithPopup(auth, p); }
  catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(e.code)) return AU.signInWithRedirect(auth, p);
    throw e;
  }
}
export const logout = () => AU.signOut(auth);
const ref = (uid) => FS.doc(db, 'users', uid);
export async function pull(uid) { const s = await FS.getDoc(ref(uid)); return s.exists() ? s.data() : null; }
export async function push(uid, json) { await FS.setDoc(ref(uid), { json, v: 3, updatedAt: FS.serverTimestamp() }); }
export function watch(uid, cb, onErr) {
  return FS.onSnapshot(ref(uid), (s) => { if (s.exists() && !s.metadata.hasPendingWrites) cb(s.data()); }, onErr);
}
