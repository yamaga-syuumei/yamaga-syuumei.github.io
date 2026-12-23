// 保存：localStorage の "sodatsu"。読めない時や形が違う時は、初めの状態から始める。
const KEY = "sodatsu";
const state = { count: 0 };

try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved && Number.isFinite(saved.count)) state.count = saved.count;
} catch {}

const countEl = document.getElementById("count");

function render() {
  countEl.textContent = state.count.toLocaleString("ja-JP");
}

document.getElementById("push").addEventListener("click", () => {
  state.count += 1;
  render();
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
});

render();
