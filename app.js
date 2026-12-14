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
    CURRENT_ROOM: 'crm_current_room',
    ROOMS_REGISTRY: 'crm_rooms_registry',
    TITLE: 'crm_custom_title'
  };

  const DEFAULT_ROOM_ID = 'default';
  const DEFAULT_ROOM_NAME = 'Bảng Chính (Mặc định)';
  const DEFAULT_APP_TITLE = 'Bảng Điểm Danh BOSS';

  // Crisp inline SVG icons (Match Design Reference 01)
  const SVG_ICONS = {
    checkDone: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>',
    checkPending: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle></svg>',
    user: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>',
    admin: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>',
    trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>'
  };

  function formatMobileTimeString(rawTime, isChecked) {
    if (!isChecked || !rawTime) return '--:-- - --/--';
    const full = formatDisplayCheckTime(rawTime);
    if (!full) return '--:-- - --/--';
    const hmMatch = full.match(/(\d{1,2}):(\d{2})/);
    const dateMatch = full.match(/(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?/);
    const hm = hmMatch ? `${hmMatch[1].padStart(2, '0')}:${hmMatch[2]}` : '--:--';
    const dm = dateMatch ? `${dateMatch[1].padStart(2, '0')}/${dateMatch[2].padStart(2, '0')}` : getTodayDateString().slice(0, 5);
    return `${hm} - ${dm}`;
  }

  function formatTimeBadgeHtml(rawTime, isChecked) {
    const mobileText = formatMobileTimeString(rawTime, isChecked);
    if (!isChecked || !rawTime) {
      return `<span class="time-desktop">--:--:--</span><span class="time-mobile">${escapeHtml(mobileText)}</span>`;
    }
    const full = formatDisplayCheckTime(rawTime);
    if (!full) {
      return `<span class="time-desktop">--:--:--</span><span class="time-mobile">--:-- - --/--</span>`;
    }
    const parts = full.split('||');
    let desktopHtml;
    if (parts.length >= 2) {
      const hm = parts[0].trim();
      const dt = parts.slice(1).join('||').trim();
      desktopHtml = `<span class="time-hm">${escapeHtml(hm)}</span><span class="time-date-suffix"> || ${escapeHtml(dt)}</span>`;
    } else {
      desktopHtml = `<span class="time-hm">${escapeHtml(full)}</span>`;
    }
    return `<span class="time-desktop">${desktopHtml}</span><span class="time-mobile">${escapeHtml(mobileText)}</span>`;
  }

  let currentRoomId = DEFAULT_ROOM_ID;
  let currentRoomName = DEFAULT_ROOM_NAME;
  let currentCustomTitle = '';
  let roomsList = [
    { id: DEFAULT_ROOM_ID, name: DEFAULT_ROOM_NAME, createdAt: 0 }
  ];
  let registryMaxCopyNumber = 1;
  let unsubscribeRoomsRegistry = null;

  const ADMIN_PASSWORD = '123456';
  const CLIENT_ID = 'cli_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now();
  let localBroadcastChannel = null;

  // ==========================================================================
  // 2. CẤU HÌNH & KẾT NỐI FIREBASE CLOUD FIRESTORE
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

  // Hàng đợi gộp thao tác (Debounced Queue)
  const pendingSyncQueue = new Map();
  let syncDebounceTimer = null;
  let isFlushingQueue = false;
  let autoBackupTimer = null;

  function bossDocRef() {
    if (!firebaseDb) return null;
    const docId = (currentRoomId === DEFAULT_ROOM_ID) ? FIRESTORE_BOSS_DOC : `room_${currentRoomId}`;
    return firebaseDb.collection(FIRESTORE_COLLECTION).doc(docId);
  }

  function roomsRegistryRef() {
    if (!firebaseDb) return null;
    return firebaseDb.collection(FIRESTORE_COLLECTION).doc('rooms_registry');
  }

  function parseDocBossList(data) {
    if (!data) return [];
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
    return [];
  }

  function updateConnectionUI(fbStatus) {
    const fbDot = document.getElementById('header-fb-dot');
    const fbPill = document.getElementById('header-fb-pill');
    const sysFbStatus = document.getElementById('sys-firebase-status');
    const sysFbDetail = document.getElementById('sys-firebase-detail');

    const status = fbStatus || (isFirebaseReady ? 'online' : 'offline');
    if (fbDot) {
      fbDot.className = `status-dot ${status}`;
    }
    if (fbPill) {
      fbPill.title = status === 'online'
        ? 'Firebase Cloud Firestore: Đã kết nối'
        : status === 'connecting'
          ? 'Firebase Cloud Firestore: Đang kết nối...'
          : 'Firebase Cloud Firestore: Mất kết nối';
    }
    if (sysFbStatus) {
      if (status === 'online') {
        sysFbStatus.textContent = 'Đã kết nối';
        sysFbStatus.className = 'settings-pill success';
      } else if (status === 'connecting') {
        sysFbStatus.textContent = 'Đang kết nối';
        sysFbStatus.className = 'settings-pill neutral';
      } else {
        sysFbStatus.textContent = 'Ngoại tuyến';
        sysFbStatus.className = 'settings-pill danger';
      }
    }
    if (sysFbDetail) {
      sysFbDetail.textContent = `Project: ${DEFAULT_FIREBASE_CONFIG.projectId} • Collection: ${FIRESTORE_COLLECTION}`;
    }

    const sheetConfigured = Boolean((window.DEFAULT_SHEET_URL || '').trim());
    const sheetDot = document.getElementById('header-sheet-dot');
    const sheetPill = document.getElementById('header-sheet-pill');
    const sysSheetStatus = document.getElementById('sys-sheet-status');
    const sysSheetDetail = document.getElementById('sys-sheet-detail');

    if (sheetDot) {
      sheetDot.className = `status-dot ${sheetConfigured ? 'online' : 'offline'}`;
    }
    if (sheetPill) {
      sheetPill.title = sheetConfigured
        ? 'Google Sheets: Đã cấu hình sẵn sàng'
        : 'Google Sheets: Chưa cấu hình';
    }
    if (sysSheetStatus) {
      sysSheetStatus.textContent = sheetConfigured ? 'Đã cấu hình' : 'Chưa cấu hình';
      sysSheetStatus.className = `settings-pill ${sheetConfigured ? 'success' : 'neutral'}`;
    }
    if (sysSheetDetail) {
      sysSheetDetail.textContent = sheetConfigured
        ? 'Apps Script Web App dự phòng đã sẵn sàng'
        : 'Chưa thiết lập URL Google Sheets';
    }
  }

  function initFirebase() {
    try {
      if (typeof firebase !== 'undefined') {
        const fbApp = firebase.apps.length ? firebase.app() : firebase.initializeApp(DEFAULT_FIREBASE_CONFIG);
        firebaseDb = firebase.firestore();
        isFirebaseReady = true;
        updateConnectionUI('connecting');
        console.log('🔥 Firebase Cloud Firestore đã sẵn sàng:', DEFAULT_FIREBASE_CONFIG.projectId);
        return true;
      }
    } catch (err) {
      console.warn('⚠️ Lỗi khởi tạo Firebase SDK:', err);
    }
    updateConnectionUI('offline');
    return false;
  }

  function initFirestoreSync() {
    if (!firebaseDb) {
      console.warn('⚠️ Firebase DB chưa sẵn sàng, dùng bộ nhớ cục bộ');
      updateConnectionUI('offline');
      return;
    }

    if (unsubscribeFirestore) {
      try { unsubscribeFirestore(); } catch (e) {}
      unsubscribeFirestore = null;
    }

    const ref = bossDocRef();
    if (!ref) return;

    unsubscribeFirestore = ref.onSnapshot((docSnapshot) => {
      updateConnectionUI('online');
      if (!docSnapshot.exists) {
        console.log(`Document [${currentRoomId}] chưa có trên Firebase, tự động khởi tạo...`);
        saveBossListToFirebase(state.bossList);
        return;
      }

      if (docSnapshot.metadata && docSnapshot.metadata.hasPendingWrites) {
        return;
      }

      const docData = docSnapshot.data();
      applyIncomingCustomTitle(docData);
      const incomingList = parseDocBossList(docData);
      const hasBossListField = typeof docData.bossListJson === 'string' || Array.isArray(docData.bossList);

      if (incomingList && incomingList.length > 0) {
        mergeIncomingFirebaseData(incomingList, docData.updatedBy);
      } else if (hasBossListField && Array.isArray(incomingList) && incomingList.length === 0) {
        state.bossList = [];
        saveLocalFallback();
        renderTabs();
        renderTable();
        updateStats();
      }
    }, (err) => {
      console.warn('⚠️ Firestore onSnapshot error:', err);
      updateConnectionUI('offline');
    });
  }

  async function syncNowFromFirebase() {
    if (!firebaseDb) {
      showToast('Firebase chưa sẵn sàng, đang dùng dữ liệu cục bộ.', 'warning');
      updateConnectionUI('offline');
      return;
    }
    const ref = bossDocRef();
    if (!ref) return;
    try {
      let snap;
      try {
        snap = await ref.get({ source: 'server' });
      } catch (e) {
        snap = await ref.get();
      }
      updateConnectionUI('online');
      if (snap && snap.exists) {
        const docData = snap.data();
        applyIncomingCustomTitle(docData);
        const incomingList = parseDocBossList(docData);
        const hasBossListField = typeof docData.bossListJson === 'string' || Array.isArray(docData.bossList);
        if (hasBossListField && Array.isArray(incomingList)) {
          mergeIncomingFirebaseData(incomingList, docData.updatedBy);
        }
      }
      showToast('Đã đồng bộ dữ liệu mới nhất từ Firebase!', 'success');
    } catch (err) {
      console.warn('Lỗi đồng bộ thủ công:', err);
      updateConnectionUI('offline');
      showToast('Không thể đồng bộ từ Firebase: ' + err.message, 'error');
    }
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
      timestamp: Date.now()
    });

    if (syncDebounceTimer) clearTimeout(syncDebounceTimer);
    syncDebounceTimer = setTimeout(flushPendingQueueToFirebase, 120);

    // Lên lịch tự động sao lưu bản backup vĩnh viễn sau 2.5s
    scheduleAutoBackup(`Điểm danh Boss: ${bossName} (${isChecked ? 'Đã check' : 'Bỏ check'})`);
  }

  async function flushPendingQueueToFirebase() {
    if (isFlushingQueue || pendingSyncQueue.size === 0 || !firebaseDb) return;

    isFlushingQueue = true;
    const batchEntries = Array.from(pendingSyncQueue.entries());
    const batchMap = new Map(batchEntries);

    try {
      await firebaseDb.runTransaction(async (transaction) => {
        const docRef = bossDocRef();
        if (!docRef) return;
        const sfDoc = await transaction.get(docRef);
        let list = sfDoc.exists ? parseDocBossList(sfDoc.data()) : [...state.bossList];

        batchMap.forEach((val, name) => {
          const target = list.find(b => b.name === name);
          if (target) {
            target.isChecked = val.isChecked;
            target.checkTime = val.checkTime;
          }
        });

        transaction.set(docRef, {
          roomId: currentRoomId,
          roomName: currentRoomName,
          sheetName: 'DanhSach_SieuThi',
          bossListJson: JSON.stringify(list),
          bossList: list,
          updatedAt: Date.now(),
          updatedBy: CLIENT_ID,
          lastAction: {
            type: batchMap.size === 1 ? 'TOGGLE' : 'BATCH_TOGGLE',
            count: batchMap.size,
            by: CLIENT_ID,
            author: state.userRole,
            roomId: currentRoomId
          }
        }, { merge: true });
      });

      batchMap.forEach((_, name) => {
        if (pendingSyncQueue.get(name)?.timestamp <= batchMap.get(name)?.timestamp) {
          pendingSyncQueue.delete(name);
        }
      });
    } catch (err) {
      console.warn('⚠️ Lỗi lưu hàng đợi lên Firebase:', err);
      saveBossListToFirebase(state.bossList);
    } finally {
      isFlushingQueue = false;
      if (pendingSyncQueue.size > 0) {
        if (syncDebounceTimer) clearTimeout(syncDebounceTimer);
        syncDebounceTimer = setTimeout(flushPendingQueueToFirebase, 100);
      }
    }
  }

  function saveBossListToFirebase(list, lastAction = null) {
    if (!firebaseDb) return Promise.resolve();
    const docRef = bossDocRef();
    if (!docRef) return Promise.resolve();

    const payload = {
      roomId: currentRoomId,
      roomName: currentRoomName,
      sheetName: 'DanhSach_SieuThi',
      bossListJson: JSON.stringify(list),
      bossList: list,
      updatedAt: Date.now(),
      updatedBy: CLIENT_ID
    };
    if (lastAction) {
      payload.lastAction = { ...lastAction, clientId: CLIENT_ID, timestamp: Date.now(), author: state.userRole, roomId: currentRoomId };
    }
    return docRef.set(payload, { merge: true }).catch(err => {
      console.warn('⚠️ Lỗi lưu Firebase:', err);
    });
  }

  // ==========================================================================
  // 3. TÍNH NĂNG SAO LƯU VĨNH VIỄN & KHÔI PHỤC 1 CLICK TRÊN FIREBASE
  // ==========================================================================

  function scheduleAutoBackup(actionTitle) {
    if (autoBackupTimer) clearTimeout(autoBackupTimer);
    autoBackupTimer = setTimeout(() => {
      createBackupInFirebase(actionTitle);
    }, 2500);
  }

  async function createBackupInFirebase(actionTitle = 'Sao lưu tự động', showFeedback = false) {
    if (!firebaseDb) return;
    const list = state.bossList || [];
    if (list.length === 0 && currentRoomId === DEFAULT_ROOM_ID) return;

    const checkedCount = list.filter(b => b.isChecked).length;
    const totalCount = list.length;
    const timeStr = formatDateTimeString(new Date());

    try {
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
      const snap = await firebaseDb.collection(BACKUP_COLLECTION).get();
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
      docs.forEach(b => {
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
    if (!backupItem) return;
    const backupList = parseDocBossList(backupItem);
    if (!backupList) {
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

      // 1. Ghi đè vào document của bảng hiện tại trên Firebase
      await saveBossListToFirebase(backupList, {
        type: 'RESTORE',
        backupId: backupItem.id,
        roomId: currentRoomId,
        createdAt: backupItem.createdAt
      });

      // 2. Cập nhật state cục bộ & giao diện
      state.bossList = backupList;
      saveLocalFallback();
      renderTabs();
      renderTable();
      updateStats();

      // 3. Tự động lưu 1 bản sao lưu ghi nhận hành động khôi phục
      createBackupInFirebase(`Khôi phục từ bản: ${backupItem.createdAt}`);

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
  // 4. PHÂN QUYỀN ADMIN (PASSWORD: 123456) & USER
  // ==========================================================================
  let state = {
    currentCategory: 'BOSS',
    bossList: [],
    memberToDelete: null,
    isSyncing: false,
    userRole: 'user' // 'user' hoặc 'admin'
  };

  function initRole() {
    const savedRole = localStorage.getItem(STORAGE_KEYS.ROLE);
    state.userRole = (savedRole === 'admin') ? 'admin' : 'user';
    updateRoleUI();
  }

  function setRole(newRole) {
    state.userRole = (newRole === 'admin') ? 'admin' : 'user';
    localStorage.setItem(STORAGE_KEYS.ROLE, state.userRole);
    updateRoleUI();
    renderTable(); // Vẽ lại để cập nhật nút xoá trên từng dòng
  }

  function switchTab(tabName) {
    const target = (tabName === 'settings' && state.userRole === 'admin') ? 'settings' : 'attendance';
    const viewAttendance = document.getElementById('view-attendance');
    const viewSettings = document.getElementById('view-settings');

    if (viewAttendance) viewAttendance.classList.toggle('active', target === 'attendance');
    if (viewSettings) viewSettings.classList.toggle('active', target === 'settings');

    document.querySelectorAll('.nav-tab-btn, .bottom-nav-btn').forEach(btn => {
      const isActive = btn.dataset.tab === target;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-current', isActive ? 'page' : 'false');
    });

    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function updateRoleUI() {
    const badgeBtn = document.getElementById('btn-role-badge');
    const badgeIcon = document.getElementById('role-badge-icon');
    const badgeText = document.getElementById('role-badge-text');

    const isAdmin = (state.userRole === 'admin');
    document.body.classList.toggle('is-admin', isAdmin);

    if (badgeBtn) {
      badgeBtn.className = `role-badge-btn ${isAdmin ? 'admin' : 'user'}`;
      badgeBtn.title = isAdmin
        ? 'Tài khoản Admin (Bấm để mở Cài Đặt quản trị)'
        : 'Tài khoản User (Bấm để đăng nhập Admin)';
    }

    if (badgeIcon) {
      badgeIcon.innerHTML = isAdmin ? SVG_ICONS.admin : SVG_ICONS.user;
    }

    if (badgeText) {
      badgeText.textContent = isAdmin ? 'Admin' : 'User';
    }

    // Ẩn/hiện các phần tử theo vai trò (CSS quyết định kiểu hiển thị flex/block/inline-flex)
    document.querySelectorAll('.admin-only').forEach(el => {
      el.style.display = isAdmin ? '' : 'none';
    });
    document.querySelectorAll('.user-only').forEach(el => {
      el.style.display = isAdmin ? 'none' : '';
    });

    // Cập nhật thông tin tài khoản trong trang Cài Đặt
    const accName = document.getElementById('settings-account-name');
    const accDesc = document.getElementById('settings-account-desc');
    const rolePill = document.getElementById('settings-role-pill');
    const adminScope = document.getElementById('settings-admin-scope');

    if (accName) accName.textContent = isAdmin ? 'Tài khoản Admin' : 'Tài khoản User';
    if (accDesc) {
      accDesc.textContent = isAdmin
        ? (isDirectSharedRoom
          ? `Quản trị viên của bảng: ${currentRoomName}`
          : 'Master Admin • Toàn quyền quản lý danh sách và các bảng')
        : 'Chế độ điểm danh thông thường • Không cần mật khẩu';
    }
    if (rolePill) {
      rolePill.textContent = isAdmin ? 'Admin' : 'User';
      rolePill.className = `settings-pill ${isAdmin ? 'primary' : 'neutral'}`;
    }
    if (adminScope) {
      adminScope.textContent = isDirectSharedRoom
        ? `Quyền quản trị trong phạm vi bảng "${currentRoomName}"`
        : 'Toàn quyền quản lý BOSS, tạo/xoá bảng và khôi phục dữ liệu';
    }

    // Cập nhật nút Xoá Bảng (chỉ Master Admin ở link gốc và đang ở bảng phụ)
    const canDeleteBoard = (!isDirectSharedRoom && currentRoomId !== DEFAULT_ROOM_ID && isAdmin);
    const btnDeleteBoard = document.getElementById('btn-menu-delete-board');
    if (btnDeleteBoard) btnDeleteBoard.style.display = canDeleteBoard ? '' : 'none';
    const btnSettingsDeleteBoard = document.getElementById('btn-settings-delete-board');
    if (btnSettingsDeleteBoard) btnSettingsDeleteBoard.style.display = canDeleteBoard ? '' : 'none';

    updateHeaderTitle();
  }

  function getEffectiveTitle() {
    const trimmed = String(currentCustomTitle || '').trim();
    return trimmed || DEFAULT_APP_TITLE;
  }

  function getTitleStorageKey() {
    return (currentRoomId === DEFAULT_ROOM_ID)
      ? STORAGE_KEYS.TITLE
      : `${STORAGE_KEYS.TITLE}_${currentRoomId}`;
  }

  function loadLocalCustomTitle() {
    try {
      const saved = localStorage.getItem(getTitleStorageKey());
      currentCustomTitle = saved ? String(saved).trim() : '';
    } catch (e) {
      currentCustomTitle = '';
    }
    updateHeaderTitle();
  }

  function saveLocalCustomTitle(titleVal) {
    try {
      const key = getTitleStorageKey();
      const clean = String(titleVal || '').trim();
      if (clean) {
        localStorage.setItem(key, clean);
      } else {
        localStorage.removeItem(key);
      }
    } catch (e) {}
  }

  function applyIncomingCustomTitle(docData) {
    if (!docData || typeof docData !== 'object') return;
    if (Object.prototype.hasOwnProperty.call(docData, 'customTitle')) {
      const incoming = String(docData.customTitle || '').trim();
      const normalized = (incoming === DEFAULT_APP_TITLE) ? '' : incoming;
      if (normalized !== currentCustomTitle) {
        currentCustomTitle = normalized;
        saveLocalCustomTitle(currentCustomTitle);
        updateHeaderTitle();
      }
    } else if (currentCustomTitle) {
      currentCustomTitle = '';
      saveLocalCustomTitle('');
      updateHeaderTitle();
    }
  }

  function updateHeaderTitle() {
    const titleEl = document.querySelector('.brand-title');
    const boardPill = document.getElementById('header-board-pill');
    const shareDesc = document.getElementById('settings-share-board-desc');
    const titleDesc = document.getElementById('settings-current-title-desc');
    const effectiveTitle = getEffectiveTitle();

    if (titleEl) {
      titleEl.textContent = effectiveTitle;
    }
    if (boardPill) {
      if (currentRoomId && currentRoomId !== DEFAULT_ROOM_ID) {
        boardPill.textContent = currentRoomName;
        boardPill.style.display = 'inline-flex';
      } else {
        boardPill.textContent = '';
        boardPill.style.display = 'none';
      }
    }
    if (shareDesc) {
      shareDesc.textContent = `Sao chép đường dẫn truy cập: ${currentRoomName}`;
    }
    if (titleDesc) {
      titleDesc.textContent = `Hiện tại: ${effectiveTitle}`;
    }
    document.title = (currentRoomId && currentRoomId !== DEFAULT_ROOM_ID)
      ? `${effectiveTitle} - ${currentRoomName}`
      : effectiveTitle;
  }

  function openEditTitleModal() {
    if (state.userRole !== 'admin') {
      showToast('Chỉ tài khoản Admin mới có quyền sửa tiêu đề!', 'warning');
      openAdminLoginModal();
      return;
    }
    const boardNameEl = document.getElementById('edit-title-board-name');
    const inp = document.getElementById('edit-title-input');
    if (boardNameEl) boardNameEl.textContent = currentRoomName;
    if (inp) inp.value = getEffectiveTitle();

    const modal = document.getElementById('edit-title-modal');
    if (modal) modal.classList.add('open');
    if (inp) {
      setTimeout(() => {
        inp.focus();
        inp.select();
      }, 120);
    }
  }

  function closeEditTitleModal() {
    const modal = document.getElementById('edit-title-modal');
    if (modal) modal.classList.remove('open');
  }

  function handleResetDefaultTitle() {
    const inp = document.getElementById('edit-title-input');
    if (inp) {
      inp.value = DEFAULT_APP_TITLE;
      inp.focus();
      inp.select();
    }
  }

  async function handleEditTitleSubmit(e) {
    e.preventDefault();
    if (state.userRole !== 'admin') {
      showToast('Chỉ tài khoản Admin mới có quyền sửa tiêu đề!', 'error');
      openAdminLoginModal();
      return;
    }

    const inp = document.getElementById('edit-title-input');
    const submitBtn = document.getElementById('btn-submit-edit-title');
    const rawTitle = (inp ? inp.value : '').trim();

    if (!rawTitle) {
      showToast('Vui lòng nhập tiêu đề!', 'warning');
      if (inp) inp.focus();
      return;
    }

    const normalized = (rawTitle === DEFAULT_APP_TITLE) ? '' : rawTitle.slice(0, 80);
    const effectiveTitle = normalized || DEFAULT_APP_TITLE;

    currentCustomTitle = normalized;
    saveLocalCustomTitle(currentCustomTitle);
    updateHeaderTitle();

    broadcastRealtimeSignal({
      type: 'UPDATE_TITLE',
      customTitle: currentCustomTitle
    });

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Đang lưu...';
    }

    try {
      if (firebaseDb) {
        const ref = bossDocRef();
        if (ref) {
          await ref.set({
            roomId: currentRoomId,
            roomName: currentRoomName,
            customTitle: currentCustomTitle,
            updatedAt: Date.now(),
            updatedBy: CLIENT_ID
          }, { merge: true });
        }
      }
      closeEditTitleModal();
      showToast(`Đã cập nhật tiêu đề: "${effectiveTitle}"`, 'success');
    } catch (err) {
      console.warn('⚠️ Lỗi lưu tiêu đề lên Firebase:', err);
      closeEditTitleModal();
      showToast('Đã cập nhật trên máy này nhưng chưa đồng bộ được Firebase: ' + err.message, 'warning');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Lưu Tiêu Đề';
      }
    }
  }

  function handleRoleBadgeClick() {
    if (state.userRole === 'admin') {
      switchTab('settings');
    } else {
      openAdminLoginModal();
    }
  }

  function openAdminLoginModal() {
    const inp = document.getElementById('admin-password-input');
    if (inp) inp.value = '';
    const modal = document.getElementById('admin-login-modal');
    if (modal) modal.classList.add('open');
    if (inp) setTimeout(() => inp.focus(), 150);
  }

  function closeAdminLoginModal() {
    const modal = document.getElementById('admin-login-modal');
    if (modal) modal.classList.remove('open');
  }

  function handleAdminLoginSubmit(e) {
    e.preventDefault();
    const inp = document.getElementById('admin-password-input');
    const entered = (inp ? inp.value : '').trim();

    if (entered === ADMIN_PASSWORD) {
      setRole('admin');
      closeAdminLoginModal();
      if (isDirectSharedRoom) {
        showToast(`Đăng nhập Admin thành công cho bảng [${currentRoomName}]!`, 'success');
      } else {
        showToast('Đăng nhập Admin thành công! Đã mở quyền quản trị.', 'success');
      }
    } else {
      showToast('Mật khẩu Admin không chính xác! Vui lòng thử lại.', 'error');
      if (inp) {
        inp.select();
        inp.focus();
      }
    }
  }

  function openAdminMenuModal() {
    const modal = document.getElementById('admin-menu-modal');
    if (modal) {
      modal.classList.add('open');
      const btnDeleteBoard = document.getElementById('btn-menu-delete-board');
      if (btnDeleteBoard) {
        btnDeleteBoard.style.display = (!isDirectSharedRoom && currentRoomId !== DEFAULT_ROOM_ID && state.userRole === 'admin') ? '' : 'none';
      }
    } else {
      switchTab('settings');
    }
  }

  function closeAdminMenuModal() {
    const modal = document.getElementById('admin-menu-modal');
    if (modal) modal.classList.remove('open');
  }

  function handleAdminLogout() {
    closeAdminMenuModal();
    setRole('user');
    switchTab('attendance');
    showToast('Đã đăng xuất Admin. Đang ở chế độ User.', 'info');
  }

  function openBackupModal() {
    if (state.userRole !== 'admin') {
      showToast('Chỉ tài khoản Admin mới có quyền xem sao lưu & khôi phục!', 'warning');
      openAdminLoginModal();
      return;
    }
    const modal = document.getElementById('backup-modal');
    if (modal) modal.classList.add('open');
    loadBackupsFromFirebase();
  }

  function closeBackupModal() {
    const modal = document.getElementById('backup-modal');
    if (modal) modal.classList.remove('open');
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

  function getCopySlugFromPath() {
    if (window.__CRM_COPY_SLUG__) {
      const s = sanitizeRoomSlug(window.__CRM_COPY_SLUG__);
      if (/^crm-diemdanh(\d+)$/i.test(s)) return s;
    }
    const m = String(window.location.pathname || '').match(/^\/crm-diemdanh(\d+)(?:\/|$)/i);
    if (m && parseInt(m[1], 10) >= 2) {
      return `crm-diemdanh${parseInt(m[1], 10)}`;
    }
    return null;
  }

  function parseCopyNumber(roomId) {
    const m = String(roomId || '').match(/^crm-diemdanh(\d+)$/i);
    return m ? parseInt(m[1], 10) : null;
  }

  function getAppBaseUrl() {
    const hasValidOrigin = Boolean(window.location.origin && window.location.origin !== 'null');
    if (!hasValidOrigin) {
      return 'https://leevu221-lang.github.io/crm-diemdanh/';
    }
    const origin = window.location.origin;
    let pathname = String(window.location.pathname || '/');
    if (/^\/crm-diemdanh\d+(?:\/|$)/i.test(pathname)) {
      pathname = '/crm-diemdanh/';
    } else {
      pathname = pathname.replace(/\/index\.html$/i, '/');
      if (!pathname.endsWith('/')) {
        pathname += '/';
      }
    }
    return `${origin}${pathname}`;
  }

  function getCopyPublicUrl(copyNum) {
    return `${getAppBaseUrl()}?room=${encodeURIComponent(`crm-diemdanh${copyNum}`)}`;
  }

  function getShareUrlForRoom(roomId) {
    const copyNum = parseCopyNumber(roomId);
    if (copyNum && copyNum >= 2) {
      return getCopyPublicUrl(copyNum);
    }
    const base = getAppBaseUrl();
    if (!roomId || roomId === DEFAULT_ROOM_ID) {
      return base;
    }
    return `${base}?room=${encodeURIComponent(roomId)}`;
  }

  function getNextCopyNumber() {
    let maxNum = 1;
    roomsList.forEach(r => {
      const n = parseCopyNumber(r.id);
      if (n && n > maxNum) maxNum = n;
    });
    if (typeof registryMaxCopyNumber === 'number' && registryMaxCopyNumber > maxNum) {
      maxNum = registryMaxCopyNumber;
    }
    return maxNum + 1;
  }

  const initialParams = new URLSearchParams(window.location.search);
  const initialCopySlug = getCopySlugFromPath();
  const initialRoomRaw = initialCopySlug || initialParams.get('room') || initialParams.get('board') || initialParams.get('group');
  const isDirectSharedRoom = Boolean(initialRoomRaw && sanitizeRoomSlug(initialRoomRaw) !== DEFAULT_ROOM_ID);

  function getRoomIdFromUrl() {
    // 1. Nếu mở bằng Link Bản Sao (/crm-diemdanh2/, /crm-diemdanh3/...):
    const copySlug = getCopySlugFromPath();
    if (copySlug) {
      return copySlug;
    }

    const params = new URLSearchParams(window.location.search);
    const raw = params.get('room') || params.get('board') || params.get('group');

    // 2. Nếu mở bằng Link Chia Sẻ (có ?room=...):
    if (raw) {
      const slug = sanitizeRoomSlug(raw);
      if (slug && slug !== DEFAULT_ROOM_ID) {
        return slug;
      }
    }

    // 3. Nếu gõ Link Gốc (không có ?room=...):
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
        if (typeof data.maxCopyNumber === 'number' && data.maxCopyNumber > registryMaxCopyNumber) {
          registryMaxCopyNumber = data.maxCopyNumber;
        }
        if (Array.isArray(data.rooms) && data.rooms.length > 0) {
          const merged = [...data.rooms];
          if (!merged.some(r => r.id === DEFAULT_ROOM_ID)) {
            merged.unshift({ id: DEFAULT_ROOM_ID, name: DEFAULT_ROOM_NAME, createdAt: 0 });
          }
          roomsList = merged;
          localStorage.setItem(STORAGE_KEYS.ROOMS_REGISTRY, JSON.stringify(roomsList));
        }
      } else {
        roomsList = [{ id: DEFAULT_ROOM_ID, name: DEFAULT_ROOM_NAME, createdAt: 0 }];
        ref.set({ rooms: roomsList, updatedAt: Date.now() }, { merge: true });
      }

      ensureCurrentRoomRegistered();
      updateBoardSelectDropdown();
      updateCloneSitePreviewUI();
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
      const copyNum = parseCopyNumber(currentRoomId);
      const prettyName = copyNum
        ? `Bản sao ${copyNum}`
        : currentRoomId
            .split('-')
            .map(w => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' ');
      const newRoom = {
        id: currentRoomId,
        name: prettyName,
        ...(copyNum ? { isCopy: true, copyNumber: copyNum } : {}),
        createdAt: Date.now()
      };
      roomsList.push(newRoom);
      currentRoomName = prettyName;
      if (firebaseDb && !copyNum) {
        roomsRegistryRef().set({ rooms: roomsList, updatedAt: Date.now() }, { merge: true });
      }
      localStorage.setItem(STORAGE_KEYS.ROOMS_REGISTRY, JSON.stringify(roomsList));
    } else {
      currentRoomName = exists.name;
    }
  }

  function updateBoardSelectDropdown() {
    const selects = [
      document.getElementById('board-select'),
      document.getElementById('settings-board-select')
    ].filter(Boolean);

    const prevValue = currentRoomId;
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

    selects.forEach(select => {
      select.innerHTML = '';
      visibleRooms.forEach(r => {
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = r.name.replace(/^📌\s*/, '');
        select.appendChild(opt);
      });
      select.value = prevValue;

      if (isDirectSharedRoom) {
        select.disabled = true;
        select.title = `Bạn đang là Admin của bảng: ${currentRoomName}`;
      } else {
        select.disabled = false;
        select.title = 'Chọn bảng điểm danh để làm việc';
      }
    });

    const canDeleteBoard = (!isDirectSharedRoom && currentRoomId !== DEFAULT_ROOM_ID && isAdmin);
    const btnDeleteBoard = document.getElementById('btn-menu-delete-board');
    if (btnDeleteBoard) btnDeleteBoard.style.display = canDeleteBoard ? '' : 'none';
    const btnSettingsDeleteBoard = document.getElementById('btn-settings-delete-board');
    if (btnSettingsDeleteBoard) btnSettingsDeleteBoard.style.display = canDeleteBoard ? '' : 'none';

    updateHeaderTitle();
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

    loadLocalCustomTitle();
    updateBoardSelectDropdown();
    updateHeaderTitle();

    // 1. Tải dữ liệu cục bộ của bảng này
    loadLocalFallbackData();

    // 2. Chuyển Realtime Listener sang bảng này
    initFirestoreSync();

    showToast(`📋 Đã mở: ${currentRoomName}`, 'info');
  }

  function openCreateBoardModal() {
    if (state.userRole !== 'admin') {
      showToast('🔒 Chỉ tài khoản Admin mới có quyền tạo bảng mới. Vui lòng đăng nhập Admin!', 'warning');
      openAdminLoginModal();
      return;
    }
    const nameInp = document.getElementById('board-name-input');
    const idInp = document.getElementById('board-id-input');
    const previewEl = document.getElementById('board-url-preview');
    if (nameInp) nameInp.value = '';
    if (idInp) {
      idInp.value = '';
      delete idInp.dataset.manual;
    }
    if (previewEl) previewEl.textContent = '...?room=';
    document.getElementById('create-board-modal').classList.add('open');
    if (nameInp) setTimeout(() => nameInp.focus(), 150);
  }

  function closeCreateBoardModal() {
    document.getElementById('create-board-modal').classList.remove('open');
  }

  async function handleCreateBoardSubmit(e) {
    e.preventDefault();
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
      createdBy: state.userRole
    };

    roomsList.push(newRoomObj);
    localStorage.setItem(STORAGE_KEYS.ROOMS_REGISTRY, JSON.stringify(roomsList));

    if (firebaseDb) {
      try {
        await roomsRegistryRef().set({ rooms: roomsList, updatedAt: Date.now() }, { merge: true });
        await firebaseDb.collection(FIRESTORE_COLLECTION).doc(`room_${boardId}`).set({
          roomId: boardId,
          roomName: boardName,
          bossListJson: JSON.stringify(initialBossList),
          bossList: initialBossList,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          updatedBy: CLIENT_ID,
          author: state.userRole
        });
      } catch (err) {
        console.warn('Lỗi ghi bảng mới lên Firebase:', err);
      }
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

    const fullUrl = getShareUrlForRoom(currentRoomId);

    if (inputEl) inputEl.value = fullUrl;

    if (noteEl) {
      if (currentRoomId === DEFAULT_ROOM_ID) {
        noteEl.innerHTML = `
          <div><strong>Link Chính (Master):</strong> Dành cho Quản trị viên (Admin) xem và quản lý tất cả các bảng.</div>
          <div style="margin-top:6px;">Nếu muốn gửi link cho nhóm khác điểm danh mà không cho xem Link Chính, hãy tạo <strong>Bảng Mới</strong> rồi chia sẻ link bảng đó.</div>
        `;
        noteEl.className = 'info-banner warning';
      } else {
        noteEl.innerHTML = `
          <div><strong>Link chia sẻ độc lập:</strong> Người nhận chỉ xem và điểm danh bảng <strong>${escapeHtml(currentRoomName)}</strong>.</div>
          <div style="margin-top:6px;">Người nhận không xem được Link Chính hay các bảng khác và không cần mật khẩu để điểm danh.</div>
        `;
        noteEl.className = 'info-banner success';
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
    if (state.userRole !== 'admin') {
      showToast('🔒 Chỉ tài khoản Admin mới có quyền xoá bảng!', 'warning');
      return;
    }

    if (currentRoomId === DEFAULT_ROOM_ID) {
      showToast('⚠️ Không thể xoá Bảng Chính mặc định của hệ thống!', 'error');
      return;
    }

    if (!confirm(`Bạn có chắc chắn muốn XOÁ bảng "${currentRoomName}"?\n\nToàn bộ danh sách BOSS của bảng này sẽ bị gỡ bỏ khỏi hệ thống.`)) {
      return;
    }

    const deleteTargetId = currentRoomId;
    const deleteTargetName = currentRoomName;

    roomsList = roomsList.filter(r => r.id !== deleteTargetId);
    localStorage.setItem(STORAGE_KEYS.ROOMS_REGISTRY, JSON.stringify(roomsList));

    if (firebaseDb) {
      try {
        await roomsRegistryRef().set({ rooms: roomsList, updatedAt: Date.now() }, { merge: true });
      } catch (e) {
        console.warn('Lỗi cập nhật rooms registry:', e);
      }
    }

    closeAdminMenuModal();
    showToast(`🗑️ Đã xoá bảng "${deleteTargetName}"!`, 'info');

    switchRoom(DEFAULT_ROOM_ID);
  }

  // ==========================================================================
  // 5B. TẠO BẢN SAO ĐỘC LẬP TỰ ĐỘNG TĂNG SỐ (CHỈ ADMIN: crm-diemdanh2, crm-diemdanh3...)
  // ==========================================================================
  function updateCloneSitePreviewUI() {
    const nextNum = getNextCopyNumber();
    const nextUrl = getCopyPublicUrl(nextNum);

    const previewInp = document.getElementById('clone-next-url-input');
    if (previewInp) previewInp.value = nextUrl;

    const settingsDesc = document.getElementById('settings-next-copy-desc');
    if (settingsDesc) {
      settingsDesc.textContent = `Bản sao tiếp theo: ${nextUrl}`;
    }

    const modal = document.getElementById('clone-site-modal');
    if (modal && modal.classList.contains('open')) {
      renderCloneItemsList();
    }
  }

  function renderCloneItemsList() {
    const section = document.getElementById('clone-list-section');
    const container = document.getElementById('clone-items-list');
    if (!section || !container) return;

    const copies = roomsList
      .filter(r => parseCopyNumber(r.id) !== null)
      .sort((a, b) => (parseCopyNumber(a.id) || 0) - (parseCopyNumber(b.id) || 0));

    if (copies.length === 0) {
      section.style.display = 'none';
      container.innerHTML = '';
      return;
    }

    section.style.display = 'block';
    container.innerHTML = '';

    copies.forEach(cp => {
      const copyNum = parseCopyNumber(cp.id);
      const copyUrl = getCopyPublicUrl(copyNum);
      const card = document.createElement('div');
      card.className = 'clone-item-card';
      card.innerHTML = `
        <div class="clone-item-info">
          <div class="clone-item-name">${escapeHtml(cp.name || `Bản sao ${copyNum}`)}</div>
          <div class="clone-item-url">${escapeHtml(copyUrl)}</div>
        </div>
        <div class="clone-item-actions">
          <button type="button" class="btn btn-primary btn-copy-clone-item">Copy</button>
          <a class="btn btn-secondary" href="${escapeHtml(copyUrl)}" target="_blank" rel="noopener">Mở</a>
          <button type="button" class="btn btn-danger-outline btn-delete-clone-item">Xoá</button>
        </div>
      `;

      card.querySelector('.btn-copy-clone-item').addEventListener('click', () => {
        copyToClipboard(copyUrl, null, true);
        showToast(`Đã sao chép link: ${copyUrl}`, 'success');
      });

      card.querySelector('.btn-delete-clone-item').addEventListener('click', () => {
        deleteCloneCopy(cp);
      });

      container.appendChild(card);
    });
  }

  function openCloneSiteModal() {
    if (state.userRole !== 'admin') {
      showToast('Chỉ tài khoản Admin mới có quyền tạo bản sao!', 'warning');
      openAdminLoginModal();
      return;
    }
    if (isDirectSharedRoom) {
      showToast('Chỉ Admin ở trang gốc mới có quyền tạo bản sao mới!', 'warning');
      return;
    }

    const nextNum = getNextCopyNumber();
    const previewInp = document.getElementById('clone-next-url-input');
    const nameInp = document.getElementById('clone-name-input');
    const resultBox = document.getElementById('clone-result-box');

    if (previewInp) previewInp.value = getCopyPublicUrl(nextNum);
    if (nameInp) {
      nameInp.value = '';
      nameInp.placeholder = `Mặc định: Bản sao ${nextNum}`;
    }
    if (resultBox) resultBox.style.display = 'none';

    const defaultRadio = document.querySelector('input[name="clone-init-type"][value="clone"]');
    if (defaultRadio) defaultRadio.checked = true;

    renderCloneItemsList();

    const modal = document.getElementById('clone-site-modal');
    if (modal) modal.classList.add('open');
  }

  function closeCloneSiteModal() {
    const modal = document.getElementById('clone-site-modal');
    if (modal) modal.classList.remove('open');
  }

  async function handleCloneSiteSubmit(e) {
    e.preventDefault();
    if (state.userRole !== 'admin') {
      showToast('Chỉ tài khoản Admin mới có quyền tạo bản sao!', 'error');
      openAdminLoginModal();
      return;
    }
    if (isDirectSharedRoom) {
      showToast('Chỉ Admin ở trang gốc mới có quyền tạo bản sao mới!', 'warning');
      return;
    }

    const submitBtn = document.getElementById('btn-submit-clone-site');
    const nameInp = document.getElementById('clone-name-input');
    const initTypeEl = document.querySelector('input[name="clone-init-type"]:checked');
    const initType = initTypeEl ? initTypeEl.value : 'clone';

    const customName = (nameInp ? nameInp.value : '').trim();
    const initialBossList = (initType === 'clone')
      ? JSON.parse(JSON.stringify(state.bossList || [])).map((b, idx) => ({
          row: b.row || (idx + 2),
          rows: [b.row || (idx + 2)],
          stt: idx + 1,
          name: b.name,
          isChecked: false,
          checkTime: '',
          tag: b.tag || extractTag(b.name)
        }))
      : [];

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Đang tạo bản sao...';
    }

    try {
      let copyNum = getNextCopyNumber();
      let copyId = `crm-diemdanh${copyNum}`;
      let copyName = customName || `Bản sao ${copyNum}`;

      if (firebaseDb) {
        // Transaction đảm bảo số thứ tự tăng liên tục (2, 3, 4...) không bị trùng kể cả khi nhiều Admin bấm cùng lúc
        const regRef = roomsRegistryRef();
        const reserved = await firebaseDb.runTransaction(async (transaction) => {
          const regDoc = await transaction.get(regRef);
          const regData = regDoc.exists ? regDoc.data() : {};
          const existingRooms = Array.isArray(regData.rooms) ? [...regData.rooms] : [...roomsList];
          if (!existingRooms.some(r => r.id === DEFAULT_ROOM_ID)) {
            existingRooms.unshift({ id: DEFAULT_ROOM_ID, name: DEFAULT_ROOM_NAME, createdAt: 0 });
          }

          let maxN = typeof regData.maxCopyNumber === 'number' ? regData.maxCopyNumber : 1;
          existingRooms.forEach(r => {
            const n = parseCopyNumber(r.id);
            if (n && n > maxN) maxN = n;
          });
          if (registryMaxCopyNumber > maxN) maxN = registryMaxCopyNumber;

          const nextN = maxN + 1;
          const nextId = `crm-diemdanh${nextN}`;
          const nextName = customName || `Bản sao ${nextN}`;

          existingRooms.push({
            id: nextId,
            name: nextName,
            isCopy: true,
            copyNumber: nextN,
            createdAt: Date.now(),
            createdBy: state.userRole
          });

          transaction.set(regRef, {
            rooms: existingRooms,
            maxCopyNumber: nextN,
            updatedAt: Date.now()
          }, { merge: true });

          return { nextN, nextId, nextName, existingRooms };
        });

        copyNum = reserved.nextN;
        copyId = reserved.nextId;
        copyName = reserved.nextName;
        registryMaxCopyNumber = copyNum;
        roomsList = reserved.existingRooms;
        localStorage.setItem(STORAGE_KEYS.ROOMS_REGISTRY, JSON.stringify(roomsList));

        await firebaseDb.collection(FIRESTORE_COLLECTION).doc(`room_${copyId}`).set({
          roomId: copyId,
          roomName: copyName,
          isCopy: true,
          copyNumber: copyNum,
          bossListJson: JSON.stringify(initialBossList),
          bossList: initialBossList,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          updatedBy: CLIENT_ID,
          author: state.userRole
        });
      } else {
        registryMaxCopyNumber = copyNum;
        roomsList.push({
          id: copyId,
          name: copyName,
          isCopy: true,
          copyNumber: copyNum,
          createdAt: Date.now(),
          createdBy: state.userRole
        });
        localStorage.setItem(STORAGE_KEYS.ROOMS_REGISTRY, JSON.stringify(roomsList));
      }

      const createdUrl = getCopyPublicUrl(copyNum);

      // Hiển thị hộp kết quả với nút Copy & Mở ngay
      const resultBox = document.getElementById('clone-result-box');
      const createdUrlInp = document.getElementById('clone-created-url-input');
      const openLink = document.getElementById('btn-open-created-clone-url');
      if (createdUrlInp) createdUrlInp.value = createdUrl;
      if (openLink) openLink.href = createdUrl;
      if (resultBox) resultBox.style.display = 'block';

      if (nameInp) {
        nameInp.value = '';
        nameInp.placeholder = `Mặc định: Bản sao ${getNextCopyNumber()}`;
      }

      updateBoardSelectDropdown();
      updateCloneSitePreviewUI();
      renderCloneItemsList();

      showToast(`Đã tạo bản sao thành công: ${createdUrl}`, 'success');
    } catch (err) {
      console.error('Lỗi tạo bản sao:', err);
      showToast('Không thể tạo bản sao: ' + err.message, 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Tạo Bản Sao Ngay';
      }
    }
  }

  async function deleteCloneCopy(copyObj) {
    if (state.userRole !== 'admin' || isDirectSharedRoom || !copyObj) return;
    const copyNum = parseCopyNumber(copyObj.id);
    const copyUrl = getCopyPublicUrl(copyNum);

    if (!confirm(`Bạn có chắc muốn XOÁ "${copyObj.name || copyObj.id}" (${copyUrl}) khỏi danh sách bản sao?`)) {
      return;
    }

    roomsList = roomsList.filter(r => r.id !== copyObj.id);
    localStorage.setItem(STORAGE_KEYS.ROOMS_REGISTRY, JSON.stringify(roomsList));

    if (firebaseDb) {
      try {
        await roomsRegistryRef().set({
          rooms: roomsList,
          maxCopyNumber: registryMaxCopyNumber,
          updatedAt: Date.now()
        }, { merge: true });
      } catch (e) {
        console.warn('Lỗi xoá bản sao khỏi registry:', e);
      }
    }

    if (currentRoomId === copyObj.id) {
      switchRoom(DEFAULT_ROOM_ID);
    }

    updateBoardSelectDropdown();
    renderCloneItemsList();
    updateCloneSitePreviewUI();
    showToast(`Đã xoá bản sao "${copyObj.name || copyObj.id}"!`, 'info');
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

    document.body.classList.toggle('is-shared-room', isDirectSharedRoom);
    setupClock();
    currentRoomId = getRoomIdFromUrl();
    loadLocalCustomTitle();
    initRole();
    initRealtimeChannel();
    initFirebase();
    initRoomsRegistry();
    updateRoleUI();
    updateCloneSitePreviewUI();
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
        state.bossList = JSON.parse(savedBoss);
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

    if (payload.type === 'TOGGLE') {
      const item = findBossItem(activeList, payload.row, payload.boss);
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
    } else if (payload.type === 'UPDATE_TITLE') {
      const incoming = String(payload.customTitle || '').trim();
      const normalized = (incoming === DEFAULT_APP_TITLE) ? '' : incoming;
      if (normalized !== currentCustomTitle) {
        currentCustomTitle = normalized;
        saveLocalCustomTitle(currentCustomTitle);
        updateHeaderTitle();
      }
      return;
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
      if (icon) icon.innerHTML = isChecked ? SVG_ICONS.checkDone : SVG_ICONS.checkPending;
      const text = btn.querySelector('.check-text');
      if (text) text.textContent = isChecked ? 'Đã Check' : 'Chưa Check';
    }

    const timeBadge = tr.querySelector('.time-badge');
    if (timeBadge) {
      const displayTime = isChecked && item.checkTime ? formatDisplayCheckTime(item.checkTime) : '';
      timeBadge.className = `time-badge ${displayTime ? 'has-time' : 'no-time'}`;
      timeBadge.innerHTML = formatTimeBadgeHtml(item.checkTime, isChecked);
      timeBadge.title = displayTime || 'Chưa điểm danh';
    }

    const delBtn = tr.querySelector('.btn-delete-row');
    if (delBtn) {
      delBtn.style.display = (state.userRole === 'admin') ? '' : 'none';
    }

    return true;
  }

  // ==========================================================================
  // 8. ĐIỂM DANH: TOGGLE, CHECK ALL, UNCHECK ALL
  // ==========================================================================
  // Tìm Boss: ƯU TIÊN khớp tên chính xác, chỉ dùng số dòng khi không có tên.
  // (Trước đây dùng find() với điều kiện OR -> Boss khác có "rows" trùng số dòng
  //  bị chọn nhầm, ví dụ bấm "H.Anh_35539" (row 19) lại toggle "Khắc_30653" (rows [18,19,22]))
  function findBossItem(list, rowNumber, bossName) {
    if (!Array.isArray(list)) return null;
    if (bossName) {
      const exact = list.find(i => i.name === bossName);
      if (exact) return exact;
      const norm = String(bossName).normalize('NFC').trim().toLowerCase();
      const loose = list.find(i => String(i.name || '').normalize('NFC').trim().toLowerCase() === norm);
      if (loose) return loose;
    }
    if (rowNumber === undefined || rowNumber === null || rowNumber === '') return null;
    const rowStr = String(rowNumber);
    return list.find(i => String(i.row) === rowStr) ||
      list.find(i => Array.isArray(i.rows) && i.rows.map(String).includes(rowStr)) ||
      null;
  }

  function toggleCheck(rowNumber, bossName) {
    const activeList = getActiveList();
    const item = findBossItem(activeList, rowNumber, bossName);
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

  function promptCheckAll() {
    const activeList = getActiveList();
    if (activeList.length === 0) {
      showToast('Danh sách BOSS hiện đang trống!', 'info');
      return;
    }

    const uncheckedCount = activeList.filter(item => !item.isChecked).length;
    const totalCount = activeList.length;
    const modal = document.getElementById('check-all-modal');

    if (modal) {
      const summaryEl = document.getElementById('check-all-summary');
      if (summaryEl) {
        summaryEl.textContent = `${currentRoomName} • ${uncheckedCount}/${totalCount} BOSS đang Chưa Check`;
      }
      modal.classList.add('open');
      const cancelBtn = document.getElementById('btn-cancel-check-all');
      if (cancelBtn) cancelBtn.focus();
      return;
    }

    // Dự phòng nếu DOM modal không có sẵn
    if (!confirm(`Bạn có chắc chắn muốn CHECK TẤT CẢ danh sách BOSS (${uncheckedCount}/${totalCount} chưa check) của "${currentRoomName}" không?`)) {
      return;
    }
    executeCheckAll();
  }

  function closeCheckAllModal() {
    const modal = document.getElementById('check-all-modal');
    if (modal) modal.classList.remove('open');
  }

  function confirmCheckAll() {
    closeCheckAllModal();
    executeCheckAll();
  }

  function checkAll() {
    promptCheckAll();
  }

  function executeCheckAll() {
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
        timestamp: Date.now()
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

  function promptUncheckAll() {
    const activeList = getActiveList();
    if (activeList.length === 0) {
      showToast('Danh sách BOSS hiện đang trống!', 'info');
      return;
    }

    const checkedCount = activeList.filter(item => item.isChecked).length;
    const totalCount = activeList.length;
    const modal = document.getElementById('uncheck-all-modal');

    if (modal) {
      const summaryEl = document.getElementById('uncheck-all-summary');
      if (summaryEl) {
        summaryEl.textContent = `${currentRoomName} • ${checkedCount}/${totalCount} BOSS đang Đã Check`;
      }
      modal.classList.add('open');
      const cancelBtn = document.getElementById('btn-cancel-uncheck-all');
      if (cancelBtn) cancelBtn.focus();
      return;
    }

    // Dự phòng nếu DOM modal không có sẵn
    if (!confirm(`Bạn có chắc chắn muốn BỎ CHECK toàn bộ danh sách BOSS (${checkedCount}/${totalCount} đã check) của "${currentRoomName}" không?`)) {
      return;
    }
    executeUncheckAll();
  }

  function closeUncheckAllModal() {
    const modal = document.getElementById('uncheck-all-modal');
    if (modal) modal.classList.remove('open');
  }

  function confirmUncheckAll() {
    closeUncheckAllModal();
    executeUncheckAll();
  }

  function uncheckAll() {
    promptUncheckAll();
  }

  function executeUncheckAll() {
    const activeList = getActiveList();
    if (activeList.length === 0) return;

    activeList.forEach(item => {
      item.isChecked = false;
      item.checkTime = '';
      updateRowInDom(item);
      pendingSyncQueue.set(item.name, {
        isChecked: false,
        checkTime: '',
        timestamp: Date.now()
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

  function captureAttendanceSnapshot() {
    if (!window.AttendanceSnapshot) {
      showToast('Không thể khởi tạo trình chụp ảnh. Vui lòng tải lại trang.', 'error');
      return;
    }

    const activeList = getActiveList();
    if (activeList.length === 0) {
      showToast('Danh sách BOSS hiện đang trống, không có dữ liệu để chụp ảnh!', 'info');
      return;
    }

    const searchInput = document.getElementById('search-input');
    const rawKeyword = searchInput ? searchInput.value.trim() : '';
    const searchTerm = rawKeyword.toLowerCase();

    const filtered = searchTerm
      ? activeList.filter(item => {
          const matchName = String(item.name || '').toLowerCase().includes(searchTerm);
          const matchTag = extractTag(item.name).toLowerCase().includes(searchTerm);
          return matchName || matchTag;
        })
      : activeList;

    if (filtered.length === 0) {
      showToast('Không có Boss phù hợp với từ khoá tìm kiếm để chụp ảnh!', 'info');
      return;
    }

    const activeTitle = getEffectiveTitle();
    window.AttendanceSnapshot.captureAndPreview({
      items: filtered,
      title: activeTitle.toUpperCase(),
      subtitle: currentRoomName || DEFAULT_ROOM_NAME,
      nameColumnLabel: 'BOSS',
      filterKeyword: rawKeyword,
      roomSlug: currentRoomId || 'bang-chinh',
      footerLabel: `${activeTitle} · Đồng bộ thời gian thực`,
      formatTime: formatDisplayCheckTime
    }, showToast);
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
    const weekdays = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

    function update() {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const ss = String(now.getSeconds()).padStart(2, '0');
      const timeStr = `${hh}:${mm}:${ss}`;

      const dayName = weekdays[now.getDay()];
      const dd = String(now.getDate()).padStart(2, '0');
      const mo = String(now.getMonth() + 1).padStart(2, '0');
      const yy = now.getFullYear();
      const dateOnlyStr = `${dd}/${mo}/${yy}`;
      const dateStr = `${dayName}, ${dateOnlyStr}`;

      document.querySelectorAll('.js-clock-time').forEach(el => {
        el.textContent = timeStr;
      });
      document.querySelectorAll('.js-clock-weekday').forEach(el => {
        el.textContent = dayName;
      });
      document.querySelectorAll('.js-clock-date-num').forEach(el => {
        el.textContent = dateOnlyStr;
      });
      document.querySelectorAll('.js-clock-date').forEach(el => {
        el.textContent = dateStr;
      });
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
    const isAdmin = (state.userRole === 'admin');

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
            <div class="empty-icon" aria-hidden="true">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
            </div>
            <h3>Bảng "${escapeHtml(currentRoomName)}" chưa có Boss nào</h3>
            <p>${isAdmin
              ? 'Bấm nút <strong>Thêm Boss</strong> ở phía trên để thêm danh sách Boss cho bảng này.'
              : 'Admin chưa thêm danh sách Boss vào bảng này.'}</p>
          `;
        } else {
          emptyState.innerHTML = `
            <div class="empty-icon" aria-hidden="true">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
            </div>
            <h3>Không tìm thấy Boss phù hợp</h3>
            <p>Thử tìm kiếm với từ khoá khác hoặc xoá bộ lọc tìm kiếm.</p>
          `;
        }
      }
      if (table) table.style.display = 'none';
      tbody.innerHTML = '';
      return;
    }

    if (emptyState) emptyState.style.display = 'none';
    if (table) table.style.display = '';

    // KIỂM TRA NẾU CẤU TRÚC DANH SÁCH KHÔNG ĐỔI -> CHỈ CẬP NHẬT TỪNG DÒNG (DIFFING)
    const existingRows = tbody.querySelectorAll('tr[data-boss]');
    if (existingRows.length === filtered.length) {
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
      const displayTime = isChecked && item.checkTime ? formatDisplayCheckTime(item.checkTime) : '';
      const rowNum = item.row || (index + 2);

      const tr = document.createElement('tr');
      tr.setAttribute('data-boss', item.name);
      tr.setAttribute('data-row', rowNum);
      if (isChecked) {
        tr.classList.add('row-checked');
      }

      tr.innerHTML = `
        <td class="col-stt"><span class="stt-badge">${item.stt || (index + 1)}</span></td>
        <td class="col-boss member-cell">
          <span class="boss-name-text">${escapeHtml(item.name)}</span>
        </td>
        <td class="col-check">
          <button type="button" class="btn-check-toggle ${isChecked ? 'checked' : 'unchecked'}" data-row="${rowNum}" data-boss="${escapeHtml(item.name)}">
            <span class="check-icon">${isChecked ? SVG_ICONS.checkDone : SVG_ICONS.checkPending}</span>
            <span class="check-text">${isChecked ? 'Đã Check' : 'Chưa Check'}</span>
          </button>
        </td>
        <td class="col-time">
          <div class="time-cell-inner">
            <span class="time-badge ${displayTime ? 'has-time' : 'no-time'}" title="${escapeHtml(displayTime || 'Chưa điểm danh')}">
              ${formatTimeBadgeHtml(item.checkTime, isChecked)}
            </span>
            <button type="button" class="btn-delete-row admin-only" style="display:${isAdmin ? '' : 'none'};" data-row="${rowNum}" data-boss="${escapeHtml(item.name)}" title="Xoá Boss ${escapeHtml(item.name)}" aria-label="Xoá ${escapeHtml(item.name)}">${SVG_ICONS.trash}<span>Xoá</span></button>
          </div>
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
  // 14. ADMIN TOÀN QUYỀN THÊM / XOÁ BOSS (LƯU LÊN FIREBASE & BACKUP)
  // ==========================================================================
  // 14. THÊM / DÁN DANH SÁCH BOSS (HỖ TRỢ DÁN HÀNG LOẠT TỪ SHEETS / EXCEL / ZALO)
  // ==========================================================================
  function parseBossLines(text) {
    if (!text) return [];
    return text
      .split(/[\r\n,;]+/)
      .map(line => line.trim())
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

    const uniqueSet = new Set(lines);
    const isDedup = chkDedup ? chkDedup.checked : true;

    if (lines.length === 1) {
      previewEl.textContent = `Đã nhận diện 1 Boss: ${lines[0]}`;
      previewEl.style.color = '#16A34A';
    } else {
      if (isDedup && uniqueSet.size < lines.length) {
        previewEl.textContent = `Đã nhận diện ${lines.length} dòng → gộp thành ${uniqueSet.size} Boss duy nhất`;
        previewEl.style.color = '#2563EB';
      } else {
        previewEl.textContent = `Đã nhận diện ${lines.length} Boss`;
        previewEl.style.color = '#2563EB';
      }
    }
  }

  function openAddModal() {
    if (state.userRole !== 'admin') {
      openAdminLoginModal();
      return;
    }
    document.getElementById('member-form').reset();
    const previewEl = document.getElementById('paste-preview-meta');
    if (previewEl) previewEl.textContent = '';
    document.getElementById('modal-title').textContent = `Thêm / Dán Danh Sách Boss (${currentRoomName})`;
    document.getElementById('member-modal').classList.add('open');
    const inp = document.getElementById('member-name');
    if (inp) setTimeout(() => inp.focus(), 150);
  }

  function closeModal() {
    document.getElementById('member-modal').classList.remove('open');
  }

  async function handleSaveMember(e) {
    e.preventDefault();
    if (state.userRole !== 'admin') {
      showToast('⚠️ Chỉ tài khoản Admin mới có quyền thêm Boss!', 'error');
      openAdminLoginModal();
      return;
    }

    const textarea = document.getElementById('member-name');
    const rawText = (textarea ? textarea.value : '').trim();
    const lines = parseBossLines(rawText);

    if (lines.length === 0) {
      showToast('⚠️ Vui lòng nhập hoặc dán ít nhất 1 Boss!', 'warning');
      return;
    }

    const chkDedup = document.getElementById('chk-dedup-boss');
    const isDedup = chkDedup ? chkDedup.checked : true;
    const addMode = document.querySelector('input[name="add-mode"]:checked')?.value || 'append';
    const isReplace = (addMode === 'replace');

    if (isReplace) {
      if (!confirm(`⚠️ CẢNH BÁO THAY THẾ:\nBạn có chắc muốn THAY THẾ TOÀN BỘ danh sách Boss của bảng [${currentRoomName}] bằng danh sách mới (${lines.length} dòng)?\n\nDữ liệu cũ sẽ được lưu bản sao lưu vĩnh viễn trước khi thay thế.`)) {
        return;
      }
    }

    // 1. Nhóm và lọc dữ liệu
    const parsedEntries = [];
    const rowGroupMap = new Map();

    lines.forEach((bossName, index) => {
      if (isDedup) {
        if (!rowGroupMap.has(bossName)) {
          rowGroupMap.set(bossName, [index + 2]);
          parsedEntries.push(bossName);
        } else {
          rowGroupMap.get(bossName).push(index + 2);
        }
      } else {
        parsedEntries.push(bossName);
      }
    });

    const activeList = isReplace ? [] : [...state.bossList];
    let startRow = activeList.length >= 1 ? (Math.max(...activeList.map(i => i.row || 0)) + 1) : 2;

    const newBossList = [];
    parsedEntries.forEach((bossName) => {
      if (!isReplace && isDedup && activeList.some(b => b.name === bossName)) {
        return;
      }

      // Mỗi Boss mới chỉ có đúng 1 dòng riêng (không dùng chỉ số dòng trong ô dán,
      // tránh trùng "rows" với Boss khác đã có trong bảng)
      const newBoss = {
        row: startRow,
        rows: [startRow],
        stt: 0,
        name: bossName,
        isChecked: false,
        checkTime: '',
        tag: extractTag(bossName)
      };
      startRow++;
      newBossList.push(newBoss);
    });

    if (newBossList.length === 0 && !isReplace) {
      showToast('⚠️ Toàn bộ Boss trong danh sách dán vào đã có sẵn trong bảng!', 'info');
      closeModal();
      return;
    }

    const finalBossList = isReplace ? newBossList : [...activeList, ...newBossList];
    finalBossList.forEach((b, idx) => {
      b.stt = idx + 1;
    });

    // 2. Cập nhật state cục bộ
    state.bossList = finalBossList;
    saveLocalFallback();
    closeModal();
    renderTabs();
    renderTable();
    updateStats();

    // 3. Thông báo cho người dùng
    const countMsg = isReplace 
      ? `Đã thay thế toàn bộ bằng ${finalBossList.length} Boss mới!` 
      : `Đã thêm thành công ${newBossList.length} Boss mới vào bảng!`;
    showToast(`🎉 ${countMsg}`, 'success');

    // 4. Lưu trực tiếp lên Firebase Cloud Firestore
    saveBossListToFirebase(finalBossList, {
      type: isReplace ? 'REPLACE_ALL' : 'BATCH_ADD',
      count: finalBossList.length,
      author: state.userRole
    });

    // 5. Lưu bản backup vĩnh viễn
    createBackupInFirebase(`Admin ${isReplace ? 'thay thế' : 'dán thêm'} ${newBossList.length} Boss (${finalBossList.length} Boss hiện tại)`);
  }

  function promptDeleteMember(rowNumber, bossName) {
    if (state.userRole !== 'admin') {
      openAdminLoginModal();
      return;
    }

    const activeList = getActiveList();
    const item = findBossItem(activeList, rowNumber, bossName);
    if (!item) return;

    state.memberToDelete = item;
    document.getElementById('delete-member-name').textContent = item.name;
    document.getElementById('delete-modal').classList.add('open');
  }

  function closeDeleteModal() {
    state.memberToDelete = null;
    document.getElementById('delete-modal').classList.remove('open');
  }

  function confirmDeleteMember() {
    if (state.userRole !== 'admin') {
      showToast('⚠️ Chỉ tài khoản Admin mới có quyền xoá Boss!', 'error');
      closeDeleteModal();
      openAdminLoginModal();
      return;
    }

    if (!state.memberToDelete) return;
    const name = state.memberToDelete.name;

    let activeList = getActiveList();
    activeList = activeList.filter(i => i.name !== name);
    activeList.forEach((item, idx) => { item.stt = idx + 1; });

    setActiveList(activeList);
    closeDeleteModal();
    renderTabs();
    renderTable();
    updateStats();
    showToast(`👑 Đã xoá "${name}" khỏi Firebase!`, 'success');

    deleteBossFromFirebase(name);
    createBackupInFirebase(`Admin xoá Boss: ${name}`);
  }

  async function clearAllBossList() {
    if (state.userRole !== 'admin') {
      showToast('⚠️ Chỉ tài khoản Admin mới có quyền xoá danh sách Boss!', 'error');
      openAdminLoginModal();
      return;
    }

    const activeList = getActiveList();
    if (activeList.length === 0) {
      showToast('ℹ️ Danh sách Boss hiện đang trống!', 'info');
      return;
    }

    if (!confirm(`⚠️ XÁC NHẬN XOÁ DANH SÁCH BOSS:\nBạn có chắc chắn muốn XOÁ TOÀN BỘ ${activeList.length} Boss trong bảng [${currentRoomName}]?\n\n(Hệ thống sẽ tự động lưu 1 bản sao lưu trước khi xoá để bạn có thể khôi phục bất cứ lúc nào)`)) {
      return;
    }

    await createBackupInFirebase(`Sao lưu trước khi Admin xoá toàn bộ danh sách (${activeList.length} Boss)`);

    pendingSyncQueue.clear();
    setActiveList([]);
    closeModal();
    closeAdminMenuModal();
    renderTabs();
    renderTable();
    updateStats();

    await saveBossListToFirebase([], {
      type: 'CLEAR_ALL',
      count: 0,
      author: state.userRole
    });

    showToast(`🗑️ Đã xoá trắng danh sách Boss của bảng "${currentRoomName}"!`, 'success');
  }

  async function deleteBossFromFirebase(bossName) {
    if (!firebaseDb) return;
    try {
      await firebaseDb.runTransaction(async (transaction) => {
        const sfDoc = await transaction.get(bossDocRef());
        let list = sfDoc.exists ? parseDocBossList(sfDoc.data()) : [...state.bossList];
        list = list.filter(b => b.name !== bossName);
        list.forEach((b, idx) => { b.stt = idx + 1; });
        transaction.set(bossDocRef(), {
          sheetName: 'DanhSach_SieuThi',
          bossListJson: JSON.stringify(list),
          bossList: list,
          updatedAt: Date.now(),
          updatedBy: CLIENT_ID,
          lastAction: { type: 'DELETE', boss: bossName, by: CLIENT_ID, author: state.userRole }
        }, { merge: true });
      });
    } catch (err) {
      console.warn('⚠️ Lỗi deleteBossFromFirebase:', err);
      saveBossListToFirebase(state.bossList, { type: 'DELETE', boss: bossName });
    }
  }

  // ==========================================================================
  // 15. NẠP LẠI DỮ LIỆU TỪ GOOGLE SHEET VÀO FIREBASE
  // ==========================================================================
  async function importFromGoogleSheetToFirebase() {
    if (state.userRole !== 'admin') {
      showToast('Chỉ tài khoản Admin mới có quyền nạp dữ liệu từ Google Sheets!', 'warning');
      openAdminLoginModal();
      return;
    }

    const sheetUrl = (window.DEFAULT_SHEET_URL || '').trim();
    if (!sheetUrl) {
      showToast('Chưa cấu hình URL Google Sheets!', 'error');
      return;
    }

    const btn = document.getElementById('btn-import-sheet-to-firebase');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Đang tải từ Google Sheet...';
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
        showToast(`Đã nạp thành công ${importedList.length} Boss từ Google Sheet vào Firebase!`, 'success');
        closeSheetModal();
      } else {
        throw new Error(json.message || 'Không tìm thấy dữ liệu Boss trong sheet');
      }
    } catch (err) {
      console.error('Lỗi nạp từ Sheet:', err);
      showToast('Lỗi khi nạp từ Google Sheet: ' + err.message, 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Nạp Lại Dữ Liệu Từ Google Sheet Vào Firebase';
      }
    }
  }

  function openSheetModal() {
    if (state.userRole !== 'admin') {
      showToast('Chỉ tài khoản Admin mới có quyền cài đặt Google Sheets!', 'warning');
      openAdminLoginModal();
      return;
    }
    const inp = document.getElementById('sheet-url-input');
    if (inp) inp.value = window.DEFAULT_SHEET_URL || '';
    const modal = document.getElementById('sheet-modal');
    if (modal) modal.classList.add('open');
  }

  function closeSheetModal() {
    const modal = document.getElementById('sheet-modal');
    if (modal) modal.classList.remove('open');
  }

  function openFirebaseModal() {
    if (state.userRole !== 'admin') {
      showToast('Chỉ tài khoản Admin mới có quyền xem cài đặt Firebase!', 'warning');
      openAdminLoginModal();
      return;
    }
    const projEl = document.getElementById('firebase-project-input');
    const colEl = document.getElementById('firebase-collection-input');
    const docEl = document.getElementById('firebase-doc-input');
    const docId = (currentRoomId === DEFAULT_ROOM_ID) ? FIRESTORE_BOSS_DOC : `room_${currentRoomId}`;

    if (projEl) projEl.value = DEFAULT_FIREBASE_CONFIG.projectId || '';
    if (colEl) colEl.value = FIRESTORE_COLLECTION || '';
    if (docEl) docEl.value = `${docId} (${currentRoomName})`;

    const modal = document.getElementById('firebase-modal');
    if (modal) modal.classList.add('open');
  }

  function closeFirebaseModal() {
    const modal = document.getElementById('firebase-modal');
    if (modal) modal.classList.remove('open');
  }

  // ==========================================================================
  // 16. XUẤT CSV & SAO LƯU DỮ LIỆU CỤC BỘ
  // ==========================================================================
  function exportCSV() {
    const activeList = getActiveList();
    const today = new Date().toISOString().split('T')[0];

    const rows = [
      [`${getEffectiveTitle().toUpperCase()} (FIREBASE CLOUD)`],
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
    const on = (id, event, handler) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(event, handler);
    };

    // Chuyển đổi 2 tab điều hướng: Điểm Danh & Cài Đặt (Desktop + Mobile Bottom Nav)
    document.querySelectorAll('.nav-tab-btn, .bottom-nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        switchTab(btn.dataset.tab);
      });
    });

    // Tìm kiếm BOSS + nút xoá nhanh từ khoá
    const searchInput = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('btn-clear-search');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        if (clearSearchBtn) {
          clearSearchBtn.style.display = searchInput.value.length > 0 ? 'inline-flex' : 'none';
        }
        renderTable();
      });
    }
    if (clearSearchBtn && searchInput) {
      clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        clearSearchBtn.style.display = 'none';
        renderTable();
        searchInput.focus();
      });
    }

    on('btn-check-all', 'click', promptCheckAll);
    on('btn-uncheck-all', 'click', promptUncheckAll);
    on('btn-copy-uncheck-tags', 'click', copyUncheckedTags);
    on('btn-capture-snapshot', 'click', captureAttendanceSnapshot);

    if (window.AttendanceSnapshot) {
      window.AttendanceSnapshot.bindModalEvents(showToast);
    }

    // Modal Xác nhận Check Tất Cả
    on('btn-close-check-all-modal', 'click', closeCheckAllModal);
    on('btn-cancel-check-all', 'click', closeCheckAllModal);
    on('btn-confirm-check-all', 'click', confirmCheckAll);

    // Modal Xác nhận Bỏ Check toàn bộ
    on('btn-close-uncheck-all-modal', 'click', closeUncheckAllModal);
    on('btn-cancel-uncheck-all', 'click', closeUncheckAllModal);
    on('btn-confirm-uncheck-all', 'click', confirmUncheckAll);

    // Nút phân quyền trên Header
    on('btn-role-badge', 'click', handleRoleBadgeClick);

    // Modal Đăng nhập Admin
    on('btn-close-admin-login', 'click', closeAdminLoginModal);
    on('btn-cancel-admin-login', 'click', closeAdminLoginModal);
    on('admin-login-form', 'submit', handleAdminLoginSubmit);

    // Các nút trên Trang Cài Đặt
    on('btn-settings-admin-login', 'click', openAdminLoginModal);
    on('btn-settings-logout', 'click', handleAdminLogout);
    on('btn-settings-edit-title', 'click', openEditTitleModal);
    on('btn-header-edit-title', 'click', openEditTitleModal);
    on('btn-close-edit-title', 'click', closeEditTitleModal);
    on('btn-cancel-edit-title', 'click', closeEditTitleModal);
    on('btn-reset-default-title', 'click', handleResetDefaultTitle);
    on('edit-title-form', 'submit', handleEditTitleSubmit);
    on('btn-settings-add-boss', 'click', openAddModal);
    on('btn-settings-clear-boss', 'click', clearAllBossList);
    on('btn-settings-create-board', 'click', openCreateBoardModal);
    on('btn-settings-delete-board', 'click', handleDeleteCurrentBoard);
    on('btn-settings-clone-site', 'click', openCloneSiteModal);
    on('btn-settings-share-board', 'click', openShareBoardModal);
    on('btn-settings-sheet', 'click', openSheetModal);
    on('btn-settings-firebase', 'click', openFirebaseModal);
    on('btn-settings-sync', 'click', syncNowFromFirebase);
    on('btn-settings-create-backup', 'click', () => {
      if (state.userRole !== 'admin') {
        openAdminLoginModal();
        return;
      }
      createBackupInFirebase('Admin sao lưu thủ công', true);
    });
    on('btn-settings-open-backups', 'click', openBackupModal);
    on('btn-settings-export-csv', 'click', exportCSV);
    on('btn-settings-backup-json', 'click', backupData);

    const settingsBoardSelect = document.getElementById('settings-board-select');
    if (settingsBoardSelect) {
      settingsBoardSelect.addEventListener('change', (e) => {
        switchRoom(e.target.value);
      });
    }

    // Modal Menu Admin (tương thích ngược nếu còn tồn tại trong DOM)
    on('btn-close-admin-menu', 'click', closeAdminMenuModal);
    on('btn-menu-logout', 'click', handleAdminLogout);
    on('btn-menu-add-boss', 'click', () => {
      closeAdminMenuModal();
      openAddModal();
    });
    on('btn-menu-clear-boss-list', 'click', clearAllBossList);
    on('btn-clear-all-boss-modal', 'click', clearAllBossList);
    on('btn-menu-open-backups', 'click', () => {
      closeAdminMenuModal();
      openBackupModal();
    });
    on('btn-menu-create-backup', 'click', () => {
      createBackupInFirebase('Admin sao lưu thủ công', true);
    });

    // Nút trên Toolbar Admin
    on('btn-open-add-modal', 'click', openAddModal);
    on('btn-open-backup-modal', 'click', openBackupModal);

    // ==========================================
    // SỰ KIỆN QUẢN LÝ BẢNG & CHIA SẺ (MULTI-ROOM)
    // ==========================================
    const boardSelect = document.getElementById('board-select');
    if (boardSelect) {
      boardSelect.addEventListener('change', (e) => {
        switchRoom(e.target.value);
      });
    }

    on('btn-share-board', 'click', openShareBoardModal);
    on('btn-open-create-board', 'click', openCreateBoardModal);
    on('btn-open-clone-site', 'click', openCloneSiteModal);

    // Modal Tạo Bản Sao (Admin-only)
    on('btn-close-clone-site', 'click', closeCloneSiteModal);
    on('btn-cancel-clone-site', 'click', closeCloneSiteModal);
    on('clone-site-form', 'submit', handleCloneSiteSubmit);
    on('btn-copy-created-clone-url', 'click', () => {
      const inp = document.getElementById('clone-created-url-input');
      if (inp && inp.value) {
        copyToClipboard(inp.value, null, true);
        showToast(`Đã sao chép link: ${inp.value}`, 'success');
      }
    });

    // Modal Tạo Bảng Mới
    on('btn-close-create-board', 'click', closeCreateBoardModal);
    on('btn-cancel-create-board', 'click', closeCreateBoardModal);
    on('create-board-form', 'submit', handleCreateBoardSubmit);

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
    on('btn-close-share-board', 'click', closeShareBoardModal);
    on('btn-close-share-board-btn', 'click', closeShareBoardModal);
    on('btn-copy-modal-url', 'click', copyShareUrlFromModal);

    // Các nút trong Menu Quản Trị (tương thích ngược)
    on('btn-menu-create-board', 'click', () => {
      closeAdminMenuModal();
      openCreateBoardModal();
    });
    on('btn-menu-share-board', 'click', () => {
      closeAdminMenuModal();
      openShareBoardModal();
    });
    on('btn-menu-delete-board', 'click', handleDeleteCurrentBoard);

    // Bắt sự kiện back/forward trình duyệt để chuyển phòng mượt mà
    window.addEventListener('popstate', () => {
      const roomFromUrl = getRoomIdFromUrl();
      if (roomFromUrl !== currentRoomId) {
        switchRoom(roomFromUrl, false);
      }
    });

    // Cập nhật trạng thái kết nối mạng
    window.addEventListener('online', () => updateConnectionUI(isFirebaseReady ? 'online' : 'offline'));
    window.addEventListener('offline', () => updateConnectionUI('offline'));

    // Modal Sao lưu & Khôi phục
    on('btn-close-backup-modal', 'click', closeBackupModal);
    on('btn-close-backup-modal-btn', 'click', closeBackupModal);
    on('btn-create-backup-now', 'click', () => {
      createBackupInFirebase('Admin sao lưu thủ công', true).then(loadBackupsFromFirebase);
    });
    on('btn-refresh-backups', 'click', loadBackupsFromFirebase);

    // Modal Thêm Boss (Hỗ trợ dán hàng loạt)
    on('btn-close-modal', 'click', closeModal);
    on('btn-cancel-modal', 'click', closeModal);
    on('member-form', 'submit', handleSaveMember);

    const memberNameInp = document.getElementById('member-name');
    if (memberNameInp) {
      memberNameInp.addEventListener('input', updatePastePreview);
      memberNameInp.addEventListener('paste', () => setTimeout(updatePastePreview, 50));
    }
    on('chk-dedup-boss', 'change', updatePastePreview);

    // Modal Xoá Boss
    on('btn-close-delete-modal', 'click', closeDeleteModal);
    on('btn-cancel-delete', 'click', closeDeleteModal);
    on('btn-confirm-delete', 'click', confirmDeleteMember);

    // Modal Sheet Config & Firebase Config
    on('btn-open-sheet-modal', 'click', openSheetModal);
    on('btn-close-sheet-modal', 'click', closeSheetModal);
    on('btn-close-sheet-modal-btn', 'click', closeSheetModal);
    on('btn-import-sheet-to-firebase', 'click', importFromGoogleSheetToFirebase);

    on('btn-close-firebase-modal', 'click', closeFirebaseModal);
    on('btn-close-firebase-modal-btn', 'click', closeFirebaseModal);

    on('btn-export-csv', 'click', exportCSV);
    on('btn-backup-data', 'click', backupData);

    const closeAllModals = () => {
      closeModal();
      closeDeleteModal();
      closeCheckAllModal();
      closeUncheckAllModal();
      if (window.AttendanceSnapshot) window.AttendanceSnapshot.closeSnapshotModal();
      closeSheetModal();
      closeFirebaseModal();
      closeAdminLoginModal();
      closeAdminMenuModal();
      closeBackupModal();
      closeCreateBoardModal();
      closeCloneSiteModal();
      closeEditTitleModal();
      closeShareBoardModal();
    };

    window.addEventListener('click', (e) => {
      if (e.target.classList.contains('modal-backdrop')) {
        closeAllModals();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeAllModals();
      }
    });

    const tbody = document.getElementById('attendance-table-body');
    if (tbody) {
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
    toast.textContent = String(message || '').replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\s]+/u, '').trim() || String(message || '');
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.2s ease';
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 200);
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

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
