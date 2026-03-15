import { $ } from "./util.js";
import { CFG, SERVERS } from "./config.js";
import { loadState, saveState } from "./storage.js";
import { createRenderer, Scene } from "./ui.js";

function makeAudio(candidates, { loop = false, volume = 1 } = {}) {
  const list = [
    ...new Set(
      (Array.isArray(candidates) ? candidates : [candidates]).filter(Boolean),
    ),
  ];
  const a = new Audio();
  a.preload = "auto";
  a.loop = loop;
  a.volume = volume;

  let idx = 0;
  function setSrc(i) {
    idx = i;
    if (!list[idx]) return;
    a.src = list[idx];
    try {
      a.load();
    } catch {}
  }

  if (list.length) setSrc(0);

  a.addEventListener("error", () => {
    if (idx < list.length - 1) setSrc(idx + 1);
  });

  return a;
}

let state = loadState();

// Đặt file nhạc/sound của bạn vào assets/audio/ với đúng tên bên dưới.
// Bản này chỉ dùng 2 loại nhạc: nhạc nền (ngoài bài làm) và nhạc bài làm.
const audioRaw = {
  click: makeAudio(["assets/audio/ui-click.mp3", "assets/audio/ui-click.wav"], {
    volume: 0.92,
  }),
  musicLobby: makeAudio(["assets/audio/lobby-bgm.mp3"], {
    loop: true,
    volume: 0.46,
  }),
  musicPlay: makeAudio(["assets/audio/play-bgm.mp3"], {
    loop: true,
    volume: 0.4,
  }),
};

let audioUnlocked = false;
let currentMusicKey = null;
let lastScene = Scene.HOME;
let lastClickAt = 0;
let lastGlobalPointerAt = -1;

function pauseMusic(track) {
  try {
    track.pause();
  } catch {}
}

function pauseAllMusic() {
  pauseMusic(audioRaw.musicLobby);
  pauseMusic(audioRaw.musicPlay);
  currentMusicKey = null;
}

function getMusicKeyForScene(scene) {
  return scene === Scene.PLAY ? "musicPlay" : "musicLobby";
}

function syncSceneMusic(scene = lastScene) {
  lastScene = scene || Scene.HOME;

  if (!state.musicOn) {
    pauseAllMusic();
    return;
  }
  if (!audioUnlocked) return;

  const wantedKey = getMusicKeyForScene(lastScene);
  if (currentMusicKey === wantedKey) {
    const cur = audioRaw[wantedKey];
    if (cur?.paused) {
      try {
        cur.play().catch(() => {});
      } catch {}
    }
    return;
  }

  pauseAllMusic();
  currentMusicKey = wantedKey;
  try {
    audioRaw[wantedKey].currentTime = 0;
    audioRaw[wantedKey].play().catch(() => {});
  } catch {}
}

function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  syncSceneMusic(lastScene);
}

const audio = {
  click: ({ fromGlobalPointer = false } = {}) => {
    if (!state.sfxOn) return;
    const now =
      typeof performance !== "undefined" ? performance.now() : Date.now();

    // Khi đã có click toàn cục từ pointerdown, các audio.click() thủ công
    // phát ra ngay sau đó (trong onclick của button/tool) sẽ bị bỏ qua để tránh lặp 2 lần.
    if (!fromGlobalPointer && now - lastGlobalPointerAt < 420) return;
    if (now - lastClickAt < 70) return;

    lastClickAt = now;
    try {
      audioRaw.click.currentTime = 0;
      audioRaw.click.play().catch(() => {});
    } catch {}
  },
  correct: () => {},
  wrong: () => {},
  bgmPlay: () => syncSceneMusic(lastScene),
  bgmPause: () => pauseAllMusic(),
};

const active = {
  serverId: state.activeServerId || "dgtd",
  stack: [],
  leaf: null,
  modeKey: null,
  mapIndex: 1,
  levelIndex: 1,
  lastLobby: null,
  side: { hintOpen: false, solOpen: false },
};

const appEl = $("#app");
const topStat = $("#topStat");
const btnSfx = $("#btnSfx");
const btnMusic = $("#btnMusic");
const btnHome = $("#btnHome");
let serverSwitchEl = null;

