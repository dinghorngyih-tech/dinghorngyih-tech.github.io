const FIREBASE_SDK_VERSION = '11.1.0';
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCFe9F5C1XLfEgDfgH9eWbe5vupbZVmcFk',
  authDomain: 'dingding-board.firebaseapp.com',
  projectId: 'dingding-board',
  storageBucket: 'dingding-board.firebasestorage.app',
  messagingSenderId: '661689386998',
  appId: '1:661689386998:web:d98048be3c00322d87e9d7',
};

export const CURRENT_SCHEMA_VERSION = 1;
const SYNC_DEBOUNCE_MS = 3500;
const STORAGE_SLOT_PREFIX = 'xiangqi_save_v1_';
const STORAGE_ACTIVE_SLOT_KEY = 'xiangqi_active_slot_v1';

export function migrateSaveData(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const version = Number(raw.schemaVersion) || 1;
  if (version === CURRENT_SCHEMA_VERSION) return raw;
  return { ...raw, schemaVersion: CURRENT_SCHEMA_VERSION };
}

export class XiangqiCloudSync {
  constructor({ onLoadSave, onStatusChange, onShowModal }) {
    this.onLoadSave = onLoadSave;
    this.onStatusChange = onStatusChange;
    this.onShowModal = onShowModal;
    this.slotId = 'xiangqi_slot1';
    this.user = null;
    this.syncState = 'guest';
    this.localRevision = 0;
    this.syncedRevision = 0;
    this.localDirty = false;
    this.updatedAt = Date.now();
    this.syncTimer = null;
    this.servicesPromise = null;
    this.getSnapshot = null;
  }

  init(getSnapshotFn) {
    this.getSnapshot = getSnapshotFn;
    try {
      const savedSlot = localStorage.getItem(STORAGE_ACTIVE_SLOT_KEY);
      if (savedSlot && ['xiangqi_slot1', 'xiangqi_slot2', 'xiangqi_slot3'].includes(savedSlot)) {
        this.slotId = savedSlot;
      }
    } catch (_) {}

    const localData = this.readLocalSlot();
    if (localData) {
      this.syncedRevision = Number(localData.syncedRevision) || 0;
      this.localDirty = Boolean(localData.localDirty);
      this.localRevision = Number(localData.revision) || 0;
      this.updatedAt = Number(localData.updatedAt) || Date.now();
      this.onLoadSave(localData);
    }

    this.initAuth();
  }

  readLocalSlot(slotId = this.slotId) {
    try {
      const raw = JSON.parse(localStorage.getItem(`${STORAGE_SLOT_PREFIX}${slotId}`));
      return migrateSaveData(raw);
    } catch (_) {
      return null;
    }
  }

  saveLocal(markDirty = true, immediateCloud = false) {
    if (!this.getSnapshot) return;
    if (markDirty) {
      this.localDirty = true;
      this.updatedAt = Date.now();
      this.localRevision = Math.max(this.localRevision + 1, this.syncedRevision + 1);
    }
    const payload = {
      ...this.getSnapshot(),
      schemaVersion: CURRENT_SCHEMA_VERSION,
      game: 'xiangqi_dual',
      revision: this.localRevision,
      updatedAt: this.updatedAt,
      syncedRevision: this.syncedRevision,
      localDirty: this.localDirty,
    };
    try {
      localStorage.setItem(`${STORAGE_SLOT_PREFIX}${this.slotId}`, JSON.stringify(payload));
    } catch (_) {}

    if (markDirty && this.user) {
      if (immediateCloud) {
        this.flushSync();
      } else {
        this.scheduleSync();
      }
    }
  }

  async switchSlot(newSlotId) {
    this.saveLocal(false);
    this.slotId = newSlotId;
    try {
      localStorage.setItem(STORAGE_ACTIVE_SLOT_KEY, newSlotId);
    } catch (_) {}

    const localData = this.readLocalSlot(newSlotId);
    if (localData) {
      this.syncedRevision = Number(localData.syncedRevision) || 0;
      this.localDirty = Boolean(localData.localDirty);
      this.localRevision = Number(localData.revision) || 0;
      this.updatedAt = Number(localData.updatedAt) || Date.now();
      this.onLoadSave(localData);
    } else {
      this.localRevision = 0;
      this.syncedRevision = 0;
      this.localDirty = false;
      this.onLoadSave(null);
    }

    if (this.user) {
      await this.syncWithCloud();
    }
  }

  async getServices() {
    if (this.servicesPromise) return this.servicesPromise;
    this.servicesPromise = (async () => {
      try {
        const [appMod, authMod, fsMod] = await Promise.all([
          import(`https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-app.js`),
          import(`https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-auth.js`),
          import(`https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-firestore.js`),
        ]);
        const app = appMod.getApps().length > 0 ? appMod.getApp() : appMod.initializeApp(FIREBASE_CONFIG);
        const auth = authMod.getAuth(app);
        const db = fsMod.getFirestore(app);
        const provider = new authMod.GoogleAuthProvider();
        return { ready: true, auth, db, provider, authMod, fsMod };
      } catch (err) {
        console.warn('[Firebase] 離線或載入失敗，維持本機模式:', err);
        return { ready: false };
      }
    })();
    return this.servicesPromise;
  }

