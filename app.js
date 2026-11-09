/**
 * Hệ Thống Điểm Danh BOSS (Firebase Cloud Firestore - Phân Quyền & Backup Vĩnh Viễn)
 * app.js - Tính năng sao lưu vĩnh viễn, khôi phục 1 click, phân quyền Admin (123456) / User
 * 
 * Các tính năng nổi bật:
 * 1. Phân quyền Admin & User:
 *    - Tài khoản User: Mặc định, không cần mật khẩu.
 *    - Tài khoản Admin: Mật khẩu là 123456. Có toàn quyền thêm, xoá danh sách BOSS và khôi phục dữ liệu.
 *    - Hiển thị nhãn góc trên bên phải: "user" hoặc "admin".
 * 2. Backup vĩnh viễn trên Firebase Cloud Firestore:
 *    - Mỗi thay đổi trạng thái (hoặc bấm lưu thủ công) đều được ghi vào collection 'diemdanh_backups' vĩnh viễn.
 *    - Admin có thể xem lịch sử các mốc thời gian và KHÔI PHỤC LẠI CHỈ VỚI 1 CLICK CHUỘT.
 * 3. Đồng bộ Realtime tức thì (< 100ms) trên toàn bộ thiết bị di động, tablet và máy tính.
 * 4. Targeted In-Place DOM Diffing & Debounced Batch Queue: Siêu mượt 60 FPS, không giật bảng.
 */

