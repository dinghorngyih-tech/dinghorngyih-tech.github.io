import { getFirebaseServices } from '../config/firebase.js';
import { gameStore } from './gameStore.js';

export const CURRENT_SCHEMA_VERSION = 1;
const SYNC_DEBOUNCE_MS = 3500;

/**
 * 舊版存檔格式安全轉換函式
 * @param {any} raw
 */
export function migrateSaveData(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const version = Number(raw.schemaVersion) || 1;
  if (version === CURRENT_SCHEMA_VERSION) {
    return raw;
  }
  // 未來若有 v2/v3，可在此依序轉換舊格式
  return {
    ...raw,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };
}

/**
 * 計算盤面摘要資訊（供衝突選擇或訪客合併彈窗顯示）
 * @param {any} data
 */
export function summarizeSaveData(data) {
  const modeMap = { classic: '經典數獨', killer: '殺手數獨', arrow: '箭頭數獨' };
  const modeLabel = modeMap[data?.puzzle?.mode] || '未知模式';
  const code = data?.puzzle?.code || '無題號';
  const cells = Array.isArray(data?.cells) ? data.cells : [];
  const filledCount = cells.filter((c) => (c?.value || 0) !== 0 && !c?.given).length;
  const sec = Number(data?.elapsedSeconds) || 0;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  const timeLabel = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  const updatedAt = data?.updatedAt
    ? new Date(data.updatedAt).toLocaleString('zh-TW', { hour12: false })
    : '未知時間';

  return {
    modeLabel,
    code,
    filledCount,
    timeLabel,
    updatedAt,
    revision: Number(data?.revision) || 0,
  };
}

class CloudSyncManager {
  constructor() {
    this.user = null;
    this.slotId = 'slot1';
    this.syncStatus = 'guest'; // 'guest' | 'syncing' | 'synced' | 'offline' | 'error'
    this.lastSyncAt = null;
    this.syncTimer = null;
    this.statusListeners = new Set();
    this.uiHandlers = {
      onConflict: null,
      onGuestUploadPrompt: null,
    };
    this.initialized = false;
  }

  subscribeStatus(fn) {
    this.statusListeners.add(fn);
    return () => this.statusListeners.delete(fn);
  }

  notifyStatus() {
    for (const fn of this.statusListeners) {
      fn(this);
    }
  }

  setUiHandlers(handlers) {
    this.uiHandlers = { ...this.uiHandlers, ...handlers };
  }

  async init() {
    if (this.initialized) return;
    this.initialized = true;

    // 監聽本機進度變更，延遲 3.5 秒同步至雲端（避免頻繁寫入）
    gameStore.subscribeSave(() => {
      if (this.user) {
        this.scheduleSync();
      }
    });

    const svc = await getFirebaseServices();
    if (!svc.ready) {
      this.syncStatus = 'offline';
      this.notifyStatus();
      return;
    }

    svc.authMod.onAuthStateChanged(svc.auth, async (user) => {
      this.user = user;
      if (!user) {
        this.syncStatus = 'guest';
        this.notifyStatus();
        return;
      }
      await this.handleUserSignedIn(svc, user);
    });
  }

  async signInWithGoogle() {
    const svc = await getFirebaseServices();
    if (!svc.ready) {
      throw new Error('目前無法連線至 Firebase（可能處於離線狀態）');
    }
    const result = await svc.authMod.signInWithPopup(svc.auth, svc.provider);
    return result.user;
  }

  async signOut() {
    const svc = await getFirebaseServices();
    if (!svc.ready) return;
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    await svc.authMod.signOut(svc.auth);
    this.user = null;
    this.syncStatus = 'guest';
    this.notifyStatus();
  }

  scheduleSync() {
    if (!this.user) return;
    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.syncStatus = 'syncing';
    this.notifyStatus();

    this.syncTimer = setTimeout(() => {
      this.syncTimer = null;
      this.pushLocalToCloud().catch(() => {});
    }, SYNC_DEBOUNCE_MS);
  }

  hasLocalUserProgress() {
    if (!gameStore.puzzle) return false;
    const hasEdits = gameStore.cells.some(
      (c) => (!c.given && c.value !== 0) || c.corner.length > 0 || c.color !== null
    );
    return hasEdits || gameStore.elapsedSeconds >= 10;
  }

