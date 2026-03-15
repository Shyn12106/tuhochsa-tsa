import { SERVERS } from "./config.js";

const KEY = "mq_state_full";

export function defaultState() {
  const servers = {};
  for (const s of SERVERS) {
    servers[s.id] = { xp: 0, modes: {} };
  }
  return {
    sfxOn: true,
    musicOn: true,
    activeServerId: "dgtd",
    servers,
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const base = defaultState();
    return {
      ...base,
      ...parsed,
      servers: { ...base.servers, ...(parsed.servers || {}) },
    };
  } catch {
    return defaultState();
  }
}

export function saveState(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function serverState(state, serverId) {
  if (!state.servers[serverId]) state.servers[serverId] = { xp: 0, modes: {} };
  return state.servers[serverId];
}

export function modeState(state, serverId, modeKey) {
  const ss = serverState(state, serverId);
  if (!ss.modes[modeKey]) ss.modes[modeKey] = { maps: {} };
  return ss.modes[modeKey];
}

export function mapState(state, serverId, modeKey, mapIndex) {
  const ms = modeState(state, serverId, modeKey);
  const k = String(mapIndex);
  if (!ms.maps[k]) ms.maps[k] = { highestUnlocked: 1, levels: {} };
  return ms.maps[k];
}

export function levelState(
  state,
  serverId,
  modeKey,
  mapIndex,
  levelIndex,
  isExam,
) {
  const mp = mapState(state, serverId, modeKey, mapIndex);
  const k = String(levelIndex);

  if (!mp.levels[k]) {
    mp.levels[k] = isExam
      ? { stageIndex: 0, stageChoice: null, stages: {}, completed: false }
      : {
          qIndex: 0,
          correct: 0,
          wrong: 0,
          completed: false,
          timer: null,
          attempted: {},
          solved: {},
          short: {},
          dragdrop: {},
        };
  } else {
    mp.levels[k].attempted ||= {};
    mp.levels[k].solved ||= {};
    mp.levels[k].short ||= {};
    mp.levels[k].dragdrop ||= {};
  }

  return mp.levels[k];
}

export function stageState(
  state,
  serverId,
  modeKey,
  mapIndex,
  levelIndex,
  stageKey,
) {
  const lv = levelState(state, serverId, modeKey, mapIndex, levelIndex, true);
  if (!lv.stages[stageKey]) {
    lv.stages[stageKey] = {
      qIndex: 0,
      correct: 0,
      wrong: 0,
      completed: false,
      timer: null,
      attempted: {},
      solved: {},
      short: {},
      dragdrop: {},
    };
  } else {
    lv.stages[stageKey].attempted ||= {};
    lv.stages[stageKey].solved ||= {};
    lv.stages[stageKey].short ||= {};
    lv.stages[stageKey].dragdrop ||= {};
  }
  return lv.stages[stageKey];
}
