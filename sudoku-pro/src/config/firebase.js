// Firebase 專案設定（沿用 dingding-board 專案）
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCFe9F5C1XLfEgDfgH9eWbe5vupbZVmcFk',
  authDomain: 'dingding-board.firebaseapp.com',
  projectId: 'dingding-board',
  storageBucket: 'dingding-board.firebasestorage.app',
  messagingSenderId: '661689386998',
  appId: '1:661689386998:web:d98048be3c00322d87e9d7',
};

const FIREBASE_SDK_VERSION = '11.1.0';

let servicesPromise = null;

/**
 * 動態載入 Firebase Auth 與 Firestore（離線或網路失敗時安全降級，不阻塞訪客模式）
 */
export async function getFirebaseServices() {
  if (servicesPromise) return servicesPromise;

  servicesPromise = (async () => {
    try {
      const [appMod, authMod, fsMod] = await Promise.all([
        import(`https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-app.js`),
        import(`https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-auth.js`),
        import(`https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-firestore.js`),
      ]);

      const app = appMod.getApps().length > 0
        ? appMod.getApp()
        : appMod.initializeApp(FIREBASE_CONFIG);

      const auth = authMod.getAuth(app);
      const db = fsMod.getFirestore(app);
      const provider = new authMod.GoogleAuthProvider();

      return {
        ready: true,
        app,
        auth,
        db,
        provider,
        authMod,
        fsMod,
      };
    } catch (error) {
      console.warn('[Firebase] 目前離線或無法連線，維持本機訪客模式:', error);
      return { ready: false };
    }
  })();

  return servicesPromise;
}
