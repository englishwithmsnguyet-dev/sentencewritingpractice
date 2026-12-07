/* ==========================================================================
   LUYỆN VIẾT CÂU B1 & B2 — INTERACTIVE ENGINE (v3.0 Studio)
   English with Miss Nguyet | Smart Flexible Checker, TTS, Paw Points & Badges
   ========================================================================== */

(function () {
  var LEGACY_STORAGE_KEY = 'miss_nguyet_sentence_cat_v2';
  var PREFS_STORAGE_KEY = 'miss_nguyet_sentence_prefs_v2';
  var PROFILE_KEY_PREFIX = 'miss_nguyet_sentence_profile_';
  var RTDB_BASE = 'https://vstep6868-default-rtdb.firebaseio.com';
  var RTDB_NODE = 'sentence_writing_progress';
  var RTDB_SESSIONS_NODE = 'sentence_writing_sessions';
  var SESSION_LOGIN_KEY = 'vstep_sentence_session_logged_in';
  var ACTIVE_SESSION_STORAGE_KEY = 'vstep_sentence_active_session_v1';
  var STUDENT_ACCESS_PASSWORD = 'SENTENCEWRITING';

  var cloudPushTimer = null;
  var cloudSyncDirty = false;
  var activeProfileSlug = '';
  var activeSession = null;
  var sessionTickInterval = null;
  var sessionHeartbeatInterval = null;

  var appState = {
    studentName: 'Mèo Chăm Chỉ',
    studentClass: '',
    isTeacher: false,
    theme: 'light',
    voiceAccent: 'en-US', // 'en-US' | 'en-GB'
    soundFx: true,
    activeLevel: 'B1',
    currentView: 'welcome', // 'welcome' | 'practice'
    currentStructureId: null,
    currentExerciseIndex: 0,
    exerciseFilter: 'all', // 'all' | 'todo' | 'mastered' | 'review'
    lastStampedKey: null,
    formulaCollapsed: false,
    pawPoints: 0,
    progress: {},
    unlockedBadges: {}
  };

  // ==================== INITIALIZATION ====================
  function init() {
    loadGlobalPrefsAndLegacyMigration();
    sortAllStructures();
    injectStaticCatDecorations();
    applyTheme(appState.theme);
    updateVoiceAccentUI();
    updateSoundFxUI();
    applyLevelAccent(appState.activeLevel);
    bindEvents();
    initLoginGate();
    renderAll();

    window.addEventListener('pagehide', function () {
      if (isSessionActive() && activeProfileSlug) {
        saveProfileLocally();
        pushProfileToCloud(true);
        flushStudentSession(true);
      }
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden' && isSessionActive() && activeProfileSlug) {
        if (cloudSyncDirty) {
          saveProfileLocally();
          pushProfileToCloud(true);
        }
        flushStudentSession(true);
      }
    });

    if ('speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = function () {
        window.speechSynthesis.getVoices();
      };
    }
  }

  function sortAllStructures() {
    if (!window.SENTENCE_DATA) return;
    ['B1', 'B2'].forEach(function (lvl) {
      if (Array.isArray(window.SENTENCE_DATA[lvl])) {
        window.SENTENCE_DATA[lvl].sort(function (a, b) {
          return (a.order || 0) - (b.order || 0);
        });
      }
    });
  }

  function slugifyStudentName(str) {
    if (!str) return '';
    return String(str)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'd')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  function isSessionActive() {
    try { return sessionStorage.getItem(SESSION_LOGIN_KEY) === 'true'; } catch (e) { return false; }
  }

  function getProfileStorageKey(nameOpt) {
    var slug = slugifyStudentName(nameOpt || appState.studentName);
    if (!slug || slug === 'meo_cham_chi') return '';
    return PROFILE_KEY_PREFIX + slug;
  }

  function loadGlobalPrefsAndLegacyMigration() {
    // 1. Load global UI prefs
    try {
      var rawPrefs = localStorage.getItem(PREFS_STORAGE_KEY);
      if (rawPrefs) {
        var p = JSON.parse(rawPrefs);
        if (p.theme) appState.theme = p.theme;
        if (p.voiceAccent === 'en-US' || p.voiceAccent === 'en-GB') appState.voiceAccent = p.voiceAccent;
        if (typeof p.soundFx === 'boolean') appState.soundFx = p.soundFx;
        if (p.lastLoginName) appState.studentName = p.lastLoginName;
        if (typeof p.lastLoginClass === 'string') appState.studentClass = p.lastLoginClass;
        if (typeof p.lastIsTeacher === 'boolean') appState.isTeacher = p.lastIsTeacher;
      }
    } catch (e) {}

    // 2. One-time safe migration from legacy single-key storage into per-name profile
    try {
      var legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        var leg = JSON.parse(legacyRaw);
        if (leg.theme && !localStorage.getItem(PREFS_STORAGE_KEY)) appState.theme = leg.theme;
        if (leg.voiceAccent && !localStorage.getItem(PREFS_STORAGE_KEY)) appState.voiceAccent = leg.voiceAccent;
        if (typeof leg.soundFx === 'boolean' && !localStorage.getItem(PREFS_STORAGE_KEY)) appState.soundFx = leg.soundFx;
        if (leg.studentName && (!appState.studentName || appState.studentName === 'Mèo Chăm Chỉ')) {
          appState.studentName = leg.studentName;
          appState.studentClass = leg.studentClass || '';
          appState.isTeacher = !!leg.isTeacher;
        }
        var legSlug = slugifyStudentName(leg.studentName);
        if (legSlug && legSlug !== 'meo_cham_chi' && leg.progress && Object.keys(leg.progress).length > 0) {
          var targetKey = PROFILE_KEY_PREFIX + legSlug;
          if (!localStorage.getItem(targetKey)) {
            localStorage.setItem(targetKey, JSON.stringify({
              studentName: leg.studentName,
              studentClass: leg.studentClass || '',
              isTeacher: !!leg.isTeacher,
              activeLevel: leg.activeLevel === 'B2' ? 'B2' : 'B1',
              pawPoints: typeof leg.pawPoints === 'number' ? leg.pawPoints : 0,
              progress: leg.progress || {},
              unlockedBadges: leg.unlockedBadges || {},
              updatedAt: Date.now()
            }));
          }
        }
      }
    } catch (e) {}

    // 3. If already logged in for this session, load the active student's profile immediately
    if (isSessionActive() && appState.studentName && appState.studentName !== 'Mèo Chăm Chỉ') {
      loadProfileForName(appState.studentName, appState.studentClass, appState.isTeacher);
    }
  }

  function saveGlobalPrefs() {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify({
        theme: appState.theme,
        voiceAccent: appState.voiceAccent,
        soundFx: appState.soundFx,
        lastLoginName: appState.studentName,
        lastLoginClass: appState.studentClass,
        lastIsTeacher: appState.isTeacher
      }));
    } catch (e) {}
  }

  function buildProfileSnapshot() {
    return {
      studentName: appState.studentName,
      studentClass: appState.studentClass,
      isTeacher: !!appState.isTeacher,
      activeLevel: appState.activeLevel === 'B2' ? 'B2' : 'B1',
      currentStructureId: appState.currentStructureId || null,
      currentExerciseIndex: appState.currentExerciseIndex || 0,
      pawPoints: appState.pawPoints || 0,
      progress: appState.progress || {},
      unlockedBadges: appState.unlockedBadges || {},
      updatedAt: Date.now()
    };
  }

  function saveProfileLocally() {
    var key = getProfileStorageKey();
    if (!key) return;
    try {
      localStorage.setItem(key, JSON.stringify(buildProfileSnapshot()));
    } catch (e) {
      console.warn('Could not save per-name profile:', e);
    }
  }

  function loadProfileForName(nameVal, classVal, isTeacherFlag) {
    var slug = slugifyStudentName(nameVal);
    activeProfileSlug = slug;
    appState.studentName = nameVal;
    appState.studentClass = classVal || '';
    appState.isTeacher = !!isTeacherFlag;

    // Reset in-memory progress before loading this student's own profile (prevents cross-student leakage!)
    appState.pawPoints = 0;
    appState.progress = {};
    appState.unlockedBadges = {};
    appState.activeLevel = 'B1';
    appState.currentStructureId = null;
    appState.currentExerciseIndex = 0;

    if (slug) {
      try {
        var raw = localStorage.getItem(PROFILE_KEY_PREFIX + slug);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed.activeLevel === 'B1' || parsed.activeLevel === 'B2') appState.activeLevel = parsed.activeLevel;
          if (typeof parsed.pawPoints === 'number') appState.pawPoints = parsed.pawPoints;
          if (parsed.progress && typeof parsed.progress === 'object') appState.progress = parsed.progress;
          if (parsed.unlockedBadges && typeof parsed.unlockedBadges === 'object') appState.unlockedBadges = parsed.unlockedBadges;
          if (parsed.currentStructureId) appState.currentStructureId = parsed.currentStructureId;
          if (typeof parsed.currentExerciseIndex === 'number') appState.currentExerciseIndex = parsed.currentExerciseIndex;
        }
      } catch (e) {
        console.warn('Could not load student profile:', e);
      }
    }
    saveGlobalPrefs();
  }

  function saveState(skipCloud) {
    saveGlobalPrefs();
    saveProfileLocally();
    if (!skipCloud && isSessionActive() && activeProfileSlug) {
      scheduleCloudPush();
    }
  }

  function formatTimeNow() {
    var d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function setBackupStatusUI(state, text) {
    var line = document.getElementById('backupStatusLine');
    var sbBtn = document.getElementById('btnSidebarBackup');
    var sbIcon = document.getElementById('sidebarBackupIcon');
    var tbBtn = document.getElementById('btnTopbarBackup');
    var tbIcon = document.getElementById('topbarBackupIcon');

    if (line) {
      line.className = 'backup-status-line' + (state === 'ok' ? ' status-ok' : (state === 'syncing' ? ' status-syncing' : (state === 'local' ? ' status-local' : '')));
      var iconCls = state === 'ok'
        ? 'fa-solid fa-circle-check'
        : (state === 'syncing' ? 'fa-solid fa-spinner fa-spin' : (state === 'local' ? 'fa-solid fa-hard-drive' : 'fa-solid fa-cloud'));
      line.innerHTML = '<i class="' + iconCls + '"></i><span>' + escapeHtml(text) + '</span>';
    }
    if (sbBtn) {
      sbBtn.classList.toggle('is-synced', state === 'ok');
      sbBtn.classList.toggle('is-syncing', state === 'syncing');
    }
    if (sbIcon) {
      sbIcon.className = state === 'syncing'
        ? 'fa-solid fa-spinner fa-spin'
        : (state === 'ok' ? 'fa-solid fa-cloud-check fa-check' : 'fa-solid fa-cloud-arrow-up');
      if (state === 'ok') sbIcon.className = 'fa-solid fa-circle-check';
    }
    if (tbBtn) tbBtn.classList.toggle('is-syncing', state === 'syncing');
    if (tbIcon) {
      tbIcon.className = state === 'syncing'
        ? 'fa-solid fa-spinner fa-spin'
        : (state === 'ok' ? 'fa-solid fa-circle-check' : 'fa-solid fa-cloud-arrow-up');
    }
  }

  function countMasteredInMap(progMap) {
    var count = 0;
    if (!progMap || typeof progMap !== 'object') return 0;
    Object.keys(progMap).forEach(function (stId) {
      var stMap = progMap[stId];
      if (!stMap || typeof stMap !== 'object') return;
      Object.keys(stMap).forEach(function (exId) {
        if (stMap[exId] && stMap[exId].status === 'mastered') count++;
      });
    });
    return count;
  }

  function mergeProgressMaps(localMap, cloudMap) {
    var merged = {};
    var allStructIds = {};
    Object.keys(localMap || {}).forEach(function (k) { allStructIds[k] = true; });
    Object.keys(cloudMap || {}).forEach(function (k) { allStructIds[k] = true; });

    var restoredCount = 0;
    var localHasExtra = false;

    Object.keys(allStructIds).forEach(function (stId) {
      var lSt = (localMap && localMap[stId]) || {};
      var cSt = (cloudMap && cloudMap[stId]) || {};
      var exIds = {};
      Object.keys(lSt).forEach(function (e) { exIds[e] = true; });
      Object.keys(cSt).forEach(function (e) { exIds[e] = true; });
      merged[stId] = {};

      Object.keys(exIds).forEach(function (exId) {
        var lr = lSt[exId];
        var cr = cSt[exId];
        if (lr && !cr) {
          merged[stId][exId] = lr;
          localHasExtra = true;
        } else if (cr && !lr) {
          merged[stId][exId] = cr;
          if (cr.status === 'mastered') restoredCount++;
        } else if (lr && cr) {
          var lMastered = lr.status === 'mastered';
          var cMastered = cr.status === 'mastered';
          if (lMastered && !cMastered) {
            merged[stId][exId] = lr;
            localHasExtra = true;
          } else if (cMastered && !lMastered) {
            merged[stId][exId] = cr;
            restoredCount++;
          } else {
            // Both same status: pick higher score or non-empty input
            var pickCloud = (cr.score || 0) > (lr.score || 0) || (!lr.lastInput && cr.lastInput);
            merged[stId][exId] = pickCloud ? cr : lr;
          }
        }
      });
    });

    return { merged: merged, restoredCount: restoredCount, localHasExtra: localHasExtra };
  }

  function recalculateDerivedStats(progressObj, badgesA, badgesB, pointsA, pointsB) {
    var mergedBadges = {};
    Object.keys(badgesA || {}).forEach(function (k) { if (badgesA[k]) mergedBadges[k] = true; });
    Object.keys(badgesB || {}).forEach(function (k) { if (badgesB[k]) mergedBadges[k] = true; });
    var masteredTotal = countMasteredInMap(progressObj);
    var badgeCount = Object.keys(mergedBadges).length;
    var computedPoints = masteredTotal * 10 + badgeCount * 50;
    var finalPoints = Math.max(computedPoints, pointsA || 0, pointsB || 0);
    return { badges: mergedBadges, pawPoints: finalPoints, masteredTotal: masteredTotal };
  }

  function scheduleCloudPush() {
    cloudSyncDirty = true;
    if (cloudPushTimer) clearTimeout(cloudPushTimer);
    cloudPushTimer = setTimeout(function () {
      cloudPushTimer = null;
      pushProfileToCloud(false);
    }, 1200);
  }

  function pushProfileToCloud(useKeepalive, showConfirmToast) {
    var slug = activeProfileSlug || slugifyStudentName(appState.studentName);
    if (!slug || slug === 'meo_cham_chi') return Promise.resolve({ ok: false, skipped: true });

    cloudSyncDirty = false;
    var snap = buildProfileSnapshot();
    saveProfileLocally();
    if (!useKeepalive) setBackupStatusUI('syncing', 'Đang sao lưu theo tên...');

    var url = RTDB_BASE + '/' + RTDB_NODE + '/' + encodeURIComponent(slug) + '.json';
    return fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snap),
      keepalive: !!useKeepalive
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var t = formatTimeNow();
      setBackupStatusUI('ok', 'Đã sao lưu theo tên • ' + t);
      if (showConfirmToast) {
        var totalDone = countMasteredInMap(appState.progress);
        showToast('☁️ Đã sao lưu tiến độ của ' + appState.studentName + ' (' + totalDone + ' câu đạt • ' + appState.pawPoints + ' điểm 🐾)!');
      }
      return { ok: true };
    }).catch(function (err) {
      console.warn('Cloud backup fallback to local:', err);
      setBackupStatusUI('local', 'Đã lưu trên máy • ' + formatTimeNow());
      if (showConfirmToast) {
        showToast('💾 Đã lưu tiến độ của ' + appState.studentName + ' trên trình duyệt (chưa kết nối máy chủ).');
      }
      return { ok: false, error: err };
    });
  }

  function pullProfileFromCloud(expectedSlug, showRestoreToast) {
    var slug = expectedSlug || activeProfileSlug || slugifyStudentName(appState.studentName);
    if (!slug || slug === 'meo_cham_chi') return Promise.resolve({ ok: false });

    setBackupStatusUI('syncing', 'Đang tải tiến độ của ' + appState.studentName + '...');
    var url = RTDB_BASE + '/' + RTDB_NODE + '/' + encodeURIComponent(slug) + '.json';
    return fetch(url, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (cloudData) {
        // Guard against user switching accounts while fetch was in-flight
        if (slug !== activeProfileSlug) return { ok: false, stale: true };

        if (cloudData && typeof cloudData === 'object' && (cloudData.progress || cloudData.pawPoints)) {
          var resMerge = mergeProgressMaps(appState.progress, cloudData.progress || {});
          appState.progress = resMerge.merged;
          var derived = recalculateDerivedStats(
            appState.progress,
            appState.unlockedBadges,
            cloudData.unlockedBadges,
            appState.pawPoints,
            cloudData.pawPoints
          );
          appState.unlockedBadges = derived.badges;
          appState.pawPoints = derived.pawPoints;
          if (!appState.currentStructureId && cloudData.currentStructureId) {
            appState.currentStructureId = cloudData.currentStructureId;
            appState.currentExerciseIndex = cloudData.currentExerciseIndex || 0;
          }
          saveProfileLocally();
          renderAll();
          setBackupStatusUI('ok', 'Đã đồng bộ theo tên • ' + formatTimeNow());

          if (showRestoreToast && derived.masteredTotal > 0) {
            showToast('☁️ Đã khôi phục tiến độ của ' + appState.studentName + ' (' + derived.masteredTotal + ' câu đạt • ' + appState.pawPoints + ' điểm 🐾)!');
          }
          if (resMerge.localHasExtra) {
            pushProfileToCloud(false, false);
          }
          return { ok: true, restored: true };
        } else {
          // No cloud backup yet for this student name
          var localCount = countMasteredInMap(appState.progress);
          if (localCount > 0) {
            pushProfileToCloud(false, false);
          } else {
            setBackupStatusUI('ok', 'Sẵn sàng sao lưu theo tên');
          }
          return { ok: true, restored: false };
        }
      })
      .catch(function (err) {
        console.warn('Cloud pull unavailable, using local profile:', err);
        setBackupStatusUI('local', 'Đang dùng tiến độ trên máy');
        return { ok: false, error: err };
      });
  }

  window.manualBackupProgress = function () {
    if (!activeProfileSlug) {
      showToast('🐾 Hãy đăng nhập bằng tên của bạn trước khi sao lưu tiến độ nhé!');
      return;
    }
    pushProfileToCloud(false, true);
  };

  window.exportProgressFile = function () {
    var snap = buildProfileSnapshot();
    var slug = activeProfileSlug || 'hoc_vien';
    var blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'TienDo_VietCau_' + slug + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('📥 Đã tải tệp sao lưu tiến độ của ' + appState.studentName + '!');
  };

  window.triggerRestoreFile = function () {
    var inp = document.getElementById('restoreFileInput');
    if (inp) {
      inp.value = '';
      inp.click();
    }
  };

  window.handleRestoreFileChange = function (evt) {
    var file = evt && evt.target && evt.target.files && evt.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
      try {
        var parsed = JSON.parse(String(e.target.result || '{}'));
        if (!parsed || typeof parsed.progress !== 'object') {
          showToast('⚠️ Tệp sao lưu không hợp lệ.');
          return;
        }
        var resMerge = mergeProgressMaps(appState.progress, parsed.progress);
        appState.progress = resMerge.merged;
        var derived = recalculateDerivedStats(
          appState.progress,
          appState.unlockedBadges,
          parsed.unlockedBadges,
          appState.pawPoints,
          parsed.pawPoints
        );
        appState.unlockedBadges = derived.badges;
        appState.pawPoints = derived.pawPoints;
        saveState();
        renderAll();
        pushProfileToCloud(false, false);
        showToast('✅ Đã khôi phục tiến độ thành công (' + derived.masteredTotal + ' câu đạt • ' + appState.pawPoints + ' điểm 🐾)!');
      } catch (err) {
        showToast('⚠️ Không thể đọc tệp sao lưu (.json).');
      }
    };
    reader.readAsText(file);
  };

  function injectStaticCatDecorations() {
    document.querySelectorAll('[data-paw]').forEach(function (el) {
      var size = parseInt(el.getAttribute('data-paw'), 10) || 18;
      el.innerHTML = window.CAT_ART.pawSVG(size);
    });
    document.querySelectorAll('[data-ears]').forEach(function (el) {
      el.innerHTML = window.CAT_ART.catEarsSVG();
    });

    var sm = document.getElementById('sidebarMascot');
    if (sm) sm.innerHTML = window.CAT_ART.mascotSVG('study', 32);

    var wm = document.getElementById('welcomeMascot');
    if (wm) wm.innerHTML = window.CAT_ART.mascotSVG('welcome', 92);

    var nm = document.getElementById('nameModalMascot');
    if (nm) nm.innerHTML = window.CAT_ART.mascotSVG('happy', 82);
  }

  function bindEvents() {
    var input = document.getElementById('userTranslationInput');
    var lastCopyWarnAt = 0;
    function warnNoCopyPaste() {
      var now = Date.now();
      if (now - lastCopyWarnAt > 1800) {
        lastCopyWarnAt = now;
        showToast('🐾 Hãy tự gõ câu tiếng Anh để luyện phản xạ — không được copy/paste nhé!');
      }
    }

    if (input) {
      input.addEventListener('input', updateWordCount);
      ['paste', 'copy', 'cut', 'drop', 'contextmenu'].forEach(function (ev) {
        input.addEventListener(ev, function (e) {
          e.preventDefault();
          warnNoCopyPaste();
        });
      });
      input.addEventListener('dragover', function (e) {
        e.preventDefault();
      });
      input.addEventListener('beforeinput', function (e) {
        if (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop') {
          e.preventDefault();
          warnNoCopyPaste();
        }
      });
      input.addEventListener('keydown', function (e) {
        var keyLow = String(e.key || '').toLowerCase();
        if ((e.ctrlKey || e.metaKey) && (keyLow === 'v' || keyLow === 'c' || keyLow === 'x')) {
          e.preventDefault();
          warnNoCopyPaste();
          return;
        }
        if (e.shiftKey && e.key === 'Insert') {
          e.preventDefault();
          warnNoCopyPaste();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          checkUserAnswer();
        }
      });
    }

    var modelPanel = document.getElementById('modelAnswerPanel');
    if (modelPanel) {
      ['copy', 'cut', 'contextmenu'].forEach(function (ev) {
        modelPanel.addEventListener(ev, function (e) {
          e.preventDefault();
          warnNoCopyPaste();
        });
      });
    }

    document.addEventListener('keydown', function (e) {
      if (appState.currentView !== 'practice') return;
      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        navigateExercise(1);
      } else if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        navigateExercise(-1);
      }
    });

    var nameInput = document.getElementById('studentNameInput');
    if (nameInput) {
      nameInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') saveStudentName();
      });
    }
  }

  function applyLevelAccent(level) {
    document.documentElement.setAttribute('data-level', level || 'B1');
  }

  // ==================== HELPERS: DATA & STATS ====================
  function getAllStructures() {
    return (window.SENTENCE_DATA.B1 || []).concat(window.SENTENCE_DATA.B2 || []);
  }

  function getLevelStructures(level) {
    return window.SENTENCE_DATA[level] || [];
  }

  function findStructureById(id) {
    var all = getAllStructures();
    for (var i = 0; i < all.length; i++) {
      if (all[i].id === id) return all[i];
    }
    return null;
  }

  function getStructureMasteredCount(struct) {
    var map = appState.progress[struct.id] || {};
    var count = 0;
    struct.exercises.forEach(function (ex) {
      if (map[ex.id] && map[ex.id].status === 'mastered') count++;
    });
    return count;
  }

  function getLevelStats(level) {
    var list = getLevelStructures(level);
    var mastered = 0;
    var total = 0;
    list.forEach(function (st) {
      total += st.exercises.length;
      mastered += getStructureMasteredCount(st);
    });
    return { mastered: mastered, total: total };
  }

  function getUnlockedBadgeCount() {
    var count = 0;
    getAllStructures().forEach(function (st) {
      if (getStructureMasteredCount(st) >= st.exercises.length) count++;
    });
    return count;
  }

  function getGlobalIndexOfStructure(structId) {
    var all = getAllStructures();
    for (var i = 0; i < all.length; i++) {
      if (all[i].id === structId) return i;
    }
    return 0;
  }

  // Build vibrant 3D Grammar Building Blocks with exact Vietnamese grammar labels
  function classifyFormulaToken(t) {
    var clean = t.replace(/,+$/, '').trim();
    // 1. Chủ ngữ
    if (/^(S|S1|S2)$/i.test(clean)) return { cls: 'fb-subj', role: 'Chủ ngữ' };
    if (/^Cause$/i.test(clean)) return { cls: 'fb-subj', role: 'Chủ ngữ (Nguyên nhân)' };
    if (/^It is$/i.test(clean)) return { cls: 'fb-subj', role: 'Chủ ngữ giả + to be' };
    if (/^It is widely/i.test(clean)) return { cls: 'fb-key', role: 'Mệnh đề bị động' };

    // 2. Động từ theo sau / chia thì
    if (/^Vo$/i.test(clean)) return { cls: 'fb-verb', role: 'Động từ nguyên mẫu' };
    if (/^to\s+Vo$/i.test(clean)) return { cls: 'fb-verb', role: 'to + Động từ nguyên mẫu' };
    if (/^V-ing$/i.test(clean)) return { cls: 'fb-verb', role: 'Danh động từ' };
    if (/^(N\s*\/\s*V-ing|V-ing\s*\/\s*N)$/i.test(clean)) return { cls: 'fb-verb', role: 'Danh từ / V-ing' };
    if (/^V-ing\s*\/\s*on N$/i.test(clean)) return { cls: 'fb-verb', role: 'V-ing / on + Danh từ' };
    if (/^V\(s\/es\)$/i.test(clean)) return { cls: 'fb-verb', role: 'Động từ (HTĐ)' };
    if (/^V2\/ed$/i.test(clean)) return { cls: 'fb-verb', role: 'Động từ (QKĐ)' };
    if (/^V\(số ít\)$/i.test(clean)) return { cls: 'fb-verb', role: 'Động từ số ít' };
    if (/^(V|V1|V2)$/i.test(clean)) return { cls: 'fb-verb', role: 'Động từ' };

    // 3. Tân ngữ / Danh từ / Cụm giới từ
    if (/^(O|sb|sb\/sth|time|money|time \/ money)$/i.test(clean)) return { cls: 'fb-obj', role: 'Tân ngữ' };
    if (/^(for O|\(for O\)|\(for sb\))$/i.test(clean)) return { cls: 'fb-obj', role: 'Giới từ + Tân ngữ' };
    if (/^Effect/i.test(clean)) return { cls: 'fb-verb', role: 'Tân ngữ (Hệ quả)' };
    if (/^N$/i.test(clean)) return { cls: 'fb-verb', role: 'Danh từ' };
    if (/^difficulty$/i.test(clean)) return { cls: 'fb-obj', role: 'Danh từ' };
    if (/^N \/ V-ing \/ the fact/i.test(clean)) return { cls: 'fb-obj', role: 'Danh từ / V-ing / Mệnh đề' };
    if (/^(a chance|a chance \/ an opportunity|the ability)$/i.test(clean)) return { cls: 'fb-obj', role: 'Cụm danh từ' };
    if (/^access to$/i.test(clean)) return { cls: 'fb-obj', role: 'Danh từ + Giới từ' };
    if (/^a (positive|negative|positive \/ negative) impact on$/i.test(clean)) return { cls: 'fb-obj', role: 'Cụm danh từ + Giới từ' };

    // 4. Tính từ / So sánh
    if (/^adj$/i.test(clean)) return { cls: 'fb-adj', role: 'Tính từ' };
    if (/^comparative$/i.test(clean)) return { cls: 'fb-adj', role: 'So sánh hơn' };
    if (/^likely to$/i.test(clean)) return { cls: 'fb-adj', role: 'Tính từ + to' };
    if (/^responsible for$/i.test(clean)) return { cls: 'fb-adj', role: 'Tính từ + Giới từ' };

    // 5. Động từ chính & Cụm động từ chính
    if (/^be$/i.test(clean)) return { cls: 'fb-key', role: 'Động từ to be' };
    if (/^(help\(s\)|allow\(s\)|give\(s\)|have \/ has|spend\(s\)|prefer\(s\)|make\(s\)|avoid\(s\)|fail\(s\)|encourage\(s\)|prevent\(s\)|enable\(s\)|provide\(s\)|cause\(s\)|struggle\(s\)|require\(s\)|encourage \/ advise \/ motivate|prevent \/ stop \/ discourage)$/i.test(clean)) {
      return { cls: 'fb-key', role: 'Động từ chính' };
    }
    if (/^(find\(s\) it|make\(s\) it easier|make\(s\) it difficult|make\(s\) it possible|lead\(s\) to|contribute\(s\) to|tend\(s\) to|take\(s\) advantage of|play\(s\) an important)/i.test(clean)) {
      return { cls: 'fb-key', role: 'Cụm động từ chính' };
    }

    // 6. Trợ động từ, Khuyết thiếu, Liên từ, Giới từ, Đại từ quan hệ
    if (/^Aux$/i.test(clean)) return { cls: 'fb-link', role: 'Trợ động từ' };
    if (/^(can|will|should|would|should \/ can|would \/ could)$/i.test(clean)) return { cls: 'fb-link', role: 'Động từ khuyết thiếu' };
    if (/^(If|Although|Not only|but also|so that|While|While \/ Whereas|that|the fact that)$/i.test(clean)) return { cls: 'fb-link', role: 'Liên từ' };
    if (/^(By|Despite|Despite \/ In spite of|Instead of|Compared to|Compared to\/with|from|on|to|with)$/i.test(clean)) return { cls: 'fb-link', role: 'Giới từ' };
    if (/^which$/i.test(clean)) return { cls: 'fb-link', role: 'Đại từ quan hệ' };
    if (/^but S$/i.test(clean)) return { cls: 'fb-link', role: 'Liên từ + Chủ ngữ' };
    if (/^(also|too)$/i.test(clean)) return { cls: 'fb-link', role: 'Trạng từ' };
    if (/^the$/i.test(clean)) return { cls: 'fb-link', role: 'Mạo từ' };

    return { cls: 'fb-key', role: 'Động từ chính' };
  }

  function formatFormulaHtml(formula) {
    var rows = String(formula || '').split(/\s*\|\s*/);
    return rows.map(function (row) {
      var parts = row.split(/(\s*\+\s*|,\s+)/);
      var blockCount = parts.filter(function (p) {
        var tr = p.trim();
        return tr && tr !== '+' && tr !== ',';
      }).length;
      var densityCls = blockCount >= 6 ? ' row-dense' : (blockCount === 5 ? ' row-compact' : '');
      var inner = parts.map(function (part) {
        if (/^\s*\+\s*$/.test(part)) {
          return '<span class="fb-op" aria-hidden="true">+</span>';
        }
        if (/^,\s+$/.test(part)) {
          return '<span class="fb-comma" aria-hidden="true">,</span>';
        }
        var t = part.trim();
        if (!t) return '';
        var hasComma = /,$/.test(t);
        var label = hasComma ? t.slice(0, -1).trim() : t;
        var meta = classifyFormulaToken(label);
        return (
          '<div class="f-block ' + meta.cls + '">' +
            '<span class="f-block-main">' + escapeHtml(label) + '</span>' +
            '<span class="f-block-role">' + escapeHtml(meta.role) + '</span>' +
          '</div>' +
          (hasComma ? '<span class="fb-comma" aria-hidden="true">,</span>' : '')
        );
      }).join('');
      return '<div class="formula-blocks-row' + densityCls + '">' + inner + '</div>';
    }).join('');
  }

  // ==================== RENDER ALL ====================
  function renderAll() {
    applyLevelAccent(appState.activeLevel);
    renderHeaderAndStudentStats();
    renderLevelTabs();
    renderSidebarNav();
    if (appState.currentView === 'welcome') {
      renderWelcomeDashboard();
    } else {
      renderPracticeView();
    }
  }

  function renderHeaderAndStudentStats() {
    var b1 = getLevelStats('B1');
    var b2 = getLevelStats('B2');
    var totalMastered = b1.mastered + b2.mastered;
    var totalAll = b1.total + b2.total;

    setText('studentNameText', appState.studentName);
    var classBadge = document.getElementById('studentClassBadge');
    if (classBadge) {
      if (appState.isTeacher) {
        classBadge.textContent = 'GV';
        classBadge.className = 'student-class-pill is-teacher';
      } else if (appState.studentClass) {
        classBadge.textContent = appState.studentClass;
        classBadge.className = 'student-class-pill';
      } else {
        classBadge.className = 'student-class-pill hidden';
      }
    }
    setText('sidebarPawPoints', appState.pawPoints);
    setText('topbarPawPoints', appState.pawPoints);
    setText('sidebarMasteredTotal', totalMastered + '/' + totalAll);

    setText('homeTotalMastered', totalMastered + '/' + totalAll);
    setText('homePawPoints', appState.pawPoints);
    setText('sidebarFooterCount', getAllStructures().length + ' cấu trúc • ' + totalAll + ' bài dịch câu');
    setText('homeB1PillCount', 'B1 LEVEL • ' + getLevelStructures('B1').length + ' CẤU TRÚC');
    setText('homeB2PillCount', 'B2 LEVEL • ' + getLevelStructures('B2').length + ' CẤU TRÚC');
    syncTeacherManageVisibility();
  }

  function syncTeacherManageVisibility() {
    var show = !!appState.isTeacher;
    var sbWrap = document.getElementById('teacherManageSidebarWrap');
    var tbBtn = document.getElementById('btnTeacherManageTopbar');
    var editNameBtn = document.getElementById('btnEditStudentName');
    if (sbWrap) sbWrap.classList.toggle('hidden', !show);
    if (tbBtn) tbBtn.classList.toggle('hidden', !show);
    if (editNameBtn) editNameBtn.classList.toggle('hidden', !show);
  }

  function renderLevelTabs() {
    var b1 = getLevelStats('B1');
    var b2 = getLevelStats('B2');
    setText('b1TabProgress', b1.mastered + '/' + b1.total);
    setText('b2TabProgress', b2.mastered + '/' + b2.total);

    var tabB1 = document.getElementById('tabB1');
    var tabB2 = document.getElementById('tabB2');
    tabB1.classList.toggle('active', appState.activeLevel === 'B1');
    tabB2.classList.toggle('active', appState.activeLevel === 'B2');
    tabB1.setAttribute('aria-selected', appState.activeLevel === 'B1' ? 'true' : 'false');
    tabB2.setAttribute('aria-selected', appState.activeLevel === 'B2' ? 'true' : 'false');

    var activeStats = appState.activeLevel === 'B1' ? b1 : b2;
    var pct = activeStats.total ? Math.round((activeStats.mastered / activeStats.total) * 100) : 0;
    setText('sidebarLevelLabel', 'TIẾN ĐỘ ' + appState.activeLevel + ' LEVEL');
    setText('sidebarLevelPercent', pct + '%');
    var fill = document.getElementById('sidebarLevelFill');
    if (fill) {
      fill.style.width = pct + '%';
      fill.classList.toggle('fill-b2', appState.activeLevel === 'B2');
    }
  }

  function renderSidebarNav() {
    var nav = document.getElementById('structureNav');
    if (!nav) return;
    var query = (document.getElementById('structureSearch').value || '').trim().toLowerCase();
    var list = getLevelStructures(appState.activeLevel);

    var html = '';
    list.forEach(function (st) {
      var hay = (st.title + ' ' + st.shortTitle + ' ' + st.viTitle + ' ' + st.formula).toLowerCase();
      if (query && hay.indexOf(query) === -1) return;

      var mastered = getStructureMasteredCount(st);
      var total = st.exercises.length;
      var isCompleted = mastered >= total;
      var isActive = appState.currentView === 'practice' && appState.currentStructureId === st.id;

      html +=
        '<button class="nav-struct-btn' + (isActive ? ' active' : '') + (isCompleted ? ' completed' : '') + '" ' +
          'onclick="openStructure(\'' + st.id + '\')">' +
          '<div class="nav-order-paw">' + (isCompleted ? '<i class="fa-solid fa-check"></i>' : st.order) + '</div>' +
          '<div class="nav-struct-meta">' +
            '<div class="nav-struct-title">' + escapeHtml(st.shortTitle || st.title) + '</div>' +
            '<div class="nav-struct-vi">' + escapeHtml(st.viTitle) + '</div>' +
          '</div>' +
          '<span class="nav-struct-progress">' + mastered + '/' + total + '</span>' +
        '</button>';
    });

    if (!html) {
      html = '<div style="padding:18px;text-align:center;font-size:12.5px;color:var(--text-muted);">Không tìm thấy cấu trúc phù hợp 🐱</div>';
    }
    nav.innerHTML = html;
  }

  function renderWelcomeDashboard() {
    document.getElementById('welcomeView').classList.remove('hidden');
    document.getElementById('practiceView').classList.add('hidden');
    setText('topbarLevelChip', 'VSTEP B1 & B2');
    setText('topbarTitle', 'Hệ Thống Luyện Viết & Dịch Câu');

    ['B1', 'B2'].forEach(function (lvl) {
      var stats = getLevelStats(lvl);
      var pct = stats.total ? Math.round((stats.mastered / stats.total) * 100) : 0;
      setText('home' + lvl + 'Stat', stats.mastered + ' / ' + stats.total);
      var fill = document.getElementById('home' + lvl + 'Fill');
      if (fill) fill.style.width = pct + '%';

      var grid = document.getElementById('home' + lvl + 'Grid');
      if (grid) {
        var html = '';
        getLevelStructures(lvl).forEach(function (st) {
          var m = getStructureMasteredCount(st);
          var done = m >= st.exercises.length;
          html +=
            '<button class="overview-struct-row" onclick="openStructure(\'' + st.id + '\')">' +
              '<span class="row-idx">' + st.order + '</span>' +
              '<div class="row-text">' +
                '<div class="row-title" title="' + escapeHtml(st.title) + '">' + escapeHtml(st.title) + '</div>' +
                '<div class="row-vi">' + escapeHtml(st.viTitle) + '</div>' +
              '</div>' +
              '<span class="row-prog' + (done ? ' done' : '') + '">' + m + '/' + st.exercises.length + '</span>' +
            '</button>';
        });
        grid.innerHTML = html;
      }
    });
  }

  // ==================== PRACTICE VIEW ====================
  function renderPracticeView() {
    var st = findStructureById(appState.currentStructureId);
    if (!st) {
      showWelcomeView();
      return;
    }

    applyLevelAccent(st.level);
    document.getElementById('welcomeView').classList.add('hidden');
    document.getElementById('practiceView').classList.remove('hidden');

    setText('topbarLevelChip', st.level + ' LEVEL');
    setText('topbarTitle', '#' + st.order + ' ' + (st.shortTitle || st.title));

    var lvlTag = document.getElementById('structLevelTag');
    lvlTag.textContent = st.level + ' LEVEL';
    lvlTag.className = 'level-pill ' + (st.level === 'B2' ? 'pill-b2' : 'pill-b1');

    var lvlList = getLevelStructures(st.level);
    setText('structOrderChip', 'Cấu trúc #' + st.order + ' / ' + lvlList.length);
    setText('structTitle', st.title);
    setText('structViTitle', st.viTitle);

    // Color-coded formula blocks
    document.getElementById('structFormula').innerHTML = formatFormulaHtml(st.formula);
    setText('structUsage', st.usage);

    var synEl = document.getElementById('structSynonymNote');
    if (synEl) {
      if (st.synonymNote) {
        synEl.classList.remove('hidden');
        synEl.innerHTML = '<i class="fa-solid fa-repeat"></i> <span>' + formatTipHtml(st.synonymNote) + '</span>';
      } else {
        synEl.classList.add('hidden');
      }
    }

    var tipsEl = document.getElementById('structTips');
    tipsEl.innerHTML = (st.tips || []).map(function (t, i) {
      var isObj = t && typeof t === 'object';
      var mainText = isObj ? t.text : t;
      var subHtml = '';
      if (isObj && Array.isArray(t.sub) && t.sub.length) {
        var parsedRows = t.sub.map(function (s) {
          var m = String(s).match(/^\*\*([^*]+)\*\*:\s*(.*)$/);
          if (!m) return { label: '', body: String(s), verb: null };
          var label = m[1].trim();
          var rest = m[2].trim();
          var vm = rest.match(/^(.+?)\s*\+\s*`([^`]+)`(.*)$/);
          if (vm) {
            var suffix = vm[3].replace(/\.$/, '').trim();
            return {
              label: label,
              body: vm[1].trim(),
              verb: vm[2].trim() + (suffix ? ' ' + suffix : '')
            };
          }
          return { label: label, body: rest, verb: null };
        });

        var isThreeCol = parsedRows.every(function (r) { return r.label && r.verb; });
        var isTwoCol = parsedRows.every(function (r) { return r.label; });

        if (isThreeCol) {
          subHtml =
            '<div class="conj-table-wrap">' +
              '<table class="conj-table">' +
                '<thead><tr>' +
                  '<th>Thì / Trường hợp</th>' +
                  '<th>Chủ ngữ / Điều kiện</th>' +
                  '<th class="col-verb">Động từ</th>' +
                '</tr></thead>' +
                '<tbody>' +
                  parsedRows.map(function (r) {
                    return (
                      '<tr>' +
                        '<td class="cell-label">' + escapeHtml(r.label) + '</td>' +
                        '<td class="cell-subj">' + formatTipHtml(r.body) + '</td>' +
                        '<td class="cell-verb"><span class="kw-verb">' + escapeHtml(r.verb) + '</span></td>' +
                      '</tr>'
                    );
                  }).join('') +
                '</tbody>' +
              '</table>' +
            '</div>';
        } else if (isTwoCol) {
          subHtml =
            '<div class="conj-table-wrap">' +
              '<table class="conj-table conj-table-2col">' +
                '<thead><tr>' +
                  '<th>Trường hợp</th>' +
                  '<th>Cách chia &amp; Áp dụng</th>' +
                '</tr></thead>' +
                '<tbody>' +
                  parsedRows.map(function (r) {
                    return (
                      '<tr>' +
                        '<td class="cell-label">' + escapeHtml(r.label) + '</td>' +
                        '<td class="cell-subj">' + formatTipHtml(r.body) + '</td>' +
                      '</tr>'
                    );
                  }).join('') +
                '</tbody>' +
              '</table>' +
            '</div>';
        } else {
          subHtml =
            '<ul class="tip-sub-list">' +
            t.sub.map(function (s) {
              return '<li>' + formatTipHtml(s) + '</li>';
            }).join('') +
            '</ul>';
        }
      }
      return (
        '<div class="tip-clean-block">' +
          '<div class="tip-clean-item">' +
            '<span class="tip-num-dot">' + (i + 1) + '</span>' +
            '<div class="tip-clean-content">' +
              '<span class="tip-clean-text">' + formatTipHtml(mainText) + '</span>' +
            '</div>' +
          '</div>' +
          subHtml +
        '</div>'
      );
    }).join('');

    var mistakeBox = document.getElementById('structMistakeBox');
    if (st.mistake && st.mistake.wrong && st.mistake.right) {
      mistakeBox.classList.remove('hidden');
      setText('structMistakeWrong', st.mistake.wrong);
      setText('structMistakeRight', st.mistake.right);
    } else {
      mistakeBox.classList.add('hidden');
    }

    setText('structExampleVi', st.example.vi);
    setText('structExampleEn', st.example.en);

    document.getElementById('formulaCollapsible').classList.toggle('hidden', appState.formulaCollapsed);
    document.getElementById('btnToggleFormula').innerHTML = appState.formulaCollapsed
      ? '<i class="fa-solid fa-chevron-down"></i><span>Mở rộng mô tả</span>'
      : '<i class="fa-solid fa-chevron-up"></i><span>Thu gọn mô tả</span>';

    renderPawMap(st);
    renderCurrentExercise(st);
    renderBottomStructureNav(st);
  }

  function renderPawMap(st) {
    var map = appState.progress[st.id] || {};
    var masteredCount = getStructureMasteredCount(st);
    setText('pawMapHeading', 'DANH SÁCH ' + st.exercises.length + ' BÀI LUYỆN DỊCH');
    setText('structProgressPill', masteredCount + '/' + st.exercises.length + ' đạt');

    document.querySelectorAll('#pawFilterGroup .filter-chip').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-filter') === appState.exerciseFilter);
    });

    var grid = document.getElementById('pawNumberGrid');
    var html = '';
    st.exercises.forEach(function (ex, idx) {
      var rec = map[ex.id];
      var status = rec ? rec.status : 'todo';
      var isCurrent = idx === appState.currentExerciseIndex;
      var isJustStamped = appState.lastStampedKey === (st.id + ':' + ex.id);
      var matchesFilter =
        appState.exerciseFilter === 'all' ||
        (appState.exerciseFilter === 'todo' && status === 'todo') ||
        (appState.exerciseFilter === 'mastered' && status === 'mastered') ||
        (appState.exerciseFilter === 'review' && status === 'review');

      var cls = 'paw-num-btn';
      if (isCurrent) cls += ' current';
      if (status === 'mastered') cls += ' mastered';
      if (status === 'mastered' && isJustStamped) cls += ' just-stamped';
      if (status === 'review') cls += ' review';
      if (!matchesFilter) cls += ' dimmed';

      var tileTitle = 'Câu ' + ex.id + ' (' + escapeHtml(ex.topic) + ')' + (status === 'mastered' ? ' — Đã hoàn thành 🐾' : '');

      html +=
        '<button class="' + cls + '" onclick="selectExercise(' + idx + ')" title="' + tileTitle + '">' +
          '<span>' + ex.id + '</span>' +
          (status === 'mastered' ? '<span class="paw-stamp-mark" aria-hidden="true">' + window.CAT_ART.pawSVG(16) + '</span>' : '') +
        '</button>';
    });
    grid.innerHTML = html;
  }

  function renderCurrentExercise(st) {
    var ex = st.exercises[appState.currentExerciseIndex];
    if (!ex) return;

    var map = appState.progress[st.id] || {};
    var rec = map[ex.id];

    setText('qNumberBadge', 'Câu ' + ex.id + ' / ' + st.exercises.length);
    document.getElementById('qTopicBadge').innerHTML = '<i class="fa-solid fa-tag"></i> ' + escapeHtml(ex.topic);

    updateCurrentStatusBadge(st, ex);

    document.getElementById('btnPrevEx').disabled = appState.currentExerciseIndex <= 0;
    document.getElementById('btnNextEx').disabled = appState.currentExerciseIndex >= st.exercises.length - 1;

    setText('viPromptText', ex.vi);

    var vocabWrap = document.getElementById('vocabChipsWrap');
    vocabWrap.innerHTML = (ex.hints || []).map(function (h) {
      return '<div class="vocab-chip"><strong>' + escapeHtml(h.en) + '</strong><span>— ' + escapeHtml(h.vi) + '</span></div>';
    }).join('');
    setText('cueText', ex.structureCue || st.formula);

    document.getElementById('vocabHintPanel').classList.add('hidden');
    document.getElementById('cueHintPanel').classList.add('hidden');
    document.getElementById('btnVocabHint').classList.remove('active');
    document.getElementById('btnCueHint').classList.remove('active');

    document.getElementById('feedbackPanel').classList.add('hidden');
    document.getElementById('modelAnswerPanel').classList.add('hidden');

    var input = document.getElementById('userTranslationInput');
    input.value = rec && rec.lastInput ? rec.lastInput : '';
    updateWordCount();

    if (rec && rec.status === 'mastered') {
      setPracticeMascot('happy', 'Xuất sắc!');
      populateModelAnswer(ex);
      document.getElementById('modelAnswerPanel').classList.remove('hidden');
    } else {
      setPracticeMascot('study', 'Dịch câu nhé!');
    }

    stopSpeech();
  }

  function renderBottomStructureNav(st) {
    var list = getLevelStructures(st.level);
    var idx = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === st.id) { idx = i; break; }
    }
    var prevBtn = document.getElementById('btnPrevStruct');
    var nextBtn = document.getElementById('btnNextStruct');

    if (idx > 0) {
      prevBtn.disabled = false;
      setText('prevStructLabel', '#' + list[idx - 1].order + ' ' + list[idx - 1].shortTitle);
    } else {
      prevBtn.disabled = true;
      setText('prevStructLabel', 'Đầu danh sách');
    }

    if (idx >= 0 && idx < list.length - 1) {
      nextBtn.disabled = false;
      setText('nextStructLabel', '#' + list[idx + 1].order + ' ' + list[idx + 1].shortTitle);
    } else {
      nextBtn.disabled = true;
      setText('nextStructLabel', 'Cuối bậc ' + st.level);
    }
  }

  function setPracticeMascot(mood, caption) {
    var el = document.getElementById('practiceMascot');
    if (el) {
      el.innerHTML = mood === 'cheer' && window.CAT_ART.cheeringCatSVG
        ? window.CAT_ART.cheeringCatSVG(82)
        : window.CAT_ART.mascotSVG(mood, 76);
    }
    setText('mascotCaption', caption);
  }

  function populateModelAnswer(ex) {
    setText('modelEnSentence', ex.en);
    setText('modelGrammarNote', ex.note || 'Hãy đọc to câu mẫu 2–3 lần để ghi nhớ cấu trúc thật tự nhiên nhé!');

    var altBox = document.getElementById('altAnswersBox');
    var altList = document.getElementById('altAnswersList');
    var alts = (ex.accept || []).filter(function (a) {
      return normalizeSentence(a) !== normalizeSentence(ex.en);
    });

    if (alts.length > 0) {
      altBox.classList.remove('hidden');
      altList.innerHTML = alts.map(function (a) {
        return '<li>' + escapeHtml(a) + '</li>';
      }).join('');
    } else {
      altBox.classList.add('hidden');
    }
  }

  // ==================== SMART FLEXIBLE SENTENCE CHECKER ====================
  var CONTRACTIONS = [
    [/\bcan't\b/g, 'cannot'], [/\bcan not\b/g, 'cannot'],
    [/\bwon't\b/g, 'will not'], [/\bdon't\b/g, 'do not'],
    [/\bdoesn't\b/g, 'does not'], [/\bdidn't\b/g, 'did not'],
    [/\bisn't\b/g, 'is not'], [/\baren't\b/g, 'are not'],
    [/\bwasn't\b/g, 'was not'], [/\bweren't\b/g, 'were not'],
    [/\bhaven't\b/g, 'have not'], [/\bhasn't\b/g, 'has not'],
    [/\bhadn't\b/g, 'had not'], [/\bwouldn't\b/g, 'would not'],
    [/\bcouldn't\b/g, 'could not'], [/\bshouldn't\b/g, 'should not'],
    [/\bit's\b/g, 'it is'], [/\bthat's\b/g, 'that is'],
    [/\bthere's\b/g, 'there is'], [/\bhe's\b/g, 'he is'],
    [/\bshe's\b/g, 'she is'], [/\bi'm\b/g, 'i am'],
    [/\byou're\b/g, 'you are'], [/\bwe're\b/g, 'we are'],
    [/\bthey're\b/g, 'they are'], [/\bi've\b/g, 'i have'],
    [/\bwe've\b/g, 'we have'], [/\bthey've\b/g, 'they have'],
    [/\bi'll\b/g, 'i will'], [/\bwe'll\b/g, 'we will'],
    [/\bthey'll\b/g, 'they will'], [/\bi'd\b/g, 'i would'],
    [/\bthey'd\b/g, 'they would'], [/\bwe'd\b/g, 'we would']
  ];

  var SEMANTIC_EQUIVALENTS = [
    // UK -> US spelling
    [/\bcentre\b/g, 'center'], [/\bcentres\b/g, 'centers'],
    [/\bcolour\b/g, 'color'], [/\bcolours\b/g, 'colors'],
    [/\bfavourite\b/g, 'favorite'], [/\bfavourites\b/g, 'favorites'],
    [/\bprogramme\b/g, 'program'], [/\bprogrammes\b/g, 'programs'],
    [/\bpractise\b/g, 'practice'], [/\bpractises\b/g, 'practices'], [/\bpractised\b/g, 'practiced'], [/\bpractising\b/g, 'practicing'],
    [/\borganise\b/g, 'organize'], [/\borganises\b/g, 'organizes'], [/\borganised\b/g, 'organized'], [/\borganising\b/g, 'organizing'],
    [/\borganisation\b/g, 'organization'], [/\borganisations\b/g, 'organizations'],
    [/\brecognise\b/g, 'recognize'], [/\brealise\b/g, 'realize'], [/\bminimise\b/g, 'minimize'], [/\bmaximise\b/g, 'maximize'],
    [/\bbehaviour\b/g, 'behavior'], [/\bbehaviours\b/g, 'behaviors'],
    [/\bneighbourhood\b/g, 'neighborhood'], [/\bneighbourhoods\b/g, 'neighborhoods'],
    [/\btravelling\b/g, 'traveling'], [/\btravelled\b/g, 'traveled'], [/\btraveller\b/g, 'traveler'], [/\btravellers\b/g, 'travelers'],
    [/\bcancelled\b/g, 'canceled'], [/\blabelled\b/g, 'labeled'], [/\bmodelling\b/g, 'modeling'],
    [/\bdefence\b/g, 'defense'], [/\blicence\b/g, 'license'], [/\banalyse\b/g, 'analyze'], [/\banalysing\b/g, 'analyzing'],
    [/\bprioritise\b/g, 'prioritize'], [/\bcriticise\b/g, 'criticize'], [/\bemphasise\b/g, 'emphasize'],

    // Numbers & currency
    [/\b500000\b|\b500,000\b/g, 'five hundred thousand'],
    [/\b1000000\b|\b1,000,000\b/g, 'one million'],
    [/\b2000000\b|\b2,000,000\b/g, 'two million'],
    [/\b3000000\b|\b3,000,000\b/g, 'three million'],
    [/\b5000000\b|\b5,000,000\b/g, 'five million'],
    [/\bhalf an hour\b/g, 'thirty minutes'],
    [/\b15 mins?\b/g, 'fifteen minutes'], [/\b20 mins?\b/g, 'twenty minutes'], [/\b30 mins?\b/g, 'thirty minutes'],
    [/\b1\b/g, 'one'], [/\b2\b/g, 'two'], [/\b3\b/g, 'three'], [/\b4\b/g, 'four'], [/\b5\b/g, 'five'],
    [/\b6\b/g, 'six'], [/\b7\b/g, 'seven'], [/\b8\b/g, 'eight'], [/\b9\b/g, 'nine'], [/\b10\b/g, 'ten'],
    [/\b15\b/g, 'fifteen'], [/\b20\b/g, 'twenty'], [/\b25\b/g, 'twenty five'], [/\b30\b/g, 'thirty'],
    [/\b40\b/g, 'forty'], [/\b45\b/g, 'forty five'], [/\b50\b/g, 'fifty'], [/\b60\b/g, 'sixty'], [/\b100\b/g, 'one hundred'],
    [/\bvnd\b|\bvnđ\b/g, 'dong'],

    // Safe lexical & noun-phrase synonyms (grammar slots & verb forms remain 100% strict!)
    [/\b(mobile phones|smart phones|smartphones|cell phones|cellphones)\b/g, 'phones'],
    [/\b(mobile phone|smart phone|smartphone|cell phone|cellphone)\b/g, 'phone'],
    [/\b(video games|online games|computer games|mobile games)\b/g, 'games'],
    [/\b(a lot of|lots of|plenty of)\b/g, 'many'],
    [/\b(every day|each day|everyday)\b/g, 'daily'],
    [/\b(at weekends|on weekends|at the weekend|on the weekend)\b/g, 'weekends'],
    [/\b(elderly people|older people|older adults|old people|the elderly|senior citizens)\b/g, 'older_people'],
    [/\b(young people|youngsters|the youth|young adults)\b/g, 'young_people'],
    [/\b(fresh graduates|new graduates|recent graduates)\b/g, 'fresh_graduates'],
    [/\b(office workers|office staff)\b/g, 'office_workers'],
    [/\b(local people|local residents|locals)\b/g, 'local_residents'],
    [/\bpublic transportation\b/g, 'public transport'],
    [/\bhigh schools\b/g, 'secondary schools'], [/\bhigh school\b/g, 'secondary school'],
    [/\buniversities\b/g, 'colleges'], [/\buniversity\b/g, 'college'],
    [/\bkids\b/g, 'children'], [/\bkid\b/g, 'child'],
    [/\b(pupils|learners)\b/g, 'students'], [/\b(pupil|learner)\b/g, 'student'],
    [/\b(workers|staff members)\b/g, 'employees'], [/\bworker\b/g, 'employee'],
    [/\b(consumers|shoppers|buyers)\b/g, 'customers'], [/\b(consumer|shopper|buyer)\b/g, 'customer'],
    [/\b(visitors|travelers)\b/g, 'tourists'], [/\b(visitor|traveler)\b/g, 'tourist'],
    [/\btelevision\b/g, 'tv'],
    [/\bmotorbikes\b/g, 'motorcycles'], [/\bmotorbike\b/g, 'motorcycle'],
    [/\bbicycles\b/g, 'bikes'], [/\bbicycle\b/g, 'bike'],
    [/\b(mom|mum)\b/g, 'mother'], [/\bdad\b/g, 'father'],
    [/\b(elder brother|big brother)\b/g, 'older brother'], [/\b(elder sister|big sister)\b/g, 'older sister'],
    [/\blittle brother\b/g, 'younger brother'], [/\blittle sister\b/g, 'younger sister'],
    [/\bhard\b/g, 'difficult'],
    [/\b(vital|crucial|essential|key)\b/g, 'important'],
    [/\ban opportunity\b/g, 'a chance'],
    [/\b(even though|though)\b/g, 'although'],
    [/\bwhereas\b/g, 'while'],
    [/\bresults in\b/g, 'leads to'], [/\bresult in\b/g, 'lead to'], [/\bresulted in\b/g, 'led to'],
    [/\b(have|has|had)\s+(difficulty|trouble)\s+in\b/g, '$1 difficulty'],
    [/\b(have|has|had)\s+trouble\b/g, '$1 difficulty'],
    [/\blarge\b/g, 'big'], [/\bfast\b/g, 'quick'], [/\bfrequently\b/g, 'often'],
    [/\bnormally\b/g, 'usually'], [/\b(really|quite)\b/g, 'very'],
    [/\bought to\b/g, 'should'],
    [/\bfixes\b/g, 'repairs'], [/\bfix\b/g, 'repair'], [/\bfixed\b/g, 'repaired'], [/\bfixing\b/g, 'repairing'],
    [/\bpurchases\b/g, 'buys'], [/\bpurchase\b/g, 'buy'], [/\bpurchased\b/g, 'bought'], [/\bpurchasing\b/g, 'buying']
  ];

  function normalizeSentence(str) {
    var s = String(str || '')
      .toLowerCase()
      .replace(/[\u2018\u2019\u2032`]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[-–—]/g, ' ');
    CONTRACTIONS.forEach(function (pair) { s = s.replace(pair[0], pair[1]); });
    return s.replace(/[.,!?;:"()]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function canonicalizeForMatch(str) {
    var s = normalizeSentence(str);
    SEMANTIC_EQUIVALENTS.forEach(function (pair) {
      s = s.replace(pair[0], pair[1]);
    });
    return s.replace(/\s+/g, ' ').trim();
  }

  function tokenize(str) {
    var n = normalizeSentence(str);
    return n ? n.split(' ') : [];
  }

  function computeWordDiffArrays(uWords, rWords) {
    var m = uWords.length, n = rWords.length;
    var dp = [];
    for (var i = 0; i <= m; i++) dp[i] = new Array(n + 1).fill(0);
    for (var i = m - 1; i >= 0; i--) {
      for (var j = n - 1; j >= 0; j--) {
        dp[i][j] = uWords[i] === rWords[j]
          ? 1 + dp[i + 1][j + 1]
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    var matched = dp[0][0];
    var tokens = [];
    var x = 0, y = 0;
    while (x < m && y < n) {
      if (uWords[x] === rWords[y]) {
        tokens.push({ type: 'ok', text: rWords[y] });
        x++; y++;
      } else if (dp[x + 1][y] >= dp[x][y + 1]) {
        tokens.push({ type: 'extra', text: uWords[x++] });
      } else {
        tokens.push({ type: 'miss', text: rWords[y++] });
      }
    }
    while (x < m) tokens.push({ type: 'extra', text: uWords[x++] });
    while (y < n) tokens.push({ type: 'miss', text: rWords[y++] });

    var score = Math.round((matched / Math.max(m, n, 1)) * 100);
    return { score: score, tokens: tokens, exact: m === n && matched === n };
  }

  function computeWordDiff(userStr, refStr) {
    return computeWordDiffArrays(tokenize(userStr), tokenize(refStr));
  }

  function evaluateAnswer(userInput, ex) {
    var candidates = [ex.en].concat(ex.accept || []);
    var best = null;
    var uCanonStr = canonicalizeForMatch(userInput);
    var uCanonWords = uCanonStr ? uCanonStr.split(' ') : [];

    for (var i = 0; i < candidates.length; i++) {
      var rawDiff = computeWordDiff(userInput, candidates[i]);
      var rCanonStr = canonicalizeForMatch(candidates[i]);
      var rCanonWords = rCanonStr ? rCanonStr.split(' ') : [];
      var canonDiff = computeWordDiffArrays(uCanonWords, rCanonWords);

      var isExact = rawDiff.exact || canonDiff.exact;
      var effScore = isExact ? 100 : Math.max(rawDiff.score, canonDiff.score);
      if (!best || effScore > best.score || (isExact && !best.exact)) {
        best = { ref: candidates[i], score: effScore, tokens: rawDiff.tokens, exact: isExact };
      }
    }
    return best;
  }

  window.checkUserAnswer = function () {
    var st = findStructureById(appState.currentStructureId);
    if (!st) return;
    var ex = st.exercises[appState.currentExerciseIndex];
    var inputEl = document.getElementById('userTranslationInput');
    var raw = (inputEl.value || '').trim();

    if (!raw) {
      setPracticeMascot('thinking', 'Gõ câu trước nhé!');
      showToast('🐾 Hãy nhập câu dịch tiếng Anh trước khi kiểm tra nhé!');
      inputEl.focus();
      return;
    }

    var result = evaluateAnswer(raw, ex);
    var fbPanel = document.getElementById('feedbackPanel');
    var fbTitle = document.getElementById('feedbackTitle');
    var fbScore = document.getElementById('feedbackScorePill');
    var diffWrap = document.getElementById('wordDiffWrap');
    var diffTokens = document.getElementById('wordDiffTokens');

    if (!appState.progress[st.id]) appState.progress[st.id] = {};
    var prevRec = appState.progress[st.id][ex.id];
    var wasMastered = prevRec && prevRec.status === 'mastered';

    fbPanel.classList.remove('hidden', 'fb-perfect', 'fb-close', 'fb-retry');

    if (result.exact || result.score >= 95) {
      fbPanel.classList.add('fb-perfect');
      fbTitle.textContent = '🐾 Chính xác tuyệt đối! Câu dịch rất tự nhiên!';
      fbScore.textContent = '100% Chuẩn';
      diffWrap.classList.add('hidden');
      setPracticeMascot('cheer', 'Hoan hô! 🎉');

      appState.progress[st.id][ex.id] = { status: 'mastered', lastInput: raw, score: 100 };
      appState.lastStampedKey = st.id + ':' + ex.id;
      var completedAllNow = false;
      if (!wasMastered) {
        appState.pawPoints += 10;
        burstPawConfetti(14);
        completedAllNow = checkBadgeUnlock(st);
      } else {
        burstPawConfetti(8);
      }
      if (!completedAllNow) {
        triggerCatCheer(!wasMastered ? '+10 điểm dấu chân mèo 🐾' : 'Bạn vẫn nhớ rất chắc cấu trúc này! 🐾', false);
      }

      populateModelAnswer(ex);
      document.getElementById('modelAnswerPanel').classList.remove('hidden');
    } else if (result.score >= 78) {
      fbPanel.classList.add('fb-close');
      fbTitle.textContent = '🐱 Gần đúng rồi! Điều chỉnh nhẹ các từ đánh dấu bên dưới nhé.';
      fbScore.textContent = 'Khớp ' + result.score + '%';
      renderWordDiff(diffTokens, result.tokens);
      diffWrap.classList.remove('hidden');
      setPracticeMascot('thinking', 'Sắp đúng rồi!');
      if (!wasMastered) appState.progress[st.id][ex.id] = { status: 'review', lastInput: raw, score: result.score };
    } else {
      fbPanel.classList.add('fb-retry');
      fbTitle.textContent = '🐾 Chưa khớp cấu trúc — mở Gợi ý từ vựng hoặc Khung câu để thử lại nhé!';
      fbScore.textContent = 'Khớp ' + result.score + '%';
      renderWordDiff(diffTokens, result.tokens);
      diffWrap.classList.remove('hidden');
      setPracticeMascot('retry', 'Thử lại nhé!');
      if (!wasMastered) appState.progress[st.id][ex.id] = { status: 'review', lastInput: raw, score: result.score };
    }

    saveState();
    recordSessionAnswer(st, ex, !!(result.exact || result.score >= 95), raw, result.exact ? 100 : result.score);
    try {
      if (window.VstepAccessTracker) {
        var finalPct = result.exact ? 100 : result.score;
        var stTitle = (st.level ? '[' + st.level + '] ' : '') + (st.title || st.formula || st.id);
        var masteredCnt = 0;
        var attemptedCnt = 0;
        Object.keys(appState.progress || {}).forEach(function (sid) {
          var recs = appState.progress[sid] || {};
          Object.keys(recs).forEach(function (eid) {
            attemptedCnt++;
            if (recs[eid] && recs[eid].status === 'mastered') masteredCnt++;
          });
        });
        window.VstepAccessTracker.setContent(stTitle);
        window.VstepAccessTracker.setResult(
          'Đạt ' + masteredCnt + '/' + attemptedCnt + ' câu (' + appState.pawPoints + ' Paw) | Câu gần nhất: ' + finalPct + '%'
        );
        window.VstepAccessTracker.submitWork({
          submissionId: 'sent_' + st.id + '_' + ex.id + '_' + Date.now().toString(36),
          skillType: 'WRITING - LUYỆN CÂU',
          topic: stTitle + ' - Câu ' + (appState.currentExerciseIndex + 1),
          result: finalPct + '% (' + (finalPct >= 95 ? 'Đạt chuẩn' : 'Cần luyện thêm') + ') | Tổng đạt: ' + masteredCnt + ' câu',
          workText: 'Đề tiếng Việt: ' + (ex.vi || '') + '\nHọc viên viết: ' + raw + (ex.en ? '\nĐáp án mẫu: ' + ex.en : '')
        });
      }
    } catch (_) {}
    renderHeaderAndStudentStats();
    renderLevelTabs();
    renderSidebarNav();
    renderPawMap(st);
    updateCurrentStatusBadge(st, ex);
    if (appState.lastStampedKey) {
      setTimeout(function () { appState.lastStampedKey = null; }, 600);
    }
  };

  function updateCurrentStatusBadge(st, ex) {
    var rec = (appState.progress[st.id] || {})[ex.id];
    var isMastered = !!(rec && rec.status === 'mastered');
    var statusBadge = document.getElementById('qStatusBadge');
    if (isMastered) {
      statusBadge.className = 'status-badge st-mastered';
      statusBadge.textContent = '🐾 Đã đạt';
    } else if (rec && rec.status === 'review') {
      statusBadge.className = 'status-badge st-review';
      statusBadge.textContent = 'Cần ôn lại';
    } else {
      statusBadge.className = 'status-badge hidden';
    }
  }

  function renderWordDiff(container, tokens) {
    container.innerHTML = tokens.map(function (t) {
      var cls = t.type === 'ok' ? 'tok-ok' : (t.type === 'miss' ? 'tok-miss' : 'tok-extra');
      var prefix = t.type === 'miss' ? '+ ' : '';
      return '<span class="diff-tok ' + cls + '">' + prefix + escapeHtml(t.text) + '</span>';
    }).join('');
  }

  function checkBadgeUnlock(st) {
    var mastered = getStructureMasteredCount(st);
    if (mastered >= st.exercises.length && !appState.unlockedBadges[st.id]) {
      appState.unlockedBadges[st.id] = true;
      appState.pawPoints += 50;
      showToast('🎉 CHÚC MỪNG! Bạn đã hoàn thành trọn vẹn ' + st.exercises.length + '/' + st.exercises.length + ' câu của cấu trúc này! (+50 điểm 🐾)');
      burstPawConfetti(22);
      triggerCatCheer('Hoàn thành trọn bộ ' + st.exercises.length + '/' + st.exercises.length + ' câu! (+50 điểm 🐾)', true);
      return true;
    }
    return false;
  }

  // ==================== ACTIONS ====================
  window.switchLevel = function (level) {
    appState.activeLevel = level;
    if (appState.currentView === 'welcome') {
      applyLevelAccent(level);
    }
    saveState();
    renderLevelTabs();
    renderSidebarNav();
  };

  window.showWelcomeView = function () {
    stopSpeech();
    appState.currentView = 'welcome';
    renderAll();
    toggleMobileSidebar(false);
    document.getElementById('contentScroll').scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.openStructure = function (structId) {
    var st = findStructureById(structId);
    if (!st) return;
    stopSpeech();
    appState.activeLevel = st.level;
    appState.currentView = 'practice';
    appState.currentStructureId = st.id;
    appState.exerciseFilter = 'all';

    var map = appState.progress[st.id] || {};
    var firstTodo = 0;
    for (var i = 0; i < st.exercises.length; i++) {
      if (!map[st.exercises[i].id] || map[st.exercises[i].id].status !== 'mastered') {
        firstTodo = i;
        break;
      }
    }
    appState.currentExerciseIndex = firstTodo;
    saveState();
    renderAll();
    if (!appState.isTeacher && window.VstepAccessTracker && typeof window.VstepAccessTracker.setContent === 'function') {
      window.VstepAccessTracker.setContent(st.level + ' #' + st.order + ': ' + st.title);
    }
    toggleMobileSidebar(false);
    document.getElementById('contentScroll').scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.startFirstOrContinue = function (level) {
    var list = getLevelStructures(level);
    if (!list.length) return;
    for (var i = 0; i < list.length; i++) {
      if (getStructureMasteredCount(list[i]) < list[i].exercises.length) {
        openStructure(list[i].id);
        return;
      }
    }
    openStructure(list[0].id);
  };

  window.selectExercise = function (idx) {
    var st = findStructureById(appState.currentStructureId);
    if (!st || idx < 0 || idx >= st.exercises.length) return;
    appState.currentExerciseIndex = idx;
    renderPawMap(st);
    renderCurrentExercise(st);
  };

  window.navigateExercise = function (delta) {
    var st = findStructureById(appState.currentStructureId);
    if (!st) return;
    var next = appState.currentExerciseIndex + delta;
    if (next >= 0 && next < st.exercises.length) selectExercise(next);
  };

  window.goNextSmart = function () {
    var st = findStructureById(appState.currentStructureId);
    if (!st) return;
    if (appState.currentExerciseIndex < st.exercises.length - 1) {
      selectExercise(appState.currentExerciseIndex + 1);
    } else {
      showToast('🐾 Bạn đã đến câu cuối cùng (' + st.exercises.length + '/' + st.exercises.length + ') của cấu trúc này!');
    }
  };

  window.navigateStructure = function (delta) {
    var st = findStructureById(appState.currentStructureId);
    if (!st) return;
    var list = getLevelStructures(st.level);
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === st.id) {
        if (list[i + delta]) openStructure(list[i + delta].id);
        return;
      }
    }
  };

  window.setExerciseFilter = function (filter) {
    appState.exerciseFilter = filter;
    var st = findStructureById(appState.currentStructureId);
    if (st) renderPawMap(st);
  };

  window.toggleFormulaDetails = function () {
    appState.formulaCollapsed = !appState.formulaCollapsed;
    var st = findStructureById(appState.currentStructureId);
    if (st) renderPracticeView();
  };

  window.toggleVocabHint = function () {
    var p = document.getElementById('vocabHintPanel');
    var btn = document.getElementById('btnVocabHint');
    var willShow = p.classList.contains('hidden');
    p.classList.toggle('hidden', !willShow);
    btn.classList.toggle('active', willShow);
    if (willShow) setPracticeMascot('thinking', 'Xem từ gợi ý!');
  };

  window.toggleCueHint = function () {
    var p = document.getElementById('cueHintPanel');
    var btn = document.getElementById('btnCueHint');
    var willShow = p.classList.contains('hidden');
    p.classList.toggle('hidden', !willShow);
    btn.classList.toggle('active', willShow);
    if (willShow) setPracticeMascot('thinking', 'Áp khung câu!');
  };

  window.revealModelAnswer = function () {
    var st = findStructureById(appState.currentStructureId);
    if (!st) return;
    var ex = st.exercises[appState.currentExerciseIndex];
    populateModelAnswer(ex);
    var panel = document.getElementById('modelAnswerPanel');
    panel.classList.remove('hidden');
    setPracticeMascot('study', 'Xem rồi gõ lại!');
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  window.clearUserInput = function () {
    var el = document.getElementById('userTranslationInput');
    el.value = '';
    updateWordCount();
    el.focus();
  };

  window.retryCurrentExercise = function () {
    var el = document.getElementById('userTranslationInput');
    el.value = '';
    updateWordCount();
    document.getElementById('feedbackPanel').classList.add('hidden');
    document.getElementById('modelAnswerPanel').classList.add('hidden');
    setPracticeMascot('study', 'Dịch câu nhé!');
    el.focus();
  };

  function updateWordCount() {
    var el = document.getElementById('userTranslationInput');
    var val = (el.value || '').trim();
    setText('wordCountText', (val ? val.split(/\s+/).length : 0) + ' từ');
  }

  // ==================== NATURAL STUDIO VOICE ENGINE (NEURAL TTS) ====================
  var ROBOTIC_VOICE_BLACKLIST = /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|eddy|flo|fred|good news|grandma|grandpa|jester|junior|kathy|organ|ralph|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox|espeak|festival|compact|microsoft david|microsoft zira|microsoft mark|microsoft george|microsoft hazel|microsoft susan)\b/i;

  var currentAudioEl = null;
  var currentAudioSessionId = 0;
  var audioFailoverTimer = null;

  function updateVoiceAccentUI() {
    var label = appState.voiceAccent === 'en-GB' ? 'Giọng UK' : 'Giọng US';
    setText('voiceAccentLabel', label);
  }

  window.toggleVoiceAccent = function () {
    appState.voiceAccent = appState.voiceAccent === 'en-US' ? 'en-GB' : 'en-US';
    saveState();
    updateVoiceAccentUI();
    showToast(appState.voiceAccent === 'en-GB'
      ? '🔊 Đã chuyển giọng đọc sang Anh - Anh (UK) tự nhiên'
      : '🔊 Đã chuyển giọng đọc sang Anh - Mỹ (US) tự nhiên');
  };

  function clearSpeakingButtons() {
    document.querySelectorAll('.btn-tts, .btn-speak-example').forEach(function (b) {
      b.classList.remove('speaking');
    });
  }

  function stopSpeech() {
    currentAudioSessionId++;
    if (audioFailoverTimer) {
      clearTimeout(audioFailoverTimer);
      audioFailoverTimer = null;
    }
    if (currentAudioEl) {
      try {
        currentAudioEl.onended = null;
        currentAudioEl.onerror = null;
        currentAudioEl.onplaying = null;
        currentAudioEl.pause();
        currentAudioEl.removeAttribute('src');
        currentAudioEl.load();
      } catch (e) {}
      currentAudioEl = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    clearSpeakingButtons();
  }

  function cleanSpeechText(raw) {
    return String(raw || '')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function splitSpeechChunks(text, maxLen) {
    var limit = maxLen || 170;
    if (text.length <= limit) return [text];
    var parts = text.match(/[^,;:.!?]+[,;:.!?]*\s*/g) || [text];
    var chunks = [];
    var buf = '';
    parts.forEach(function (p) {
      if ((buf + p).trim().length <= limit) {
        buf += p;
      } else {
        if (buf.trim()) chunks.push(buf.trim());
        if (p.trim().length <= limit) {
          buf = p;
        } else {
          var words = p.trim().split(/\s+/);
          var wBuf = '';
          words.forEach(function (w) {
            if ((wBuf + ' ' + w).trim().length <= limit) {
              wBuf = (wBuf + ' ' + w).trim();
            } else {
              if (wBuf) chunks.push(wBuf);
              wBuf = w;
            }
          });
          buf = wBuf ? wBuf + ' ' : '';
        }
      }
    });
    if (buf.trim()) chunks.push(buf.trim());
    return chunks;
  }

  function pickNaturalBrowserVoice(accent, neuralOnly) {
    if (!('speechSynthesis' in window)) return null;
    var voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return null;
    var wantGB = accent === 'en-GB';
    var primaryLangRe = wantGB ? /^en[-_]GB/i : /^en[-_]US/i;

    var cleanEn = voices.filter(function (v) {
      return /^en[-_](US|GB|AU|CA|IE|NZ)/i.test(v.lang || '') && !ROBOTIC_VOICE_BLACKLIST.test(v.name || '');
    });
    if (!cleanEn.length) return null;

    var neuralTiers = [
      function (v) { return primaryLangRe.test(v.lang) && /microsoft.*(online|natural|neural)/i.test(v.name) && /(ava|emma|jenny|aria|sonia|libby|andrew|brian|ryan|guy)/i.test(v.name); },
      function (v) { return primaryLangRe.test(v.lang) && /microsoft.*(online|natural|neural)/i.test(v.name); },
      function (v) { return primaryLangRe.test(v.lang) && /\b(premium|enhanced|siri)\b/i.test(v.name); }
    ];
    for (var n = 0; n < neuralTiers.length; n++) {
      var foundNeural = cleanEn.find(neuralTiers[n]);
      if (foundNeural) return foundNeural;
    }
    if (neuralOnly) return null;

    var fallbackTiers = [
      function (v) { return /microsoft.*(online|natural|neural)/i.test(v.name); },
      function (v) { return wantGB ? /^google uk english female$/i.test(v.name.trim()) : /^google us english$/i.test(v.name.trim()); },
      function (v) { return /^google (us|uk) english/i.test(v.name.trim()); },
      function (v) { return /\b(premium|enhanced|siri)\b/i.test(v.name); },
      function (v) { return !v.localService && primaryLangRe.test(v.lang); },
      function (v) { return !v.localService && /^en[-_](US|GB)/i.test(v.lang); },
      function (v) { return primaryLangRe.test(v.lang) && /\b(ava|allison|kate|serena|samantha|daniel|karen|moira|tessa|oliver)\b/i.test(v.name); },
      function (v) { return primaryLangRe.test(v.lang); },
      function (v) { return /^en[-_](US|GB|AU)/i.test(v.lang); }
    ];
    for (var i = 0; i < fallbackTiers.length; i++) {
      var found = cleanEn.find(fallbackTiers[i]);
      if (found) return found;
    }
    return cleanEn[0];
  }

  function speakWithBrowserFallback(text, rate, accent, btn, sessionId) {
    if (sessionId !== currentAudioSessionId) return;
    if (!('speechSynthesis' in window)) {
      if (btn) btn.classList.remove('speaking');
      showToast('🐱 Trình duyệt này không hỗ trợ giọng đọc TTS.');
      return;
    }
    window.speechSynthesis.cancel();
    var utter = new SpeechSynthesisUtterance(text);
    var v = pickNaturalBrowserVoice(accent, false);
    if (v) {
      utter.voice = v;
      utter.lang = v.lang;
    } else {
      utter.lang = accent;
    }
    utter.rate = rate < 1 ? 0.76 : 0.93;
    utter.pitch = 1.0;
    utter.onend = utter.onerror = function () {
      if (sessionId === currentAudioSessionId && btn) btn.classList.remove('speaking');
    };
    window.speechSynthesis.speak(utter);
  }

  function speakText(text, rate, btnId) {
    var clean = cleanSpeechText(text);
    if (!clean) return;
    var btn = btnId ? document.getElementById(btnId) : null;
    var wasSameSpeaking = !!(btn && btn.classList.contains('speaking'));

    stopSpeech();
    if (wasSameSpeaking) return; // Clicking the active button again stops playback cleanly

    var sessionId = currentAudioSessionId;
    var accent = appState.voiceAccent || 'en-US';
    var speed = rate || 1.0;
    if (btn) btn.classList.add('speaking');

    // Tier 1: If browser natively provides Microsoft Online Neural / Apple Premium-Enhanced voice, use it immediately
    var topNeural = pickNaturalBrowserVoice(accent, true);
    if (topNeural) {
      var utter = new SpeechSynthesisUtterance(clean);
      utter.voice = topNeural;
      utter.lang = topNeural.lang;
      utter.rate = speed < 1 ? 0.78 : 0.96;
      utter.pitch = 1.0;
      utter.onend = utter.onerror = function () {
        if (sessionId === currentAudioSessionId && btn) btn.classList.remove('speaking');
      };
      window.speechSynthesis.speak(utter);
      return;
    }

    // Tier 2: Google Neural TTS audio stream (natural human intonation across all devices/browsers) with instant fallback
    var chunks = splitSpeechChunks(clean, 170);
    var idx = 0;

    function playNextChunk() {
      if (sessionId !== currentAudioSessionId) return;
      if (idx >= chunks.length) {
        if (btn) btn.classList.remove('speaking');
        return;
      }
      var chunk = chunks[idx++];
      var url = 'https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=' + encodeURIComponent(accent) + '&q=' + encodeURIComponent(chunk);
      var audio = new Audio();
      audio.preload = 'auto';
      audio.referrerPolicy = 'no-referrer';
      audio.playbackRate = speed < 1 ? 0.80 : 0.98;
      if ('preservesPitch' in audio) audio.preservesPitch = true;
      if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;
      if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;

      currentAudioEl = audio;
      var started = false;
      var failedOver = false;

      function triggerFallback() {
        if (failedOver || sessionId !== currentAudioSessionId) return;
        failedOver = true;
        if (audioFailoverTimer) {
          clearTimeout(audioFailoverTimer);
          audioFailoverTimer = null;
        }
        try { audio.pause(); } catch (e) {}
        currentAudioEl = null;
        speakWithBrowserFallback(clean, speed, accent, btn, sessionId);
      }

      audio.onplaying = function () {
        started = true;
        if (audioFailoverTimer) {
          clearTimeout(audioFailoverTimer);
          audioFailoverTimer = null;
        }
      };

      audio.onended = function () {
        if (sessionId !== currentAudioSessionId) return;
        currentAudioEl = null;
        playNextChunk();
      };

      audio.onerror = function () {
        triggerFallback();
      };

      audioFailoverTimer = setTimeout(function () {
        if (!started) triggerFallback();
      }, 2200);

      audio.src = url;
      var playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(function () {
          triggerFallback();
        });
      }
    }

    playNextChunk();
  }

  window.speakModelAnswer = function (rate) {
    var st = findStructureById(appState.currentStructureId);
    if (!st) return;
    speakText(st.exercises[appState.currentExerciseIndex].en, rate, rate < 1 ? 'btnSpeakSlow' : 'btnSpeakNormal');
  };

  window.speakStructureExample = function () {
    var st = findStructureById(appState.currentStructureId);
    if (!st || !st.example) return;
    speakText(st.example.en, 0.98, 'btnSpeakExample');
  };

  // ==================== CHEERING CAT & SOUND EFFECTS ENGINE ====================
  var sfxAudioCtx = null;
  var cheerHideTimer = null;
  var CHEER_PHRASES = [
    'Meow~ Xuất sắc quá! 🎉',
    'Chuẩn không cần chỉnh! 🐾',
    'Mèo hoan hô bạn siêu đỉnh! ✨',
    'Tuyệt vời ông mặt trời! 🌟',
    'Chính xác 100%! Meow~ 💖'
  ];

  function getSfxContext() {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!sfxAudioCtx) sfxAudioCtx = new Ctx();
    if (sfxAudioCtx.state === 'suspended') {
      try { sfxAudioCtx.resume(); } catch (e) {}
    }
    return sfxAudioCtx;
  }

  function playTone(ctx, freq, startTime, duration, peakGain, type) {
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  function playCuteMeow(ctx, startTime) {
    // Soft synthesized cute cat "meow~" chirp using gentle pitch contour + warm lowpass filter
    var osc1 = ctx.createOscillator();
    var osc2 = ctx.createOscillator();
    var filter = ctx.createBiquadFilter();
    var gain = ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(640, startTime);
    osc1.frequency.exponentialRampToValueAtTime(980, startTime + 0.11);
    osc1.frequency.exponentialRampToValueAtTime(610, startTime + 0.34);

    osc2.frequency.setValueAtTime(1280, startTime);
    osc2.frequency.exponentialRampToValueAtTime(1960, startTime + 0.11);
    osc2.frequency.exponentialRampToValueAtTime(1220, startTime + 0.34);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1500, startTime);
    filter.frequency.exponentialRampToValueAtTime(2400, startTime + 0.11);
    filter.frequency.exponentialRampToValueAtTime(1100, startTime + 0.34);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.11, startTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.075, startTime + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.36);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + 0.38);
    osc2.stop(startTime + 0.38);
  }

  function playCatSuccessSound(isGrand) {
    if (!appState.soundFx) return;
    var ctx = getSfxContext();
    if (!ctx) return;
    var t = ctx.currentTime + 0.02;
    if (isGrand) {
      // Joyful 5-note victory fanfare + happy double meow
      var grandNotes = [523.25, 659.25, 783.99, 987.77, 1046.5];
      grandNotes.forEach(function (f, i) {
        playTone(ctx, f, t + i * 0.085, 0.36, 0.16, 'triangle');
        playTone(ctx, f * 2, t + i * 0.085, 0.24, 0.04, 'sine');
      });
      playCuteMeow(ctx, t + 0.48);
    } else {
      // Bright happy ascending chime (C5 -> E5 -> G5 -> C6) + cute meow~
      var notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach(function (f, i) {
        playTone(ctx, f, t + i * 0.075, 0.28, 0.14, 'triangle');
        playTone(ctx, f * 2, t + i * 0.075, 0.18, 0.035, 'sine');
      });
      playCuteMeow(ctx, t + 0.33);
    }
  }

  function playStampPopSound() {
    if (!appState.soundFx) return;
    var ctx = getSfxContext();
    if (!ctx) return;
    var t = ctx.currentTime + 0.01;
    playTone(ctx, 783.99, t, 0.14, 0.11, 'sine');
    playTone(ctx, 1046.5, t + 0.065, 0.2, 0.12, 'triangle');
  }

  function triggerCatCheer(subText, isGrand) {
    playCatSuccessSound(!!isGrand);
    var overlay = document.getElementById('catCheerOverlay');
    var art = document.getElementById('catCheerArt');
    if (!overlay || !art) return;

    art.innerHTML = window.CAT_ART.cheeringCatSVG(isGrand ? 94 : 84);
    var title = isGrand
      ? '🎉 Mèo Hoan Hô! Quá Đỉnh Luôn!'
      : CHEER_PHRASES[Math.floor(Math.random() * CHEER_PHRASES.length)];
    setText('catCheerTitle', title);
    setText('catCheerSub', subText || '+10 điểm dấu chân mèo 🐾');

    overlay.classList.remove('show');
    void overlay.offsetWidth;
    overlay.classList.add('show');
    clearTimeout(cheerHideTimer);
    cheerHideTimer = setTimeout(function () {
      overlay.classList.remove('show');
    }, isGrand ? 3400 : 2400);
  }

  function updateSoundFxUI() {
    var btn = document.getElementById('btnSfxToggle');
    var icon = document.getElementById('sfxIcon');
    if (btn) btn.classList.toggle('is-muted', !appState.soundFx);
    if (icon) icon.className = appState.soundFx ? 'fa-solid fa-bell' : 'fa-solid fa-bell-slash';
  }

  window.toggleSoundFx = function () {
    appState.soundFx = !appState.soundFx;
    saveState();
    updateSoundFxUI();
    if (appState.soundFx) {
      playStampPopSound();
      showToast('🔔 Đã bật âm thanh mèo hoan hô!');
    } else {
      showToast('🔕 Đã tắt âm thanh hiệu ứng.');
    }
  };

  // ==================== LOGIN GATE (STRICT OFFICIAL ROSTER / TEACHER FREE ACCESS) ====================
  var STUDENT_ROSTER = {
    CB210: [
      'Nguyễn Võ Thành Đạt', 'Lê Huỳnh Thanh Duy', 'Nguyễn Cao Kỳ Duyên', 'Đào Ngọc Hân',
      'Trần Văn Hữu', 'Trần Văn Kim Khoa', 'Nguyễn Thanh Nâng', 'Huỳnh Kỳ Nguyên',
      'Võ Thị Kim Nguyên', 'Võ Hùng Sanh', 'Tiền Thị Thanh Thảo', 'Trần Thị Thanh Thảo',
      'Đặng Thị Kim Thoa', 'Trần Thị Tiên Tiên', 'Lê Kim Tuyền'
    ],
    CB211: [
      'Hồ Anh Quân', 'Lê Thành Nghiệp', 'Lê Khánh Lâm', 'Huỳnh Thị Ngọc Thắm',
      'Mai Trần Xuân Mai', 'Lê Thị Uyển Nhi', 'Nguyễn Thụy Thanh Trúc'
    ],
    CB213: [
      'Nguyễn Quốc Anh', 'Hoàng Hợp Minh Châu', 'Đặng Châu Gia Huy', 'Trần Minh Tuệ Mẩn',
      'Đặng Thị Trúc Măng', 'Trương Thị Kha My', 'Ngô Diễm My', 'Chiêm Chúc Ngân',
      'Huỳnh Thị Yến Nhi', 'Phạm Nguyễn Tâm Như', 'Phạm Nhựt Tiến', 'Lê Thị Tú Trinh',
      'Trần Ngọc Vinh'
    ],
    CB219: [
      'Lưu Thị Vân Anh', 'Nguyễn Tuấn Anh', 'Trần Thị Huỳnh Duy', 'Duy Thị Quỳnh Hân',
      'Trần Thị Xuân Hoa', 'Nguyễn Phạm Khang', 'Đặng Văn Khánh', 'Chim Nhật Luân',
      'Lư Vĩnh Phúc', 'Nguyễn Chí Thiện', 'Trần Thị Ngọc Thơ', 'Huỳnh Yến Trang',
      'Thị Thu Trinh', 'Nguyễn Thị Mỹ Xuyên', 'Nguyễn Như Ý'
    ],
    CB220: [
      'Lý Quốc Dũng', 'Phan Minh Khôi', 'Huỳnh Văn My', 'Mai Thúy Ngân',
      'Võ Huỳnh Thảo Nguyên', 'Đặng Dũ Nguyên', 'Nguyễn Gia Nguyễn', 'Trương Thị Thảo Như',
      'Huỳnh Nhật Phát', 'Nguyễn Huỳnh Thanh Sơn', 'Thái Nhựt Thịnh', 'Trần Nguyễn Huỳnh Trâm',
      'Nguyễn Thị Tường Vi', 'Lê Tường Vy', 'Bùi Ngọc Như Ý'
    ],
    ONB103: [
      'Nguyễn Thị Duy', 'Phạm Trần Mỹ Hân', 'Trịnh Thị Thu Hiền', 'Nguyễn Hoàng Kha',
      'Phạm Thị Út Lụa', 'Lê Huỳnh Diễm My', 'Nguyễn Thị Ngọc Mỹ', 'Huỳnh Thị Kim Ngân',
      'Trần Thị Kim Ngân', 'Nguyễn Thị Tiểu Phụng', 'Trần Yến Phụng', 'Phạm Ngọc Thạch',
      'Cao Thị Thu Trang', 'Nguyễn Thị Thanh Tuyền', 'Trần Phạm Phương Uyên', 'Trần Ngô Mỹ Vy'
    ],
    B212: [
      'Nguyễn Duy Hồng Anh', 'Nguyễn Ngọc Minh Anh', 'Nguyễn Lê Mỹ Hân', 'Nguyễn Hồng Minh Huy',
      'Nguyễn Quốc Khải', 'Đoàn Nguyễn Đình Khang', 'Lê Nguyễn Gia Khánh', 'Nguyễn Hữu Khánh',
      'Hồ Thị Ngọc Lan', 'Trần Thị Hồng Lỉnh', 'Võ Thị Triệu Minh', 'Hứa Đình Nghi',
      'Võ Thị Bảo Ngọc', 'Lê Tiến Phát', 'Nguyễn Hoàng Thông', 'Trần Hoàng Thông',
      'Nguyễn Kim Tiền', 'Lê Thị Bảo Trân', 'Võ Thị Diễm Trinh', 'Nguyễn Tấn Trung',
      'Nguyễn Tiến Trung', 'Trần Thị Ánh Tuyết', 'Đặng Nguyễn Khánh Uyên', 'Nguyễn Thị Chúc Yến'
    ]
  };

  // Accepted spelling variants mapped to official canonical student name in the same class
  var STUDENT_NAME_ALIASES = {
    CB213: {
      'tran minh tuean': 'Trần Minh Tuệ Mẩn',
      'pham nhat tien': 'Phạm Nhựt Tiến'
    }
  };

  function stripViTones(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .trim()
      .toLowerCase();
  }

  function normalizeClassCode(classVal) {
    var noTone = stripViTones(classVal).toUpperCase();
    // Allow prefix like "Lớp CB210", "Lop CB210", "Class CB210"
    noTone = noTone.replace(/^(LOP|CLASS)\s*[:.\-]?\s*/, '');
    return noTone.replace(/[^A-Z0-9]/g, '');
  }

  function isLockedStudent(nameVal) {
    var noTone = stripViTones(nameVal).replace(/\s+/g, ' ');
    var compact = noTone.replace(/[^a-z0-9]/g, '');
    return noTone.indexOf('gia tue') !== -1 || compact.indexOf('giatue') !== -1;
  }

  function isTeacherReservedClass(classVal) {
    var upClass = normalizeClassCode(classVal);
    return ['GV', 'TEACHER', 'ADMIN', 'GIAOVIEN', 'PTMN'].indexOf(upClass) !== -1;
  }

  // Strict teacher recognition: MUST match Miss Nguyet's authentic teacher identifier
  // (Prevents students from bypassing login by typing class "GV" or name "teacher/admin")
  function isTeacherAccount(nameVal, classVal) {
    var noToneName = stripViTones(nameVal).replace(/\s+/g, ' ');
    var compactName = noToneName.replace(/[^a-z0-9]/g, '');
    if (!noToneName) return false;

    var exactTeacherNames = [
      'ptmn',
      'co nguyet',
      'miss nguyet',
      'ms nguyet',
      'pham thi minh nguyet',
      'nguyet pham',
      'co minh nguyet',
      'gv ptmn',
      'co nguyet ptmn'
    ];
    if (exactTeacherNames.indexOf(noToneName) !== -1) return true;
    if (
      compactName === 'ptmn' ||
      noToneName === 'minh nguyet' ||
      noToneName.indexOf('pham thi minh nguyet') !== -1 ||
      noToneName.indexOf('miss nguyet') !== -1 ||
      noToneName.indexOf('co nguyet') !== -1
    ) {
      return true;
    }
    return false;
  }

  // Strict roster check: class must exist AND full name must match an official student in that exact class
  function matchStudentInRoster(rawName, rawClass) {
    var normClass = normalizeClassCode(rawClass);
    if (!normClass || !STUDENT_ROSTER[normClass]) {
      return { ok: false, reason: 'invalid_class', normClass: normClass };
    }

    var cleanInputNfc = String(rawName || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
    var cleanInputNoTone = stripViTones(rawName).replace(/\s+/g, ' ');
    if (!cleanInputNoTone || cleanInputNoTone.split(' ').length < 2) {
      return { ok: false, reason: 'invalid_name', normClass: normClass };
    }

    var rosterList = STUDENT_ROSTER[normClass];
    // 1. Exact NFC full-name match
    for (var i = 0; i < rosterList.length; i++) {
      if (rosterList[i].normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase() === cleanInputNfc) {
        return { ok: true, canonicalName: rosterList[i], canonicalClass: normClass };
      }
    }
    // 2. Exact tone-stripped full-name match (every word must match 100% in exact order)
    for (var j = 0; j < rosterList.length; j++) {
      if (stripViTones(rosterList[j]).replace(/\s+/g, ' ') === cleanInputNoTone) {
        return { ok: true, canonicalName: rosterList[j], canonicalClass: normClass };
      }
    }
    // 3. Official spelling-variant aliases for this exact class
    if (STUDENT_NAME_ALIASES[normClass] && STUDENT_NAME_ALIASES[normClass][cleanInputNoTone]) {
      return { ok: true, canonicalName: STUDENT_NAME_ALIASES[normClass][cleanInputNoTone], canonicalClass: normClass };
    }

    return { ok: false, reason: 'invalid_name', normClass: normClass };
  }

  function syncTeacherHintUI() {
    // Kept silent intentionally so login screen stays clean & discreet
  }

  function showLoginError(msg) {
    var errEl = document.getElementById('loginError');
    if (!errEl) return;
    errEl.textContent = msg;
    errEl.style.display = 'block';
  }

  function clearLoginError() {
    var errEl = document.getElementById('loginError');
    if (!errEl) return;
    errEl.textContent = '';
    errEl.style.display = 'none';
  }

  function initLoginGate() {
    var overlay = document.getElementById('loginOverlay');
    var shell = document.getElementById('appShell');
    if (!overlay || !shell) return;

    var nameEl = document.getElementById('loginNameInput');
    var classEl = document.getElementById('loginClassInput');
    var pwdEl = document.getElementById('loginPasswordInput');

    var cachedValid =
      (appState.isTeacher && isTeacherAccount(appState.studentName, appState.studentClass)) ||
      (!appState.isTeacher && !isLockedStudent(appState.studentName) && matchStudentInRoster(appState.studentName, appState.studentClass).ok);

    if (cachedValid) {
      if (nameEl && appState.studentName && appState.studentName !== 'Mèo Chăm Chỉ') {
        nameEl.value = appState.studentName;
      }
      if (classEl && appState.studentClass) {
        classEl.value = appState.studentClass;
      }
    } else {
      if (nameEl) nameEl.value = '';
      if (classEl) classEl.value = '';
    }
    syncTeacherHintUI();

    if (nameEl) {
      nameEl.addEventListener('input', function () { clearLoginError(); syncTeacherHintUI(); });
      nameEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          if (isTeacherAccount(nameEl.value, classEl ? classEl.value : '')) {
            window.handleLoginSubmit();
          } else if (classEl && !classEl.value.trim()) {
            classEl.focus();
          } else if (pwdEl && !pwdEl.value.trim()) {
            pwdEl.focus();
          } else {
            window.handleLoginSubmit();
          }
        }
      });
    }

    if (classEl) {
      classEl.addEventListener('input', function () { clearLoginError(); syncTeacherHintUI(); });
      classEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          if (isTeacherAccount(nameEl ? nameEl.value : '', classEl.value)) {
            window.handleLoginSubmit();
          } else if (pwdEl && !pwdEl.value.trim()) {
            pwdEl.focus();
          } else {
            window.handleLoginSubmit();
          }
        }
      });
    }

    if (pwdEl) {
      pwdEl.addEventListener('input', clearLoginError);
      pwdEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') window.handleLoginSubmit();
      });
    }

    var loggedIn = false;
    try { loggedIn = sessionStorage.getItem(SESSION_LOGIN_KEY) === 'true'; } catch (e) {}

    // Strict session re-verification: kick out any invalid / forged / legacy non-roster session
    if (loggedIn) {
      var sessionValid = false;
      if (appState.isTeacher && isTeacherAccount(appState.studentName, appState.studentClass)) {
        sessionValid = true;
      } else if (!appState.isTeacher && !isLockedStudent(appState.studentName)) {
        var check = matchStudentInRoster(appState.studentName, appState.studentClass);
        if (check.ok) {
          appState.studentName = check.canonicalName;
          appState.studentClass = check.canonicalClass;
          sessionValid = true;
        }
      }
      if (!sessionValid) {
        loggedIn = false;
        try { sessionStorage.removeItem(SESSION_LOGIN_KEY); } catch (e) {}
      }
    }

    if (loggedIn) {
      overlay.classList.add('hidden');
      shell.style.display = 'flex';
      if (activeProfileSlug) {
        pullProfileFromCloud(activeProfileSlug, false);
        if (!appState.isTeacher) startOrResumeStudentSession(false);
      }
    } else {
      overlay.classList.remove('hidden');
      shell.style.display = 'none';
      setTimeout(function () {
        if (nameEl && !nameEl.value.trim()) nameEl.focus();
        else if (classEl && !classEl.value.trim()) classEl.focus();
        else if (pwdEl && !isTeacherAccount(nameEl ? nameEl.value : '', classEl ? classEl.value : '')) pwdEl.focus();
      }, 120);
    }
  }

  window.toggleLoginPassword = function () {
    var pwdEl = document.getElementById('loginPasswordInput');
    var icon = document.getElementById('toggleLoginPwdIcon');
    if (!pwdEl) return;
    var showing = pwdEl.type === 'text';
    pwdEl.type = showing ? 'password' : 'text';
    if (icon) {
      icon.innerHTML = showing
        ? '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>'
        : '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>';
    }
  };

  window.handleLoginSubmit = function () {
    var nameEl = document.getElementById('loginNameInput');
    var classEl = document.getElementById('loginClassInput');
    var pwdEl = document.getElementById('loginPasswordInput');
    var overlay = document.getElementById('loginOverlay');
    var shell = document.getElementById('appShell');

    var rawName = nameEl ? nameEl.value.trim().replace(/\s+/g, ' ') : '';
    var rawClassDisplay = classEl ? classEl.value.trim() : '';
    var normClass = normalizeClassCode(rawClassDisplay);
    var rawPwd = pwdEl ? pwdEl.value.trim() : '';

    if (!rawName) {
      showLoginError('Vui lòng nhập đầy đủ Họ và tên học viên.');
      if (nameEl) nameEl.focus();
      return;
    }

    // 1. Block locked student accounts immediately
    if (isLockedStudent(rawName)) {
      showLoginError('Tài khoản học viên "Gia Tuệ" hiện đã bị KHÓA! Vui lòng liên hệ Giáo viên (Cô Nguyệt).');
      if (nameEl) { nameEl.focus(); nameEl.select(); }
      return;
    }

    var isTeacher = isTeacherAccount(rawName, normClass);

    var targetName = '';
    var targetClass = '';
    var targetIsTeacher = false;

    if (isTeacher) {
      targetName = rawName;
      targetClass = normClass || 'GV';
      targetIsTeacher = true;
    } else {
      // 2. Block non-teachers trying to use teacher class codes (GV / TEACHER / ADMIN)
      if (isTeacherReservedClass(rawClassDisplay)) {
        showLoginError('Mã lớp "' + rawClassDisplay.toUpperCase() + '" chỉ dành riêng cho tài khoản Giáo viên! Học viên vui lòng nhập đúng Họ và tên và Mã lớp của mình.');
        if (classEl) { classEl.focus(); classEl.select(); }
        return;
      }

      if (!normClass) {
        showLoginError('Vui lòng nhập đúng Mã lớp học của bạn.');
        if (classEl) classEl.focus();
        return;
      }

      // 3. Strict Official Class & Full-Name Roster Validation
      var match = matchStudentInRoster(rawName, rawClassDisplay);
      if (!match.ok) {
        if (match.reason === 'invalid_class') {
          showLoginError('Mã lớp "' + rawClassDisplay.toUpperCase() + '" không tồn tại trong hệ thống! Vui lòng nhập đúng mã lớp học của bạn.');
          if (classEl) { classEl.focus(); classEl.select(); }
        } else {
          showLoginError('Họ và tên "' + rawName + '" không có trong danh sách lớp ' + match.normClass + '! Vui lòng kiểm tra lại đầy đủ Họ và tên và đúng Mã lớp của bạn.');
          if (nameEl) { nameEl.focus(); nameEl.select(); }
        }
        return;
      }

      // 4. Verify Student Access Password
      var cleanPwd = rawPwd.replace(/\s+/g, '').toUpperCase();
      if (!cleanPwd) {
        showLoginError('Vui lòng nhập Mật khẩu truy cập dành cho học viên.');
        if (pwdEl) pwdEl.focus();
        return;
      }

      if (cleanPwd !== STUDENT_ACCESS_PASSWORD) {
        showLoginError('Mật khẩu không chính xác! Vui lòng kiểm tra lại mật khẩu lớp học.');
        if (pwdEl) {
          pwdEl.focus();
          pwdEl.select();
        }
        return;
      }

      // Use official canonical accented name & normalized class code from roster
      targetName = match.canonicalName;
      targetClass = match.canonicalClass;
      targetIsTeacher = false;
    }

    clearLoginError();
    loadProfileForName(targetName, targetClass, targetIsTeacher);
    try { sessionStorage.setItem(SESSION_LOGIN_KEY, 'true'); } catch (e) {}

    if (overlay) overlay.classList.add('hidden');
    if (shell) shell.style.display = 'flex';
    appState.currentView = 'welcome';
    renderAll();

    var localMastered = countMasteredInMap(appState.progress);
    showToast(appState.isTeacher
      ? '🐾 Chào mừng Giáo viên ' + appState.studentName + '!'
      : (localMastered > 0
          ? '🐾 Chào mừng ' + appState.studentName + ' quay lại! (' + localMastered + ' câu đã hoàn thành)'
          : '🐾 Chào mừng ' + appState.studentName + ' (' + appState.studentClass + ') bắt đầu luyện viết câu!'));

    pullProfileFromCloud(activeProfileSlug, true);
    if (!appState.isTeacher) {
      try {
        sessionStorage.removeItem('vstep_unified_teacher_flag_sentencewritingpractice');
        sessionStorage.removeItem('vstep_unified_login_cache_sentencewritingpractice');
      } catch (e) {}
      startOrResumeStudentSession(true);
      if (window.VstepAccessTracker) {
        var initB1 = getLevelStats('B1');
        var initB2 = getLevelStats('B2');
        if (typeof window.VstepAccessTracker.setResult === 'function') {
          window.VstepAccessTracker.setResult('Tổng tiến độ: ' + (initB1.mastered + initB2.mastered) + '/' + (initB1.total + initB2.total) + ' (B1: ' + initB1.mastered + ', B2: ' + initB2.mastered + ')');
        }
        if (typeof window.VstepAccessTracker.flush === 'function') {
          setTimeout(function () { window.VstepAccessTracker.flush(); }, 900);
        }
      }
    } else {
      try { sessionStorage.setItem('vstep_unified_teacher_flag_sentencewritingpractice', '1'); } catch (e) {}
      stopStudentSessionTimers();
    }
  };

  window.logoutSession = function () {
    stopSpeech();
    if (activeProfileSlug) {
      saveProfileLocally();
      pushProfileToCloud(true, false);
      flushStudentSession(true);
      if (!appState.isTeacher && window.VstepAccessTracker && typeof window.VstepAccessTracker.flush === 'function') {
        window.VstepAccessTracker.flush();
      }
    }
    stopStudentSessionTimers();
    activeSession = null;
    try { sessionStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY); } catch (e) {}
    try { sessionStorage.removeItem(SESSION_LOGIN_KEY); } catch (e) {}
    try {
      sessionStorage.removeItem('vstep_unified_access_v2_sentencewritingpractice');
      sessionStorage.removeItem('vstep_unified_teacher_flag_sentencewritingpractice');
      sessionStorage.removeItem('vstep_unified_login_cache_sentencewritingpractice');
    } catch (e) {}
    var overlay = document.getElementById('loginOverlay');
    var shell = document.getElementById('appShell');
    var pwdEl = document.getElementById('loginPasswordInput');
    var nameEl = document.getElementById('loginNameInput');
    var classEl = document.getElementById('loginClassInput');
    if (pwdEl) pwdEl.value = '';
    if (nameEl && appState.studentName !== 'Mèo Chăm Chỉ') nameEl.value = appState.studentName;
    if (classEl) classEl.value = appState.studentClass || '';
    clearLoginError();
    syncTeacherHintUI();
    if (shell) shell.style.display = 'none';
    if (overlay) overlay.classList.remove('hidden');
    if (nameEl) setTimeout(function () { nameEl.focus(); nameEl.select(); }, 80);
  };

  // ==================== STUDENT SESSION TRACKER & TEACHER MANAGEMENT DASHBOARD ====================
  function getVietnamDateKey(ts) {
    var d = ts ? new Date(ts) : new Date();
    try {
      var parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).formatToParts(d);
      var y = '', m = '', day = '';
      parts.forEach(function (p) {
        if (p.type === 'year') y = p.value;
        if (p.type === 'month') m = p.value;
        if (p.type === 'day') day = p.value;
      });
      if (y && m && day) return y + '-' + m + '-' + day;
    } catch (e) {}
    var utcMs = d.getTime() + d.getTimezoneOffset() * 60000;
    var vn = new Date(utcMs + 7 * 3600000);
    return vn.getFullYear() + '-' + String(vn.getMonth() + 1).padStart(2, '0') + '-' + String(vn.getDate()).padStart(2, '0');
  }

  function formatVietnamTime(ts) {
    if (!ts) return '—';
    var d = new Date(ts);
    try {
      return new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(d);
    } catch (e) {
      return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    }
  }

  function formatVietnamDateDisplay(dateKey) {
    if (!dateKey || dateKey.length < 10) return dateKey || '—';
    var p = dateKey.split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  }

  function formatDurationVN(totalSec) {
    var sec = Math.max(0, Math.round(totalSec || 0));
    if (sec < 60) return sec > 0 ? (sec + ' giây') : '< 1 phút';
    var hrs = Math.floor(sec / 3600);
    var mins = Math.floor((sec % 3600) / 60);
    var remSec = sec % 60;
    if (hrs > 0) return hrs + ' giờ ' + mins + ' phút';
    if (mins < 5 && remSec > 0) return mins + ' phút ' + remSec + ' giây';
    return mins + ' phút';
  }

  function saveActiveSessionLocal() {
    if (!activeSession) return;
    try {
      sessionStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, JSON.stringify(activeSession));
    } catch (e) {}
  }

  function stopStudentSessionTimers() {
    if (sessionTickInterval) { clearInterval(sessionTickInterval); sessionTickInterval = null; }
    if (sessionHeartbeatInterval) { clearInterval(sessionHeartbeatInterval); sessionHeartbeatInterval = null; }
  }

  function startOrResumeStudentSession(forceNew) {
    if (appState.isTeacher || !activeProfileSlug) return;
    stopStudentSessionTimers();

    var todayKey = getVietnamDateKey();
    var resumed = null;
    if (!forceNew) {
      try {
        var raw = sessionStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && parsed.studentSlug === activeProfileSlug && parsed.date === todayKey && parsed.sessionId) {
            resumed = parsed;
          }
        }
      } catch (e) {}
    }

    if (resumed) {
      activeSession = resumed;
      activeSession.lastActiveAt = Date.now();
    } else {
      var now = Date.now();
      activeSession = {
        sessionId: 's_' + now + '_' + Math.random().toString(36).slice(2, 7),
        date: todayKey,
        studentSlug: activeProfileSlug,
        studentName: appState.studentName,
        studentClass: appState.studentClass || 'CHƯA RÕ',
        loginAt: now,
        lastActiveAt: now,
        durationSeconds: 0,
        correctInSession: 0,
        attemptedInSession: 0,
        correctKeys: {},
        structuresTouched: []
      };
    }

    saveActiveSessionLocal();
    flushStudentSession(false);

    sessionTickInterval = setInterval(function () {
      if (!activeSession || appState.isTeacher) return;
      if (document.visibilityState === 'visible') {
        activeSession.durationSeconds = (activeSession.durationSeconds || 0) + 1;
        activeSession.lastActiveAt = Date.now();
        if (activeSession.durationSeconds % 5 === 0) saveActiveSessionLocal();
      }
    }, 1000);

    sessionHeartbeatInterval = setInterval(function () {
      if (activeSession && !appState.isTeacher && document.visibilityState === 'visible') {
        flushStudentSession(false);
      }
    }, 30000);
  }

  function recordSessionAnswer(st, ex, isCorrect, userSentence, scorePct) {
    if (appState.isTeacher || !activeProfileSlug) return;
    if (!activeSession) startOrResumeStudentSession(false);
    if (!activeSession) return;

    activeSession.lastActiveAt = Date.now();
    activeSession.attemptedInSession = (activeSession.attemptedInSession || 0) + 1;

    var stLabel = st.level + ' #' + st.order;
    if (!Array.isArray(activeSession.structuresTouched)) activeSession.structuresTouched = [];
    if (activeSession.structuresTouched.indexOf(stLabel) === -1) {
      activeSession.structuresTouched.push(stLabel);
    }

    if (isCorrect) {
      if (!activeSession.correctKeys || typeof activeSession.correctKeys !== 'object') {
        activeSession.correctKeys = {};
      }
      var k = st.id + ':' + ex.id;
      if (!activeSession.correctKeys[k]) {
        activeSession.correctKeys[k] = true;
        activeSession.correctInSession = Object.keys(activeSession.correctKeys).length;
      }
    }

    if (userSentence) {
      if (!activeSession.sentenceLogs || typeof activeSession.sentenceLogs !== 'object') {
        activeSession.sentenceLogs = {};
      }
      if (!activeSession.sentenceLogs[st.id] || typeof activeSession.sentenceLogs[st.id] !== 'object') {
        activeSession.sentenceLogs[st.id] = {};
      }
      var exNum = (typeof appState.currentExerciseIndex === 'number' ? appState.currentExerciseIndex + 1 : ex.id);
      activeSession.sentenceLogs[st.id][ex.id] = {
        num: exNum,
        vi: ex.vi || '',
        ans: userSentence,
        ok: !!isCorrect,
        score: typeof scorePct === 'number' ? scorePct : (isCorrect ? 100 : 0)
      };
    }

    saveActiveSessionLocal();
    flushStudentSession(false);

    // Đồng bộ chi tiết tiến độ & câu dịch lên Google Sheet Tổng + File riêng
    if (window.VstepAccessTracker) {
      var b1 = getLevelStats('B1');
      var b2 = getLevelStats('B2');
      var totalM = b1.mastered + b2.mastered;
      var totalA = b1.total + b2.total;
      var stMastered = getStructureMasteredCount(st);
      var topicText = st.level + ' #' + st.order + ': ' + st.title;
      var resultSummary = '+' + (activeSession.correctInSession || 0) + ' câu đúng phiên này | Tổng: ' + totalM + '/' + totalA + ' (B1: ' + b1.mastered + ', B2: ' + b2.mastered + ')';

      if (typeof window.VstepAccessTracker.setContent === 'function') {
        window.VstepAccessTracker.setContent(topicText);
      }
      if (typeof window.VstepAccessTracker.setResult === 'function') {
        window.VstepAccessTracker.setResult(resultSummary);
      }
      if (userSentence && typeof window.VstepAccessTracker.submitWork === 'function') {
        var stLogs = (activeSession.sentenceLogs && activeSession.sentenceLogs[st.id]) || {};
        var lines = Object.keys(stLogs).map(function (eid) { return stLogs[eid]; })
          .sort(function (a, b) { return (a.num || 0) - (b.num || 0); })
          .map(function (item) {
            var tag = item.ok ? '✅ ĐẠT' : ('🔄 ' + item.score + '%');
            return 'Câu ' + item.num + ' [' + tag + ']: ' + item.ans + (item.vi ? '\n   (Đề: ' + item.vi + ')' : '');
          });
        window.VstepAccessTracker.submitWork({
          submissionId: 'sent_' + activeSession.sessionId + '_' + st.id,
          skillType: 'WRITING - LUYỆN VIẾT CÂU',
          topic: topicText,
          result: 'Đạt ' + stMastered + '/' + st.exercises.length + ' câu cấu trúc này | ' + resultSummary,
          workText: lines.join('\n\n')
        });
      }
    }
  }

  function flushStudentSession(useKeepalive) {
    if (!activeSession || appState.isTeacher || !activeSession.sessionId || !activeSession.date) return;
    activeSession.lastActiveAt = Date.now();
    saveActiveSessionLocal();

    var b1Stats = getLevelStats('B1');
    var b2Stats = getLevelStats('B2');
    var payload = {
      sessionId: activeSession.sessionId,
      date: activeSession.date,
      studentSlug: activeSession.studentSlug,
      studentName: appState.studentName || activeSession.studentName,
      studentClass: appState.studentClass || activeSession.studentClass || 'CHƯA RÕ',
      loginAt: activeSession.loginAt,
      lastActiveAt: activeSession.lastActiveAt,
      durationSeconds: activeSession.durationSeconds || 0,
      correctInSession: activeSession.correctInSession || 0,
      attemptedInSession: activeSession.attemptedInSession || 0,
      b1Mastered: b1Stats.mastered,
      b2Mastered: b2Stats.mastered,
      totalMastered: b1Stats.mastered + b2Stats.mastered,
      pawPoints: appState.pawPoints || 0,
      structuresTouched: activeSession.structuresTouched || []
    };

    var url = RTDB_BASE + '/' + RTDB_SESSIONS_NODE + '/' + encodeURIComponent(activeSession.date) + '/' + encodeURIComponent(activeSession.sessionId) + '.json';
    try {
      fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: !!useKeepalive
      }).catch(function () {});
    } catch (e) {}
  }

  // ---- Teacher Dashboard State & Renderer ----
  var tdState = {
    range: 'today', // 'today' | '7days' | 'all' | 'date'
    pickedDate: '',
    tab: 'sessions', // 'sessions' | 'summary'
    sessions: [],
    profiles: [],
    loading: false
  };

  window.openTeacherDashboard = function () {
    if (!appState.isTeacher) return;
    var modal = document.getElementById('teacherDashboardModal');
    if (!modal) return;
    tdState.pickedDate = getVietnamDateKey();
    var dateInp = document.getElementById('tdDateFilter');
    if (dateInp) dateInp.value = tdState.pickedDate;
    modal.classList.remove('hidden');
    toggleMobileSidebar(false);
    window.refreshTeacherDashboard();
  };

  window.closeTeacherDashboard = function () {
    var modal = document.getElementById('teacherDashboardModal');
    if (modal) modal.classList.add('hidden');
  };

  window.setTdRange = function (range) {
    tdState.range = range;
    if (range === 'today') {
      tdState.pickedDate = getVietnamDateKey();
      var dateInp = document.getElementById('tdDateFilter');
      if (dateInp) dateInp.value = tdState.pickedDate;
    }
    document.querySelectorAll('#tdRangeChips .td-chip').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-range') === range);
    });
    window.renderTeacherDashboardView();
  };

  window.onTdDatePick = function () {
    var dateInp = document.getElementById('tdDateFilter');
    if (!dateInp || !dateInp.value) return;
    tdState.pickedDate = dateInp.value;
    tdState.range = 'date';
    document.querySelectorAll('#tdRangeChips .td-chip').forEach(function (btn) {
      btn.classList.remove('active');
    });
    window.renderTeacherDashboardView();
  };

  window.setTdTab = function (tab) {
    tdState.tab = tab;
    var t1 = document.getElementById('tdTabSessions');
    var t2 = document.getElementById('tdTabSummary');
    if (t1) t1.classList.toggle('active', tab === 'sessions');
    if (t2) t2.classList.toggle('active', tab === 'summary');
    window.renderTeacherDashboardView();
  };

  window.refreshTeacherDashboard = function () {
    if (!appState.isTeacher) return;
    var wrap = document.getElementById('tdTableWrap');
    var icon = document.getElementById('tdRefreshIcon');
    if (icon) icon.classList.add('fa-spin');
    if (wrap) wrap.innerHTML = '<div class="td-empty-state"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải dữ liệu học viên từ máy chủ...</div>';

    var pSessions = fetch(RTDB_BASE + '/' + RTDB_SESSIONS_NODE + '.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
    var pProfiles = fetch(RTDB_BASE + '/' + RTDB_NODE + '.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });

    Promise.all([pSessions, pProfiles]).then(function (res) {
      if (icon) icon.classList.remove('fa-spin');
      var rawSessions = res[0] || {};
      var rawProfiles = res[1] || {};

      var flatSessions = [];
      Object.keys(rawSessions).forEach(function (dateKey) {
        var dayObj = rawSessions[dateKey];
        if (!dayObj || typeof dayObj !== 'object') return;
        Object.keys(dayObj).forEach(function (sid) {
          var rec = dayObj[sid];
          if (!rec || typeof rec !== 'object') return;
          if (!rec.date) rec.date = dateKey;
          flatSessions.push(rec);
        });
      });
      flatSessions.sort(function (a, b) { return (b.loginAt || 0) - (a.loginAt || 0); });
      tdState.sessions = flatSessions;

      var profList = [];
      Object.keys(rawProfiles).forEach(function (slug) {
        var p = rawProfiles[slug];
        if (!p || typeof p !== 'object' || p.isTeacher) return;
        var b1Count = 0, b2Count = 0;
        var prog = p.progress || {};
        Object.keys(prog).forEach(function (stId) {
          var stMap = prog[stId];
          if (!stMap || typeof stMap !== 'object') return;
          Object.keys(stMap).forEach(function (exId) {
            if (stMap[exId] && stMap[exId].status === 'mastered') {
              if (stId.indexOf('b1-') === 0) b1Count++;
              else if (stId.indexOf('b2-') === 0) b2Count++;
            }
          });
        });
        profList.push({
          slug: slug,
          studentName: p.studentName || slug,
          studentClass: p.studentClass || '—',
          b1Mastered: b1Count,
          b2Mastered: b2Count,
          totalMastered: b1Count + b2Count,
          pawPoints: p.pawPoints || 0,
          updatedAt: p.updatedAt || 0
        });
      });
      tdState.profiles = profList;

      populateTdClassFilter();
      window.renderTeacherDashboardView();
    });
  };

  function populateTdClassFilter() {
    var sel = document.getElementById('tdClassFilter');
    if (!sel) return;
    var prev = sel.value || 'ALL';
    var clsSet = {};
    tdState.sessions.forEach(function (s) { if (s.studentClass) clsSet[s.studentClass] = true; });
    tdState.profiles.forEach(function (p) { if (p.studentClass && p.studentClass !== '—') clsSet[p.studentClass] = true; });
    var classes = Object.keys(clsSet).sort();
    sel.innerHTML = '<option value="ALL">Tất cả lớp (' + classes.length + ')</option>' +
      classes.map(function (c) { return '<option value="' + escapeHtml(c) + '">' + escapeHtml(c) + '</option>'; }).join('');
    if (prev && (prev === 'ALL' || clsSet[prev])) sel.value = prev;
  }

  function getFilteredTdSessions() {
    var todayKey = getVietnamDateKey();
    var clsVal = (document.getElementById('tdClassFilter') || {}).value || 'ALL';
    var q = stripViTones(((document.getElementById('tdSearchInput') || {}).value || ''));

    var sevenDaysAgoTs = Date.now() - 6 * 86400000;
    var sevenDaysKey = getVietnamDateKey(sevenDaysAgoTs);

    return tdState.sessions.filter(function (s) {
      if (tdState.range === 'today' && s.date !== todayKey) return false;
      if (tdState.range === 'date' && tdState.pickedDate && s.date !== tdState.pickedDate) return false;
      if (tdState.range === '7days' && s.date < sevenDaysKey) return false;
      if (clsVal !== 'ALL' && (s.studentClass || '') !== clsVal) return false;
      if (q) {
        var hay = stripViTones((s.studentName || '') + ' ' + (s.studentClass || ''));
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  window.renderTeacherDashboardView = function () {
    var filteredSessions = getFilteredTdSessions();
    var uniqueStudents = {};
    var sumCorrect = 0;
    var sumDuration = 0;

    filteredSessions.forEach(function (s) {
      uniqueStudents[s.studentSlug || stripViTones(s.studentName)] = true;
      sumCorrect += (s.correctInSession || 0);
      sumDuration += (s.durationSeconds || 0);
    });

    setText('tdKpiStudents', Object.keys(uniqueStudents).length);
    setText('tdKpiSessions', filteredSessions.length);
    setText('tdKpiCorrect', sumCorrect + ' câu');
    setText('tdKpiDuration', formatDurationVN(sumDuration));

    var wrap = document.getElementById('tdTableWrap');
    if (!wrap) return;

    var totalAllB1 = getLevelStats('B1').total || 800;
    var totalAllB2 = getLevelStats('B2').total || 600;
    var totalAllEx = totalAllB1 + totalAllB2;

    if (tdState.tab === 'sessions') {
      if (!filteredSessions.length) {
        wrap.innerHTML = '<div class="td-empty-state">🐾 Chưa có lượt đăng nhập luyện tập nào của học viên trong khoảng thời gian đã chọn.</div>';
        return;
      }
      var rowsHtml = filteredSessions.map(function (s) {
        var startT = formatVietnamTime(s.loginAt);
        var endT = formatVietnamTime(s.lastActiveAt || s.loginAt);
        var durText = formatDurationVN(s.durationSeconds || Math.round(((s.lastActiveAt || s.loginAt) - (s.loginAt || 0)) / 1000));
        var structs = Array.isArray(s.structuresTouched) ? s.structuresTouched : [];
        var structHtml = structs.length
          ? '<div class="td-struct-tags">' + structs.map(function (st) { return '<span class="td-struct-tag">' + escapeHtml(st) + '</span>'; }).join('') + '</div>'
          : '<span class="td-sub-meta">Xem cấu trúc</span>';

        return (
          '<tr>' +
            '<td class="td-center"><strong>' + escapeHtml(formatVietnamDateDisplay(s.date)) + '</strong></td>' +
            '<td><span class="td-student-name">' + escapeHtml(s.studentName || 'Học viên') + '</span><span class="td-class-badge">' + escapeHtml(s.studentClass || '—') + '</span></td>' +
            '<td class="td-time-range">' + escapeHtml(startT + ' → ' + endT) + '</td>' +
            '<td class="td-center"><span class="td-duration-pill"><i class="fa-regular fa-clock"></i> ' + escapeHtml(durText) + '</span></td>' +
            '<td class="td-center">' +
              '<span class="td-correct-pill"><i class="fa-solid fa-paw"></i> +' + (s.correctInSession || 0) + ' câu đúng</span>' +
              '<span class="td-sub-meta">' + (s.attemptedInSession || 0) + ' lượt bấm kiểm tra</span>' +
            '</td>' +
            '<td class="td-center">' +
              '<strong>' + (s.totalMastered || 0) + '/' + totalAllEx + '</strong>' +
              '<span class="td-sub-meta">B1: ' + (s.b1Mastered || 0) + ' • B2: ' + (s.b2Mastered || 0) + '</span>' +
            '</td>' +
            '<td>' + structHtml + '</td>' +
          '</tr>'
        );
      }).join('');

      wrap.innerHTML =
        '<table class="td-table">' +
          '<thead><tr>' +
            '<th>Ngày</th>' +
            '<th>Học viên &amp; Lớp</th>' +
            '<th>Giờ đăng nhập</th>' +
            '<th>Thời gian luyện</th>' +
            '<th>Đúng trong phiên</th>' +
            '<th>Tổng tiến độ</th>' +
            '<th>Cấu trúc đã luyện</th>' +
          '</tr></thead>' +
          '<tbody>' + rowsHtml + '</tbody>' +
        '</table>';
    } else {
      // Summary tab: combine all profiles + session aggregates
      var clsVal = (document.getElementById('tdClassFilter') || {}).value || 'ALL';
      var q = stripViTones(((document.getElementById('tdSearchInput') || {}).value || ''));

      var aggMap = {};
      tdState.profiles.forEach(function (p) {
        aggMap[p.slug] = {
          slug: p.slug,
          studentName: p.studentName,
          studentClass: p.studentClass,
          b1Mastered: p.b1Mastered,
          b2Mastered: p.b2Mastered,
          totalMastered: p.totalMastered,
          pawPoints: p.pawPoints,
          sessionsCount: 0,
          totalSeconds: 0,
          lastDate: p.updatedAt ? getVietnamDateKey(p.updatedAt) : '',
          lastTime: p.updatedAt || 0
        };
      });
      tdState.sessions.forEach(function (s) {
        var sl = s.studentSlug || slugifyStudentName(s.studentName);
        if (!sl) return;
        if (!aggMap[sl]) {
          aggMap[sl] = {
            slug: sl,
            studentName: s.studentName || sl,
            studentClass: s.studentClass || '—',
            b1Mastered: s.b1Mastered || 0,
            b2Mastered: s.b2Mastered || 0,
            totalMastered: s.totalMastered || 0,
            pawPoints: s.pawPoints || 0,
            sessionsCount: 0,
            totalSeconds: 0,
            lastDate: s.date || '',
            lastTime: s.lastActiveAt || s.loginAt || 0
          };
        }
        aggMap[sl].sessionsCount += 1;
        aggMap[sl].totalSeconds += (s.durationSeconds || 0);
        if ((s.lastActiveAt || s.loginAt || 0) > aggMap[sl].lastTime) {
          aggMap[sl].lastTime = s.lastActiveAt || s.loginAt || 0;
          aggMap[sl].lastDate = s.date || getVietnamDateKey(aggMap[sl].lastTime);
          if (s.studentClass) aggMap[sl].studentClass = s.studentClass;
        }
        if ((s.totalMastered || 0) > aggMap[sl].totalMastered) {
          aggMap[sl].totalMastered = s.totalMastered;
          aggMap[sl].b1Mastered = s.b1Mastered || 0;
          aggMap[sl].b2Mastered = s.b2Mastered || 0;
        }
      });

      var summaryList = Object.keys(aggMap).map(function (k) { return aggMap[k]; }).filter(function (item) {
        if (clsVal !== 'ALL' && (item.studentClass || '') !== clsVal) return false;
        if (q) {
          var hay = stripViTones((item.studentName || '') + ' ' + (item.studentClass || ''));
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });
      summaryList.sort(function (a, b) {
        return (b.totalMastered - a.totalMastered) || (b.lastTime - a.lastTime);
      });

      if (!summaryList.length) {
        wrap.innerHTML = '<div class="td-empty-state">🐾 Chưa có dữ liệu học viên nào khớp bộ lọc.</div>';
        return;
      }

      var sumRows = summaryList.map(function (item, idx) {
        var lastStr = item.lastTime
          ? (formatVietnamDateDisplay(item.lastDate || getVietnamDateKey(item.lastTime)) + ' • ' + formatVietnamTime(item.lastTime))
          : '—';
        return (
          '<tr>' +
            '<td class="td-center"><strong>' + (idx + 1) + '</strong></td>' +
            '<td><span class="td-student-name">' + escapeHtml(item.studentName) + '</span><span class="td-class-badge">' + escapeHtml(item.studentClass || '—') + '</span></td>' +
            '<td class="td-center"><strong>' + item.sessionsCount + '</strong> lượt</td>' +
            '<td class="td-center"><span class="td-duration-pill"><i class="fa-regular fa-clock"></i> ' + escapeHtml(formatDurationVN(item.totalSeconds)) + '</span></td>' +
            '<td class="td-center"><strong>' + item.b1Mastered + '</strong> / ' + totalAllB1 + '</td>' +
            '<td class="td-center"><strong>' + item.b2Mastered + '</strong> / ' + totalAllB2 + '</td>' +
            '<td class="td-center"><span class="td-correct-pill"><i class="fa-solid fa-paw"></i> ' + item.totalMastered + ' / ' + totalAllEx + '</span></td>' +
            '<td class="td-center">' + escapeHtml(lastStr) + '</td>' +
          '</tr>'
        );
      }).join('');

      wrap.innerHTML =
        '<table class="td-table">' +
          '<thead><tr>' +
            '<th>#</th>' +
            '<th>Học viên &amp; Lớp</th>' +
            '<th>Số phiên học</th>' +
            '<th>Tổng thời gian</th>' +
            '<th>B1 đạt</th>' +
            '<th>B2 đạt</th>' +
            '<th>Tổng câu đạt</th>' +
            '<th>Hoạt động gần nhất</th>' +
          '</tr></thead>' +
          '<tbody>' + sumRows + '</tbody>' +
        '</table>';
    }
  };

  window.exportTeacherCsv = function () {
    var list = getFilteredTdSessions();
    if (!list.length) {
      showToast('🐾 Không có dữ liệu phiên học nào để xuất Excel.');
      return;
    }
    var headers = ['Ngày', 'Học viên', 'Lớp', 'Giờ đăng nhập', 'Giờ kết thúc', 'Thời gian luyện tập', 'Số câu đúng trong phiên', 'Lượt kiểm tra', 'Tổng B1 đạt', 'Tổng B2 đạt', 'Tổng câu đạt', 'Cấu trúc đã luyện'];
    function csvCell(v) {
      var s = String(v == null ? '' : v).replace(/"/g, '""');
      return '"' + s + '"';
    }
    var lines = [headers.map(csvCell).join(',')];
    list.forEach(function (s) {
      lines.push([
        formatVietnamDateDisplay(s.date),
        s.studentName || '',
        s.studentClass || '',
        formatVietnamTime(s.loginAt),
        formatVietnamTime(s.lastActiveAt || s.loginAt),
        formatDurationVN(s.durationSeconds || 0),
        s.correctInSession || 0,
        s.attemptedInSession || 0,
        s.b1Mastered || 0,
        s.b2Mastered || 0,
        s.totalMastered || 0,
        Array.isArray(s.structuresTouched) ? s.structuresTouched.join(' | ') : ''
      ].map(csvCell).join(','));
    });

    var csvContent = '\uFEFF' + lines.join('\r\n');
    var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'QuanLyHocVien_VietCau_' + getVietnamDateKey() + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('📥 Đã xuất báo cáo Excel (.csv) thành công!');
  };

  // ==================== MODALS, THEME & EFFECTS ====================
  window.toggleTheme = function () {
    appState.theme = appState.theme === 'dark' ? 'light' : 'dark';
    applyTheme(appState.theme);
    saveState();
  };

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    var icon = document.getElementById('themeIcon');
    if (icon) icon.className = theme === 'dark' ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
  }

  window.toggleMobileSidebar = function (force) {
    var sb = document.getElementById('sidebar');
    var bd = document.getElementById('sidebarBackdrop');
    var open = typeof force === 'boolean' ? force : !sb.classList.contains('open');
    sb.classList.toggle('open', open);
    bd.classList.toggle('open', open);
  };

  window.openNameModal = function () {
    if (!appState.isTeacher) return;
    var input = document.getElementById('studentNameInput');
    input.value = appState.studentName;
    document.getElementById('nameModal').classList.remove('hidden');
    setTimeout(function () { input.focus(); input.select(); }, 60);
  };

  window.closeNameModal = function () {
    document.getElementById('nameModal').classList.add('hidden');
  };

  window.saveStudentName = function () {
    if (!appState.isTeacher) {
      closeNameModal();
      return;
    }
    var val = (document.getElementById('studentNameInput').value || '').trim();
    if (!val) {
      closeNameModal();
      return;
    }
    var newSlug = slugifyStudentName(val);
    if (newSlug && newSlug !== activeProfileSlug) {
      if (activeProfileSlug) {
        saveProfileLocally();
        pushProfileToCloud(true, false);
      }
      loadProfileForName(val, appState.studentClass, appState.isTeacher);
      renderAll();
      pullProfileFromCloud(activeProfileSlug, true);
    } else {
      appState.studentName = val;
      saveState();
      renderHeaderAndStudentStats();
    }
    closeNameModal();
    showToast('🐾 Đang học với hồ sơ của ' + appState.studentName + '!');
  };

  window.confirmResetProgress = function () {
    if (!confirm('Bạn có chắc muốn đặt lại toàn bộ tiến độ và điểm chân mèo của ' + appState.studentName + ' không?')) return;
    appState.pawPoints = 0;
    appState.progress = {};
    appState.unlockedBadges = {};
    saveState(true);
    pushProfileToCloud(false, false);
    renderAll();
    showToast('🐾 Đã đặt lại toàn bộ tiến độ của ' + appState.studentName + '.');
  };

  var toastTimer = null;
  function showToast(msg) {
    var el = document.getElementById('catToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }

  function burstPawConfetti(count) {
    var layer = document.getElementById('pawConfettiLayer');
    if (!layer) return;
    var n = count || 10;
    var colors = ['#E55472', '#FB7185', '#5457D6', '#F59E0B', '#10B981'];
    for (var i = 0; i < n; i++) {
      var span = document.createElement('span');
      span.className = 'confetti-paw';
      var size = 16 + Math.floor(Math.random() * 12);
      var col = colors[i % colors.length];
      span.innerHTML = window.CAT_ART.pawSVG(size, col, col);
      span.style.left = (20 + Math.random() * 60) + '%';
      span.style.top = (58 + Math.random() * 20) + '%';
      span.style.setProperty('--rot', (Math.random() * 80 - 40) + 'deg');
      span.style.animationDelay = (Math.random() * 0.2) + 's';
      layer.appendChild(span);
      (function (node) { setTimeout(function () { node.remove(); }, 1500); })(span);
    }
  }

  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function formatTipHtml(str) {
    var safe = escapeHtml(str || '');
    safe = safe.replace(/`([^`]+)`/g, '<span class="kw-verb">$1</span>');
    safe = safe.replace(/\*\*([^*]+)\*\*/g, '<span class="kw-hl">$1</span>');
    safe = safe.replace(/\*([^*]+)\*/g, '<em class="kw-em">$1</em>');
    return safe;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  window.VstepGetLiveAnswerKey = function (inputId) {
    if (inputId && inputId !== 'userTranslationInput') return null;
    try {
      var st = findStructureById(appState.currentStructureId);
      if (!st || !Array.isArray(st.exercises)) return null;
      var ex = st.exercises[appState.currentExerciseIndex];
      if (!ex) return null;
      var answers = [ex.en].concat(ex.accept || []).map(function (x) { return String(x || '').trim(); }).filter(Boolean);
      return answers.length ? { answers: answers, prompt: ex.vi || '', key: st.id + ':' + ex.id } : null;
    } catch (_) {
      return null;
    }
  };

  document.addEventListener('DOMContentLoaded', init);
})();
