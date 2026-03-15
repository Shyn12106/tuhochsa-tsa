// js/config.js
export const SERVERS = [
  { id: "dgnl", short: "HSA", name: "Đánh Giá Năng Lực" },
  { id: "dgtd", short: "TSA", name: "Đánh Giá Tư Duy" },
];

// 15 vị trí theo % trên map1.png (2048x653)
// (Bạn có thể thay bằng tọa độ của bạn nếu khác)
export const MAP1_POS_15 = [
{ x: 19.6, y: 55.6 }, // 1
{ x: 22.5, y: 55.9 }, // 2
{ x: 28.3, y: 46.7 }, // 3
{ x: 34, y: 35.5 }, // 4
{ x: 36.3, y: 51.8 }, // 5
{ x: 43.0, y: 50.4 }, // 6
{ x: 48.8, y: 43.5 }, // 7
{ x: 54.4, y: 57.3 }, // 8
{ x: 59.2, y: 59.0 }, // 9
{ x: 64.6, y: 55.6 }, // 10
{ x: 68.7, y: 42.1 }, // 11
{ x: 75.4, y: 38.7 }, // 12
{ x: 81.5, y: 44.4 }, // 13
{ x: 88.2, y: 51.9 }, // 14
{ x: 95.0, y: 57.7 }, // 15
];

export const CFG = {
  mapBg: "assets/img/maps/map1.png",

  assetRoot: "assets/img/questions",
  imgExt: "png",
  pad: 2,
  prefixes: { q: "q", hint: "hint", sol: "sol" },

  levelCountDefault: 15,

  // ✅ CHỈ MỞ 2 HỌC PHẦN:
  // 1) ĐGNL – Định Lượng – Luyện Đề  (nl_dl_luyende)
  // 2) ĐGTD – Tư Duy Toán – Luyện Đề (td_toan_luyende)
  servers: {
    dgnl: {
      name: "Đánh Giá Năng Lực",
      parts: [
        {
          id: "dl",
          name: "Định Lượng",
          type: "menu",
          items: [
            // 🔒 khóa tạm
            { id: "dl_nt", name: "Nền Tảng", type: "locked" },
            { id: "dl_to", name: "Tổng Ôn", type: "locked" },

            // ✅ mở
            {
              id: "dl_ld",
              name: "Luyện Đề",
              type: "mode",
              modeKey: "nl_dl_luyende",
              mapCount: 2,
              levelCount: 15,
              questionCount: 50,
              timerSec: 75 * 60,
            },
          ],
        },

        // 🔒 khóa tạm toàn bộ phần còn lại của ĐGNL
        { id: "dt", name: "Định Tính", type: "locked" },
        { id: "khta", name: "Khoa Học + Tiếng Anh", type: "locked" },
        { id: "nl_exam", name: "Luyện Đề (3 phần)", type: "locked" },
      ],
    },

    dgtd: {
      name: "Đánh Giá Tư Duy",
      parts: [
        {
          id: "td_toan",
          name: "Tư Duy Toán",
          type: "menu",
          items: [
            // 🔒 khóa tạm
            { id: "toan_nt", name: "Nền Tảng", type: "locked" },
            { id: "toan_to", name: "Tổng Ôn", type: "locked" },

            // ✅ mở
            {
              id: "toan_ld",
              name: "Luyện Đề",
              type: "mode",
              modeKey: "td_toan_luyende",
              mapCount: 2,
              levelCount: 15,
              questionCount: 40,
              timerSec: 60 * 60,
            },
          ],
        },

        // 🔒 khóa tạm toàn bộ phần còn lại của ĐGTD
        { id: "td_doc", name: "Tư Duy Đọc Hiểu", type: "locked" },
        { id: "td_kh", name: "Tư Duy Khoa Học", type: "locked" },
        { id: "td_exam", name: "Luyện Đề (3 phần)", type: "locked" },
      ],
    },
  },
};