  async initAuth() {
    this.notify();
    const svc = await this.getServices();
    if (!svc.ready) {
      this.syncState = navigator.onLine ? 'guest' : 'offline';
      this.notify();
      return;
    }
    svc.authMod.onAuthStateChanged(svc.auth, async (user) => {
      this.user = user;
      if (!user) {
        this.syncState = navigator.onLine ? 'guest' : 'offline';
        this.notify();
        return;
      }
      await this.syncWithCloud();
    });
  }

  async toggleAuth() {
    const svc = await this.getServices();
    if (!svc.ready) return false;
    if (this.user) {
      await this.flushSync();
      await svc.authMod.signOut(svc.auth);
      this.user = null;
      this.syncState = 'guest';
      this.notify();
      return true;
    }
    try {
      await svc.authMod.signInWithPopup(svc.auth, svc.provider);
    } catch (err) {
      if (err?.code === 'auth/popup-blocked' || err?.code === 'auth/operation-not-supported-in-this-environment') {
        await svc.authMod.signInWithRedirect(svc.auth, svc.provider);
      }
    }
    return true;
  }

  scheduleSync() {
    if (!this.user) return;
    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.syncState = 'syncing';
    this.notify();
    this.syncTimer = setTimeout(() => {
      this.syncTimer = null;
      this.pushToCloud();
    }, SYNC_DEBOUNCE_MS);
  }

  async flushSync() {
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    if (this.user && this.localDirty) {
      await this.pushToCloud();
    }
  }

  async pushToCloud(revOverride = null) {
    if (!this.user || !this.getSnapshot) return;
    if (!navigator.onLine) {
      this.syncState = 'offline';
      this.notify();
      return;
    }
    const svc = await this.getServices();
    if (!svc.ready) return;

    this.syncState = 'syncing';
    this.notify();

    try {
      const nextRev = revOverride !== null ? revOverride : Math.max(this.localRevision, this.syncedRevision + 1);
      this.localRevision = nextRev;
      const payload = {
        ...this.getSnapshot(),
        schemaVersion: CURRENT_SCHEMA_VERSION,
        game: 'xiangqi_dual',
        revision: nextRev,
        updatedAt: this.updatedAt,
      };
      const ref = svc.fsMod.doc(svc.db, 'users', this.user.uid, 'saves', this.slotId);
      await svc.fsMod.setDoc(ref, payload);
      this.syncedRevision = nextRev;
      this.localDirty = false;
      this.saveLocal(false);
      this.syncState = 'synced';
      this.notify();
    } catch (err) {
      console.warn('[CloudSync] 上傳失敗:', err);
      this.syncState = navigator.onLine ? 'error' : 'offline';
      this.notify();
    }
  }

  async syncWithCloud() {
    if (!this.user || !this.getSnapshot) return;
    if (!navigator.onLine) {
      this.syncState = 'offline';
      this.notify();
      return;
    }
    const svc = await this.getServices();
    if (!svc.ready) return;

    this.syncState = 'syncing';
    this.notify();

    try {
      const ref = svc.fsMod.doc(svc.db, 'users', this.user.uid, 'saves', this.slotId);
      const snap = await svc.fsMod.getDoc(ref);
      const localSnap = this.getSnapshot();
      const hasProgress = (localSnap.stats?.totalGames || 0) > 0 || (localSnap.activeMatch?.movesCount || 0) > 0;

      if (!snap.exists()) {
        if (hasProgress && this.onShowModal) {
          this.onShowModal({
            type: 'guest_upload',
            localData: { ...localSnap, updatedAt: this.updatedAt, revision: this.localRevision },
            onUpload: async () => { await this.pushToCloud(1); },
            onSkip: () => {
              this.syncedRevision = 0;
              this.localDirty = false;
              this.saveLocal(false);
              this.syncState = 'synced';
              this.notify();
            },
          });
        } else {
          this.syncState = 'synced';
          this.notify();
        }
        return;
      }

      const cloudData = migrateSaveData(snap.data());
      const cloudRev = Number(cloudData?.revision) || 1;

      if (!this.localDirty || !hasProgress) {
        this.syncedRevision = cloudRev;
        this.localRevision = cloudRev;
        this.localDirty = false;
        this.updatedAt = Number(cloudData.updatedAt) || Date.now();
        this.onLoadSave(cloudData);
        this.saveLocal(false);
        this.syncState = 'synced';
        this.notify();
      } else if (cloudRev <= this.syncedRevision) {
        await this.pushToCloud(cloudRev + 1);
      } else if (this.onShowModal) {
        this.onShowModal({
          type: 'conflict',
          localData: { ...localSnap, updatedAt: this.updatedAt, revision: this.localRevision },
          cloudData,
          onChooseLocal: async () => { await this.pushToCloud(cloudRev + 1); },
          onChooseCloud: () => {
            this.syncedRevision = cloudRev;
            this.localRevision = cloudRev;
            this.localDirty = false;
            this.updatedAt = Number(cloudData.updatedAt) || Date.now();
            this.onLoadSave(cloudData);
            this.saveLocal(false);
            this.syncState = 'synced';
            this.notify();
          },
        });
      }
    } catch (err) {
      console.warn('[CloudSync] 同步失敗:', err);
      this.syncState = navigator.onLine ? 'error' : 'offline';
      this.notify();
    }
  }

  notify() {
    if (this.onStatusChange) {
      this.onStatusChange({
        user: this.user,
        syncState: this.syncState,
        slotId: this.slotId,
      });
    }
  }
}
