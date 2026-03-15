// js/lessons.js
export const LESSON_TITLES = {
  // Ví dụ:
  // "td_toan_nentang": {
  //   map01: "Bài 1: Số học nền tảng",
  //   map02: "Bài 2: Tỉ lệ - phần trăm",
  // }
};

export function getLessonTitle(modeKey, mapIndex) {
  const k = `map${String(mapIndex).padStart(2, "0")}`;
  return LESSON_TITLES?.[modeKey]?.[k] || "Chưa đặt tên bài học";
}