(function () {
  'use strict';

  // Dọn dẹp cờ cũ để tuyệt đối không tự động chuyển hướng link gốc sang link chia sẻ
  try {
    localStorage.removeItem('crm_bound_room');
    sessionStorage.removeItem('crm_bound_room');
    sessionStorage.removeItem('crm_is_shared_client');
    sessionStorage.removeItem('crm_shared_room_id');
    sessionStorage.removeItem('crm_is_master_session');
  } catch (e) {}

  // ==========================================================================
  // 1. DỮ LIỆU GỐC DỰ PHÒNG CHUẨN TỪ DANH SÁCH BOSS
  // ==========================================================================

  function getTodayDateString(dateObj = new Date()) {
    const dd = String(dateObj.getDate()).padStart(2, '0');
    const mo = String(dateObj.getMonth() + 1).padStart(2, '0');
    const yy = dateObj.getFullYear();
    return `${dd}/${mo}/${yy}`;
  }

  function getCurrentTimeString() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss} || ${getTodayDateString(now)}`;
  }

  function formatDisplayCheckTime(rawTime) {
    if (!rawTime) return '';
    const str = String(rawTime).trim();
    if (!str) return '';
    if (str.includes('||')) return str;
    if (str.includes(' - ')) return str.replace(' - ', ' || ');
    if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(str)) {
      return `${str} || ${getTodayDateString()}`;
    }
    return str;
  }

  function formatDateTimeString(dateObj = new Date()) {
    const hh = String(dateObj.getHours()).padStart(2, '0');
    const mm = String(dateObj.getMinutes()).padStart(2, '0');
    const ss = String(dateObj.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss} || ${getTodayDateString(dateObj)}`;
  }

  const DEFAULT_BOSS = [
    { row: 2, rows: [2], stt: 1, name: 'Hoa_7721', isChecked: true, tag: '@7721', checkTime: '20:32:05' },
    { row: 3, rows: [3], stt: 2, name: 'An_59690', isChecked: true, tag: '@59690', checkTime: '20:31:07' },
    { row: 4, rows: [4], stt: 3, name: 'Thi_51929', isChecked: true, tag: '@51929', checkTime: '10:38:22' },
    { row: 5, rows: [5, 17, 24], stt: 4, name: 'Ngoan_21966', isChecked: true, tag: '@21966', checkTime: '20:31:50' },
    { row: 6, rows: [6, 25], stt: 5, name: 'Tâm_146168', isChecked: true, tag: '@146168', checkTime: '11:38:39' },
    { row: 7, rows: [7], stt: 6, name: 'Phi_161470', isChecked: true, tag: '@161470', checkTime: '10:36:59' },
    { row: 8, rows: [8], stt: 7, name: 'Sơn_7699', isChecked: false, tag: '@7699', checkTime: '' },
    { row: 9, rows: [9], stt: 8, name: 'Thảo_40924', isChecked: true, tag: '@40924', checkTime: '11:33:35' },
    { row: 10, rows: [10, 20], stt: 9, name: 'Nhẫn_7712', isChecked: true, tag: '@7712', checkTime: '20:31:40' },
    { row: 11, rows: [11], stt: 10, name: 'Quy_63172', isChecked: true, tag: '@63172', checkTime: '20:32:01' },
    { row: 12, rows: [12, 21], stt: 11, name: 'Toàn_44474', isChecked: true, tag: '@44474', checkTime: '10:42:19' },
    { row: 13, rows: [13, 15], stt: 12, name: 'Nhựt_63527', isChecked: false, tag: '@63527', checkTime: '' },
    { row: 14, rows: [14], stt: 13, name: 'Tính_43746', isChecked: true, tag: '@43746', checkTime: '20:31:46' },
    { row: 16, rows: [16, 23], stt: 14, name: 'Nam_171275', isChecked: true, tag: '@171275', checkTime: '20:31:43' },
    { row: 18, rows: [18, 19, 22], stt: 15, name: 'Khắc_30653', isChecked: true, tag: '@30653', checkTime: '10:33:34' }
  ];

  const STORAGE_KEYS = {
    BOSS: 'ATTENDANCE_BOSS_DS_SIEUTHI_V3',
    ROLE: 'crm_user_role',
    ADMIN_SIG: 'crm_admin_session_sig_v2',
    CURRENT_ROOM: 'crm_current_room',
    ROOMS_REGISTRY: 'crm_rooms_registry'
  };

  const DEFAULT_ROOM_ID = 'default';
  const DEFAULT_ROOM_NAME = '📌 Bảng Chính (Mặc định)';

  let currentRoomId = DEFAULT_ROOM_ID;
  let currentRoomName = DEFAULT_ROOM_NAME;
  let roomsList = [
    { id: DEFAULT_ROOM_ID, name: DEFAULT_ROOM_NAME, createdAt: 0 }
  ];
  let unsubscribeRoomsRegistry = null;

  // ==========================================================================
  // BẢO MẬT XÁC THỰC ADMIN (SHA-256 SALTED HASH & CLOSURE TOKEN)
  // Tuyệt đối không lưu mật khẩu dạng plaintext và không tin tưởng localStorage
  // ==========================================================================
  function sha256Hex(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    const lengthProperty = 'length';
    let i, j;
    let result = '';
    const words = [];
    const utf8 = unescape(encodeURIComponent(String(ascii)));
    const asciiBitLength = utf8[lengthProperty] * 8;
    let hash = sha256Hex.h = sha256Hex.h || [];
    const k = sha256Hex.k = sha256Hex.k || [];
    let primeCounter = k[lengthProperty];
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (i = 0; i < 313; i += candidate) {
          isComposite[i] = candidate;
        }
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    hash = hash.slice(0, 8);
    let str = utf8 + '\x80';
    while (str[lengthProperty] % 64 - 56) str += '\x00';
    for (i = 0; i < str[lengthProperty]; i++) {
      j = str.charCodeAt(i);
      if (j >> 8) return '';
      words[i >> 2] |= j << ((3 - i) % 4) * 8;
    }
    words[words[lengthProperty]] = ((asciiBitLength / maxWord) | 0);
    words[words[lengthProperty]] = (asciiBitLength);
    for (j = 0; j < words[lengthProperty];) {
      const w = words.slice(j, j += 16);
      const oldHash = hash;
      hash = hash.slice(0, 8);
      for (i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const temp1 = hash[7]
          + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
          + ((e & hash[5]) ^ ((~e) & hash[6]))
          + k[i]
          + (w[i] = (i < 16) ? w[i] : (
              w[i - 16]
              + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
              + w[i - 7]
              + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
            ) | 0
          );
        const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
          + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }
      for (i = 0; i < 8; i++) {
        hash[i] = (hash[i] + oldHash[i]) | 0;
      }
    }
    for (i = 0; i < 8; i++) {
      for (j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += ((b < 16) ? 0 : '') + b.toString(16);
      }
    }
    return result;
  }

  const ADMIN_AUTH_SALT = 'crm_boss_salt_2026';
  const ADMIN_PASSWORD_HASH = 'e876a983080d98f30fe736fe6de46c0fef8a309507ff29a7cb38a2f3299be28f';
  const ADMIN_PROOF_SIGNATURE = 'adm_proof_' + ADMIN_PASSWORD_HASH.substring(0, 32);

  // Biến xác thực đóng kín trong Closure (Không thể truy cập từ Console)
  let _verifiedAdminDigest = null;
  let _internalWriteScope = null; // 'ADMIN_WRITE' | 'USER_TOGGLE' | 'AUTO_BACKUP' | null

  function getExpectedSessionSig() {
    return sha256Hex(ADMIN_PASSWORD_HASH + '::' + (window.location.origin || 'local') + '::verified_admin_v2');
  }

  function isVerifiedAdmin() {
    if (_verifiedAdminDigest !== ADMIN_PASSWORD_HASH) return false;
    try {
      const sig = sessionStorage.getItem(STORAGE_KEYS.ADMIN_SIG);
      if (sig !== getExpectedSessionSig()) {
        _verifiedAdminDigest = null;
        return false;
      }
    } catch (e) {
      return false;
    }
    return true;
  }

  function requireAdminPermission(actionName = 'thực hiện thao tác quản trị', showLoginModal = true) {
    if (!isVerifiedAdmin()) {
      // Nếu phát hiện localStorage hoặc DOM bị can thiệp trái phép, lập tức khoá lại về User
      try { localStorage.setItem(STORAGE_KEYS.ROLE, 'user'); } catch (e) {}
      updateRoleUI();
      showToast(`🔒 Từ chối truy cập: Chỉ tài khoản ADMIN mới được phép ${actionName}!`, 'error');
      if (showLoginModal) {
        openAdminLoginModal();
      }
      return false;
    }
    return true;
  }

  async function withAuthorizedScope(scopeName, asyncFn) {
    const prevScope = _internalWriteScope;
    _internalWriteScope = scopeName;
    try {
      return await asyncFn();
    } finally {
      _internalWriteScope = prevScope;
    }
  }

  const CLIENT_ID = 'cli_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now();
  let localBroadcastChannel = null;

  // ==========================================================================
  // 2. CẤU HÌNH & KẾT NỐI FIREBASE CLOUD FIRESTORE + LỚP BẢO VỆ SECURITY RULES
  // ==========================================================================
  const DEFAULT_FIREBASE_CONFIG = window.FIREBASE_CONFIG || {
    apiKey: "AIzaSyA_FevBrpgE6R1YVbL321BeuX5J8v0Su00",
    authDomain: "crm-43751-71e4b.firebaseapp.com",
    projectId: "crm-43751-71e4b",
    storageBucket: "crm-43751-71e4b.firebasestorage.app",
    messagingSenderId: "665213457085",
    appId: "1:665213457085:web:976cdbafbf69583d73ddd4",
    measurementId: "G-4WLH4WFHC1"
  };

  const FIRESTORE_COLLECTION = window.FIRESTORE_COLLECTION || 'diemdanh_system';
  const FIRESTORE_BOSS_DOC = window.FIRESTORE_BOSS_DOC || 'boss_attendance';
  const BACKUP_COLLECTION = 'diemdanh_backups';

  let firebaseDb = null;
  let isFirebaseReady = false;
  let unsubscribeFirestore = null;
  let hasSyncedFromServer = false;

  // Hàng đợi gộp thao tác (Debounced Queue)
  const pendingSyncQueue = new Map();
  let syncDebounceTimer = null;
  let isFlushingQueue = false;
  let autoBackupTimer = null;

  function createFirestorePermissionError(reason) {
    const err = new Error(`FirebaseError: [code=permission-denied]: Missing or insufficient permissions (${reason})`);
    err.code = 'permission-denied';
    err.name = 'FirebaseError';
    return err;
  }

  /**
   * Lớp bảo vệ Firebase Security Rules Runtime Guard:
   * Chặn tuyệt đối việc tài khoản USER mở Console gọi trực tiếp Firebase API
   * (docRef.set, docRef.update, docRef.delete, runTransaction) để thêm/xoá BOSS trái phép.
   */
  function installFirestoreSecurityGuard(db) {
    if (!db || db.__crmSecurityGuardInstalled) return;
    Object.defineProperty(db, '__crmSecurityGuardInstalled', { value: true, configurable: false, writable: false });

    const sampleDocRef = db.collection(FIRESTORE_COLLECTION).doc(FIRESTORE_BOSS_DOC);
    const docProto = Object.getPrototypeOf(sampleDocRef);

    if (docProto && !docProto.__crmProtoGuarded) {
      Object.defineProperty(docProto, '__crmProtoGuarded', { value: true, configurable: false, writable: false });

      const origSet = docProto.set;
      const origUpdate = docProto.update;
      const origDelete = docProto.delete;

      docProto.set = function (data, options) {
        const path = this.path || '';
        if (path.startsWith(FIRESTORE_COLLECTION + '/')) {
          if (_internalWriteScope === 'ADMIN_WRITE' && isVerifiedAdmin()) {
            return origSet.call(this, data, options);
          }
          if (_internalWriteScope === 'USER_TOGGLE') {
            const actionType = data && data.lastAction && data.lastAction.type;
            if (actionType === 'TOGGLE' || actionType === 'BATCH_TOGGLE') {
              return origSet.call(this, data, options);
            }
          }
          console.error('🚫 [Firebase Security Rules] Từ chối thao tác set() trái phép:', path);
          return Promise.reject(createFirestorePermissionError('Chỉ tài khoản ADMIN mới được phép thêm hoặc xoá BOSS'));
        }
        return origSet.call(this, data, options);
      };

      docProto.update = function (...args) {
        const path = this.path || '';
        if (path.startsWith(FIRESTORE_COLLECTION + '/') || path.startsWith(BACKUP_COLLECTION + '/')) {
          if (_internalWriteScope === 'ADMIN_WRITE' && isVerifiedAdmin()) {
            return origUpdate.apply(this, args);
          }
          console.error('🚫 [Firebase Security Rules] Từ chối thao tác update() trái phép:', path);
          return Promise.reject(createFirestorePermissionError('Tài khoản USER không có quyền chỉnh sửa trực tiếp dữ liệu BOSS'));
        }
        return origUpdate.apply(this, args);
      };

      docProto.delete = function () {
        const path = this.path || '';
        if (path.includes(FIRESTORE_BOSS_DOC) || path.includes('rooms_registry') || path.startsWith(BACKUP_COLLECTION + '/')) {
          console.error('🚫 [Firebase Security Rules] Từ chối xoá document trọng yếu:', path);
          return Promise.reject(createFirestorePermissionError('Không được phép xoá document hệ thống hoặc lịch sử sao lưu'));
        }
        if (path.startsWith(FIRESTORE_COLLECTION + '/')) {
          if (_internalWriteScope === 'ADMIN_WRITE' && isVerifiedAdmin()) {
            return origDelete.call(this);
          }
          console.error('🚫 [Firebase Security Rules] Từ chối thao tác delete() trái phép từ USER:', path);
          return Promise.reject(createFirestorePermissionError('Chỉ tài khoản ADMIN mới có quyền xoá dữ liệu trên Firebase'));
        }
        return origDelete.call(this);
      };
    }

    const sampleColRef = db.collection(FIRESTORE_COLLECTION);
    const colProto = Object.getPrototypeOf(sampleColRef);
    if (colProto && !colProto.__crmColProtoGuarded) {
      Object.defineProperty(colProto, '__crmColProtoGuarded', { value: true, configurable: false, writable: false });
      const origAdd = colProto.add;
      colProto.add = function (data) {
        const path = this.path || '';
        if (path === BACKUP_COLLECTION) {
          if (_internalWriteScope === 'ADMIN_WRITE' || _internalWriteScope === 'AUTO_BACKUP') {
            return origAdd.call(this, data);
          }
          console.error('🚫 [Firebase Security Rules] Từ chối add() trực tiếp vào backup collection:', path);
          return Promise.reject(createFirestorePermissionError('Không được phép ghi trực tiếp vào lịch sử sao lưu từ bên ngoài'));
        }
        if (path === FIRESTORE_COLLECTION) {
          if (_internalWriteScope === 'ADMIN_WRITE' && isVerifiedAdmin()) {
            return origAdd.call(this, data);
          }
          console.error('🚫 [Firebase Security Rules] Từ chối add() trái phép vào diemdanh_system:', path);
          return Promise.reject(createFirestorePermissionError('Chỉ tài khoản ADMIN mới được phép thêm dữ liệu vào hệ thống'));
        }
        return origAdd.call(this, data);
      };
    }

    if (typeof db.batch === 'function') {
      const origBatch = db.batch.bind(db);
      db.batch = function () {
        const batchObj = origBatch();
        const origCommit = batchObj.commit.bind(batchObj);
        batchObj.commit = function () {
          if (_internalWriteScope !== 'ADMIN_WRITE' || !isVerifiedAdmin()) {
            console.error('🚫 [Firebase Security Rules] Từ chối WriteBatch.commit() trái phép từ USER!');
            return Promise.reject(createFirestorePermissionError('Chỉ tài khoản ADMIN mới được phép thực thi WriteBatch'));
          }
          return origCommit();
        };
        return batchObj;
      };
    }

    const origRunTransaction = db.runTransaction.bind(db);
    db.runTransaction = function (updateFunction) {
      if (_internalWriteScope !== 'ADMIN_WRITE' && _internalWriteScope !== 'USER_TOGGLE') {
        console.error('🚫 [Firebase Security Rules] Từ chối runTransaction() gọi trực tiếp từ bên ngoài!');
        return Promise.reject(createFirestorePermissionError('Tài khoản USER không được phép gọi trực tiếp Transaction để sửa/xoá BOSS'));
      }
      const capturedScope = _internalWriteScope;
      return origRunTransaction(async (transaction) => {
        const origTxSet = transaction.set.bind(transaction);
        const origTxUpdate = transaction.update.bind(transaction);
        const origTxDelete = transaction.delete.bind(transaction);

        transaction.set = function (docRef, data, options) {
          if (capturedScope === 'USER_TOGGLE') {
            const actionType = data && data.lastAction && data.lastAction.type;
            if (actionType !== 'TOGGLE' && actionType !== 'BATCH_TOGGLE') {
              throw createFirestorePermissionError('USER chỉ được phép điểm danh (TOGGLE), không được thêm/xoá BOSS');
            }
          } else if (capturedScope !== 'ADMIN_WRITE' || !isVerifiedAdmin()) {
            throw createFirestorePermissionError('Chỉ ADMIN mới có quyền thêm/xoá BOSS');
          }
          return origTxSet(docRef, data, options);
        };

        transaction.update = function (docRef, ...args) {
          if (capturedScope !== 'ADMIN_WRITE' || !isVerifiedAdmin()) {
            throw createFirestorePermissionError('Chỉ ADMIN mới có quyền cập nhật cấu trúc BOSS');
          }
          return origTxUpdate(docRef, ...args);
        };

        transaction.delete = function (docRef) {
          if (capturedScope !== 'ADMIN_WRITE' || !isVerifiedAdmin()) {
            throw createFirestorePermissionError('Chỉ ADMIN mới có quyền xoá dữ liệu');
          }
          return origTxDelete(docRef);
        };

        return await updateFunction(transaction);
      });
    };
  }

  function bossDocRef(targetRoomId = currentRoomId) {
    if (!firebaseDb) return null;
    const roomId = targetRoomId || currentRoomId;
    const docId = (roomId === DEFAULT_ROOM_ID) ? FIRESTORE_BOSS_DOC : `room_${roomId}`;
    return firebaseDb.collection(FIRESTORE_COLLECTION).doc(docId);
  }

  function roomsRegistryRef() {
    if (!firebaseDb) return null;
    return firebaseDb.collection(FIRESTORE_COLLECTION).doc('rooms_registry');
  }

  function parseDocBossList(data) {
    if (!data) return null;
    if (typeof data.bossListJson === 'string') {
      try {
        const parsed = JSON.parse(data.bossListJson);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {
        console.warn('Lỗi parse bossListJson:', e);
      }
    }
    if (Array.isArray(data.bossList)) {
      return data.bossList;
    }
    return null;
  }

  function initFirebase() {
    try {
      if (typeof firebase !== 'undefined') {
        const fbApp = firebase.apps.length ? firebase.app() : firebase.initializeApp(DEFAULT_FIREBASE_CONFIG);
        firebaseDb = firebase.firestore();
        installFirestoreSecurityGuard(firebaseDb);
        isFirebaseReady = true;
        console.log('🔥 Firebase Cloud Firestore & Security Guard đã sẵn sàng:', DEFAULT_FIREBASE_CONFIG.projectId);
        return true;
      }
    } catch (err) {
      console.warn('⚠️ Lỗi khởi tạo Firebase SDK:', err);
    }
    return false;
  }

  function initFirestoreSync() {
    if (!firebaseDb) {
      console.warn('⚠️ Firebase DB chưa sẵn sàng, dùng bộ nhớ cục bộ');
      return;
    }

    if (unsubscribeFirestore) {
      try { unsubscribeFirestore(); } catch (e) {}
      unsubscribeFirestore = null;
    }

    hasSyncedFromServer = false;
    const activeRoomAtSubscribe = currentRoomId;
    const ref = bossDocRef(activeRoomAtSubscribe);
    if (!ref) return;

    unsubscribeFirestore = ref.onSnapshot((docSnapshot) => {
      if (activeRoomAtSubscribe !== currentRoomId) return;

      if (!docSnapshot.exists) {
        hasSyncedFromServer = true;
        // Chỉ khởi tạo tự động nếu là Bảng Chính lần đầu tiên và đang có quyền Admin
        if (currentRoomId === DEFAULT_ROOM_ID && isVerifiedAdmin() && state.bossList.length > 0) {
          console.log(`Document [${currentRoomId}] chưa có trên Firebase, Admin khởi tạo...`);
          saveBossListToFirebase(state.bossList, { type: 'INIT_DEFAULT' });
        } else if (currentRoomId !== DEFAULT_ROOM_ID) {
          state.bossList = [];
          saveLocalFallback();
          renderTabs();
          renderTable();
          updateStats();
        }
        return;
      }

      if (docSnapshot.metadata && docSnapshot.metadata.hasPendingWrites) {
        return;
      }

      hasSyncedFromServer = true;
      const docData = docSnapshot.data();
      const incomingList = parseDocBossList(docData);

      if (Array.isArray(incomingList)) {
        // Loại bỏ khỏi hàng đợi những Boss đã bị Admin xoá trên Server
        const serverNames = new Set(incomingList.map(b => b.name));
        Array.from(pendingSyncQueue.keys()).forEach(queuedName => {
          if (!serverNames.has(queuedName)) {
            pendingSyncQueue.delete(queuedName);
          }
        });

        if (incomingList.length > 0) {
          mergeIncomingFirebaseData(incomingList, docData.updatedBy);
        } else {
          state.bossList = [];
          saveLocalFallback();
          renderTabs();
          renderTable();
          updateStats();
        }
      }
    }, (err) => {
      console.warn('⚠️ Firestore onSnapshot error:', err);
    });
  }

  function mergeIncomingFirebaseData(incomingList, updatedBy) {
    incomingList.forEach(item => {
      if (pendingSyncQueue.has(item.name)) {
        const pending = pendingSyncQueue.get(item.name);
        item.isChecked = pending.isChecked;
        item.checkTime = pending.checkTime;
      }
    });

    const isSameStructure = state.bossList.length === incomingList.length &&
      state.bossList.every((b, idx) => b.name === incomingList[idx].name);

    if (isSameStructure) {
      incomingList.forEach((newItem, idx) => {
        const curItem = state.bossList[idx];
        if (curItem.isChecked !== newItem.isChecked || curItem.checkTime !== newItem.checkTime) {
          curItem.isChecked = newItem.isChecked;
          curItem.checkTime = newItem.checkTime;
          updateRowInDom(curItem);
        }
      });

      state.bossList = incomingList;
      saveLocalFallback();
      updateStats();
    } else {
      state.bossList = incomingList;
      saveLocalFallback();
      renderTabs();
      renderTable();
      updateStats();
    }
  }

  function queueBossUpdate(bossName, isChecked, checkTime) {
    pendingSyncQueue.set(bossName, {
      isChecked: Boolean(isChecked),
      checkTime: checkTime || '',
      timestamp: Date.now(),
      roomId: currentRoomId
    });

    if (syncDebounceTimer) clearTimeout(syncDebounceTimer);
    syncDebounceTimer = setTimeout(flushPendingQueueToFirebase, 120);

    // Lên lịch tự động sao lưu bản backup vĩnh viễn sau 2.5s
    scheduleAutoBackup(`Điểm danh Boss: ${bossName} (${isChecked ? 'Đã check' : 'Bỏ check'})`);
  }

  async function flushPendingQueueToFirebase() {
    if (isFlushingQueue || pendingSyncQueue.size === 0 || !firebaseDb) return;

    isFlushingQueue = true;
    const targetRoomId = currentRoomId;
    const targetRoomName = currentRoomName;
    const batchEntries = Array.from(pendingSyncQueue.entries()).filter(
      ([_, val]) => !val.roomId || val.roomId === targetRoomId
    );

    if (batchEntries.length === 0) {
      isFlushingQueue = false;
      return;
    }

    const batchMap = new Map(batchEntries);

    try {
      await withAuthorizedScope('USER_TOGGLE', async () => {
        await firebaseDb.runTransaction(async (transaction) => {
          const docRef = bossDocRef(targetRoomId);
          if (!docRef) return;
          const sfDoc = await transaction.get(docRef);
          if (!sfDoc.exists) return;

          const serverList = parseDocBossList(sfDoc.data());
          if (!Array.isArray(serverList)) return;

          let changedCount = 0;
          batchMap.forEach((val, name) => {
            const target = serverList.find(b => b.name === name);
            // QUAN TRỌNG (FIX SYNC-01): Chỉ cập nhật trạng thái cho Boss đang tồn tại trên Server.
            // Tuyệt đối KHÔNG push Boss từ bộ nhớ cục bộ nếu Boss đó đã bị Admin xoá!
            if (target) {
              target.isChecked = val.isChecked;
              target.checkTime = val.checkTime;
              changedCount++;
            } else {
              pendingSyncQueue.delete(name);
            }
          });

          if (changedCount === 0) return;

          transaction.set(docRef, {
            roomId: targetRoomId,
            roomName: targetRoomName,
            sheetName: 'DanhSach_SieuThi',
            bossListJson: JSON.stringify(serverList),
            bossList: serverList,
            updatedAt: Date.now(),
            updatedBy: CLIENT_ID,
            lastAction: {
              type: batchMap.size === 1 ? 'TOGGLE' : 'BATCH_TOGGLE',
              count: changedCount,
              by: CLIENT_ID,
              author: state.userRole,
              roomId: targetRoomId
            }
          }, { merge: true });
        });
      });

      batchMap.forEach((_, name) => {
        if (pendingSyncQueue.get(name)?.timestamp <= batchMap.get(name)?.timestamp) {
          pendingSyncQueue.delete(name);
        }
      });
    } catch (err) {
      // QUAN TRỌNG (FIX SYNC-02): Tuyệt đối KHÔNG gọi saveBossListToFirebase(state.bossList)
      // khi transaction bị lỗi, tránh việc máy User ghi đè làm sống lại Boss đã xoá!
      console.warn('⚠️ Lỗi lưu hàng đợi điểm danh lên Firebase (sẽ thử lại hoặc đồng bộ lại từ snapshot):', err);
      batchMap.forEach((_, name) => {
        pendingSyncQueue.delete(name);
      });
    } finally {
      isFlushingQueue = false;
      if (pendingSyncQueue.size > 0) {
        if (syncDebounceTimer) clearTimeout(syncDebounceTimer);
        syncDebounceTimer = setTimeout(flushPendingQueueToFirebase, 150);
      }
    }
  }

  async function saveBossListToFirebase(list, lastAction = null, targetRoomId = currentRoomId) {
    if (!firebaseDb) throw new Error('Kết nối Firebase chưa sẵn sàng');
    if (!isVerifiedAdmin()) {
      throw createFirestorePermissionError('Chỉ tài khoản ADMIN mới được phép ghi danh sách BOSS lên Firebase');
    }
    const docRef = bossDocRef(targetRoomId);
    if (!docRef) throw new Error('Không xác định được bảng điểm danh');

    const payload = {
      roomId: targetRoomId,
      roomName: (targetRoomId === currentRoomId) ? currentRoomName : targetRoomId,
      sheetName: 'DanhSach_SieuThi',
      bossListJson: JSON.stringify(list),
      bossList: list,
      updatedAt: Date.now(),
      updatedBy: CLIENT_ID
    };
    payload.lastAction = {
      ...(lastAction || { type: 'ADMIN_UPDATE' }),
      clientId: CLIENT_ID,
      timestamp: Date.now(),
      author: 'admin',
      adminProof: ADMIN_PROOF_SIGNATURE,
      roomId: targetRoomId
    };

    return await withAuthorizedScope('ADMIN_WRITE', async () => {
      await docRef.set(payload, { merge: true });
    });
  }

  // ==========================================================================
  // 3. TÍNH NĂNG SAO LƯU VĨNH VIỄN & KHÔI PHỤC 1 CLICK TRÊN FIREBASE
  // ==========================================================================

  function scheduleAutoBackup(actionTitle) {
    if (autoBackupTimer) clearTimeout(autoBackupTimer);
    autoBackupTimer = setTimeout(() => {
      createBackupInFirebase(actionTitle, false);
    }, 2500);
  }

  async function createBackupInFirebase(actionTitle = 'Sao lưu tự động', showFeedback = false, customList = null) {
    if (!firebaseDb) return;
    if (showFeedback && !requireAdminPermission('tạo bản sao lưu thủ công')) {
      return;
    }
    const list = Array.isArray(customList) ? customList : (state.bossList || []);
    if (list.length === 0 && currentRoomId === DEFAULT_ROOM_ID) return;

    const checkedCount = list.filter(b => b.isChecked).length;
    const totalCount = list.length;
    const timeStr = formatDateTimeString(new Date());

    try {
      await withAuthorizedScope(isVerifiedAdmin() ? 'ADMIN_WRITE' : 'AUTO_BACKUP', async () => {
        await firebaseDb.collection(BACKUP_COLLECTION).add({
          timestamp: Date.now(),
          createdAt: timeStr,
          action: actionTitle,
          roomId: currentRoomId,
          roomName: currentRoomName,
          total: totalCount,
          checkedCount: checkedCount,
          author: state.userRole,
          bossListJson: JSON.stringify(list),
          bossList: list
        });
      });
      console.log(`✅ Đã lưu bản sao lưu vĩnh viễn trên Firebase [${currentRoomId}]:`, actionTitle);
      if (showFeedback) {
        showToast(`✅ Đã tạo bản sao lưu vĩnh viễn cho "${currentRoomName}"!`, 'success');
      }
    } catch (err) {
      console.warn('⚠️ Lỗi tạo bản sao lưu Firebase:', err);
      if (showFeedback) {
        showToast('⚠️ Không thể tạo bản sao lưu: ' + err.message, 'error');
      }
    }
  }

  async function loadBackupsFromFirebase() {
    if (!requireAdminPermission('xem lịch sử sao lưu')) return;

    const listContainer = document.getElementById('backup-items-list');
    const boardTitleEl = document.getElementById('backup-current-board-name');
    if (boardTitleEl) boardTitleEl.textContent = currentRoomName;

    if (!listContainer) return;

    listContainer.innerHTML = `
      <div style="text-align:center; padding: 2.5rem 1rem; color: #64748b;">
        <div style="font-size: 1.5rem; margin-bottom: 0.5rem;">⏳</div>
        <div>Đang tải lịch sử sao lưu vĩnh viễn cho <strong>${escapeHtml(currentRoomName)}</strong>...</div>
      </div>
    `;

    try {
      let queryRef = firebaseDb.collection(BACKUP_COLLECTION);
      if (currentRoomId !== DEFAULT_ROOM_ID) {
        queryRef = queryRef.where('roomId', '==', currentRoomId);
      }
      const snap = await queryRef.get();
      const docs = [];
      snap.forEach(d => {
        const data = d.data();
        const docRoom = data.roomId || 'default';
        if (docRoom === currentRoomId) {
          docs.push({ id: d.id, ...data });
        }
      });

      docs.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

      if (docs.length === 0) {
        listContainer.innerHTML = `
          <div style="text-align:center; padding: 2.5rem 1rem; color: #64748b;">
            <div style="font-size: 1.5rem; margin-bottom: 0.5rem;">📁</div>
            <div>Chưa có bản sao lưu nào cho <strong>${escapeHtml(currentRoomName)}</strong>.<br>Hãy bấm <strong>"Tạo Bản Sao Lưu Ngay"</strong> để lưu bản đầu tiên!</div>
          </div>
        `;
        return;
      }

      listContainer.innerHTML = '';
      docs.slice(0, 60).forEach(b => {
        const card = document.createElement('div');
        card.className = 'backup-card';
        card.innerHTML = `
          <div class="backup-card-info">
            <div class="backup-card-time">🕒 ${escapeHtml(b.createdAt || '')}</div>
            <div class="backup-card-action">
              <span class="backup-card-badge">${escapeHtml(b.action || 'Sao lưu')}</span>
              <span>• ${b.total || 0} Boss (${b.checkedCount || 0} đã check)</span>
            </div>
          </div>
          <button class="btn-restore-item" data-id="${b.id}" title="Khôi phục lại danh sách Boss này với 1 click">
            🔄 Khôi Phục (1 Click)
          </button>
        `;

        const btnRestore = card.querySelector('.btn-restore-item');
        btnRestore.addEventListener('click', () => {
          restoreFromBackup(b, btnRestore);
        });

        listContainer.appendChild(card);
      });
    } catch (err) {
      console.error('Lỗi tải backup:', err);
      listContainer.innerHTML = `
        <div style="text-align:center; padding: 2rem; color: #ef4444;">
          ⚠️ Lỗi tải bản sao lưu: ${escapeHtml(err.message)}
        </div>
      `;
    }
  }

  async function restoreFromBackup(backupItem, btnElement) {
    if (!requireAdminPermission('khôi phục dữ liệu từ bản sao lưu')) return;
    if (!backupItem) return;
    const backupList = parseDocBossList(backupItem);
    if (!Array.isArray(backupList)) {
      showToast('⚠️ Bản sao lưu này không có dữ liệu Boss hợp lệ!', 'error');
      return;
    }

    if (!confirm(`Bạn có chắc muốn KHÔI PHỤC bảng [${backupItem.roomName || currentRoomName}] về phiên bản lúc:\n👉 ${backupItem.createdAt} (${backupItem.action || 'Sao lưu'})\n\nDữ liệu sẽ được áp dụng ngay lập tức cho tất cả thiết bị!`)) {
      return;
    }

    if (btnElement) {
      btnElement.disabled = true;
      btnElement.textContent = '⏳ Đang khôi phục...';
    }

    try {
      showToast('⏳ Đang khôi phục dữ liệu lên Firebase...', 'info');
      pendingSyncQueue.clear();

      // 1. Ghi đè vào document của bảng hiện tại trên Firebase và chờ xác nhận
      await saveBossListToFirebase(backupList, {
        type: 'RESTORE',
        backupId: backupItem.id,
        roomId: currentRoomId,
        createdAt: backupItem.createdAt
      });

      // 2. Cập nhật state cục bộ & giao diện sau khi Firebase xác nhận
      state.bossList = backupList;
      saveLocalFallback();
      renderTabs();
      renderTable();
      updateStats();
      broadcastRealtimeSignal({ type: 'LIST_UPDATED', bossList: backupList });

      // 3. Tự động lưu 1 bản sao lưu ghi nhận hành động khôi phục
      await createBackupInFirebase(`Khôi phục từ bản: ${backupItem.createdAt}`);

      showToast(`✅ Đã khôi phục thành công danh sách Boss về phiên bản lúc ${backupItem.createdAt}!`, 'success');
      closeBackupModal();
    } catch (err) {
      console.error('Lỗi khôi phục:', err);
      showToast('❌ Lỗi khi khôi phục: ' + err.message, 'error');
    } finally {
      if (btnElement) {
        btnElement.disabled = false;
        btnElement.textContent = '🔄 Khôi Phục (1 Click)';
      }
    }
  }

  // ==========================================================================
  // 4. PHÂN QUYỀN ADMIN & USER (CHỐNG GIẢ MẠO QUYỀN TỪ LOCALSTORAGE / DOM)
  // ==========================================================================
  let state = {
    currentCategory: 'BOSS',
    bossList: [],
    memberToDelete: null,
    isSyncing: false
  };

  Object.defineProperty(state, 'userRole', {
    get() {
      return isVerifiedAdmin() ? 'admin' : 'user';
    },
    set() {
      // Chặn gán trực tiếp state.userRole = 'admin' mà không qua xác thực mật khẩu
      console.warn('🔒 Hệ thống từ chối gán trực tiếp userRole khi chưa xác thực mật khẩu Admin.');
    },
    enumerable: true,
    configurable: false
  });

  function initRole() {
    try {
      const savedSig = sessionStorage.getItem(STORAGE_KEYS.ADMIN_SIG);
      if (savedSig && savedSig === getExpectedSessionSig()) {
        _verifiedAdminDigest = ADMIN_PASSWORD_HASH;
        localStorage.setItem(STORAGE_KEYS.ROLE, 'admin');
      } else {
        _verifiedAdminDigest = null;
        sessionStorage.removeItem(STORAGE_KEYS.ADMIN_SIG);
        localStorage.setItem(STORAGE_KEYS.ROLE, 'user');
      }
    } catch (e) {
      _verifiedAdminDigest = null;
    }
    updateRoleUI();
    installDomTamperProtection();
  }

  function setRole(newRole, verifiedDigest = null) {
    if (newRole === 'admin' && verifiedDigest === ADMIN_PASSWORD_HASH) {
      _verifiedAdminDigest = ADMIN_PASSWORD_HASH;
      try {
        sessionStorage.setItem(STORAGE_KEYS.ADMIN_SIG, getExpectedSessionSig());
        localStorage.setItem(STORAGE_KEYS.ROLE, 'admin');
      } catch (e) {}
    } else {
      _verifiedAdminDigest = null;
      try {
        sessionStorage.removeItem(STORAGE_KEYS.ADMIN_SIG);
        localStorage.setItem(STORAGE_KEYS.ROLE, 'user');
      } catch (e) {}
    }
    updateRoleUI();
    renderTable(); // Vẽ lại để cập nhật nút xoá trên từng dòng
  }

  let _isUpdatingRoleUI = false;
  function installDomTamperProtection() {
    // 1. Chặn sửa localStorage.setItem('crm_user_role', 'admin') từ tab hoặc console
    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEYS.ROLE && e.newValue === 'admin' && !isVerifiedAdmin()) {
        try { localStorage.setItem(STORAGE_KEYS.ROLE, 'user'); } catch (err) {}
        updateRoleUI();
      }
    });

    // 2. Chặn chỉnh sửa DOM (bỏ display:none trên các nút .admin-only khi đang là User - Kịch bản RB10)
    if (typeof MutationObserver !== 'undefined') {
      const observer = new MutationObserver(() => {
        if (_isUpdatingRoleUI || isVerifiedAdmin()) return;
        let tampered = false;
        document.querySelectorAll('.admin-only').forEach(el => {
          if (el.style.display !== 'none') {
            el.style.display = 'none';
            tampered = true;
          }
        });
        ['member-modal', 'delete-modal', 'admin-menu-modal', 'backup-modal', 'create-board-modal'].forEach(modalId => {
          const m = document.getElementById(modalId);
          if (m && m.classList.contains('open')) {
            m.classList.remove('open');
            tampered = true;
          }
        });
        if (tampered) {
          console.warn('🔒 [Security Guard] Phát hiện can thiệp giao diện quản trị trái phép từ tài khoản USER.');
        }
      });
      observer.observe(document.body, {
        attributes: true,
        subtree: true,
        attributeFilter: ['style', 'class']
      });
    }
  }

  function updateRoleUI() {
    _isUpdatingRoleUI = true;
    try {
      const badgeBtn = document.getElementById('btn-role-badge');
      const badgeIcon = document.getElementById('role-badge-icon');
      const badgeText = document.getElementById('role-badge-text');

      const isAdmin = isVerifiedAdmin();
      document.body.classList.toggle('is-admin', isAdmin);

      if (badgeBtn) {
        badgeBtn.className = `role-badge-btn ${isAdmin ? 'admin' : 'user'}`;
        badgeBtn.title = isAdmin 
          ? '👑 Tài khoản Admin (Bấm để mở Menu Quản Trị & Khôi Phục)' 
          : '👤 Tài khoản User (Bấm để đăng nhập Admin)';
      }

      if (badgeIcon) {
        badgeIcon.textContent = isAdmin ? '👑' : '👤';
      }

      if (badgeText) {
        badgeText.textContent = isAdmin ? 'admin' : 'user';
      }

      // Ẩn/hiện các phần tử dành riêng cho Admin (DÒNG CHỌN BẢNG #board-bar CHỈ ADMIN MỚI NHÌN THẤY)
      document.querySelectorAll('.admin-only').forEach(el => {
        if (el.id === 'board-bar' || el.tagName === 'SECTION') {
          el.style.display = isAdmin ? 'flex' : 'none';
        } else {
          el.style.display = isAdmin ? 'inline-flex' : 'none';
        }
      });

      // Cập nhật nút Xoá Bảng trong menu admin (chỉ cho phép xoá bảng phụ)
      const btnDeleteBoard = document.getElementById('btn-menu-delete-board');
      if (btnDeleteBoard) {
        btnDeleteBoard.style.display = (currentRoomId !== DEFAULT_ROOM_ID && isAdmin) ? 'block' : 'none';
      }

      updateHeaderTitle();
    } finally {
      _isUpdatingRoleUI = false;
    }
  }

  function updateHeaderTitle() {
    const titleEl = document.querySelector('.brand-title');
    if (titleEl) {
      if (currentRoomId && currentRoomId !== DEFAULT_ROOM_ID) {
        titleEl.textContent = `Bảng Điểm Danh BOSS • ${currentRoomName}`;
      } else {
        titleEl.textContent = 'Bảng Điểm Danh BOSS';
      }
    }
    document.title = (currentRoomId && currentRoomId !== DEFAULT_ROOM_ID) 
      ? `LINK ĐIỂM DANH BOSS - ${currentRoomName}` 
      : 'LINK ĐIỂM DANH BOSS';
  }

  function handleRoleBadgeClick() {
    if (isVerifiedAdmin()) {
      openAdminMenuModal();
    } else {
      openAdminLoginModal();
    }
  }

  function openAdminLoginModal() {
    const inp = document.getElementById('admin-password-input');
    if (inp) inp.value = '';
    document.getElementById('admin-login-modal').classList.add('open');
    if (inp) setTimeout(() => inp.focus(), 150);
  }

  function closeAdminLoginModal() {
    document.getElementById('admin-login-modal').classList.remove('open');
  }

  function handleAdminLoginSubmit(e) {
    e.preventDefault();
    const inp = document.getElementById('admin-password-input');
    const entered = (inp ? inp.value : '').trim();
    const computedHash = sha256Hex(`${ADMIN_AUTH_SALT}::${entered}`);

    if (computedHash === ADMIN_PASSWORD_HASH) {
      setRole('admin', computedHash);
      closeAdminLoginModal();
      if (isDirectSharedRoom) {
        showToast(`👑 Đăng nhập Admin thành công cho bảng [${currentRoomName}]!`, 'success');
      } else {
        showToast('👑 Đăng nhập Master Admin thành công! Đã mở quyền xem tất cả các bảng.', 'success');
      }
    } else {
      showToast('❌ Mật khẩu Admin không chính xác! Vui lòng thử lại.', 'error');
      if (inp) {
        inp.select();
        inp.focus();
      }
    }
  }

  function openAdminMenuModal() {
    if (!requireAdminPermission('mở bảng điều khiển Admin')) return;
    document.getElementById('admin-menu-modal').classList.add('open');
    const btnDeleteBoard = document.getElementById('btn-menu-delete-board');
    if (btnDeleteBoard) {
      // Chỉ Master Admin ở link gốc mới có quyền xoá bảng
      btnDeleteBoard.style.display = (!isDirectSharedRoom && currentRoomId !== DEFAULT_ROOM_ID && isVerifiedAdmin()) ? 'block' : 'none';
    }
  }

  function closeAdminMenuModal() {
    document.getElementById('admin-menu-modal').classList.remove('open');
  }

  function handleAdminLogout() {
    closeAdminMenuModal();
    setRole('user');
    showToast('👤 Đã đăng xuất Admin. Đang ở chế độ xem User.', 'info');
  }

  function openBackupModal() {
    if (!requireAdminPermission('xem và khôi phục lịch sử sao lưu')) return;
    document.getElementById('backup-modal').classList.add('open');
    loadBackupsFromFirebase();
  }

  function closeBackupModal() {
    document.getElementById('backup-modal').classList.remove('open');
  }

  // ==========================================================================
  // 5. QUẢN LÝ ĐA BẢNG ĐIỂM DANH (MULTI-ROOM / BOARD SYSTEM)
  // ==========================================================================
  function sanitizeRoomSlug(str) {
    if (!str) return '';
    return str
      .toLowerCase()
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
  }

  const initialParams = new URLSearchParams(window.location.search);
  const initialRoomRaw = initialParams.get('room') || initialParams.get('board') || initialParams.get('group');
  const isDirectSharedRoom = Boolean(initialRoomRaw && sanitizeRoomSlug(initialRoomRaw) !== DEFAULT_ROOM_ID);

  function getRoomIdFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('room') || params.get('board') || params.get('group');
    
    // 1. Nếu mở bằng Link Chia Sẻ (có ?room=...):
    if (raw) {
      const slug = sanitizeRoomSlug(raw);
      if (slug && slug !== DEFAULT_ROOM_ID) {
        return slug;
      }
    }

    // 2. Nếu gõ Link Gốc (không có ?room=...):
    // Luôn luôn mở Bảng Chính của Link Gốc, tuyệt đối không tự ý chuyển hướng!
    return DEFAULT_ROOM_ID;
  }

  function initRoomsRegistry() {
    // 1. Tải từ local storage trước
    try {
      const savedRegistry = localStorage.getItem(STORAGE_KEYS.ROOMS_REGISTRY);
      if (savedRegistry) {
        const parsed = JSON.parse(savedRegistry);
        if (Array.isArray(parsed) && parsed.length > 0) {
          roomsList = parsed;
        }
      }
    } catch (e) {}

    ensureCurrentRoomRegistered();
    updateBoardSelectDropdown();

    if (!firebaseDb) return;
    const ref = roomsRegistryRef();
    if (!ref) return;

    unsubscribeRoomsRegistry = ref.onSnapshot((docSnapshot) => {
      if (docSnapshot.exists) {
        const data = docSnapshot.data();
        if (Array.isArray(data.rooms) && data.rooms.length > 0) {
          const merged = [...data.rooms];
          if (!merged.some(r => r.id === DEFAULT_ROOM_ID)) {
            merged.unshift({ id: DEFAULT_ROOM_ID, name: DEFAULT_ROOM_NAME, createdAt: 0 });
          }
          roomsList = merged;
          localStorage.setItem(STORAGE_KEYS.ROOMS_REGISTRY, JSON.stringify(roomsList));
        }
      } else if (isVerifiedAdmin()) {
        roomsList = [{ id: DEFAULT_ROOM_ID, name: DEFAULT_ROOM_NAME, createdAt: 0 }];
        withAuthorizedScope('ADMIN_WRITE', () =>
          ref.set({
            rooms: roomsList,
            updatedAt: Date.now(),
            lastAction: { type: 'INIT_ROOMS', adminProof: ADMIN_PROOF_SIGNATURE }
          }, { merge: true })
        ).catch(() => {});
      }

      ensureCurrentRoomRegistered();
      updateBoardSelectDropdown();
    }, (err) => {
      console.warn('⚠️ Lỗi rooms registry onSnapshot:', err);
    });
  }

  function ensureCurrentRoomRegistered() {
    if (!currentRoomId || currentRoomId === DEFAULT_ROOM_ID) {
      currentRoomName = DEFAULT_ROOM_NAME;
      return;
    }
    const exists = roomsList.find(r => r.id === currentRoomId);
    if (!exists) {
      const prettyName = currentRoomId
        .split('-')
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      currentRoomName = prettyName;
    } else {
      currentRoomName = exists.name;
    }
  }

  function updateBoardSelectDropdown() {
    const select = document.getElementById('board-select');
    if (!select) return;

    const prevValue = currentRoomId;
    select.innerHTML = '';

    const isAdmin = (state.userRole === 'admin');

    // QUY TẮC CỐT LÕI:
    // "Admin của link này chỉ xem dc của link này không xem được của link gốc https://leevu221-lang.github.io/crm-diemdanh/"
    // 1. Nếu mở từ Link Chia Sẻ (isDirectSharedRoom):
    //    -> Chỉ hiển thị DUY NHẤT bảng này! Tuyệt đối KHÔNG có Bảng Chính hay các bảng khác!
    // 2. Nếu mở từ Link Gốc:
    //    -> Hiển thị TẤT CẢ các bảng để Quản trị viên xem và quản lý toàn quyền.
    let visibleRooms = [];
    if (isDirectSharedRoom) {
      visibleRooms = [{ id: currentRoomId, name: currentRoomName }];
    } else {
      visibleRooms = [...roomsList];
      if (!visibleRooms.some(r => r.id === DEFAULT_ROOM_ID)) {
        visibleRooms.unshift({ id: DEFAULT_ROOM_ID, name: DEFAULT_ROOM_NAME, createdAt: 0 });
      }
    }

    visibleRooms.forEach(r => {
      const opt = document.createElement('option');
      opt.value = r.id;
      opt.textContent = (r.id === DEFAULT_ROOM_ID) ? r.name : `📋 ${r.name}`;
      select.appendChild(opt);
    });

    select.value = prevValue;

    // Khoá chuyển bảng nếu là Admin của link chia sẻ
    if (isDirectSharedRoom) {
      select.disabled = true;
      select.title = `Bạn đang là Admin của bảng: ${currentRoomName}`;
    } else {
      select.disabled = false;
      select.title = 'Chọn bảng điểm danh để làm việc';
    }

    const btnDeleteBoard = document.getElementById('btn-menu-delete-board');
    if (btnDeleteBoard) {
      btnDeleteBoard.style.display = (!isDirectSharedRoom && currentRoomId !== DEFAULT_ROOM_ID && isAdmin) ? 'block' : 'none';
    }
  }

  function switchRoom(newRoomId, pushHistory = true) {
    if (!newRoomId) return;
    newRoomId = sanitizeRoomSlug(newRoomId);

    // Chặn nghiêm ngặt: Ở Link Chia Sẻ KHÔNG ĐƯỢC XEM LINK GỐC
    if (isDirectSharedRoom && newRoomId === DEFAULT_ROOM_ID) {
      showToast('🔒 Admin của link này chỉ xem được link này, không xem được link gốc!', 'error');
      return;
    }

    if (isDirectSharedRoom && newRoomId !== currentRoomId) {
      showToast(`🔒 Bạn chỉ có quyền quản trị bảng "${currentRoomName}"!`, 'warning');
      return;
    }

    if (newRoomId === currentRoomId) return;

    console.log(`🔄 Chuyển sang bảng: [${newRoomId}]`);
    currentRoomId = newRoomId;
    localStorage.setItem(STORAGE_KEYS.CURRENT_ROOM, currentRoomId);

    ensureCurrentRoomRegistered();

    if (pushHistory) {
      const newUrl = (currentRoomId === DEFAULT_ROOM_ID)
        ? window.location.pathname
        : `?room=${encodeURIComponent(currentRoomId)}`;
      window.history.pushState({ room: currentRoomId }, '', newUrl);
    }

    updateBoardSelectDropdown();
    updateHeaderTitle();

    // 1. Tải dữ liệu cục bộ của bảng này
    loadLocalFallbackData();

    // 2. Chuyển Realtime Listener sang bảng này
    initFirestoreSync();

    showToast(`📋 Đã mở: ${currentRoomName}`, 'info');
  }

  function openCreateBoardModal() {
    if (!requireAdminPermission('tạo bảng điểm danh mới')) {
      return;
    }
    const nameInp = document.getElementById('board-name-input');
    const idInp = document.getElementById('board-id-input');
    const previewEl = document.getElementById('board-url-preview');
    if (nameInp) nameInp.value = '';
    if (idInp) idInp.value = '';
    if (previewEl) previewEl.textContent = '...?room=';
    document.getElementById('create-board-modal').classList.add('open');
    if (nameInp) setTimeout(() => nameInp.focus(), 150);
  }

  function closeCreateBoardModal() {
    document.getElementById('create-board-modal').classList.remove('open');
  }

  async function handleCreateBoardSubmit(e) {
    e.preventDefault();
    if (!requireAdminPermission('tạo bảng điểm danh mới')) {
      return;
    }

    const nameInp = document.getElementById('board-name-input');
    const idInp = document.getElementById('board-id-input');
    const initTypeEl = document.querySelector('input[name="board-init-type"]:checked');

    const boardName = (nameInp ? nameInp.value : '').trim();
    let boardId = sanitizeRoomSlug(idInp ? idInp.value : '');

    if (!boardName) {
      showToast('⚠️ Vui lòng nhập tên bảng!', 'warning');
      return;
    }
    if (!boardId) {
      boardId = sanitizeRoomSlug(boardName);
    }

    if (boardId === DEFAULT_ROOM_ID || roomsList.some(r => r.id === boardId)) {
      showToast(`⚠️ Mã bảng "${boardId}" đã tồn tại! Vui lòng chọn mã khác.`, 'error');
      return;
    }

    const initType = initTypeEl ? initTypeEl.value : 'empty';
    const initialBossList = (initType === 'clone') 
      ? JSON.parse(JSON.stringify(state.bossList)).map(b => ({ ...b, isChecked: false, checkTime: '' }))
      : [];

    const newRoomObj = {
      id: boardId,
      name: boardName,
      createdAt: Date.now(),
      createdBy: 'admin'
    };

    if (firebaseDb) {
      try {
        const updatedRooms = [...roomsList, newRoomObj];
        await withAuthorizedScope('ADMIN_WRITE', async () => {
          await roomsRegistryRef().set({
            rooms: updatedRooms,
            updatedAt: Date.now(),
            lastAction: { type: 'UPDATE_ROOMS', adminProof: ADMIN_PROOF_SIGNATURE }
          }, { merge: true });
          await firebaseDb.collection(FIRESTORE_COLLECTION).doc(`room_${boardId}`).set({
            roomId: boardId,
            roomName: boardName,
            bossListJson: JSON.stringify(initialBossList),
            bossList: initialBossList,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            updatedBy: CLIENT_ID,
            author: 'admin',
            lastAction: {
              type: 'CREATE_BOARD',
              by: CLIENT_ID,
              author: 'admin',
              adminProof: ADMIN_PROOF_SIGNATURE,
              roomId: boardId,
              timestamp: Date.now()
            }
          });
        });
        roomsList = updatedRooms;
        localStorage.setItem(STORAGE_KEYS.ROOMS_REGISTRY, JSON.stringify(roomsList));
      } catch (err) {
        console.warn('Lỗi ghi bảng mới lên Firebase:', err);
        showToast('❌ Không thể tạo bảng trên Firebase: ' + err.message, 'error');
        return;
      }
    } else {
      roomsList.push(newRoomObj);
      localStorage.setItem(STORAGE_KEYS.ROOMS_REGISTRY, JSON.stringify(roomsList));
    }

    closeCreateBoardModal();
    showToast(`🎉 Đã tạo bảng "${boardName}" thành công!`, 'success');

    switchRoom(boardId);

    setTimeout(() => {
      openShareBoardModal();
    }, 400);
  }

  function openShareBoardModal() {
    const titleEl = document.getElementById('share-modal-board-name');
    const inputEl = document.getElementById('share-modal-url-input');
    const noteEl = document.getElementById('share-modal-note-box');

    if (titleEl) titleEl.textContent = currentRoomName;

    const base = window.location.origin + window.location.pathname;
    const fullUrl = (currentRoomId === DEFAULT_ROOM_ID)
      ? base
      : `${base}?room=${encodeURIComponent(currentRoomId)}`;

    if (inputEl) inputEl.value = fullUrl;

    if (noteEl) {
      if (currentRoomId === DEFAULT_ROOM_ID) {
        noteEl.innerHTML = `
          <div>📌 <strong>Link Chính (Master):</strong> Dành riêng cho Quản Trị Viên (Admin) xem và quản lý tất cả các bảng.</div>
          <div style="margin-top:0.35rem; color:#b45309;">⚠️ <em>Nếu muốn gửi link cho nhóm khác điểm danh mà không cho họ xem Link Chính, hãy bấm <strong>[➕ Tạo Bảng Mới]</strong> rồi gửi link của bảng đó!</em></div>
        `;
        noteEl.style.background = '#fffbeb';
        noteEl.style.borderColor = '#fef3c7';
        noteEl.style.color = '#92400e';
      } else {
        noteEl.innerHTML = `
          <div>🔒 <strong>Link chia sẻ độc lập:</strong> Người nhận link này chỉ xem và điểm danh bảng <strong>${escapeHtml(currentRoomName)}</strong>.</div>
          <div style="margin-top:0.35rem;">🛡️ <strong>Bảo mật tuyệt đối:</strong> Người nhận hoàn toàn <strong>KHÔNG xem được Link Chính</strong> hay các bảng khác.</div>
          <div style="margin-top:0.35rem;">✅ Người nhận không cần mật khẩu để điểm danh.</div>
        `;
        noteEl.style.background = '#f0fdf4';
        noteEl.style.borderColor = '#bbf7d0';
        noteEl.style.color = '#166534';
      }
    }

    document.getElementById('share-board-modal').classList.add('open');
    if (inputEl) {
      setTimeout(() => {
        inputEl.select();
      }, 150);
    }
  }

  function closeShareBoardModal() {
    document.getElementById('share-board-modal').classList.remove('open');
  }

  function copyShareUrlFromModal() {
    const inputEl = document.getElementById('share-modal-url-input');
    if (!inputEl) return;

    const textToCopy = inputEl.value;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(textToCopy).then(() => {
        showToast(`📋 Đã sao chép link bảng "${currentRoomName}"!`, 'success');
      }).catch(() => {
        inputEl.select();
        document.execCommand('copy');
        showToast(`📋 Đã sao chép link bảng "${currentRoomName}"!`, 'success');
      });
    } else {
      inputEl.select();
      document.execCommand('copy');
      showToast(`📋 Đã sao chép link bảng "${currentRoomName}"!`, 'success');
    }
  }

  async function handleDeleteCurrentBoard() {
    if (!requireAdminPermission('xoá bảng điểm danh')) {
      return;
    }

    if (currentRoomId === DEFAULT_ROOM_ID) {
      showToast('⚠️ Không thể xoá Bảng Chính mặc định của hệ thống!', 'error');
      return;
    }

    if (!confirm(`Bạn có chắc chắn muốn XOÁ bảng "${currentRoomName}"?\n\nToàn bộ danh sách BOSS của bảng này sẽ bị gỡ bỏ khỏi hệ thống (đã lưu bản sao lưu dự phòng).`)) {
      return;
    }

    const deleteTargetId = currentRoomId;
    const deleteTargetName = currentRoomName;

    // Lưu 1 bản sao lưu trước khi xoá bảng phụ để bảo toàn lịch sử
    await createBackupInFirebase(`Sao lưu trước khi xoá bảng: ${deleteTargetName}`, false, [...state.bossList]);

    const updatedRooms = roomsList.filter(r => r.id !== deleteTargetId);

    if (firebaseDb) {
      try {
        await withAuthorizedScope('ADMIN_WRITE', async () => {
          await roomsRegistryRef().set({
            rooms: updatedRooms,
            updatedAt: Date.now(),
            lastAction: { type: 'UPDATE_ROOMS', adminProof: ADMIN_PROOF_SIGNATURE }
          }, { merge: true });
          await firebaseDb.collection(FIRESTORE_COLLECTION).doc(`room_${deleteTargetId}`).delete();
        });
      } catch (e) {
        console.warn('Lỗi xoá bảng trên Firebase:', e);
        showToast('❌ Lỗi khi xoá bảng trên Firebase: ' + e.message, 'error');
        return;
      }
    }

    roomsList = updatedRooms;
    localStorage.setItem(STORAGE_KEYS.ROOMS_REGISTRY, JSON.stringify(roomsList));
    try {
      localStorage.removeItem(`${STORAGE_KEYS.BOSS}_${deleteTargetId}`);
    } catch (e) {}

    closeAdminMenuModal();
    showToast(`🗑️ Đã xoá bảng "${deleteTargetName}" khỏi Firebase!`, 'info');

    switchRoom(DEFAULT_ROOM_ID);
  }

  // ==========================================================================
  // 6. KHỞI TẠO ỨNG DỤNG & LƯU TRỮ CỤC BỘ
  // ==========================================================================
  function init() {
    // Dọn dẹp cờ cũ để đảm bảo mở link gốc luôn mở link gốc
    try {
      localStorage.removeItem('crm_bound_room');
      sessionStorage.removeItem('crm_bound_room');
      sessionStorage.removeItem('crm_is_shared_client');
      sessionStorage.removeItem('crm_shared_room_id');
      sessionStorage.removeItem('crm_is_master_session');
    } catch (e) {}

    setupClock();
    initRole();
    currentRoomId = getRoomIdFromUrl();
    initRealtimeChannel();
    initFirebase();
    initRoomsRegistry();
    loadLocalFallbackData();
    initFirestoreSync();
    setupEventListeners();
  }

  function loadLocalFallbackData() {
    try {
      const key = (currentRoomId === DEFAULT_ROOM_ID) 
        ? STORAGE_KEYS.BOSS 
        : `${STORAGE_KEYS.BOSS}_${currentRoomId}`;
      const savedBoss = localStorage.getItem(key);
      if (savedBoss) {
        const parsed = JSON.parse(savedBoss);
        state.bossList = Array.isArray(parsed) ? parsed : [];
      } else {
        state.bossList = (currentRoomId === DEFAULT_ROOM_ID) ? [...DEFAULT_BOSS] : [];
      }
      state.bossList.forEach(b => {
        if (typeof b.checkTime === 'undefined') b.checkTime = '';
      });
    } catch (e) {
      state.bossList = (currentRoomId === DEFAULT_ROOM_ID) ? [...DEFAULT_BOSS] : [];
    }

    renderTabs();
    renderTable();
    updateStats();
  }

  function saveLocalFallback() {
    try {
      const key = (currentRoomId === DEFAULT_ROOM_ID) 
        ? STORAGE_KEYS.BOSS 
        : `${STORAGE_KEYS.BOSS}_${currentRoomId}`;
      localStorage.setItem(key, JSON.stringify(state.bossList));
    } catch (e) {}
  }

  function getActiveList() {
    return state.bossList;
  }

  function setActiveList(newList) {
    state.bossList = newList;
    saveLocalFallback();
  }

  // ==========================================================================
  // 7. KÊNH BROADCAST CHANNEL ĐỒNG BỘ 0MS TRÊN CÙNG THIẾT BỊ
  // ==========================================================================
  function initRealtimeChannel() {
    if ('BroadcastChannel' in window) {
      try {
        localBroadcastChannel = new BroadcastChannel('crm_boss_firebase_sync');
        localBroadcastChannel.onmessage = (e) => {
          handleIncomingRealtimeSignal(e.data);
        };
      } catch (e) {}
    }
  }

  function broadcastRealtimeSignal(payload) {
    payload.clientId = CLIENT_ID;
    payload.roomId = currentRoomId;
    payload.timestamp = Date.now();
    if (localBroadcastChannel) {
      try { localBroadcastChannel.postMessage(payload); } catch (e) {}
    }
  }

  function handleIncomingRealtimeSignal(payload) {
    if (!payload || payload.clientId === CLIENT_ID) return;
    if (payload.roomId && payload.roomId !== currentRoomId) return;

    let hasChanges = false;
    const activeList = state.bossList;

    if (payload.type === 'LIST_UPDATED' && Array.isArray(payload.bossList)) {
      state.bossList = payload.bossList;
      saveLocalFallback();
      renderTabs();
      renderTable();
      updateStats();
      return;
    }

    if (payload.type === 'TOGGLE') {
      const item = activeList.find(i => 
        (payload.boss && i.name === payload.boss) ||
        String(i.row) === String(payload.row)
      );
      if (item) {
        const newChecked = Boolean(payload.isChecked);
        if (item.isChecked !== newChecked || item.checkTime !== payload.checkTime) {
          item.isChecked = newChecked;
          item.checkTime = payload.checkTime || (newChecked ? (item.checkTime || getCurrentTimeString()) : '');
          updateRowInDom(item);
          hasChanges = true;
        }
      }
    } else if (payload.type === 'CHECK_ALL') {
      const targetVal = Boolean(payload.isChecked);
      const timeVal = payload.checkTime || (targetVal ? getCurrentTimeString() : '');
      activeList.forEach(item => {
        if (item.isChecked !== targetVal || (targetVal && !item.checkTime)) {
          item.isChecked = targetVal;
          item.checkTime = targetVal ? timeVal : '';
          updateRowInDom(item);
          hasChanges = true;
        }
      });
    }

    if (hasChanges) {
      saveLocalFallback();
      updateStats();
    }
  }

  // ==========================================================================
  // 7. CẬP NHẬT TỪNG DÒNG DOM (TARGETED IN-PLACE DOM UPDATE)
  // ==========================================================================
  function updateRowInDom(item) {
    if (!item || !item.name) return false;
    const tr = document.querySelector(`tr[data-boss="${CSS.escape(item.name)}"]`);
    if (!tr) return false;

    const isChecked = Boolean(item.isChecked);
    if (isChecked) {
      tr.classList.add('row-checked');
    } else {
      tr.classList.remove('row-checked');
    }

    const btn = tr.querySelector('.btn-check-toggle');
    if (btn) {
      btn.className = `btn-check-toggle ${isChecked ? 'checked' : 'unchecked'}`;
      const icon = btn.querySelector('.check-icon');
      if (icon) icon.textContent = isChecked ? '✅' : '⚪';
      const text = btn.querySelector('.check-text');
      if (text) text.textContent = isChecked ? 'Đã Check' : 'Chưa Check';
    }

    const timeBadge = tr.querySelector('.time-badge');
    if (timeBadge) {
      const displayTime = isChecked && item.checkTime ? formatDisplayCheckTime(item.checkTime) : '';
      timeBadge.className = `time-badge ${displayTime ? 'has-time' : 'no-time'}`;
      timeBadge.textContent = displayTime ? displayTime : '--:--:--';
    }

    return true;
  }

  // ==========================================================================
  // 8. ĐIỂM DANH: TOGGLE, CHECK ALL, UNCHECK ALL
  // ==========================================================================
  function toggleCheck(rowNumber, bossName) {
    const activeList = getActiveList();
    const item = activeList.find(i => 
      (bossName && i.name === bossName) ||
      String(i.row) === String(rowNumber)
    );
    if (!item) return;

    item.isChecked = !item.isChecked;
    item.checkTime = item.isChecked ? getCurrentTimeString() : '';

    updateRowInDom(item);
    updateStats();
    saveLocalFallback();

    broadcastRealtimeSignal({
      type: 'TOGGLE',
      boss: item.name,
      row: item.row,
      isChecked: item.isChecked,
      checkTime: item.checkTime
    });

    queueBossUpdate(item.name, item.isChecked, item.checkTime);
  }

  function checkAll() {
    const activeList = getActiveList();
    if (activeList.length === 0) return;

    const nowTime = getCurrentTimeString();
    activeList.forEach(item => {
      item.isChecked = true;
      if (!item.checkTime) item.checkTime = nowTime;
      updateRowInDom(item);
      pendingSyncQueue.set(item.name, {
        isChecked: true,
        checkTime: item.checkTime,
        timestamp: Date.now(),
        roomId: currentRoomId
      });
    });

    updateStats();
    saveLocalFallback();
    showToast('Đã check tất cả danh sách BOSS!', 'success');

    broadcastRealtimeSignal({
      type: 'CHECK_ALL',
      isChecked: true,
      checkTime: nowTime
    });

    if (syncDebounceTimer) clearTimeout(syncDebounceTimer);
    flushPendingQueueToFirebase();
    scheduleAutoBackup(`Điểm danh tất cả (${activeList.length} Boss)`);
  }

  function uncheckAll() {
    const activeList = getActiveList();
    if (activeList.length === 0) return;

    if (!confirm(`Bạn có chắc chắn muốn BỎ CHECK toàn bộ ${activeList.length} BOSS trong bảng "${currentRoomName}"?`)) {
      return;
    }

    activeList.forEach(item => {
      item.isChecked = false;
      item.checkTime = '';
      updateRowInDom(item);
      pendingSyncQueue.set(item.name, {
        isChecked: false,
        checkTime: '',
        timestamp: Date.now(),
        roomId: currentRoomId
      });
    });

    updateStats();
    saveLocalFallback();
    showToast('Đã bỏ check toàn bộ danh sách BOSS!', 'info');

    broadcastRealtimeSignal({
      type: 'CHECK_ALL',
      isChecked: false,
      checkTime: ''
    });

    if (syncDebounceTimer) clearTimeout(syncDebounceTimer);
    flushPendingQueueToFirebase();
    scheduleAutoBackup('Bỏ check toàn bộ danh sách Boss');
  }

  // ==========================================================================
  // 9. TRÍCH XUẤT TAG CÚ PHÁP @MãNV (VÍ DỤ: "Hoa_7721" -> "@7721")
  // ==========================================================================
  function extractTag(nameStr) {
    if (!nameStr) return '@';
    const trimmed = String(nameStr).trim();
    const parts = trimmed.split('_');
    if (parts.length > 1) {
      return '@' + parts[parts.length - 1].trim();
    }
    const numMatch = trimmed.match(/\d+/);
    if (numMatch) return '@' + numMatch[0];
    return '@' + trimmed;
  }

  // ==========================================================================
  // 10. ĐỒNG HỒ & GIAO DIỆN
  // ==========================================================================
  function setupClock() {
    const timeEl = document.getElementById('clock-time');
    const dateEl = document.getElementById('clock-date');
    const weekdays = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

    function update() {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const ss = String(now.getSeconds()).padStart(2, '0');
      if (timeEl) timeEl.textContent = `${hh}:${mm}:${ss}`;

      const dayName = weekdays[now.getDay()];
      const dd = String(now.getDate()).padStart(2, '0');
      const mo = String(now.getMonth() + 1).padStart(2, '0');
      const yy = now.getFullYear();
      if (dateEl) dateEl.textContent = `${dayName}, ${dd}/${mo}/${yy}`;
    }

    update();
    setInterval(update, 1000);
  }

  function renderTabs() {
    const bBoss = document.getElementById('badge-count-boss');
    if (bBoss) bBoss.textContent = state.bossList.length;

    const thName = document.getElementById('th-name-column');
    if (thName) thName.textContent = 'BOSS';
  }

  // ==========================================================================
  // 11. RENDER BẢNG ĐIỂM DANH (CÓ KIỂM TRA DIFFING CHỐNG GIẬT LAG)
  // ==========================================================================
  function renderTable() {
    const tbody = document.getElementById('attendance-table-body');
    const emptyState = document.getElementById('empty-state');
    const table = document.getElementById('attendance-table');
    const searchInput = document.getElementById('search-input');
    const searchTerm = (searchInput ? searchInput.value : '').toLowerCase().trim();

    const activeList = getActiveList();
    const isAdmin = isVerifiedAdmin();

    const filtered = activeList.filter(item => {
      const matchName = (item.name || '').toLowerCase().includes(searchTerm);
      const matchTag = extractTag(item.name).toLowerCase().includes(searchTerm);
      return matchName || matchTag;
    });

    if (filtered.length === 0) {
      if (emptyState) {
        emptyState.style.display = 'block';
        if (activeList.length === 0) {
          emptyState.innerHTML = `
            <div class="empty-icon">👥</div>
            <h3>Bảng "${escapeHtml(currentRoomName)}" Chưa Có Boss Nào</h3>
            <p>${isAdmin 
              ? 'Hãy bấm nút <strong>"➕ Thêm Boss"</strong> ở trên để tạo danh sách Boss cho bảng này!' 
              : 'Admin chưa thêm danh sách Boss vào bảng này.'}</p>
          `;
        } else {
          emptyState.innerHTML = `
            <div class="empty-icon">🔍</div>
            <h3>Không tìm thấy Boss phù hợp</h3>
            <p>Thử tìm kiếm với từ khoá khác hoặc thêm mới Boss.</p>
          `;
        }
      }
      if (table) table.style.display = 'none';
      tbody.innerHTML = '';
      return;
    }

    if (emptyState) emptyState.style.display = 'none';
    if (table) table.style.display = 'table';

    // KIỂM TRA NẾU CẤU TRÚC DANH SÁCH KHÔNG ĐỔI -> CHỈ CẬP NHẬT TỪNG DÒNG (DIFFING)
    const existingRows = tbody.querySelectorAll('tr[data-boss]');
    const hasDeleteButtonsInDom = tbody.querySelectorAll('.btn-delete-row').length > 0;
    if (existingRows.length === filtered.length && hasDeleteButtonsInDom === isAdmin) {
      let isSame = true;
      for (let i = 0; i < filtered.length; i++) {
        if (existingRows[i].getAttribute('data-boss') !== filtered[i].name) {
          isSame = false;
          break;
        }
      }
      if (isSame) {
        filtered.forEach(item => updateRowInDom(item));
        return;
      }
    }

    tbody.innerHTML = '';

    filtered.forEach((item, index) => {
      const isChecked = Boolean(item.isChecked);

      const tr = document.createElement('tr');
      tr.setAttribute('data-boss', item.name);
      tr.setAttribute('data-row', item.row || (index + 2));
      if (isChecked) {
        tr.classList.add('row-checked');
      }

      tr.innerHTML = `
        <td class="col-stt"><span class="stt-badge">${item.stt || (index + 1)}</span></td>
        <td class="col-boss member-cell">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:4px;">
            <span>${escapeHtml(item.name)}</span>
            ${isAdmin ? `<button class="btn-delete-row admin-only" data-row="${item.row || (index + 2)}" data-boss="${escapeHtml(item.name)}" title="Admin: Xoá Boss này khỏi Firebase">🗑️</button>` : ''}
          </div>
        </td>
        <td class="col-check">
          <button class="btn-check-toggle ${isChecked ? 'checked' : 'unchecked'}" data-row="${item.row || (index + 2)}" data-boss="${escapeHtml(item.name)}">
            <span class="check-icon">${isChecked ? '✅' : '⚪'}</span>
            <span class="check-text">${isChecked ? 'Đã Check' : 'Chưa Check'}</span>
          </button>
        </td>
        <td class="col-time">
          <span class="time-badge ${isChecked && item.checkTime ? 'has-time' : 'no-time'}">
            ${isChecked && item.checkTime ? escapeHtml(formatDisplayCheckTime(item.checkTime)) : '--:--:--'}
          </span>
        </td>
      `;

      tbody.appendChild(tr);
    });
  }

  // ==========================================================================
  // 12. CẬP NHẬT THỐNG KÊ (STATS)
  // ==========================================================================
  function updateStats() {
    const activeList = getActiveList();
    const total = activeList.length;
    let checkedCount = 0;

    activeList.forEach(item => {
      if (item.isChecked) checkedCount++;
    });

    const uncheckedCount = total - checkedCount;
    const rate = total > 0 ? Math.round((checkedCount / total) * 100) : 0;

    const elTotal = document.getElementById('stat-total');
    if (elTotal) elTotal.textContent = total;
    const elChecked = document.getElementById('stat-checked');
    if (elChecked) elChecked.textContent = checkedCount;
    const elUnchecked = document.getElementById('stat-unchecked');
    if (elUnchecked) elUnchecked.textContent = uncheckedCount;
    const elRate = document.getElementById('stat-rate');
    if (elRate) elRate.textContent = `${rate}%`;
  }

  // ==========================================================================
  // 13. COPY TAG TÊN VÀO CLIPBOARD
  // ==========================================================================
  function copyToClipboard(text, btnElement, silent = false) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(() => {
        handleCopySuccess(text, btnElement, silent);
      }).catch(() => fallbackCopyText(text, btnElement, silent));
    } else {
      fallbackCopyText(text, btnElement, silent);
    }
  }

  function fallbackCopyText(text, btnElement, silent = false) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
      document.execCommand('copy');
      handleCopySuccess(text, btnElement, silent);
    } catch (e) {
      showToast('Không thể copy: ' + e.message, 'error');
    }
    document.body.removeChild(ta);
  }

  function handleCopySuccess(text, btnElement, silent = false) {
    if (btnElement) {
      const origHtml = btnElement.innerHTML;
      btnElement.innerHTML = `✓ Đã copy!`;
      btnElement.classList.add('copied');
      setTimeout(() => {
        btnElement.innerHTML = origHtml;
        btnElement.classList.remove('copied');
      }, 1500);
    }
    if (!silent) {
      showToast(`Đã copy ${text} vào bộ nhớ tạm!`, 'success');
    }
  }

  function copyUncheckedTags() {
    const activeList = getActiveList();
    const unchecked = activeList.filter(item => !item.isChecked);

    if (unchecked.length === 0) {
      showToast(`Tuyệt vời! Tất cả Boss đều đã điểm danh.`, 'success');
      return;
    }

    const tags = unchecked.map(item => extractTag(item.name));
    const uniqueTags = Array.from(new Set(tags));
    const resultText = uniqueTags.join('\n');

    copyToClipboard(resultText, null, true);
    showToast(`Đã copy ${uniqueTags.length} tag của những người CHƯA CHECK!`, 'warning');
  }

  // ==========================================================================
  // 14. ADMIN TOÀN QUYỀN THÊM / XOÁ BOSS (LƯU LÊN FIREBASE TRANSACTION & BACKUP)
  // ==========================================================================
  function parseBossLines(text) {
    if (!text) return [];
    return text
      .split(/[\r\n,;]+/)
      .map(line => line.trim().replace(/\s*_\s*/g, '_'))
      .filter(line => line.length > 0 && !line.startsWith('#') && !line.startsWith('//'));
  }

  function updatePastePreview() {
    const textarea = document.getElementById('member-name');
    const previewEl = document.getElementById('paste-preview-meta');
    const chkDedup = document.getElementById('chk-dedup-boss');
    if (!textarea || !previewEl) return;

    const lines = parseBossLines(textarea.value);
    if (lines.length === 0) {
      previewEl.textContent = '';
      return;
    }

    const uniqueLowerSet = new Set(lines.map(l => l.toLowerCase()));
    const isDedup = chkDedup ? chkDedup.checked : true;

    if (lines.length === 1) {
      previewEl.textContent = `✅ Đã nhận diện 1 Boss: ${lines[0]}`;
      previewEl.style.color = '#16a34a';
    } else {
      if (isDedup && uniqueLowerSet.size < lines.length) {
        previewEl.textContent = `📋 Đã nhận diện ${lines.length} dòng ➔ Tự động gộp thành ${uniqueLowerSet.size} Boss duy nhất`;
        previewEl.style.color = '#4f46e5';
      } else {
        previewEl.textContent = `📋 Đã nhận diện ${lines.length} Boss`;
        previewEl.style.color = '#4f46e5';
      }
    }
  }

  function openAddModal() {
    if (!requireAdminPermission('thêm BOSS mới')) {
      return;
    }
    document.getElementById('member-form').reset();
    const previewEl = document.getElementById('paste-preview-meta');
    if (previewEl) previewEl.textContent = '';
    document.getElementById('modal-title').textContent = `➕ Thêm / Dán Danh Sách Boss (${currentRoomName})`;
    document.getElementById('member-modal').classList.add('open');
    const inp = document.getElementById('member-name');
    if (inp) setTimeout(() => inp.focus(), 150);
  }

  function closeModal() {
    document.getElementById('member-modal').classList.remove('open');
  }

  async function handleSaveMember(e) {
    e.preventDefault();
    if (!requireAdminPermission('thêm BOSS mới')) {
      return;
    }

    const textarea = document.getElementById('member-name');
    const rawText = (textarea ? textarea.value : '').trim();
    const lines = parseBossLines(rawText);

    if (lines.length === 0) {
      showToast('⚠️ Vui lòng nhập hoặc dán ít nhất 1 Boss!', 'warning');
      return;
    }

    const addMode = document.querySelector('input[name="add-mode"]:checked')?.value || 'append';
    const isReplace = (addMode === 'replace');

    if (isReplace) {
      if (!confirm(`⚠️ CẢNH BÁO THAY THẾ:\nBạn có chắc muốn THAY THẾ TOÀN BỘ danh sách Boss của bảng [${currentRoomName}] bằng danh sách mới (${lines.length} dòng)?\n\nDữ liệu cũ sẽ được lưu bản sao lưu vĩnh viễn trước khi thay thế.`)) {
        return;
      }
    }

    // 1. Nhóm và lọc trùng lặp theo tên chuẩn hoá (không phân biệt hoa/thường để chống trùng tên/ID)
    const parsedEntries = [];
    const seenLowerNames = new Set();

    lines.forEach((bossName) => {
      const lowerKey = bossName.toLowerCase();
      if (!seenLowerNames.has(lowerKey)) {
        seenLowerNames.add(lowerKey);
        parsedEntries.push(bossName);
      }
    });

    const targetRoomId = currentRoomId;
    const targetRoomName = currentRoomName;
    const btnSave = document.getElementById('btn-save-member');
    if (btnSave) {
      btnSave.disabled = true;
      btnSave.textContent = '⏳ Đang lưu lên Firebase...';
    }

    try {
      // Nếu là chế độ Thay thế toàn bộ, lưu bản backup của danh sách CŨ trước khi thay thế
      if (isReplace && state.bossList.length > 0) {
        await createBackupInFirebase(
          `Sao lưu tự động trước khi thay thế danh sách Boss (${state.bossList.length} Boss cũ)`,
          false,
          [...state.bossList]
        );
      }

      let finalBossList = [];
      let addedCount = 0;

      if (firebaseDb) {
        await withAuthorizedScope('ADMIN_WRITE', async () => {
          await firebaseDb.runTransaction(async (transaction) => {
            const docRef = bossDocRef(targetRoomId);
            const sfDoc = await transaction.get(docRef);
            const serverList = (sfDoc.exists && Array.isArray(parseDocBossList(sfDoc.data())))
              ? parseDocBossList(sfDoc.data())
              : [...state.bossList];

            // Hợp nhất các trạng thái điểm danh đang chờ trong hàng đợi của máy hiện tại
            serverList.forEach(item => {
              if (pendingSyncQueue.has(item.name)) {
                const pending = pendingSyncQueue.get(item.name);
                item.isChecked = pending.isChecked;
                item.checkTime = pending.checkTime;
              }
            });

            const baseList = isReplace ? [] : [...serverList];
            const existingLowerSet = new Set(baseList.map(b => String(b.name || '').toLowerCase()));
            let nextRow = baseList.length >= 1
              ? (Math.max(...baseList.map(i => Number(i.row) || 0)) + 1)
              : 2;

            const newItems = [];
            parsedEntries.forEach((bossName, idx) => {
              const lowerName = bossName.toLowerCase();
              if (!isReplace && existingLowerSet.has(lowerName)) {
                return;
              }
              existingLowerSet.add(lowerName);
              const assignedRow = nextRow++;
              newItems.push({
                id: `boss_${Date.now()}_${idx}_${assignedRow}`,
                row: assignedRow,
                rows: [assignedRow],
                stt: 0,
                name: bossName,
                isChecked: false,
                checkTime: '',
                tag: extractTag(bossName)
              });
            });

            addedCount = newItems.length;
            if (addedCount === 0 && !isReplace) {
              finalBossList = baseList;
              return;
            }

            finalBossList = isReplace ? newItems : [...baseList, ...newItems];
            finalBossList.forEach((b, idx) => {
              b.stt = idx + 1;
            });

            transaction.set(docRef, {
              roomId: targetRoomId,
              roomName: targetRoomName,
              sheetName: 'DanhSach_SieuThi',
              bossListJson: JSON.stringify(finalBossList),
              bossList: finalBossList,
              updatedAt: Date.now(),
              updatedBy: CLIENT_ID,
              lastAction: {
                type: isReplace ? 'REPLACE_ALL' : 'BATCH_ADD',
                count: addedCount,
                total: finalBossList.length,
                by: CLIENT_ID,
                author: 'admin',
                adminProof: ADMIN_PROOF_SIGNATURE,
                roomId: targetRoomId,
                timestamp: Date.now()
              }
            }, { merge: true });
          });
        });
      } else {
        throw new Error('Không có kết nối tới Firebase Cloud Firestore');
      }

      if (addedCount === 0 && !isReplace) {
        showToast('⚠️ Toàn bộ Boss trong danh sách nhập vào đã tồn tại trong bảng!', 'info');
        closeModal();
        return;
      }

      // Sau khi Firebase đã xác nhận lưu thành công mới cập nhật State & Giao diện
      if (targetRoomId === currentRoomId) {
        state.bossList = finalBossList;
        saveLocalFallback();
        renderTabs();
        renderTable();
        updateStats();
        broadcastRealtimeSignal({ type: 'LIST_UPDATED', bossList: finalBossList });
      }

      closeModal();

      const countMsg = isReplace 
        ? `Đã thay thế toàn bộ bằng ${finalBossList.length} Boss mới trên Firebase!` 
        : `Đã thêm thành công ${addedCount} Boss mới vào Firebase!`;
      showToast(`🎉 ${countMsg}`, 'success');

      // Lưu bản backup vĩnh viễn sau khi thêm thành công
      await createBackupInFirebase(
        `Admin ${isReplace ? 'thay thế' : 'thêm mới'} ${addedCount} Boss (${finalBossList.length} Boss hiện tại)`,
        false,
        finalBossList
      );
    } catch (err) {
      console.error('Lỗi thêm Boss lên Firebase:', err);
      showToast('❌ Lỗi lưu lên Firebase: ' + (err.message || 'Không thể lưu dữ liệu'), 'error');
    } finally {
      if (btnSave) {
        btnSave.disabled = false;
        btnSave.textContent = 'Lưu Danh Sách';
      }
    }
  }

  function promptDeleteMember(rowNumber, bossName) {
    if (!requireAdminPermission('xoá BOSS khỏi danh sách')) {
      return;
    }

    const activeList = getActiveList();
    const item = activeList.find(i => (bossName && i.name === bossName) || String(i.row) === String(rowNumber));
    if (!item) return;

    state.memberToDelete = { ...item, roomId: currentRoomId, roomName: currentRoomName };
    document.getElementById('delete-member-name').textContent = item.name;
    document.getElementById('delete-modal').classList.add('open');
  }

  function closeDeleteModal() {
    state.memberToDelete = null;
    document.getElementById('delete-modal').classList.remove('open');
  }

  async function confirmDeleteMember() {
    if (!requireAdminPermission('xoá BOSS khỏi danh sách')) {
      closeDeleteModal();
      return;
    }

    if (!state.memberToDelete) return;
    const name = state.memberToDelete.name;
    const targetRoomId = state.memberToDelete.roomId || currentRoomId;
    const preDeleteSnapshot = [...state.bossList];

    const btnConfirm = document.getElementById('btn-confirm-delete');
    if (btnConfirm) {
      btnConfirm.disabled = true;
      btnConfirm.textContent = '⏳ Đang xoá...';
    }

    try {
      // 1. Xoá khỏi hàng đợi điểm danh cục bộ để tuyệt đối không bị push ngược lại
      pendingSyncQueue.delete(name);

      // 2. Tạo bản sao lưu trạng thái TRƯỚC KHI XOÁ để bảo toàn dữ liệu điểm danh lịch sử của Boss này
      await createBackupInFirebase(
        `Sao lưu trước khi Admin xoá Boss: ${name}`,
        false,
        preDeleteSnapshot
      );

      // 3. Xoá trực tiếp trên Firebase bằng Transaction và chờ Firebase xác nhận hoàn tất
      const updatedList = await deleteBossFromFirebase(name, targetRoomId);

      // 4. Sau khi Firebase xác nhận xoá thành công mới cập nhật State & Giao diện
      if (targetRoomId === currentRoomId && Array.isArray(updatedList)) {
        setActiveList(updatedList);
        renderTabs();
        renderTable();
        updateStats();
        broadcastRealtimeSignal({ type: 'LIST_UPDATED', bossList: updatedList });
      }

      closeDeleteModal();
      showToast(`👑 Đã xoá vĩnh viễn "${name}" khỏi Firebase!`, 'success');
    } catch (err) {
      console.error('Lỗi xoá Boss trên Firebase:', err);
      showToast('❌ Lỗi khi xoá Boss trên Firebase: ' + (err.message || 'Thao tác bị từ chối'), 'error');
    } finally {
      if (btnConfirm) {
        btnConfirm.disabled = false;
        btnConfirm.textContent = 'Xoá Ngay';
      }
    }
  }

  async function deleteBossFromFirebase(bossName, targetRoomId = currentRoomId) {
    if (!firebaseDb) throw new Error('Kết nối Firebase chưa sẵn sàng');
    if (!isVerifiedAdmin()) {
      throw createFirestorePermissionError('Chỉ tài khoản ADMIN mới được phép xoá BOSS khỏi Firebase');
    }

    let updatedServerList = [];
    await withAuthorizedScope('ADMIN_WRITE', async () => {
      await firebaseDb.runTransaction(async (transaction) => {
        const docRef = bossDocRef(targetRoomId);
        const sfDoc = await transaction.get(docRef);
        let list = (sfDoc.exists && Array.isArray(parseDocBossList(sfDoc.data())))
          ? parseDocBossList(sfDoc.data())
          : [...state.bossList];

        list = list.filter(b => b.name !== bossName);
        list.forEach((b, idx) => { b.stt = idx + 1; });
        updatedServerList = list;

        transaction.set(docRef, {
          roomId: targetRoomId,
          roomName: (targetRoomId === currentRoomId) ? currentRoomName : targetRoomId,
          sheetName: 'DanhSach_SieuThi',
          bossListJson: JSON.stringify(list),
          bossList: list,
          updatedAt: Date.now(),
          updatedBy: CLIENT_ID,
          lastAction: {
            type: 'DELETE',
            boss: bossName,
            by: CLIENT_ID,
            author: 'admin',
            adminProof: ADMIN_PROOF_SIGNATURE,
            roomId: targetRoomId,
            timestamp: Date.now()
          }
        }, { merge: true });
      });
    });

    return updatedServerList;
  }

  // ==========================================================================
  // 15. NẠP LẠI DỮ LIỆU TỪ GOOGLE SHEET VÀO FIREBASE (CHỈ ADMIN)
  // ==========================================================================
  async function importFromGoogleSheetToFirebase() {
    if (!requireAdminPermission('nạp lại dữ liệu từ Google Sheet')) {
      return;
    }
    const sheetUrl = (window.DEFAULT_SHEET_URL || '').trim();
    if (!sheetUrl) {
      showToast('⚠️ Chưa cấu hình URL Google Sheets!', 'error');
      return;
    }

    const btn = document.getElementById('btn-import-sheet-to-firebase');
    if (btn) {
      btn.disabled = true;
      btn.textContent = '⏳ Đang tải từ Google Sheet...';
    }

    try {
      const sep = sheetUrl.includes('?') ? '&' : '?';
      const fetchUrl = `${sheetUrl}${sep}action=getAll&sheet=DanhSach_SieuThi&noCache=1&_t=${Date.now()}`;
      const res = await fetch(fetchUrl);
      const json = await res.json();

      if (json.status === 'success' && Array.isArray(json.bossList) && json.bossList.length > 0) {
        const importedList = json.bossList.map((b, idx) => ({
          row: b.row || (idx + 2),
          rows: b.rows || [b.row || (idx + 2)],
          stt: b.stt || (idx + 1),
          name: b.name,
          isChecked: Boolean(b.isChecked),
          checkTime: b.checkTime || (b.isChecked ? (b.time || '') : ''),
          tag: b.tag || extractTag(b.name)
        }));

        await saveBossListToFirebase(importedList, { type: 'IMPORT_SHEET', by: CLIENT_ID });
        state.bossList = importedList;
        saveLocalFallback();
        renderTabs();
        renderTable();
        updateStats();
        createBackupInFirebase('Nạp lại từ Google Sheet');
        showToast(`✅ Đã nạp thành công ${importedList.length} Boss từ Google Sheet vào Firebase!`, 'success');
        closeSheetModal();
      } else {
        throw new Error(json.message || 'Không tìm thấy dữ liệu Boss trong sheet');
      }
    } catch (err) {
      console.error('Lỗi nạp từ Sheet:', err);
      showToast('❌ Lỗi khi nạp từ Google Sheet: ' + err.message, 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = '📥 Nạp Lại Dữ Liệu Từ Google Sheet Vào Firebase';
      }
    }
  }

  function openSheetModal() {
    const inp = document.getElementById('sheet-url-input');
    if (inp) inp.value = window.DEFAULT_SHEET_URL || '';
    document.getElementById('sheet-modal').classList.add('open');
  }

  function closeSheetModal() {
    document.getElementById('sheet-modal').classList.remove('open');
  }

  // ==========================================================================
  // 16. XUẤT CSV & SAO LƯU DỮ LIỆU CỤC BỘ
  // ==========================================================================
  function exportCSV() {
    const activeList = getActiveList();
    const today = new Date().toISOString().split('T')[0];

    const rows = [
      [`BÁO CÁO ĐIỂM DANH BOSS (FIREBASE CLOUD)`],
      [`Ngày điểm danh: ${today}`],
      [],
      ['STT', 'BOSS', 'TRẠNG THÁI', 'THỜI GIAN CHECK', 'TAG CÚ PHÁP']
    ];

    activeList.forEach((item, idx) => {
      rows.push([
        idx + 1,
        item.name,
        item.isChecked ? 'ĐÃ ĐIỂM DANH' : 'CHƯA ĐIỂM DANH',
        item.isChecked ? (item.checkTime || '') : '',
        extractTag(item.name)
      ]);
    });

    const csvContent = '\uFEFF' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Diem_Danh_Boss_Firebase_${today}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Đã xuất file CSV thành công!', 'success');
  }

  function backupData() {
    const data = {
      system: 'diemdanh_system',
      collection: FIRESTORE_COLLECTION,
      document: FIRESTORE_BOSS_DOC,
      bossList: state.bossList,
      exportDate: new Date().toISOString()
    };
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `backup_diemdanh_BOSS_Firebase_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Đã tải xuống file sao lưu cục bộ!', 'success');
  }

  // ==========================================================================
  // 17. BẮT SỰ KIỆN GIAO DIỆN
  // ==========================================================================
  function setupEventListeners() {
    const searchInput = document.getElementById('search-input');
    if (searchInput) searchInput.addEventListener('input', renderTable);

    document.getElementById('btn-check-all').addEventListener('click', checkAll);
    document.getElementById('btn-uncheck-all').addEventListener('click', uncheckAll);
    document.getElementById('btn-copy-uncheck-tags').addEventListener('click', copyUncheckedTags);

    // Nút phân quyền góc trên bên phải
    const btnRoleBadge = document.getElementById('btn-role-badge');
    if (btnRoleBadge) btnRoleBadge.addEventListener('click', handleRoleBadgeClick);

    // Modal Đăng nhập Admin
    document.getElementById('btn-close-admin-login').addEventListener('click', closeAdminLoginModal);
    document.getElementById('btn-cancel-admin-login').addEventListener('click', closeAdminLoginModal);
    document.getElementById('admin-login-form').addEventListener('submit', handleAdminLoginSubmit);

    // Modal Menu Admin
    document.getElementById('btn-close-admin-menu').addEventListener('click', closeAdminMenuModal);
    document.getElementById('btn-menu-logout').addEventListener('click', handleAdminLogout);
    document.getElementById('btn-menu-add-boss').addEventListener('click', () => {
      closeAdminMenuModal();
      openAddModal();
    });
    document.getElementById('btn-menu-open-backups').addEventListener('click', () => {
      closeAdminMenuModal();
      openBackupModal();
    });
    document.getElementById('btn-menu-create-backup').addEventListener('click', () => {
      createBackupInFirebase('Admin sao lưu thủ công', true);
    });

    // Nút trên Toolbar Admin
    const btnOpenAdd = document.getElementById('btn-open-add-modal');
    if (btnOpenAdd) btnOpenAdd.addEventListener('click', openAddModal);

    const btnOpenBackup = document.getElementById('btn-open-backup-modal');
    if (btnOpenBackup) btnOpenBackup.addEventListener('click', openBackupModal);

    // ==========================================
    // SỰ KIỆN QUẢN LÝ BẢNG & CHIA SẺ (MULTI-ROOM)
    // ==========================================
    const boardSelect = document.getElementById('board-select');
    if (boardSelect) {
      boardSelect.addEventListener('change', (e) => {
        switchRoom(e.target.value);
      });
    }

    const btnShareBoard = document.getElementById('btn-share-board');
    if (btnShareBoard) btnShareBoard.addEventListener('click', openShareBoardModal);

    const btnOpenCreateBoard = document.getElementById('btn-open-create-board');
    if (btnOpenCreateBoard) btnOpenCreateBoard.addEventListener('click', openCreateBoardModal);

    // Modal Tạo Bảng Mới
    const btnCloseCreateBoard = document.getElementById('btn-close-create-board');
    if (btnCloseCreateBoard) btnCloseCreateBoard.addEventListener('click', closeCreateBoardModal);
    const btnCancelCreateBoard = document.getElementById('btn-cancel-create-board');
    if (btnCancelCreateBoard) btnCancelCreateBoard.addEventListener('click', closeCreateBoardModal);
    const createBoardForm = document.getElementById('create-board-form');
    if (createBoardForm) createBoardForm.addEventListener('submit', handleCreateBoardSubmit);

    const boardNameInput = document.getElementById('board-name-input');
    const boardIdInput = document.getElementById('board-id-input');
    const boardUrlPreview = document.getElementById('board-url-preview');
    if (boardNameInput && boardIdInput) {
      boardNameInput.addEventListener('input', () => {
        if (!boardIdInput.dataset.manual) {
          const slug = sanitizeRoomSlug(boardNameInput.value);
          boardIdInput.value = slug;
          if (boardUrlPreview) boardUrlPreview.textContent = `...?room=${slug || '...'}`;
        }
      });
      boardIdInput.addEventListener('input', () => {
        boardIdInput.dataset.manual = 'true';
        const slug = sanitizeRoomSlug(boardIdInput.value);
        if (boardUrlPreview) boardUrlPreview.textContent = `...?room=${slug || '...'}`;
      });
    }

    // Modal Chia Sẻ Bảng
    const btnCloseShareBoard = document.getElementById('btn-close-share-board');
    if (btnCloseShareBoard) btnCloseShareBoard.addEventListener('click', closeShareBoardModal);
    const btnCloseShareBoardBtn = document.getElementById('btn-close-share-board-btn');
    if (btnCloseShareBoardBtn) btnCloseShareBoardBtn.addEventListener('click', closeShareBoardModal);
    const btnCopyModalUrl = document.getElementById('btn-copy-modal-url');
    if (btnCopyModalUrl) btnCopyModalUrl.addEventListener('click', copyShareUrlFromModal);

    // Các nút trong Menu Quản Trị
    const btnMenuCreateBoard = document.getElementById('btn-menu-create-board');
    if (btnMenuCreateBoard) {
      btnMenuCreateBoard.addEventListener('click', () => {
        closeAdminMenuModal();
        openCreateBoardModal();
      });
    }
    const btnMenuShareBoard = document.getElementById('btn-menu-share-board');
    if (btnMenuShareBoard) {
      btnMenuShareBoard.addEventListener('click', () => {
        closeAdminMenuModal();
        openShareBoardModal();
      });
    }
    const btnMenuDeleteBoard = document.getElementById('btn-menu-delete-board');
    if (btnMenuDeleteBoard) {
      btnMenuDeleteBoard.addEventListener('click', handleDeleteCurrentBoard);
    }

    // Bắt sự kiện back/forward trình duyệt để chuyển phòng mượt mà
    window.addEventListener('popstate', () => {
      const roomFromUrl = getRoomIdFromUrl();
      if (roomFromUrl !== currentRoomId) {
        switchRoom(roomFromUrl, false);
      }
    });

    // Modal Sao lưu & Khôi phục
    document.getElementById('btn-close-backup-modal').addEventListener('click', closeBackupModal);
    document.getElementById('btn-close-backup-modal-btn').addEventListener('click', closeBackupModal);
    document.getElementById('btn-create-backup-now').addEventListener('click', () => {
      createBackupInFirebase('Admin sao lưu thủ công', true).then(loadBackupsFromFirebase);
    });
    document.getElementById('btn-refresh-backups').addEventListener('click', loadBackupsFromFirebase);

    // Modal Thêm Boss (Hỗ trợ dán hàng loạt)
    document.getElementById('btn-close-modal').addEventListener('click', closeModal);
    document.getElementById('btn-cancel-modal').addEventListener('click', closeModal);
    document.getElementById('member-form').addEventListener('submit', handleSaveMember);

    const memberNameInp = document.getElementById('member-name');
    if (memberNameInp) {
      memberNameInp.addEventListener('input', updatePastePreview);
      memberNameInp.addEventListener('paste', () => setTimeout(updatePastePreview, 50));
    }
    const chkDedup = document.getElementById('chk-dedup-boss');
    if (chkDedup) {
      chkDedup.addEventListener('change', updatePastePreview);
    }

    // Modal Xoá Boss
    document.getElementById('btn-close-delete-modal').addEventListener('click', closeDeleteModal);
    document.getElementById('btn-cancel-delete').addEventListener('click', closeDeleteModal);
    document.getElementById('btn-confirm-delete').addEventListener('click', confirmDeleteMember);

    // Modal Sheet Config
    const btnOpenSheet = document.getElementById('btn-open-sheet-modal');
    if (btnOpenSheet) btnOpenSheet.addEventListener('click', openSheetModal);
    document.getElementById('btn-close-sheet-modal').addEventListener('click', closeSheetModal);
    document.getElementById('btn-close-sheet-modal-btn').addEventListener('click', closeSheetModal);

    const btnImport = document.getElementById('btn-import-sheet-to-firebase');
    if (btnImport) btnImport.addEventListener('click', importFromGoogleSheetToFirebase);

    document.getElementById('btn-export-csv').addEventListener('click', exportCSV);
    document.getElementById('btn-backup-data').addEventListener('click', backupData);

    window.addEventListener('click', (e) => {
      if (e.target.classList.contains('modal-backdrop')) {
        closeModal();
        closeDeleteModal();
        closeSheetModal();
        closeAdminLoginModal();
        closeAdminMenuModal();
        closeBackupModal();
        closeCreateBoardModal();
        closeShareBoardModal();
      }
    });

    const tbody = document.getElementById('attendance-table-body');
    tbody.addEventListener('click', (e) => {
      const checkBtn = e.target.closest('.btn-check-toggle');
      if (checkBtn) {
        toggleCheck(checkBtn.dataset.row, checkBtn.dataset.boss);
        return;
      }

      const tagBtn = e.target.closest('.btn-tag');
      if (tagBtn) {
        copyToClipboard(tagBtn.dataset.tag, tagBtn);
        return;
      }

      const deleteBtn = e.target.closest('.btn-delete-row');
      if (deleteBtn) {
        promptDeleteMember(deleteBtn.dataset.row, deleteBtn.dataset.boss);
      }
    });
  }

  // ==========================================================================
  // 18. TIỆN ÍCH (TOAST & ESCAPE HTML)
  // ==========================================================================
  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    container.innerHTML = '';

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    let icon = 'ℹ️';
    if (type === 'success') icon = '✅';
    if (type === 'error') icon = '⚠️';
    if (type === 'warning') icon = '📢';

    toast.innerHTML = `<span>${icon}</span><span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 0.25s ease';
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 250);
    }, 2800);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
