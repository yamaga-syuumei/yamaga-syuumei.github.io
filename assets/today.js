/* ==========================================================
   今日の育つゲーム：前に来たときから何日分進んだかを知らせる
   見た日の番号をこの端末にだけ覚える（送信はしない）。
   localStorage が使えない環境では何もしない
   ========================================================== */

(function today() {
  var card = document.querySelector('[data-sodatsu-day]');
  if (!card) return;
  var day = parseInt(card.getAttribute('data-sodatsu-day'), 10);
  if (!(day >= 0)) return;

  var KEY = 'hinogatari.sodatsu.seenDay';
  var seen = NaN;
  try { seen = parseInt(localStorage.getItem(KEY), 10); } catch (e) { return; }

  var badge = card.querySelector('.today-new');
  if (badge && seen >= 0 && day > seen) {
    badge.textContent = '前に見たときから' + (day - seen) + '日分進んでいます';
    badge.hidden = false;
  }
  try { localStorage.setItem(KEY, String(day)); } catch (e) {}
})();