  async handleUserSignedIn(svc, user) {
    this.syncStatus = 'syncing';
    this.notifyStatus();

    try {
      const ref = svc.fsMod.doc(svc.db, 'users', user.uid, 'saves', this.slotId);
      const snap = await svc.fsMod.getDoc(ref);

      if (!snap.exists()) {
        // 雲端尚無存檔：若本機有訪客進度，詢問是否上傳成雲端存檔
        if (this.hasLocalUserProgress() && this.uiHandlers.onGuestUploadPrompt) {
          const localPayload = gameStore.exportCloudSavePayload(1);
          this.uiHandlers.onGuestUploadPrompt({
            localSummary: summarizeSaveData(localPayload),
            onUpload: async () => {
              await this.pushLocalToCloud(1);
            },
            onSkip: () => {
              this.syncStatus = 'synced';
              this.notifyStatus();
            },
          });
        } else {
          await this.pushLocalToCloud(1);
        }
        return;
      }

      const cloudData = migrateSaveData(snap.data());
      if (!cloudData) {
        this.syncStatus = 'synced';
        this.notifyStatus();
        return;
      }

      const cloudRev = Number(cloudData.revision) || 1;
      const localDirty = gameStore.localRevision > gameStore.syncedRevision;
      const isDifferentBase = gameStore.baseCloudRevision !== cloudRev;

      // 本機與雲端皆有改動（或訪客進度與雲端並存）-> 讓玩家選擇保留哪一份
      if ((localDirty && isDifferentBase) || (gameStore.baseCloudRevision === 0 && this.hasLocalUserProgress())) {
        if (this.uiHandlers.onConflict) {
          const localPayload = gameStore.exportCloudSavePayload(cloudRev + 1);
          this.uiHandlers.onConflict({
            cloudSummary: summarizeSaveData(cloudData),
            localSummary: summarizeSaveData({ ...localPayload, updatedAt: gameStore.localUpdatedAt }),
            onChooseCloud: () => {
              gameStore.applyCloudSavePayload(cloudData);
              this.syncStatus = 'synced';
              this.lastSyncAt = new Date();
              this.notifyStatus();
            },
            onChooseLocal: async () => {
              await this.pushLocalToCloud(cloudRev + 1);
            },
          });
          return;
        }
      }

      // 預設無衝突：若雲端較新則套用雲端，否則保留本機並同步
      if (cloudRev > gameStore.baseCloudRevision) {
        gameStore.applyCloudSavePayload(cloudData);
      }
      this.syncStatus = 'synced';
      this.lastSyncAt = new Date();
      this.notifyStatus();
    } catch (error) {
      console.error('[CloudSync] 讀取雲端存檔失敗:', error);
      this.syncStatus = 'error';
      this.notifyStatus();
    }
  }

  async pushLocalToCloud(forceRevision = null) {
    if (!this.user || !gameStore.puzzle) return false;
    const svc = await getFirebaseServices();
    if (!svc.ready) {
      this.syncStatus = 'offline';
      this.notifyStatus();
      return false;
    }

    this.syncStatus = 'syncing';
    this.notifyStatus();

    try {
      const nextRev = forceRevision ?? Math.max(gameStore.baseCloudRevision, gameStore.syncedRevision) + 1;
      const payload = gameStore.exportCloudSavePayload(nextRev);
      const ref = svc.fsMod.doc(svc.db, 'users', this.user.uid, 'saves', this.slotId);

      await svc.fsMod.setDoc(ref, {
        ...payload,
        serverUpdatedAt: svc.fsMod.serverTimestamp(),
      });

      gameStore.baseCloudRevision = nextRev;
      gameStore.syncedRevision = nextRev;
      gameStore.localRevision = nextRev;
      gameStore.saveProgress();

      this.syncStatus = 'synced';
      this.lastSyncAt = new Date();
      this.notifyStatus();
      return true;
    } catch (error) {
      console.error('[CloudSync] 寫入雲端存檔失敗:', error);
      this.syncStatus = 'error';
      this.notifyStatus();
      return false;
    }
  }
}

export const cloudSync = new CloudSyncManager();
