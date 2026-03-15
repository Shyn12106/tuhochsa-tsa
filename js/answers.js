export const ANSWERS = {
  // Ví dụ:
  // "td_toan_nentang": {
  //   map01: {
  //     lv01: "ABCDABCDAB" // 10 câu
  //   }
  // }

 "nl_dl_luyende": {
    map01: {
      lv01: "DDAAABABABCBADDCCACCABDDADDBDBBBBBCDBBDCBBACCCABDC",
      lv02: "ABCBDDDBAACBBBDAACABCCAABBABCACACCCCACBBBCCCAAACAB",
      lv03: "CBBAAADCBBBDDDAAAAACABBCDDADDDAABCABBBBCDDBBCACBAB"
    },  
  },
  "td_toan_luyende": {
    map01: {
      lv01: "BAAAAACAABDDCBBBBCBBBCABABDDCCCDBAAAAAAA",
      lv02: "AACAAABAAAAAADABCCCCCCDDCAAAADAAAAAAADDB",
      lv03: "DDDDCCBBBBDBBBBBDDDDDDDCCAADDDCCAABAAAAA",
      lv04: "AAAAAAAAAABBBDDDADDCBCDDDAAAACCCAAAAAAAC",
      lv05: "DACADCCDBCBAADAAAAAAAAAAAAAAAAAAAAAABAAA",
    },
  },
};

export function getMCQAnswer({
  modeKey,
  mapKey,
  lvKey,
  stageKey = null,
  comboKey = null,
  qIndex = 0,
}) {
  const q = qIndex;

  const root = ANSWERS?.[modeKey];
  if (!root) return "A";

  const m = root?.[mapKey];
  if (!m) return "A";

  const lv = m?.[lvKey];
  if (typeof lv === "string") {
    return (lv[q] || "A").toUpperCase();
  }

  if (lv && typeof lv === "object" && stageKey) {
    const st = lv?.[stageKey];
    if (typeof st === "string") return (st[q] || "A").toUpperCase();

    if (stageKey === "khoa-hoc" && comboKey) {
      const combo = lv?.["khoa-hoc"]?.[comboKey];
      if (typeof combo === "string") return (combo[q] || "A").toUpperCase();
    }
  }

  return "A";
}
