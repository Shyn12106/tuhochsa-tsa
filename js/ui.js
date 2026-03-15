import { $, escapeHTML, pad2, mmss, toast } from "./util.js";
import { CFG, MAP1_POS_15 } from "./config.js";
import { mapState, saveState } from "./storage.js";
import { getLessonTitle } from "./lessons.js";
import { getMCQAnswer } from "./answers.js";
import {
  getQuestionSpec,
  checkShortAnswer,
  checkDragDrop,
  checkMSQ,
} from "./questionTypes.js";

export const Scene = {
  HOME: "home",
  MENU: "menu",
  MAP_PICK: "map_pick",
  MAP: "map",
  PLAY: "play",
  RESULT: "result",
  STAGE_PICK: "stage_pick",
  EXAM_FINAL: "exam_final", // ✅ tổng kết 3 phần
};

const ADMIN_FACEBOOK_URL = "https://web.facebook.com/bao.hoang.18062/";

export function createRenderer({
  appEl,
  stateRef,
  activeRef,
  audio,
  onSceneChange = null,
}) {
  let scene = Scene.HOME;
  let timerT = null;

  activeRef.side ??= { hintOpen: false, solOpen: false };

  // run-state: KHÔNG lưu theo câu vào localStorage
  activeRef.run ??= null;
  activeRef.runKey ??= null;

  // exam context
  activeRef.exam ??= null; // { stageIndex, stages:[...], stageSummaries:[], pick:{} }
  activeRef.lastSummary ??= null;

  function setScene(s) {
    scene = s;
    render();
  }

  function stopTimer() {
    if (timerT) {
      clearInterval(timerT);
      timerT = null;
    }
  }

  function setPlayWideMode(on) {
    appEl.classList.toggle("appPlayWide", !!on);
  }

  function getAdminFacebookHref() {
    return ADMIN_FACEBOOK_URL &&
      ADMIN_FACEBOOK_URL !== "PASTE_YOUR_FACEBOOK_URL_HERE"
      ? ADMIN_FACEBOOK_URL
      : "#";
  }

  function shouldShowAdminFab(currentScene = scene) {
    return (
      currentScene === Scene.HOME ||
      currentScene === Scene.MENU ||
      currentScene === Scene.MAP_PICK ||
      currentScene === Scene.MAP
    );
  }

  function renderAdminFab(currentScene = scene) {
    if (!shouldShowAdminFab(currentScene)) return;

    const fbHref = getAdminFacebookHref();
    appEl.insertAdjacentHTML(
      "beforeend",
      `
        <a
          class="adminFab"
          id="adminFacebookBtn"
          href="${escapeHTML(fbHref)}"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Mở Facebook admin"
          title="Facebook admin"
        >
          <span class="adminFabIcon" aria-hidden="true">☎</span>
        </a>
      `,
    );

    const fbBtn = $("#adminFacebookBtn", appEl);
    if (fbBtn) {
      fbBtn.onclick = (e) => {
        if (ADMIN_FACEBOOK_URL === "PASTE_YOUR_FACEBOOK_URL_HERE") {
          e.preventDefault();
          toast("Hãy dán link Facebook admin trong file ui.js");
        }
      };
    }
  }

  function levelPos(i) {
    return MAP1_POS_15[i - 1] || MAP1_POS_15[0];
  }

  function buildPath({
    modeKey,
    mapIndex,
    levelIndex,
    stageKey,
    comboKey,
    prefix,
    qNum,
  }) {
    const base = `${CFG.assetRoot}/${modeKey}/map${pad2(mapIndex)}/lv${pad2(levelIndex)}/`;
    const stage = stageKey ? `${stageKey}/` : "";
    const combo = comboKey ? `${comboKey}/` : "";
    const num = String(qNum).padStart(CFG.pad, "0");
    return `${base}${stage}${combo}${prefix}${num}.${CFG.imgExt}`;
  }

  // ===== Exam stages fallback đúng yêu cầu =====
  function resolveExamStages(leaf) {
    if (leaf?.stages?.length) return leaf.stages;

    // ĐGNL - Luyện Đề
    if (leaf?.modeKey === "nl_luyende") {
      return [
        {
          key: "dinhluong",
          name: "Phần 1: Định Lượng",
          questionCount: 50,
          timerSec: 75 * 60,
        },
        {
          key: "dinhtinh",
          name: "Phần 2: Định Tính",
          questionCount: 50,
          timerSec: 60 * 60,
        },
        {
          key: "khta",
          name: "Phần 3: Khoa Học + Tiếng Anh",
          questionCount: 50,
          timerSec: 60 * 60,
          requiresPick: true,
        },
      ];
    }

    // ĐGTD - Luyện Đề
    if (leaf?.modeKey === "td_luyende") {
      return [
        {
          key: "toan",
          name: "Phần 1: Tư Duy Toán",
          questionCount: 40,
          timerSec: 60 * 60,
        },
        {
          key: "doc",
          name: "Phần 2: Đọc Hiểu",
          questionCount: 20,
          timerSec: 30 * 60,
        },
        {
          key: "khoahoc",
          name: "Phần 3: Tư Duy Khoa Học",
          questionCount: 40,
          timerSec: 60 * 60,
        },
      ];
    }
    return [];
  }

  function normalizeComboKey(arr) {
    const slug = (s) =>
      String(s)
        .trim()
        .toLowerCase()
        .replaceAll("đ", "d")
        .replaceAll(" ", "-")
        .replaceAll("—", "-")
        .replaceAll("–", "-");
    return arr.map(slug).sort().join("-");
  }

  function getStageContext() {
    const leaf = activeRef.leaf;
    if (leaf?.type !== "exam") return null;

    activeRef.exam ??= {
      stageIndex: 0,
      stages: resolveExamStages(leaf),
      stageSummaries: [],
      pick: null,
    };
    activeRef.exam.stages = resolveExamStages(leaf);

    const idx = activeRef.exam.stageIndex || 0;
    const st = activeRef.exam.stages[idx];
    if (!st) return null;

    let stageKey = st.key;
    let stageName = st.name || `Phần ${idx + 1}`;
    let comboKey = null;

    // ĐGNL - Phần 3 chọn đề
    if (leaf.modeKey === "nl_luyende" && st.requiresPick) {
      const pick = activeRef.exam.pick;
      if (!pick) {
        return {
          needsPick: true,
          stageIndex: idx,
          stageCount: activeRef.exam.stages.length,
        };
      }
      if (pick.type === "english") {
        stageKey = "tieng-anh";
        stageName = "Phần 3: Tiếng Anh";
      } else if (pick.type === "science") {
        stageKey = "khoa-hoc";
        comboKey = pick.comboKey;
        stageName = `Phần 3: Khoa Học (${comboKey})`;
      }
    }

    return {
      needsPick: false,
      stageIndex: idx,
      stageCount: activeRef.exam.stages.length,
      rawStageKey: st.key,
      stageKey,
      stageName,
      comboKey,
      questionCount: st.questionCount,
      timerSec: st.timerSec,
      requiresPick: !!st.requiresPick,
    };
  }

  function ensureRun(questionCount, runKeyExtra = "") {
    const key = `${activeRef.serverId}|${activeRef.modeKey}|${activeRef.mapIndex}|${activeRef.levelIndex}|${runKeyExtra}`;
    if (activeRef.runKey !== key || !activeRef.run) {
      activeRef.runKey = key;
      activeRef.run = {
        qIndex: 0,
        attempted: {},
        correctOnce: {},
        wrong: 0,
        correct: 0,
        your: {},
        deadline: null,
      };
    }
    activeRef.run.qIndex = Math.max(
      0,
      Math.min(activeRef.run.qIndex, questionCount - 1),
    );
    return activeRef.run;
  }

  function ensureDeadline(run, timerSec) {
    if (!timerSec) return null;
    if (!run.deadline) run.deadline = Date.now() + timerSec * 1000;
    return run.deadline;
  }

  function finishExamAndReturnToMap() {
    const leaf = activeRef.leaf;
    const mp = mapState(
      stateRef,
      activeRef.serverId,
      activeRef.modeKey,
      activeRef.mapIndex,
    );
    mp.levels ||= {};
    mp.levels[String(activeRef.levelIndex)] = { completed: true };

    const max = mp.highestUnlocked || 1;
    if (activeRef.levelIndex >= max) {
      mp.highestUnlocked = Math.min(
        leaf.levelCount || 15,
        activeRef.levelIndex + 1,
      );
    }

    saveState(stateRef);
    setScene(Scene.MAP);
  }

  // ===== HOME =====
  function renderHome() {
    stopTimer();
    const serverCfg = CFG.servers[activeRef.serverId];
    const parts = serverCfg.parts;

    appEl.innerHTML = `
      <section class="hero">
        <div class="heroContent">
          <div>
            <h1 class="h1">${escapeHTML(serverCfg.name)}</h1>
            <div class="small" style="margin-top:8px;">Chọn Học Phần.</div>
          </div>
        </div>
      </section>

      <section class="lobbyShell">
        <div class="lobbyMain">
          <div class="gridMenu" id="grid"></div>
        </div>
      </section>    `;

    const grid = $("#grid", appEl);
    grid.innerHTML = parts
      .map((p) => {
        const locked = p.type === "locked";
        return `
        <div class="menuCard ${locked ? "locked" : ""}" data-id="${escapeHTML(p.id)}">
          <div class="menuTitle">${escapeHTML(p.name)}</div>
          <div class="menuDesc">${locked ? "coming soon" : "Nhấn để vào"}</div>
          ${locked ? `<div class="badgeSoon">coming soon</div>` : ``}
        </div>
      `;
      })
      .join("");

    grid.querySelectorAll("[data-id]").forEach((card) => {
      card.onclick = () => {
        const id = card.getAttribute("data-id");
        const part = parts.find((x) => x.id === id);
        audio.click();
        if (part.type === "locked") {
          toast("coming soon");
          return;
        }

        activeRef.stack = [{ id: part.id, name: part.name, type: part.type }];
        if (part.type === "menu") setScene(Scene.MENU);
        else startLeaf(part);
      };
    });
  }

  // ===== MENU =====
  function renderMenu() {
    stopTimer();
    const serverCfg = CFG.servers[activeRef.serverId];
    const current = activeRef.stack[activeRef.stack.length - 1];
    const parent = serverCfg.parts.find((p) => p.id === current.id);
    const items = parent.items || [];

    appEl.innerHTML = `
      <div class="sectionHead">
        <div>
          <div class="sectionTitle">${escapeHTML(parent.name)}</div>
          <div class="breadcrumb">${[
            CFG.servers[activeRef.serverId].name,
            ...activeRef.stack.map((x) => x.name),
            activeRef.leaf?.name,
          ]
            .filter(Boolean)
            .map((t, i) =>
              i === 0 ? `<b>${escapeHTML(t)}</b>` : escapeHTML(t),
            )
            .join(" › ")}</div>
        </div>
        <div class="btnRow" style="margin-top:0;">
          <button class="btn btnGhost" id="back">← Quay lại</button>
        </div>
      </div>
      <div class="gridMenu" id="grid"></div>
    `;

    $("#back", appEl).onclick = () => {
      audio.click();
      activeRef.stack.pop();
      setScene(activeRef.stack.length ? Scene.MENU : Scene.HOME);
    };

    const grid = $("#grid", appEl);
    grid.innerHTML = items
      .map((it) => {
        const locked = it.type === "locked";
        return `
        <div class="menuCard ${locked ? "locked" : ""}" data-id="${escapeHTML(it.id)}">
          <div class="menuTitle">${escapeHTML(it.name)}</div>
          <div class="menuDesc">${locked ? "coming soon" : "Nhấn để vào"}</div>
          ${locked ? `<div class="badgeSoon">coming soon</div>` : ``}
        </div>
      `;
      })
      .join("");

    grid.querySelectorAll("[data-id]").forEach((card) => {
      card.onclick = () => {
        const id = card.getAttribute("data-id");
        const it = items.find((x) => x.id === id);
        audio.click();
        if (it.type === "locked") {
          toast("coming soon");
          return;
        }
        startLeaf(it);
      };
    });
  }

  function startLeaf(leaf) {
    activeRef.leaf = leaf;
    activeRef.modeKey = leaf.modeKey;
    activeRef.mapIndex = 1;
    activeRef.levelIndex = 1;

    activeRef.side.hintOpen = false;
    activeRef.side.solOpen = false;

    activeRef.runKey = null;
    activeRef.run = null;
    activeRef.lastSummary = null;

    activeRef.exam =
      leaf.type === "exam"
        ? {
            stageIndex: 0,
            stages: resolveExamStages(leaf),
            stageSummaries: [],
            pick: null,
          }
        : null;

    setScene(Scene.MAP_PICK);
  }

  // ===== MAP PICK =====
  function renderMapPick() {
    stopTimer();
    const leaf = activeRef.leaf;
    const maps = Array.from({ length: leaf.mapCount }, (_, i) => i + 1);

    appEl.innerHTML = `
      <div class="sectionHead">
        <div>
          <div class="sectionTitle">${escapeHTML(leaf.name)}</div>
          <div class="breadcrumb">${[
            CFG.servers[activeRef.serverId].name,
            ...activeRef.stack.map((x) => x.name),
            leaf.name,
          ]
            .map((t, i) =>
              i === 0 ? `<b>${escapeHTML(t)}</b>` : escapeHTML(t),
            )
            .join(" › ")}</div>
          <div class="small" style="margin-top:6px;">Chọn map</div>
        </div>
        <div class="btnRow" style="margin-top:0;"><button class="btn btnGhost" id="back">← Quay lại</button></div>
      </div>
      <section class="mapPickGrid" id="grid"></section>
    `;

    $("#back", appEl).onclick = () => {
      audio.click();
      activeRef.leaf = null;
      activeRef.modeKey = null;
      setScene(activeRef.stack.length ? Scene.MENU : Scene.HOME);
    };

    const grid = $("#grid", appEl);
    grid.innerHTML = maps
      .map(
        (m) => `
      <button class="mapCard" data-map="${m}">
        <img class="mapThumb" src="${CFG.mapBg}" alt="map">
        <div class="mapCardBody">
          <div class="mapName">Map ${pad2(m)}</div>
          <div class="mapDesc">${escapeHTML(getLessonTitle(activeRef.modeKey, m))}</div>
        </div>
      </button>
    `,
      )
      .join("");

    grid.querySelectorAll("[data-map]").forEach((btn) => {
      btn.onclick = () => {
        audio.click();
        activeRef.mapIndex = Number(btn.getAttribute("data-map"));
        setScene(Scene.MAP);
      };
    });
  }

  // ===== MAP =====
  function renderMap() {
    stopTimer();
    const leaf = activeRef.leaf;
    const count = leaf.levelCount || CFG.levelCountDefault;

    const mp = mapState(
      stateRef,
      activeRef.serverId,
      activeRef.modeKey,
      activeRef.mapIndex,
    );
    const unlockedMax = mp.highestUnlocked || 1;
    mp.levels ||= {};

    appEl.innerHTML = `
      <div class="sectionHead">
        <div>
          <div class="sectionTitle">${escapeHTML(leaf.name)} • Map ${pad2(activeRef.mapIndex)}</div>
          <div class="breadcrumb">${[
            CFG.servers[activeRef.serverId].name,
            ...activeRef.stack.map((x) => x.name),
            leaf.name,
            `Map ${pad2(activeRef.mapIndex)}`,
          ]
            .map((t, i) =>
              i === 0 ? `<b>${escapeHTML(t)}</b>` : escapeHTML(t),
            )
            .join(" › ")}</div>
        </div>
        <div class="btnRow" style="margin-top:0;"><button class="btn btnGhost" id="back">← Quay lại</button></div>
      </div>

      <section class="mapWrap">
        <div class="mapToolbar">
          <button class="btn btnGhost" id="btnLeft">←</button>
          <div class="small">Mở khóa: <b>${unlockedMax}</b>/${count}</div>
          <button class="btn btnGhost" id="btnRight">→</button>
        </div>

        <div class="mapViewport" id="mapViewport">
          <div class="mapInner">
            <img class="mapImg" src="${CFG.mapBg}" alt="Map" draggable="false">
            <div class="mapNodes" id="mapNodes"></div>
          </div>
        </div>
      </section>
    `;

    $("#back", appEl).onclick = () => {
      audio.click();
      setScene(Scene.MAP_PICK);
    };

    const nodes = $("#mapNodes", appEl);
    nodes.innerHTML = Array.from({ length: count }, (_, k) => {
      const n = k + 1;
      const pos = levelPos(n);
      const done = !!mp.levels?.[String(n)]?.completed;

      let cls = "levelNode";
      if (n > unlockedMax) cls += " locked";
      if (done) cls += " done";
      if (n === unlockedMax && !done) cls += " current";

      return `<button class="${cls}" data-lv="${n}" style="left:${pos.x}%; top:${pos.y}%;"></button>`;
    }).join("");

    nodes.querySelectorAll("[data-lv]").forEach((btn) => {
      btn.onclick = () => {
        const n = Number(btn.getAttribute("data-lv"));
        audio.click();
        if (n > unlockedMax) {
          toast("Thử thách chưa mở");
          return;
        }

        activeRef.levelIndex = n;
        activeRef.runKey = null;
        activeRef.run = null;
        activeRef.lastSummary = null;

        if (activeRef.leaf?.type === "exam") {
          activeRef.exam = {
            stageIndex: 0,
            stages: resolveExamStages(activeRef.leaf),
            stageSummaries: [],
            pick: null,
          };
        } else {
          activeRef.exam = null;
        }

        setScene(Scene.PLAY);
      };
    });

    const viewport = $("#mapViewport", appEl);
    $("#btnLeft", appEl).onclick = () =>
      viewport.scrollBy({
        left: -Math.round(viewport.clientWidth * 0.65),
        behavior: "smooth",
      });
    $("#btnRight", appEl).onclick = () =>
      viewport.scrollBy({
        left: Math.round(viewport.clientWidth * 0.65),
        behavior: "smooth",
      });
  }

  // ===== STAGE PICK (chỉ dùng cho ĐGNL - phần 3) =====
  function renderStagePick() {
    stopTimer();
    const subjects = ["Vật Lý", "Hoá Học", "Sinh Học", "Lịch Sử", "Địa Lý"];
    const selected = new Set();

    appEl.innerHTML = `
      <section class="panel">
        <div class="sectionTitle">Chọn đề cho Phần 3</div>
        <div class="small" style="margin-top:8px;">
          Chọn <b>Tiếng Anh</b> hoặc <b>Khoa Học</b>. Nếu chọn Khoa Học, chọn tiếp <b>3/5 môn</b>.
        </div>

        <div class="btnRow" style="margin-top:14px;">
          <button class="btn" id="pickEnglish">Tiếng Anh</button>
          <button class="btn btnGhost" id="pickScience">Khoa Học</button>
          <button class="btn btnGhost" id="backPlay">← Quay lại</button>
        </div>

        <div class="panel" id="scienceBox" style="display:none;margin-top:14px;">
          <div class="sectionTitle" style="font-size:16px;">Chọn 3/5 môn</div>
          <div class="small" style="margin-top:6px;">${subjects.join(" • ")}</div>
          <div class="btnRow" id="subBtns" style="margin-top:12px;"></div>
          <div class="btnRow" style="margin-top:12px;"><button class="btn" id="confirmCombo">Xác nhận tổ hợp</button></div>
          <div class="small" id="comboNote" style="margin-top:8px;"></div>
        </div>
      </section>
    `;

    $("#backPlay", appEl).onclick = () => {
      audio.click();
      setScene(Scene.PLAY);
    };

    $("#pickEnglish", appEl).onclick = () => {
      audio.click();
      activeRef.exam.pick = { type: "english" };
      activeRef.runKey = null;
      activeRef.run = null;
      setScene(Scene.PLAY);
    };

    const scienceBox = $("#scienceBox", appEl);
    $("#pickScience", appEl).onclick = () => {
      audio.click();
      scienceBox.style.display = "";
    };

    const subBtns = $("#subBtns", appEl);
    const note = $("#comboNote", appEl);

    subBtns.innerHTML = subjects
      .map(
        (s) =>
          `<button class="btn btnGhost" data-sub="${escapeHTML(s)}">${escapeHTML(s)}</button>`,
      )
      .join("");

    function refreshNote() {
      note.textContent = `Đang chọn: ${Array.from(selected).join(" • ")} (${selected.size}/3)`;
    }

    subBtns.querySelectorAll("[data-sub]").forEach((btn) => {
      btn.onclick = () => {
        audio.click();
        const s = btn.getAttribute("data-sub");
        if (selected.has(s)) selected.delete(s);
        else {
          if (selected.size >= 3) {
            toast("Chỉ chọn tối đa 3 môn");
            return;
          }
          selected.add(s);
        }
        btn.style.outline = selected.has(s)
          ? "3px solid rgba(255,176,0,.35)"
          : "none";
        btn.style.borderColor = selected.has(s)
          ? "rgba(255,176,0,.35)"
          : "rgba(0,0,0,.12)";
        refreshNote();
      };
    });

    $("#confirmCombo", appEl).onclick = () => {
      if (selected.size !== 3) {
        toast("Bạn phải chọn đúng 3 môn");
        return;
      }
      audio.click();
      const comboKey = normalizeComboKey(Array.from(selected));
      activeRef.exam.pick = { type: "science", comboKey };
      activeRef.runKey = null;
      activeRef.run = null;
      setScene(Scene.PLAY);
    };
  }

  // ===== PLAY =====
  function renderPlay() {
    const leaf = activeRef.leaf;

    const stx = getStageContext();
    if (stx?.needsPick) {
      setScene(Scene.STAGE_PICK);
      return;
    }

    const stageKey = stx ? stx.stageKey : null;
    const stageName = stx ? stx.stageName : null;
    const comboKey = stx ? stx.comboKey : null;
    const stageIndex = stx ? stx.stageIndex : 0;
    const stageCount = stx ? stx.stageCount : 0;

    const questionCount = stx ? stx.questionCount : (leaf.questionCount ?? 10);
    const timerSec = stx ? stx.timerSec : (leaf.timerSec ?? null);

    const run = ensureRun(questionCount, `${stageKey || ""}|${comboKey || ""}`);
    const qIndex = run.qIndex;

    const qImg = buildPath({
      modeKey: activeRef.modeKey,
      mapIndex: activeRef.mapIndex,
      levelIndex: activeRef.levelIndex,
      stageKey,
      comboKey,
      prefix: CFG.prefixes.q,
      qNum: qIndex + 1,
    });
    const hintImg = buildPath({
      modeKey: activeRef.modeKey,
      mapIndex: activeRef.mapIndex,
      levelIndex: activeRef.levelIndex,
      stageKey,
      comboKey,
      prefix: CFG.prefixes.hint,
      qNum: qIndex + 1,
    });
    const solImg = buildPath({
      modeKey: activeRef.modeKey,
      mapIndex: activeRef.mapIndex,
      levelIndex: activeRef.levelIndex,
      stageKey,
      comboKey,
      prefix: CFG.prefixes.sol,
      qNum: qIndex + 1,
    });

    const mapKey = `map${pad2(activeRef.mapIndex)}`;
    const lvKey = `lv${pad2(activeRef.levelIndex)}`;

    const qSpec = getQuestionSpec({
      modeKey: activeRef.modeKey,
      mapIndex: activeRef.mapIndex,
      levelIndex: activeRef.levelIndex,
      qIndex,
      stageKey,
      comboKey,
    });
    const qType = qSpec.type || "mcq";

    const attempted = !!run.attempted[String(qIndex)];
    const attemptedCount = Object.keys(run.attempted).length;
    const progressPct = Math.round(
      (attemptedCount / Math.max(1, questionCount)) * 100,
    );

    const deadline = ensureDeadline(run, timerSec);
    const remaining = deadline
      ? Math.max(0, Math.floor((deadline - Date.now()) / 1000))
      : null;
    stopTimer();

    const showSide = !!(activeRef.side.hintOpen || activeRef.side.solOpen);
    const bothOpen = !!(activeRef.side.hintOpen && activeRef.side.solOpen);
    setPlayWideMode(showSide);

    const stageInfoLine = stx
      ? `<div class="small" style="margin-top:6px;">
           <b>${escapeHTML(stageName)}</b> (Phần ${stageIndex + 1}/${stageCount}) • ${questionCount} câu • ${Math.floor(timerSec / 60)} phút
           ${leaf.modeKey === "nl_luyende" && stx.rawStageKey === "khta" ? ` • <button class="btn btnGhost" id="btnChangePick" style="padding:6px 10px;border-radius:14px;">Đổi đề</button>` : ``}
         </div>`
      : ``;

    appEl.innerHTML = `
      <div class="playLayout ${showSide ? "withSide" : ""}">
        <div class="playLeft">
          <div class="playTopRow">
            <div style="min-width:280px;">
              <div class="sectionTitle">
                ${escapeHTML(CFG.servers[activeRef.serverId].name)} • ${escapeHTML(leaf.name)}
                • Map ${pad2(activeRef.mapIndex)} • Thử thách ${activeRef.levelIndex}
              </div>
              ${stageInfoLine}

              <div class="progressWrap">
                <div class="progressBar"><div class="progressFill" id="progressFill" style="width:${progressPct}%"></div></div>
                <div class="progressMeta">
                  <div class="small">Tiến độ: <b>${attemptedCount}</b>/${questionCount} câu</div>
                  <div class="small">Đúng: <b>${run.correct}</b> • Sai: <b>${run.wrong}</b> • Dạng: <b>${escapeHTML(qType)}</b></div>
                </div>
              </div>

              <div class="small" style="margin-top:6px;">Câu ${qIndex + 1}/${questionCount}</div>
            </div>

            <div class="playTopActions">
              ${deadline ? `<span class="timerPill" id="timerPill">⏳ ${mmss(remaining)}</span>` : ``}
              <button class="btn btnGhost" id="btnQNav">Mục lục câu</button>
              <button class="btn btnGhost" id="btnHintToggle">${activeRef.side.hintOpen ? "Ẩn gợi ý" : "Gợi ý"}</button>
              <button class="btn btnGhost ${attempted ? "" : "disabled"}" id="btnSolToggle">${activeRef.side.solOpen ? "Ẩn lời giải" : "Lời giải"}</button>
              <button class="btn btnGhost" id="btnBackMap">← Bản đồ</button>
              <button class="btn btnDanger playSubmitTop" id="btnSubmitPart">${stx ? "Nộp phần này" : "Nộp bài làm"}</button>
            </div>
          </div>

          <section class="panel">
            <p class="qTitle">Đề bài:</p>

            <div class="qImgWrap" id="qWrap">
              <img id="qImg" src="${escapeHTML(qImg)}" alt="Câu hỏi" draggable="false">
              <div class="ddOverlay" id="ddOverlay" style="display:none;"></div>
            </div>
            <div id="qImgErr" class="imgError" style="display:none;"></div>

            <div class="answerArea" id="answerArea"></div>

            <div class="btnRow" style="margin-top:12px;">
              <button class="btn btnGhost" id="btnPrev">← Câu trước</button>
              <button class="btn btnGhost" id="btnNext">Câu tiếp theo →</button>
            </div>

            <div class="small" id="feedback" style="margin-top:10px;"></div>
          </section>
        </div>

        <div class="playRight ${bothOpen ? "bothOpen" : ""}">
          <div class="sideCard hintCard" id="hintCard">
            <div class="sideHeader">Gợi ý</div>
            <div class="sideBody" style="${activeRef.side.hintOpen ? "" : "display:none;"}">
              <img id="hintImg" src="${escapeHTML(hintImg)}" alt="Gợi ý">
              <div id="hintErr" class="imgError" style="display:none;margin-top:10px;"></div>
            </div>
          </div>

          <div class="sideCard solCard" id="solCard">
            <div class="sideHeader">Lời giải</div>
            <div class="sideBody" id="solBody" style="${activeRef.side.solOpen ? "" : "display:none;"}">
              <div id="solLock" class="sideLock" style="${attempted ? "display:none;" : ""}">
                Bạn cần nộp/kiểm tra ít nhất 1 lần ở câu này để mở lời giải.
              </div>
              <img id="solImg" src="${escapeHTML(solImg)}" alt="Lời giải" style="${attempted ? "" : "display:none;"}">
              <div id="solErr" class="imgError" style="display:none;margin-top:10px;"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    const btnChangePick = $("#btnChangePick", appEl);
    if (btnChangePick) {
      btnChangePick.onclick = () => {
        audio.click();
        activeRef.exam.pick = null;
        activeRef.runKey = null;
        activeRef.run = null;
        setScene(Scene.STAGE_PICK);
      };
    }

    const feedback = $("#feedback", appEl);

    $("#btnBackMap", appEl).onclick = () => {
      audio.click();
      setScene(Scene.MAP);
    };
    $("#btnHintToggle", appEl).onclick = () => {
      audio.click();
      activeRef.side.hintOpen = !activeRef.side.hintOpen;
      setScene(Scene.PLAY);
    };
    $("#btnSolToggle", appEl).onclick = () => {
      if (!run.attempted[String(qIndex)]) {
        toast("Hãy nộp/kiểm tra 1 lần trước");
        return;
      }
      audio.click();
      activeRef.side.solOpen = !activeRef.side.solOpen;
      setScene(Scene.PLAY);
    };

    $("#qImg", appEl).onerror = () => {
      const box = $("#qImgErr", appEl);
      box.style.display = "block";
      box.innerHTML = `Không tải được ảnh: <code>${escapeHTML(qImg)}</code>`;
    };
    $("#hintImg", appEl).onerror = () => {
      const box = $("#hintErr", appEl);
      box.style.display = "block";
      box.innerHTML = `Chưa có gợi ý: <code>${escapeHTML(hintImg)}</code>`;
    };
    $("#solImg", appEl).onerror = () => {
      const box = $("#solErr", appEl);
      box.style.display = "block";
      box.innerHTML = `Chưa có lời giải: <code>${escapeHTML(solImg)}</code>`;
    };

    function refreshProgressAndSolLock() {
      const attemptedCountNow = Object.keys(run.attempted).length;
      const pct = Math.round(
        (attemptedCountNow / Math.max(1, questionCount)) * 100,
      );
      const fill = $("#progressFill", appEl);
      if (fill) fill.style.width = pct + "%";

      const attemptedNow = !!run.attempted[String(run.qIndex)];
      const solBtn = $("#btnSolToggle", appEl);
      solBtn.classList.toggle("disabled", !attemptedNow);

      const lock = $("#solLock", appEl);
      const img = $("#solImg", appEl);
      if (activeRef.side.solOpen) {
        lock.style.display = attemptedNow ? "none" : "";
        img.style.display = attemptedNow ? "" : "none";
      }
    }

    // ===== MỤC LỤC CÂU =====
    $("#btnQNav", appEl).onclick = () => {
      audio.click();
      const cells = Array.from({ length: questionCount }, (_, i) => {
        const isCur = i === run.qIndex;
        const isAtt = !!run.attempted[String(i)];
        const cls = [
          "qnavCell",
          isCur ? "current" : "",
          isAtt ? "attempted" : "",
        ]
          .join(" ")
          .trim();
        return `<button class="${cls}" data-jump="${i}">${i + 1}</button>`;
      }).join("");

      const old = document.querySelector(".toolOverlay");
      if (old) old.remove();

      const overlay = document.createElement("div");
      overlay.className = "toolOverlay";
      overlay.innerHTML = `
        <div class="toolModal">
          <div class="toolTop">
            <div class="toolTitle">Mục lục câu • ${run.qIndex + 1}/${questionCount}</div>
            <button class="toolClose" id="closeQNav">✕</button>
          </div>
          <div class="toolBody">
            <div class="qnavGrid">${cells}</div>
            <div class="qnavLegend">
              <span class="small"><span class="qdot none"></span> Chưa nộp</span>
              <span class="small"><span class="qdot att"></span> Đã nộp/kiểm tra</span>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);

      overlay.querySelector("#closeQNav").onclick = () => overlay.remove();
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) overlay.remove();
      });

      overlay.querySelectorAll("[data-jump]").forEach((b) => {
        b.onclick = () => {
          run.qIndex = Number(b.getAttribute("data-jump"));
          overlay.remove();
          setScene(Scene.PLAY);
        };
      });
    };

    function markAttempt(isCorrect, yourValue, correctValue) {
      run.attempted[String(qIndex)] = true;
      run.your[String(qIndex)] = {
        type: qType,
        your: yourValue,
        correct: correctValue,
      };

      if (isCorrect === null) {
        feedback.textContent = "⚠️ Câu này chưa cấu hình đáp án.";
        feedback.style.color = "#7c4a00";
        refreshProgressAndSolLock();
        return;
      }

      if (isCorrect) {
        feedback.textContent = "✅ Đúng!";
        feedback.style.color = "#16a34a";
        if (!run.correctOnce[String(qIndex)]) {
          run.correctOnce[String(qIndex)] = true;
          run.correct += 1;
        }
      } else {
        feedback.textContent = "❌ Sai!";
        feedback.style.color = "#dc2626";
        run.wrong += 1;
      }
      refreshProgressAndSolLock();
    }

    // ===== Answer UI =====
    const answerArea = $("#answerArea", appEl);
    const ddOverlay = $("#ddOverlay", appEl);
    ddOverlay.style.display = "none";
    ddOverlay.innerHTML = "";

    if (qType === "mcq") {
      const correctMCQ = getMCQAnswer({
        modeKey: activeRef.modeKey,
        mapKey,
        lvKey,
        stageKey,
        comboKey,
        qIndex,
      });
      answerArea.innerHTML = `
        <div class="answers" id="answers">
          <button class="ansBtn" data-ans="A">A</button>
          <button class="ansBtn" data-ans="B">B</button>
          <button class="ansBtn" data-ans="C">C</button>
          <button class="ansBtn" data-ans="D">D</button>
        </div>
      `;
      $("#answers", appEl)
        .querySelectorAll("[data-ans]")
        .forEach((btn) => {
          btn.onclick = () => {
            audio.click();
            const letter = btn.getAttribute("data-ans");
            markAttempt(letter === correctMCQ, letter, correctMCQ);
          };
        });
    } else if (qType === "short") {
      const prev = run.your[String(qIndex)]?.your ?? "";
      answerArea.innerHTML = `
        <div class="shortRow">
          <input class="shortInput" id="shortInput" value="${escapeHTML(prev)}" placeholder="${escapeHTML(qSpec.placeholder || "Nhập đáp án...")}">
          <button class="btn btnGhost" id="shortCheck">Nộp đáp án</button>
        </div>
      `;
      const input = $("#shortInput", appEl);
      $("#shortCheck", appEl).onclick = () => {
        audio.click();
        const ok = checkShortAnswer(qSpec, input.value);
        const correctVal = (qSpec.answers || []).join(" / ") || "—";
        markAttempt(ok, input.value, correctVal);
      };
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") $("#shortCheck", appEl).click();
      });
    } else if (qType === "dragdrop") {
      const pieces = qSpec.pieces || [];
      const targets = qSpec.targets || [];
      const allowReuse = !!qSpec.allowReuse;

      const key = String(qIndex);
      if (!run.your[key] || run.your[key].type !== "dragdrop") {
        run.your[key] = {
          type: "dragdrop",
          your: { placements: {} },
          correct: qSpec.solution || {},
        };
      }
      const placements = run.your[key].your.placements || {};
      const correctVal = qSpec.solution || {};

      const pieceById = {};
      pieces.forEach((p) => (pieceById[p.id] = p));

      ddOverlay.style.display = "";
      ddOverlay.innerHTML = targets
        .map(
          (t) => `
        <div class="ddTarget" data-tid="${escapeHTML(t.id)}"
          style="left:${t.x}%; top:${t.y}%; width:${t.w}%; height:${t.h}%;"></div>
      `,
        )
        .join("");

      answerArea.innerHTML = `
        <div class="ddPool" id="ddPool"></div>
        <div class="btnRow" style="margin-top:12px;">
          <button class="btn btnGhost" id="ddCheck">Nộp đáp án</button>
          <button class="btn btnGhost" id="ddReset">Làm lại</button>
        </div>
      `;

      let selected = null;

      function usedSet() {
        const s = new Set();
        Object.values(placements || {}).forEach((v) => v && s.add(v));
        return s;
      }
      function placeToTarget(tid, pid) {
        if (!allowReuse) {
          for (const [k, v] of Object.entries(placements))
            if (v === pid) delete placements[k];
        }
        placements[tid] = pid;
        selected = null;
        renderDD();
      }

      function renderDD() {
        ddOverlay.querySelectorAll("[data-tid]").forEach((el) => {
          const tid = el.getAttribute("data-tid");
          const pid = placements?.[tid] || null;
          el.classList.toggle("filled", !!pid);
          el.textContent = pid ? (pieceById[pid]?.text ?? pid) : "";
        });

        const pool = $("#ddPool", appEl);
        const used = usedSet();
        pool.innerHTML = pieces
          .map((p) => {
            const isUsed = !allowReuse && used.has(p.id);
            const cls = [
              "ddPiece",
              isUsed ? "used" : "",
              selected === p.id ? "selected" : "",
            ].join(" ");
            return `<div class="${cls}" data-pid="${escapeHTML(p.id)}">${escapeHTML(p.text ?? p.id)}</div>`;
          })
          .join("");

        pool.querySelectorAll("[data-pid]").forEach((pieceEl) => {
          const pid = pieceEl.getAttribute("data-pid");
          if (pieceEl.classList.contains("used")) return;

          pieceEl.onclick = () => {
            audio.click();
            selected = selected === pid ? null : pid;
            renderDD();
          };

          pieceEl.onpointerdown = (e) => {
            if (pieceEl.classList.contains("used")) return;
            selected = pid;
            renderDD();

            const ghost = document.createElement("div");
            ghost.className = "ddGhost";
            ghost.textContent = pieceById[pid]?.text ?? pid;
            document.body.appendChild(ghost);

            const move = (ev) => {
              ghost.style.left = ev.clientX + "px";
              ghost.style.top = ev.clientY + "px";
            };
            const up = (ev) => {
              window.removeEventListener("pointermove", move);
              ghost.remove();
              const el = document.elementFromPoint(ev.clientX, ev.clientY);
              const targetEl = el?.closest?.(".ddTarget");
              if (targetEl)
                placeToTarget(targetEl.getAttribute("data-tid"), pid);
            };

            move(e);
            window.addEventListener("pointermove", move);
            window.addEventListener("pointerup", up, { once: true });
          };
        });

        ddOverlay.querySelectorAll("[data-tid]").forEach((tEl) => {
          tEl.onclick = () => {
            const tid = tEl.getAttribute("data-tid");
            audio.click();
            if (selected) placeToTarget(tid, selected);
            else {
              delete placements[tid];
              renderDD();
            }
          };
        });
      }

      renderDD();

      $("#ddReset", appEl).onclick = () => {
        audio.click();
        for (const k of Object.keys(placements)) delete placements[k];
        selected = null;
        renderDD();
      };

      $("#ddCheck", appEl).onclick = () => {
        audio.click();
        const ok = checkDragDrop(qSpec, placements);
        markAttempt(ok, { placements: { ...placements } }, correctVal);
      };
    } else if (qType === "msq") {
      const key = String(qIndex);
      const prev = run.your[key]?.your;
      const sel = Array.isArray(prev) ? prev : [];
      const correctVal = (qSpec.correct || []).slice();

      answerArea.innerHTML = `
        <div class="small">Chọn nhiều đáp án đúng, sau đó bấm <b>Nộp đáp án</b>.</div>
        <div class="answers" id="msqAnswers">
          <button class="ansBtn" data-opt="A">A</button>
          <button class="ansBtn" data-opt="B">B</button>
          <button class="ansBtn" data-opt="C">C</button>
          <button class="ansBtn" data-opt="D">D</button>
        </div>
        <div class="btnRow" style="margin-top:12px;">
          <button class="btn btnGhost" id="msqClear">Xoá chọn</button>
          <button class="btn btnGhost" id="msqSubmit">Nộp đáp án</button>
        </div>
        <div class="small" id="msqNote" style="margin-top:8px;"></div>
      `;

      const note = $("#msqNote", appEl);

      function renderMSQ() {
        const s = new Set(sel.map((x) => String(x).toUpperCase()));
        $("#msqAnswers", appEl)
          .querySelectorAll("[data-opt]")
          .forEach((b) => {
            const o = b.getAttribute("data-opt");
            const on = s.has(o);
            b.style.outline = on ? "3px solid rgba(255,176,0,.35)" : "none";
            b.style.borderColor = on
              ? "rgba(255,176,0,.35)"
              : "rgba(0,0,0,.12)";
          });
        note.textContent = `Đang chọn: ${sel.length ? sel.join(", ") : "chưa chọn"}`;
      }

      $("#msqAnswers", appEl)
        .querySelectorAll("[data-opt]")
        .forEach((btn) => {
          btn.onclick = () => {
            audio.click();
            const o = btn.getAttribute("data-opt");
            const idx = sel.indexOf(o);
            if (idx >= 0) sel.splice(idx, 1);
            else {
              const maxSel = qSpec.maxSelect ?? 4;
              if (sel.length >= maxSel) {
                toast(`Chỉ chọn tối đa ${maxSel}`);
                return;
              }
              sel.push(o);
            }
            renderMSQ();
          };
        });

      $("#msqClear", appEl).onclick = () => {
        audio.click();
        sel.length = 0;
        renderMSQ();
      };

      $("#msqSubmit", appEl).onclick = () => {
        audio.click();
        const ok = checkMSQ(qSpec, sel);
        markAttempt(ok, sel.slice(), correctVal);
      };

      renderMSQ();
    }

    $("#btnPrev", appEl).onclick = () => {
      audio.click();
      if (run.qIndex <= 0) {
        toast("Đã ở câu đầu");
        return;
      }
      run.qIndex -= 1;
      setScene(Scene.PLAY);
    };

    $("#btnNext", appEl).onclick = () => {
      audio.click();
      if (run.qIndex >= questionCount - 1) {
        toast("Đã ở câu cuối");
        return;
      }
      run.qIndex += 1;
      setScene(Scene.PLAY);
    };

    $("#btnSubmitPart", appEl).onclick = () => {
      audio.click();

      activeRef.lastSummary = {
        isExam: !!stx,
        stageIndex: stx ? stx.stageIndex : 0,
        stageCount: stx ? stx.stageCount : 0,
        stageKey,
        stageName,
        comboKey,
        questionCount,
        attempted: { ...run.attempted },
        correct: run.correct,
        wrong: run.wrong,
        your: JSON.parse(JSON.stringify(run.your)),
      };

      if (stx) {
        activeRef.exam.stageSummaries[stx.stageIndex] = activeRef.lastSummary;
        setScene(Scene.RESULT);
      } else {
        const mp = mapState(
          stateRef,
          activeRef.serverId,
          activeRef.modeKey,
          activeRef.mapIndex,
        );
        mp.levels ||= {};
        mp.levels[String(activeRef.levelIndex)] = { completed: true };

        const max = mp.highestUnlocked || 1;
        if (activeRef.levelIndex >= max) {
          mp.highestUnlocked = Math.min(
            leaf.levelCount || 15,
            activeRef.levelIndex + 1,
          );
        }

        saveState(stateRef);
        setScene(Scene.RESULT);
      }
    };

    if (deadline) {
      timerT = setInterval(() => {
        const rem = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
        const pill = $("#timerPill", appEl);
        if (pill) pill.textContent = `⏳ ${mmss(rem)}`;
        if (rem <= 0) {
          stopTimer();
          toast("Hết giờ!");
          $("#btnSubmitPart", appEl).click();
        }
      }, 250);
    }
  }

  // ===== RESULT (chi tiết 1 phần) =====
  function renderResult() {
    stopTimer();

    const leaf = activeRef.leaf;
    const sum = activeRef.lastSummary || {
      questionCount: 0,
      attempted: {},
      correct: 0,
      wrong: 0,
      your: {},
    };

    const questionCount = sum.questionCount || (leaf.questionCount ?? 10);
    const attemptedCount = Object.keys(sum.attempted || {}).length;

    const items = [];
    for (let i = 0; i < questionCount; i++) {
      const spec = getQuestionSpec({
        modeKey: activeRef.modeKey,
        mapIndex: activeRef.mapIndex,
        levelIndex: activeRef.levelIndex,
        qIndex: i,
        stageKey: sum.stageKey || null,
        comboKey: sum.comboKey || null,
      });

      const type = sum.your?.[String(i)]?.type || spec.type || "mcq";

      let correct = "—";
      let yours = "—";

      const y = sum.your?.[String(i)];
      if (type === "mcq") {
        const mapKey = `map${pad2(activeRef.mapIndex)}`;
        const lvKey = `lv${pad2(activeRef.levelIndex)}`;
        correct = getMCQAnswer({
          modeKey: activeRef.modeKey,
          mapKey,
          lvKey,
          stageKey: sum.stageKey || null,
          comboKey: sum.comboKey || null,
          qIndex: i,
        });
        yours = y?.your ?? "—";
      } else if (type === "msq") {
        correct = (spec.correct || []).join("");
        yours = Array.isArray(y?.your) ? y.your.join("") : "—";
      } else if (type === "short") {
        correct = (spec.answers || []).join(" / ") || "—";
        yours = (y?.your ?? "").trim() || "—";
      } else if (type === "dragdrop") {
        const sol = spec.solution || {};
        const pl = y?.your?.placements || {};
        correct =
          Object.entries(sol)
            .map(([t, p]) => `${t}:${p}`)
            .join(" • ") || "—";
        yours =
          Object.entries(pl)
            .map(([t, p]) => `${t}:${p}`)
            .join(" • ") || "—";
      }

      items.push({ i, type, correct, yours });
    }

    const isExam = !!sum.isExam;
    const hasNextStage = isExam && sum.stageIndex + 1 < sum.stageCount;
    const isLastStage = isExam && !hasNextStage;

    appEl.innerHTML = `
      <section class="panel">
        <div class="sectionTitle">
          ${isExam ? `Tổng kết ${escapeHTML(sum.stageName)} (Phần ${sum.stageIndex + 1}/${sum.stageCount})` : `Tổng kết thử thách`}
        </div>
        <div class="small" style="margin-top:8px;">
          Đã nộp/kiểm tra: <b>${attemptedCount}</b>/${questionCount} câu • Đúng: <b>${sum.correct}</b> • Sai: <b>${sum.wrong}</b>
        </div>

        <div class="resultList" id="resultList"></div>

        <div class="btnRow" style="margin-top:14px;">
          ${hasNextStage ? `<button class="btn" id="btnContinue">Tiếp tục phần ${sum.stageIndex + 2} →</button>` : ``}
          ${isLastStage ? `<button class="btn" id="btnFinal">Tổng kết toàn bộ ${sum.stageCount} phần</button>` : ``}
          ${isLastStage ? `<button class="btn btnGhost" id="btnFinishExam">Kết thúc Luyện Đề</button>` : ``}
          <button class="btn btnGhost" id="btnReplay">Làm lại phần này</button>
          <button class="btn btnGhost" id="btnToMap">Về bản đồ</button>
        </div>
      </section>
    `;

    $("#resultList", appEl).innerHTML = items
      .map(
        (x) => `
      <div class="resultItem">
        <div class="resultTop">
          <div>Câu ${x.i + 1} • <span style="color:#6b7280;">${escapeHTML(x.type)}</span></div>
          <div style="color:#6b7280;">Đáp án: <b>${escapeHTML(x.correct)}</b></div>
        </div>
        <div class="resultMeta">Bạn làm: <b>${escapeHTML(String(x.yours))}</b></div>
      </div>
    `,
      )
      .join("");

    $("#btnToMap", appEl).onclick = () => {
      audio.click();
      setScene(Scene.MAP);
    };

    $("#btnReplay", appEl).onclick = () => {
      audio.click();
      activeRef.runKey = null;
      activeRef.run = null;
      activeRef.lastSummary = null;
      setScene(Scene.PLAY);
    };

    const btnContinue = $("#btnContinue", appEl);
    if (btnContinue) {
      btnContinue.onclick = () => {
        audio.click();
        activeRef.exam.stageIndex += 1;
        activeRef.runKey = null;
        activeRef.run = null;
        activeRef.lastSummary = null;
        setScene(Scene.PLAY);
      };
    }

    const btnFinal = $("#btnFinal", appEl);
    if (btnFinal)
      btnFinal.onclick = () => {
        audio.click();
        setScene(Scene.EXAM_FINAL);
      };

    const btnFinishExam = $("#btnFinishExam", appEl);
    if (btnFinishExam)
      btnFinishExam.onclick = () => {
        audio.click();
        finishExamAndReturnToMap();
      };
  }

  // ===== EXAM FINAL (tổng kết toàn bộ 3 phần) =====
  function renderExamFinal() {
    stopTimer();
    const leaf = activeRef.leaf;
    const ex = activeRef.exam;
    const stages = ex?.stages || resolveExamStages(leaf);
    const sums = ex?.stageSummaries || [];

    // đảm bảo có đủ summary (trường hợp user vào thẳng)
    const rows = stages.map((st, i) => {
      const s = sums[i];
      const name = s?.stageName || st.name || `Phần ${i + 1}`;
      const qCount = s?.questionCount ?? st.questionCount ?? 0;
      const att = s ? Object.keys(s.attempted || {}).length : 0;
      const correct = s?.correct ?? 0;
      const wrong = s?.wrong ?? 0;
      const acc = qCount
        ? Math.round((correct / Math.max(1, qCount)) * 100)
        : 0;
      const mins = st.timerSec ? Math.round(st.timerSec / 60) : 0;
      return {
        i,
        name,
        qCount,
        att,
        correct,
        wrong,
        acc,
        mins,
        stageKey: s?.stageKey || st.key,
        comboKey: s?.comboKey || null,
      };
    });

    const totalQ = rows.reduce((a, r) => a + r.qCount, 0);
    const totalAtt = rows.reduce((a, r) => a + r.att, 0);
    const totalC = rows.reduce((a, r) => a + r.correct, 0);
    const totalW = rows.reduce((a, r) => a + r.wrong, 0);
    const totalAcc = totalQ
      ? Math.round((totalC / Math.max(1, totalQ)) * 100)
      : 0;

    const table = `
      <div style="margin-top:12px;overflow:auto;">
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="text-align:left;">
              <th style="padding:10px;border-bottom:1px solid rgba(0,0,0,.10);">Phần</th>
              <th style="padding:10px;border-bottom:1px solid rgba(0,0,0,.10);">Thời gian</th>
              <th style="padding:10px;border-bottom:1px solid rgba(0,0,0,.10);">Số câu</th>
              <th style="padding:10px;border-bottom:1px solid rgba(0,0,0,.10);">Đã nộp</th>
              <th style="padding:10px;border-bottom:1px solid rgba(0,0,0,.10);">Đúng</th>
              <th style="padding:10px;border-bottom:1px solid rgba(0,0,0,.10);">Sai</th>
              <th style="padding:10px;border-bottom:1px solid rgba(0,0,0,.10);">%</th>
              <th style="padding:10px;border-bottom:1px solid rgba(0,0,0,.10);">Chi tiết</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (r) => `
              <tr>
                <td style="padding:10px;border-bottom:1px solid rgba(0,0,0,.06);font-weight:900;">${escapeHTML(r.name)}</td>
                <td style="padding:10px;border-bottom:1px solid rgba(0,0,0,.06);">${r.mins ? `${r.mins} phút` : "—"}</td>
                <td style="padding:10px;border-bottom:1px solid rgba(0,0,0,.06);">${r.qCount}</td>
                <td style="padding:10px;border-bottom:1px solid rgba(0,0,0,.06);">${r.att}</td>
                <td style="padding:10px;border-bottom:1px solid rgba(0,0,0,.06);">${r.correct}</td>
                <td style="padding:10px;border-bottom:1px solid rgba(0,0,0,.06);">${r.wrong}</td>
                <td style="padding:10px;border-bottom:1px solid rgba(0,0,0,.06);">${r.acc}%</td>
                <td style="padding:10px;border-bottom:1px solid rgba(0,0,0,.06);">
                  <button class="btn btnGhost" data-view="${r.i}" style="padding:6px 10px;border-radius:14px;">Xem</button>
                </td>
              </tr>
            `,
              )
              .join("")}
          </tbody>
          <tfoot>
            <tr>
              <td style="padding:10px;border-top:1px solid rgba(0,0,0,.10);font-weight:1000;">Tổng</td>
              <td style="padding:10px;border-top:1px solid rgba(0,0,0,.10);">—</td>
              <td style="padding:10px;border-top:1px solid rgba(0,0,0,.10);">${totalQ}</td>
              <td style="padding:10px;border-top:1px solid rgba(0,0,0,.10);">${totalAtt}</td>
              <td style="padding:10px;border-top:1px solid rgba(0,0,0,.10);">${totalC}</td>
              <td style="padding:10px;border-top:1px solid rgba(0,0,0,.10);">${totalW}</td>
              <td style="padding:10px;border-top:1px solid rgba(0,0,0,.10);">${totalAcc}%</td>
              <td style="padding:10px;border-top:1px solid rgba(0,0,0,.10);">—</td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;

    appEl.innerHTML = `
      <section class="panel">
        <div class="sectionTitle">Tổng kết toàn bộ ${rows.length} phần • ${escapeHTML(leaf.name)}</div>
        <div class="small" style="margin-top:8px;">
          Tổng: <b>${totalC}</b> đúng • <b>${totalW}</b> sai • <b>${totalAcc}%</b> chính xác
        </div>
        ${table}

        <div class="btnRow" style="margin-top:14px;">
          <button class="btn" id="btnFinish">Kết thúc Luyện Đề</button>
          <button class="btn btnGhost" id="btnBackLast">Quay lại tổng kết phần 3</button>
          <button class="btn btnGhost" id="btnToMap">Về bản đồ</button>
        </div>
      </section>
    `;

    $("#btnFinish", appEl).onclick = () => {
      audio.click();
      finishExamAndReturnToMap();
    };
    $("#btnToMap", appEl).onclick = () => {
      audio.click();
      setScene(Scene.MAP);
    };

    $("#btnBackLast", appEl).onclick = () => {
      audio.click();
      // quay lại phần gần nhất (thường là phần 3)
      const lastIdx = Math.max(0, rows.length - 1);
      const lastSum = (activeRef.exam?.stageSummaries || [])[lastIdx];
      if (lastSum) {
        activeRef.lastSummary = lastSum;
        setScene(Scene.RESULT);
      } else {
        setScene(Scene.MAP);
      }
    };

    appEl.querySelectorAll("[data-view]").forEach((btn) => {
      btn.onclick = () => {
        audio.click();
        const i = Number(btn.getAttribute("data-view"));
        const s = (activeRef.exam?.stageSummaries || [])[i];
        if (!s) {
          toast("Chưa có dữ liệu phần này");
          return;
        }
        activeRef.lastSummary = s;
        setScene(Scene.RESULT);
      };
    });
  }

  function render() {
    setPlayWideMode(false);

    if (scene === Scene.HOME) renderHome();
    else if (scene === Scene.MENU) renderMenu();
    else if (scene === Scene.MAP_PICK) renderMapPick();
    else if (scene === Scene.MAP) renderMap();
    else if (scene === Scene.STAGE_PICK) renderStagePick();
    else if (scene === Scene.PLAY) renderPlay();
    else if (scene === Scene.RESULT) renderResult();
    else if (scene === Scene.EXAM_FINAL) renderExamFinal();

    renderAdminFab(scene);
    if (typeof onSceneChange === "function") onSceneChange(scene);
  }

  return {
    setScene,
    render,
    get scene() {
      return scene;
    },
  };
}