function syncTop() {
  const sv = state.servers?.[active.serverId] || { xp: 0 };
  const lv = 1 + Math.floor((sv.xp || 0) / 100);
  topStat.textContent = `${CFG.servers[active.serverId].name} • XP: ${sv.xp || 0} • Cấp: ${lv}`;
  btnSfx.textContent = `SFX: ${state.sfxOn ? "ON" : "OFF"}`;
  btnMusic.textContent = `MUSIC: ${state.musicOn ? "ON" : "OFF"}`;

  if (state.musicOn) syncSceneMusic(lastScene);
  else pauseAllMusic();
}

function shouldShowServerSwitch(scene) {
  return (
    scene === Scene.HOME ||
    scene === Scene.MENU ||
    scene === Scene.MAP_PICK ||
    scene === Scene.MAP
  );
}

function syncServerSwitch(scene = lastScene) {
  if (!serverSwitchEl) return;
  const show = shouldShowServerSwitch(scene);
  serverSwitchEl.classList.toggle("hiddenDuringActivity", !show);
  document.body.classList.toggle("activityMode", !show);
}

function handleSceneChange(scene) {
  lastScene = scene || Scene.HOME;
  syncServerSwitch(lastScene);
  syncSceneMusic(lastScene);
}

const renderer = createRenderer({
  appEl,
  stateRef: state,
  activeRef: active,
  audio,
  onSceneChange: handleSceneChange,
});

btnSfx.onclick = () => {
  state.sfxOn = !state.sfxOn;
  saveState(state);
  syncTop();
  audio.click();
};

btnMusic.onclick = () => {
  state.musicOn = !state.musicOn;
  saveState(state);
  syncTop();
  audio.click();
};

btnHome.onclick = () => {
  audio.click();
  active.stack = [];
  active.leaf = null;
  active.modeKey = null;
  active.side.hintOpen = false;
  active.side.solOpen = false;
  renderer.setScene(Scene.HOME);
};

function ensureServerSwitch() {
  if (document.querySelector(".serverSwitch")) {
    serverSwitchEl = document.querySelector(".serverSwitch");
    syncServerSwitch(lastScene);
    return;
  }

  const wrap = document.createElement("div");
  wrap.className = "serverSwitch";
  wrap.innerHTML = SERVERS.map(
    (s) => `
    <button class="serverBtn" data-sid="${s.id}">
      <div style="display:flex;flex-direction:column;align-items:center;line-height:1;">
        <div>${s.short}</div>
        <div class="sub">${s.name}</div>
      </div>
    </button>
  `,
  ).join("");
  document.body.appendChild(wrap);
  serverSwitchEl = wrap;

  wrap.querySelectorAll("[data-sid]").forEach((btn) => {
    btn.onclick = () => {
      const sid = btn.getAttribute("data-sid");
      if (sid === active.serverId) return;
      audio.click();

      active.serverId = sid;
      state.activeServerId = sid;
      saveState(state);
      syncTop();

      wrap.querySelectorAll(".serverBtn").forEach((b) => {
        b.classList.toggle(
          "active",
          b.getAttribute("data-sid") === active.serverId,
        );
      });

      active.stack = [];
      active.leaf = null;
      active.modeKey = null;
      active.side.hintOpen = false;
      active.side.solOpen = false;
      renderer.setScene(Scene.HOME);
    };
  });

  wrap.querySelectorAll(".serverBtn").forEach((b) => {
    b.classList.toggle(
      "active",
      b.getAttribute("data-sid") === active.serverId,
    );
  });

  syncServerSwitch(lastScene);
}

function isPrimaryPointerEvent(e) {
  return !("button" in e) || e.button === 0;
}

document.addEventListener(
  "pointerdown",
  (e) => {
    unlockAudio();
    if (!isPrimaryPointerEvent(e)) return;
    lastGlobalPointerAt =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    audio.click({ fromGlobalPointer: true });
  },
  { capture: true },
);

ensureServerSwitch();
syncTop();
renderer.render();
handleSceneChange(renderer.scene);
