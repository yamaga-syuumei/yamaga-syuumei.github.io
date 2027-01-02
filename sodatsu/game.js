// 保存：localStorage の "sodatsu"。{ count: 押した数, best: いちばんの点, plays: 遊んだ回数, seen: 来たことのあるお客（2進数の各桁が VISITORS の1つ）, friend: 次の花畑に連れていくお客の番号 + 1（0 はなし）, mute: 音を消すなら 1, ch: 花守の帳面で、かなえた注文の数, town: 帳面の後に、町の人の注文をかなえた数,
//   ghost: いちばんの花畑。1本ごとに [大きさ（破裂は 0）, つぼみの種類（KINDS の番号、大つぼみは KINDS.length）, ぎりぎりなら 1, その花まで終えた時の点] }
// 読めない時や形が違う時は、足りない値を 0 で補い、ghost はなしにする。
const KEY = "sodatsu";
const state = { count: 0, best: 0, plays: 0, seen: 0, friend: 0, mute: 0, ch: 0, town: 0 };
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  for (const k of Object.keys(state)) if (saved && Number.isFinite(saved[k])) state[k] = saved[k];
  if (Array.isArray(saved?.ghost) && saved.ghost.length === 10 && saved.ghost.every((f) => Array.isArray(f) && f.length === 4 && f.every(Number.isFinite))) state.ghost = saved.ghost;
} catch {}
state.ghost ??= null;
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }

const SEEDS = 10;
// speed：ふくらむ速さ  limit：破裂する大きさの幅  hue：花の色  petals：花びらの数
const KINDS = [
  { name: "ふつうのつぼみ", speed: 1, limit: [38, 100], hue: 330, petals: 6 },
  { name: "せっかちなつぼみ", speed: 1.7, limit: [45, 110], hue: 25, petals: 8 },
  { name: "のんびりなつぼみ", speed: .65, limit: [30, 130], hue: 210, petals: 5 },
];
// 花畑の最後の1本。大きくふくらみ、破裂すると SCATTER 本前までの花も散って、その花の点を失う。
// bud：つぼみの半径 [初め, 大きさ1あたり]  tell：震え始める位置の幅
const BIG = { name: "大つぼみ", speed: 1.2, limit: [100, 230], hue: 285, petals: 12, bud: [30, .55], tell: [15, 75] };
const SCATTER = 2;
// 花畑ごとに1つ、花束の注文が来る。text：画面に出す文  need：要る本数  count(花畑)：いま満たしている本数
const ORDERS = [
  { text: "40〜60の花を2本", need: 2, count: (a) => a.filter((f) => f.n >= 40 && f.n <= 60).length },
  { text: "90以上の花を3本", need: 3, count: (a) => a.filter((f) => f.n >= 90).length },
  { text: "10〜20の花を3本", need: 3, count: (a) => a.filter((f) => f.n >= 10 && f.n <= 20).length },
  { text: "25〜35の花を3本", need: 3, count: (a) => a.filter((f) => f.n >= 25 && f.n <= 35).length },
  { text: "ぎりぎりを4本", need: 4, count: (a) => a.filter((f) => f.edge).length },
  { text: "10本ぜんぶ咲かせる", need: 10, count: (a) => a.filter((f) => f.n).length },
];
const ORDER_PAY = 150;
// 花守の帳面：前の花守のおばあさんが残した、まだかなえていない注文。上から順に来て、かなえるまで同じ人が来る。
// 全部かなえると、あとは ORDERS から「町の人」の注文が来る。ページを足すときは末尾に足す（state.ch が何ページ目まで読んだかを表す）。
// who：名前  order：ORDERS の番号か、帳面だけの注文  ask：頼むときの言葉  thanks：かなえたときの言葉  again：かなえられなかったときの言葉
const BIG_ORDER = { text: "大つぼみを咲かせる", need: 1, count: (a) => a.length === SEEDS && a.at(-1).n ? 1 : 0 };
const PAIRS = (a) => a.filter((f, i) => i && f.n && a[i - 1].n && Math.abs(f.n - a[i - 1].n) <= 10).length;   // 前の花と差10までの組の数
const VOL2_ORDERS = {
  lively: { text: "8本以上咲かせる", need: 8, count: (a) => a.filter((f) => f.n).length },
  small: { text: "10〜25の花を5本", need: 5, count: (a) => a.filter((f) => f.n >= 10 && f.n <= 25).length },
  huge: { text: "100以上の花を1本", need: 1, count: (a) => a.filter((f) => f.n >= 100).length },
  pair: { text: "前の花と差10までを3組", need: 3, count: PAIRS },
  edge3: { text: "ぎりぎりを3本", need: 3, count: (a) => a.filter((f) => f.edge).length },
  all: { text: "10本ぜんぶ＋ぎりぎり2本", need: 2, count: (a) => (a.length === SEEDS && a.every((f) => f.n) ? 1 : 0) + (a.filter((f) => f.edge).length >= 2 ? 1 : 0) },
};
const TALL_ORDER = { text: "90以上の花を2本", need: 2, count: (a) => a.filter((f) => f.n >= 90).length };
const INTRO = "町はずれの花畑を、あずかることになった。前の花守のおばあさんは、冬のはじめにいなくなった。店先に帳面が1冊。まだかなえていない注文が、7つ残っている。";
const STORY = [
  { who: "郵便屋のミナト", name: "ミナト", order: 0,
    ask: ["おばあさんに頼んでたんだけどな。配達先の犬が、毎朝ぼくに吠えるんだ。", "飼い主さんに、うるさくてごめんなさいって、いつも謝られる。それがつらくて。", "大げさじゃない花を2本。こっちこそ、って渡したい。"],
    thanks: ["ちょうどいい大きさだ。", "……実はね、来月から別の町の担当になる。あの犬に、もう吠えてもらえない。", "それも、この花が言ってくれたらいいな。"],
    again: "大げさじゃないのが、いいんだけど。また来るね。" },
  { who: "ハルカ先生", name: "ハルカ先生", order: 2,
    ask: ["春に、小さな学校がひとつ閉じます。生徒は3人です。", "最後の日に、ひとりずつ名前を呼んで、花を渡したいんです。", "手のひらに収まるくらいの花を、3本。"],
    thanks: ["かわいい。あの子たちの手に、ちょうどいい。", "……本当は、泣かずに名前を呼べるか、自信がなくて。", "3本あれば、3回は練習できますね。"],
    again: "もう少し小さいほうが、あの子たちの手には合うかな。また来ますね。" },
  { who: "パン屋のトウジ", name: "トウジ", order: TALL_ORDER,
    ask: ["女房と一緒になって、40年だ。", "口で言ったことは一度もないし、言うつもりもない。", "だから、でかいのを2本くれ。店のいちばん目立つところに、ふたつ並べて挿す。"],
    thanks: ["……でかいな。", "あいつ、これを見たら笑うだろうな。何の日だい、って。", "何の日でもない。それでいいんだ。"],
    again: "でかいのがいいんだ。40年分だからな。" },
  { who: "鍛冶屋見習いのカイ", name: "カイ", order: 3,
    ask: ["……友だちと、けんかした。オレが悪い。", "ごめんって言いに行くのは無理。花を持っていくのも無理。", "だから目立たないやつを3本。そいつの家の前に置いとく。"],
    thanks: ["これなら、気づかれないかも。", "……気づかれなかったら、意味ないか。", "明日、自分で渡してくる。たぶん。"],
    again: "目立つのはダメだって。ふつうくらいのやつ。" },
  { who: "灯台守のゲン", name: "ゲン", order: 4,
    ask: ["毎年この日に、海へ花を流している。息子の船が帰らなかった日だ。", "おばあさんは、いつも限界まで咲かせた花をくれた。", "遠くまで流れるように、ぎりぎりまで咲いたのを4本。"],
    thanks: ["ああ、これだ。あの人の花と同じ咲き方をしてる。", "……あの人にも、渡しそびれている花束があると言っていた。", "誰に渡すつもりだったのか、とうとう聞けなかったな。"],
    again: "あの人の花は、もっとぎりぎりまで咲いていた。" },
  { who: "旅の人", name: "旅の人", order: BIG_ORDER,
    ask: ["ここに、花守のおばあさんがいたと聞いて来ました。", "若いころ、旅の途中で倒れて、この花畑に助けられたんです。お礼を言いに来たんですが……", "あの人が好きだった、いちばん大きな花を、ひとつ。"],
    thanks: ["こんなに大きく咲くんですね。", "あの人は言っていました。花は、言えなかったことを代わりに運ぶんだ、って。", "わたしも、ようやくお礼が言えた気がします。"],
    again: "あのつぼみは、あわてても、欲張っても散るそうです。また来ます。" },
  { who: "帳面の最後のページ", name: "おばあさん", order: 5, letter: true,
    ask: ["最後のページだけ、おばあさんの字だった。", "「次の花守へ。10本ぜんぶ、咲かせておくれ」", "受け取る人の名前は、書いていない。"],
    thanks: ["花畑が、ぜんぶ咲いた。", "ページの裏に、小さな字で続きがあった。", "「これは、あんたへの花束。顔も知らないけれど、来てくれてありがとう」"],
    again: "最後のページは、まだ閉じたままだ。" },
  // ここから二冊目。テーマは「返事」。一冊目で花を受け取った人たちが、今度は花を頼みに来る。
  { who: "犬の飼い主のチヨ", name: "チヨ", order: VOL2_ORDERS.lively,
    ask: ["郵便屋さんが、花をくれたの。こっちこそ、って。", "うちの子ね、郵便屋さんにだけ吠えるのよ。ほかの人には吠えない。あの人のことが好きなの。", "来月いなくなるんですって。あの子の代わりに、にぎやかな花束を。たくさん咲かせて。"],
    thanks: ["にぎやかね。あの子の声みたい。", "謝ってばかりだったけど、本当は、毎朝来てくれてうれしかったの。", "それを花で言うなんてね。おばあさんの言っていたとおり。"],
    again: "もっとにぎやかなのがいいわ。あの子の声くらい。" },
  { who: "ハルカ先生の生徒のソラ", name: "ソラ", order: VOL2_ORDERS.small,
    ask: ["先生、ぼくたちの名前を呼ぶとき、泣いてた。練習したのにって、あとで言ってた。", "だから今度は、ぼくたちが先生の名前を呼ぶ。", "3人でひとり1本ずつ。学校に1本と、先生の机に1本。小さい花を5本。"],
    thanks: ["これなら、ぼくたちの手でも持てる。", "先生、また泣くかな。", "泣いてもいいって、今度はぼくたちが言う。"],
    again: "ぼくたちの手には、ちょっと大きいかも。" },
  { who: "パン屋のミツ", name: "ミツ", order: VOL2_ORDERS.huge,
    ask: ["うちの人が、何の日でもないのに花を挿したのよ。店のいちばん目立つところに。", "40年で初めて。何の日だいって聞いたら、何の日でもないって。", "だから私も、何の日でもない花をあげる。あの人のよりも大きいのを、1本だけ。"],
    thanks: ["勝ったわね。", "あの人、この花を見たら黙るわよ。それでいいの。", "口で言わなくても40年伝わってた。でも、花はうれしいものね。"],
    again: "あの人のより、大きくなくちゃ。" },
  { who: "カイの友だちのリク", name: "リク", order: VOL2_ORDERS.pair,
    ask: ["玄関に、花が3本置いてあった。名前は書いてなかった。", "次の日、カイが来て、ごめんって言った。顔が真っ赤だった。", "あの花、カイだろ。オレも何か返したい。ふたり並んでるみたいな、そろった花を。"],
    thanks: ["そろってる。", "……けんかの理由、もう忘れた。カイもたぶん忘れてる。", "これは置いていかない。手で渡す。"],
    again: "もっとそろってるやつ。ふたり並んでるみたいに。" },
  { who: "船乗りのナギ", name: "ナギ", order: VOL2_ORDERS.edge3,
    ask: ["毎年、冬のある日に、海で花を拾うんです。いつも、限界まで咲いた花。", "灯台守さんが流していると聞きました。わたしは、あの日帰らなかった船を、探しに出た船にいました。", "見つけられなかった。灯台守さんに、ぎりぎりまで咲いた花を3本、返したいんです。"],
    thanks: ["あの人の花と、同じ咲き方。", "花はちゃんと遠くまで届いていましたって、伝えます。", "わたしが毎年海で受け取っていたのは、あの人の言葉だったんですね。"],
    again: "あの花は、もっとぎりぎりまで咲いていました。" },
  { who: "遠くの町からの手紙", name: "ミナト", order: 0, letter: true,
    ask: ["遠くの町から、手紙が届いた。郵便屋のミナトからだ。", "「新しい町の犬は、ぼくに吠えません。少しさびしいです」", "「あのときと同じ、大げさじゃない花を2本。チヨさんの家の、あの子に」"],
    thanks: ["花束は、新しい郵便屋に届けてもらった。", "あの子は、新しい郵便屋には吠えなかったそうだ。花のにおいを、ずっとかいでいたらしい。", "ミナトには、そう書いて返事を出した。"],
    again: "手紙は、まだ引き出しの中だ。" },
  { who: "店先に集まった人たち", name: "みんな", order: VOL2_ORDERS.all,
    ask: ["店先に、帳面の人たちが集まっていた。", "「おばあさんにだけ、まだ返事をしていない」と、トウジが言った。", "みんなの分で10本ぜんぶ。ぎりぎりまで咲いたのを、2本入れて。"],
    thanks: ["花束は、おばあさんの店先に置いた。", "誰も何も言わなかった。言わなくていいと、みんな知っていた。", "二冊目の最後のページに、一行だけ書いた。「ありがとう。花守より」"],
    again: "みんな、まだ店先で待っている。" },
];
// 帳面は冊に分かれる。from〜to が STORY の番号。lead：その冊の最初のページの前に出す地の文。
// STORY の末尾に足したページは、最後の冊に入る。新しい冊を始めるときは、ここに1行足し、ひとつ前の冊の to を STORY.length ではなく数字にする。
const VOLUMES = [
  { title: "一冊目", from: 0, to: 7, lead: INTRO },
  { title: "二冊目", from: 7, to: STORY.length, lead: "一冊目の最後のページをかなえた、次の朝。店先に、知らない人が立っていた。新しい帳面を開いた。" },
];
// 帳面を読み終えた後に来る町の人。ひとことだけ頼んで、ひとことだけ返す。毎回くじ引き。
const TOWN = [
  { who: "魚屋のおじさん", name: "魚屋", ask: "店先がなまぐさくてな。花でもあれば、客の顔がちょっと変わる。", thanks: "おう、魚より目立っちまうな。" },
  { who: "図書館のセツさん", name: "セツさん", ask: "返しそびれた本の持ち主に、本と一緒に渡したいの。30年ぶりなのよ。", thanks: "これなら、怒られても笑っていられそう。" },
  { who: "双子のウミとリン", name: "ウミとリン", ask: "おかあさんの誕生日。ふたりでお金を出しあった。", thanks: "半分ずつ持っていく！" },
  { who: "ゲンの灯台の猫", name: "灯台の猫", ask: "灯台の窓に、花が1本置いてあった。猫が、じっとこちらを見ている。", thanks: "猫は花のにおいをかいで、満足そうに帰っていった。" },
  { who: "引っ越してきたばかりのアオイ", name: "アオイ", ask: "この町、まだ知り合いがいなくて。となりの家に、あいさつの花を。", thanks: "ありがとう。あなたが、この町で最初の知り合いです。" },
  { who: "ハルカ先生", name: "ハルカ先生", ask: "あの子たちから、花をもらったんです。お返しの、そのまたお返しを。", thanks: "これで、きりがなくなりました。うれしいです。" },
  { who: "トウジとミツ", name: "トウジとミツ", ask: "どっちの花が大きいかで、まだもめてる。決着をつけてくれ。", thanks: "……引き分けってことにしとくか。" },
  { who: "旅の人", name: "旅の人", ask: "また近くを通ったので。あの人の店先に、今年も花を。", thanks: "来年も来ます。ここは、帰ってくる場所になりました。" },
];
let townie = null;
const volOf = (i) => VOLUMES.find((v) => i >= v.from && i < v.to) ?? VOLUMES.at(-1);
const storyNow = () => STORY[state.ch] ?? null;
const EDGE = .9;            // 限界のこの割合より大きく咲かせると、点が2倍
const TELL = [13, 32];      // 限界の手前、この大きさの幅のどこかで震え始める
const W = 640, H = 400, GROUND = 340, BUD_Y = 150;

const $ = (id) => document.getElementById(id);
const cv = $("field"), push = $("push"), note = $("note");
let g = cv.getContext("2d");
const rnd = (a, b) => a + Math.random() * (b - a);
const slotX = (i) => W * (i + .5) / SEEDS;
const stem = (size) => 24 + Math.min(size, 130) * 1.35 + Math.max(0, size - 130) * .3;   // 茎の長さ
const radius = (f) => 7 + f.size * (f.kind === BIG ? .34 : .24);   // 花の半径
const headX = (i) => Math.min(slotX(i), W - radius(garden[i]) * 1.2);   // 花の中心。右端の大きい花は、茎が内側へ曲がる

// 音：すべてコードで鳴らす。操作があるまで鳴らさない。つぼみの大きさが、そのまま花の音の高さになる。
const SCALE = [0, 2, 4, 7, 9];
const pitch = (size) => { const d = Math.min(15, Math.floor(size / 9)); return 220 * 2 ** (Math.floor(d / 5) + SCALE[d % 5] / 12); };
let ac = null, out, tone, toneGain, noise, humming = false;
function build(context) {
  ac = context;
  out = ac.createGain(); out.gain.value = state.mute ? 0 : .5;
  out.connect(ac.createDynamicsCompressor()).connect(ac.destination);
  toneGain = ac.createGain(); toneGain.gain.value = 0; toneGain.connect(out);
  tone = ac.createOscillator(); tone.type = "triangle"; tone.connect(toneGain); tone.start();
  noise = ac.createBuffer(1, Math.round(ac.sampleRate * .3), ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = rnd(-1, 1) * (1 - i / d.length) ** 3;
}
function wake() {
  if (state.mute) return;
  if (!ac) { const Context = window.AudioContext || window.webkitAudioContext; if (!Context) return; build(new Context()); }
  if (ac.state !== "running") ac.resume().catch(() => {});
}
// 音を出す準備が 0.3 秒より遅れたら、その音は鳴らさない。
function sound(play) {
  if (!ac || state.mute) return;
  if (ac.state === "running") { play(ac.currentTime); return; }
  const asked = performance.now();
  ac.resume().then(() => { if (performance.now() - asked < 300) play(ac.currentTime); }).catch(() => {});
}
function ring(freq, at, loud) {
  for (const [times, k] of [[1, 1], [2, .35], [3, .12]]) {
    const o = ac.createOscillator(), v = ac.createGain(), end = at + 1.1 / times;
    o.frequency.value = freq * times;
    v.gain.setValueAtTime(.0001, at); v.gain.linearRampToValueAtTime(loud * k, at + .006); v.gain.exponentialRampToValueAtTime(.0001, end);
    o.connect(v).connect(out); o.start(at); o.stop(end);
  }
}
function ringFlower(f, at) {
  if (f.kind === BIG) { ring(pitch(f.size) / 2, at, .4); ring(pitch(f.size) / 4, at, .3); }
  ring(pitch(f.size), at, .4);
  if (f.edge) { ring(pitch(f.size) * 1.5, at + .05, .14); ring(pitch(f.size) * 2, at + .1, .14); }
}
function pop(at) {
  const s = ac.createBufferSource(), v = ac.createGain(), o = ac.createOscillator(), w = ac.createGain();
  s.buffer = noise; v.gain.value = .9; s.connect(v).connect(out); s.start(at);
  o.frequency.setValueAtTime(180, at); o.frequency.exponentialRampToValueAtTime(50, at + .2);
  w.gain.setValueAtTime(.8, at); w.gain.exponentialRampToValueAtTime(.0001, at + .25);
  o.connect(w).connect(out); o.start(at); o.stop(at + .25);
}
// 押している間の音。ふくらむほど高くなり、震え始めると細かく途切れる。
function hum() {
  const on = phase === "grow" && !state.mute;
  if (!ac || (!on && !humming)) return;
  humming = on;
  const at = ac.currentTime;
  toneGain.gain.setTargetAtTime(!on ? 0 : seed.size < seed.tell ? .16 : Math.sin(seed.time * 60) > 0 ? .24 : .04, at, .012);
  if (on) tone.frequency.setTargetAtTime(pitch(seed.size), at, .01);
}

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;   // 揺らさず、色と縁だけで知らせる

let order = null, orderDone = false;
let garden = [], bits = [], total = 0, seed = null, phase = "ready", t = 0, holding = false, newBest = false, last = 0, rest = 0, quake = 0;   // rest：咲いてから次のつぼみまでの秒数  quake：画面の揺れの強さ（1 から 0 へ減る）

// 花畑に来るお客。並び順が保存する seen の桁になるので、途中に足さず、入れ替えない。
// when(花畑, いま咲いた花の番号)：花が1つ決まるたびに調べ、真ならその花畑に来る。n は画面に出る大きさ（破裂は 0）。
// gift：手伝いの説明。来た次の花から、その花畑が終わるまで働く。bonus(花, 1つ前の花, ふくらんだ大きさ)：足す点  edge：EDGE の代わりの割合  slow：震え始めてからの速さの倍率  arrive：来た時に足す点
// perch：連れてきた時は、花のそばではなく、とまり木にいる。
// at(番号)：居場所。draw(時刻)：原点を中心に、およそ半径 15 で描く。
const tail = (a, k) => a.length >= k ? a.slice(-k) : null;
const headY = (i) => GROUND - stem(garden[i].size);
const VISITORS = [
  { name: "ちょう", perch: true, hint: "30以上の花を、3本つづける", gift: "花が咲くたび +10", bonus: (f) => f.n ? 10 : 0,
    when: (a) => tail(a, 3)?.every((f) => f.n >= 30),
    at: (i, c) => [slotX(i - 1) + Math.sin(c * .9) * 20, headY(i - 1) - 34 + Math.sin(c * 2.1) * 10],
    draw(c) { const w = .55 + .45 * Math.abs(Math.sin(c * 7)); for (const d of [-1, 1]) { oval(d * 8 * w, -4, 8 * w, 9, "#ffd76e"); oval(d * 6 * w, 7, 6 * w, 6, "#ff9f6e"); } oval(0, 0, 2, 10, "#6b5540"); } },
  { name: "みつばち", perch: true, hint: "ぎりぎりで咲かせる", gift: "ぎりぎりになる幅が、2倍に広がる", edge: .8,
    when: (a) => a.at(-1).edge,
    at: (i, c) => [headX(i) + Math.cos(c * 1.7) * 30, headY(i) + Math.sin(c * 3.4) * 14],
    draw(c) { const w = 5 + 2 * Math.sin(c * 30); oval(-3, -9, 5, w, "#dff1ff"); oval(5, -9, 5, w, "#dff1ff"); oval(0, 1, 12, 8, "#ffcf3f"); g.fillStyle = "#4a3a20"; g.fillRect(-5, -6, 3, 14); g.fillRect(2, -6, 3, 14); oval(10, 0, 4, 5, "#4a3a20"); } },
  { name: "かえる", hint: "10〜20の小さい花を、3本", gift: "10〜20の小さい花は +30", bonus: (f) => f.n >= 10 && f.n <= 20 ? 30 : 0,
    when: (a) => a.filter((f) => f.n >= 10 && f.n <= 20).length >= 3,
    at: (i, c) => [510, 376 - Math.max(0, Math.sin(c * 2.4)) ** 6 * 14],
    draw() { oval(-11, 8, 6, 4, "#4fa84f"); oval(11, 8, 6, 4, "#4fa84f"); oval(0, 3, 13, 9, "#6cc75f"); for (const d of [-6, 6]) { oval(d, -6, 5, 5, "#6cc75f"); oval(d, -7, 3, 3, "#fff"); oval(d, -7, 1.5, 1.5, "#222"); } line("#2f6b35", -6, 4, 0, 8, 6, 4); } },
  { name: "ことり", perch: true, hint: "90以上の、背の高い花", gift: "震え始めてから、ゆっくりふくらむ", slow: .5,
    when: (a) => a.at(-1).n >= 90,
    at: (i, c) => [headX(i) + Math.sin(c * 1.4 + i) * 3, Math.max(24, headY(i) - 9 - radius(garden[i]))],
    draw(c) { const y = Math.sin(c * 5) > .8 ? 2 : 0; oval(-13, 3, 8, 3, "#4a8fd0"); oval(0, 3, 12, 10, "#6fb6f0"); oval(-2, 4, 7, 5, "#4a8fd0"); oval(8, -6 + y, 7, 7, "#6fb6f0"); oval(16, -5 + y, 4, 2, "#ffb347"); oval(10, -7 + y, 1.6, 1.6, "#223"); } },
  { name: "もぐら", hint: "3つ破裂させる", gift: "破裂しても、大きさの半分をもらえる", bonus: (f, prev, size) => f.n ? 0 : Math.round(size / 2),
    when: (a) => a.filter((f) => !f.n).length >= 3,
    at: () => [330, 376],
    draw(c) { const y = Math.sin(c * 1.6) * 2; oval(0, 2 + y, 11, 14, "#8a6b58"); oval(0, -2 + y, 5, 4, "#e8b9a0"); oval(0, -4 + y, 2.5, 2, "#d8606a"); oval(-5, -7 + y, 1.4, 1.4, "#222"); oval(5, -7 + y, 1.4, 1.4, "#222"); oval(0, 14, 17, 6, "#5a4636"); } },
  { name: "ねこ", hint: "40以上、差10までで4本つづける", gift: "前の花と差10までなら +30", bonus: (f, prev) => f.n && prev?.n && Math.abs(f.n - prev.n) <= 10 ? 30 : 0,
    when: (a) => { const l = tail(a, 4)?.map((f) => f.n); return l && Math.min(...l) >= 40 && Math.max(...l) - Math.min(...l) <= 10; },
    at: () => [150, 372],
    draw(c) { line("#e0a060", -10, 9, -22, 6, -18 + Math.sin(c * 2) * 4, -8, 4); oval(-1, 5, 11, 9, "#e8ac6a"); for (const d of [-1, 1]) { g.fillStyle = "#e8ac6a"; g.beginPath(); g.moveTo(6 + d * 8, -8); g.lineTo(6 + d * 7, -18); g.lineTo(6 + d, -12); g.fill(); } oval(6, -6, 9, 8, "#f0bc80"); oval(3, -7, 1.4, 2, "#223"); oval(10, -7, 1.4, 2, "#223"); oval(6.5, -3, 1.6, 1.2, "#d8606a"); } },
  { name: "ほたる", hint: "ぎりぎりを、3本", gift: "ぎりぎりの点が、2倍から3倍に", bonus: (f) => f.edge ? f.n : 0,
    when: (a) => a.filter((f) => f.edge).length >= 3,
    at: (i, c) => [560 + Math.sin(c * .5) * 26, 70 + Math.sin(c * .8) * 14],
    draw(c) { for (const [x, y, p] of [[-9, 5, 0], [8, -7, 2], [9, 9, 4]]) { const k = .6 + .4 * Math.sin(c * 2 + p); oval(x, y, 8, 8, `rgba(200,255,120,${k * .35})`); oval(x, y, 3.5, 3.5, "#e4ff9a"); } } },
  { name: "てんとうむし", perch: true, hint: "10本ぜんぶ、30以上で咲かせる", gift: "来た時に +100", arrive: 100,
    when: (a) => a.length === SEEDS && a.every((f) => f.n >= 30),
    at: (i, c) => [slotX(4), GROUND - 28 + Math.sin(c * .7) * 16],
    draw() { oval(0, -10, 6, 5, "#2a2a30"); oval(0, 1, 12, 12, "#ec5a4c"); line("#2a2a30", 0, -11, 0, 0, 0, 13); for (const [x, y] of [[-6, -3], [6, -3], [-5, 6], [5, 6]]) oval(x, y, 2.4, 2.4, "#2a2a30"); } },
];
const seen = (i) => Math.floor(state.seen / 2 ** i) % 2 === 1;
let guests = [], picked = -1, fresh = -1;   // guests：この花畑に来ているお客 { v, i, born, plus: 足した点, pop: 足してからの秒数, along: 連れてきたお客なら true }  picked：選んで見ているお客  fresh：いま来たお客。どちらも -1 なら、まだ来ていない先頭を見せる

const helper = (key, none) => { const q = guests.find((q) => VISITORS[q.v][key]); return q ? VISITORS[q.v][key] : none; };
// 花畑が終わると、その花畑で新しく来たお客から1ぴきを選んで、次の花畑の初めから手伝ってもらえる。連れてきたお客は、その花畑が終わると帰る。
const PERCH = [84, 48];
const choices = () => phase === "end" ? guests.filter((q) => !q.along) : [];
const along = () => guests.find((q) => q.along);
function choose(k) { state.friend = k + 1; picked = k; hud(); book(); save(); }
function bring() {
  const k = state.friend - 1, v = VISITORS[k];
  if (!v || !seen(k)) { state.friend = 0; return; }
  const q = { v: k, i: -1, born: 0, plus: 0, pop: 9, along: true };
  guests.push(q);
  if (v.arrive) total += plus(q, v.arrive);
  fresh = k;
  say(`${v.name}といっしょ！`, "gold");
}
function plus(q, n) { q.plus = n; q.pop = 0; return n; }
function help(size) {
  const f = garden.at(-1), prev = garden.at(-2);
  let sum = 0;
  for (const q of guests) { const n = VISITORS[q.v].bonus?.(f, prev, size); if (n) sum += plus(q, n); }
  return sum;
}

function visit(result) {
  fresh = -1;
  const came = [];
  VISITORS.forEach((v, k) => {
    if (guests.some((q) => q.v === k) || !v.when(garden)) return;
    const first = !seen(k);
    const q = { v: k, i: garden.length - 1, born: 0, plus: 0, pop: 9 };
    guests.push(q);
    if (v.arrive) total += plus(q, v.arrive);
    if (first) state.seen += 2 ** k;
    came.push({ k, name: v.name, first });
  });
  if (!came.length) { book(); return false; }
  const news = came.filter((c) => c.first);
  picked = -1; fresh = (news[0] ?? came[0]).k;
  say(`${result}　${(news.length ? news : came).map((c) => c.name).join("と")}が来た！`, "gold");
  sound((at) => { ring(660, at + .22, .12); ring(880, at + .32, .12); });
  book(); save();
  return news.length > 0;
}
function book() {
  const k = picked >= 0 ? picked : fresh >= 0 ? fresh : VISITORS.findIndex((v, i) => !seen(i));
  $("hint").textContent = k < 0 ? "お客がみんな来た！" : `${seen(k) ? VISITORS[k].name : "？？？"}：${VISITORS[k].hint}`;
  $("gift").textContent = k < 0 ? "さわると、条件と手伝いが見られる" : `手伝い：${seen(k) ? VISITORS[k].gift : "来るまでひみつ"}`;
  $("gift").className = k >= 0 && seen(k) ? "known" : "";
  const can = choices(), old = phase === "end" && along(), left = old ? `${VISITORS[old.v].name}は帰る。` : "";
  $("hint").className = can.length && !state.friend ? "ask" : "";
  const asking = picked < 0 && (can.length > 0 || !!old);
  if (asking) {
    $("hint").textContent = can.length ? `${left}次の花畑に、だれを連れていく？` : `${left}ほかのお客は、来なかった`;
    $("gift").textContent = can.length ? "金色の枠のお客を、1ぴき選べる" : "次は、だれが来るかな";
    $("gift").className = "";
  } else if (can.length && picked === state.friend - 1) {
    $("hint").textContent = `${VISITORS[k].name}を、次の花畑に連れていく`;
  }
  [...$("guests").children].forEach((b, i) => {
    b.className = `${i === k && !asking ? "on" : ""} ${(phase === "end" ? can : guests).some((q) => q.v === i) ? "here" : ""} ${phase === "end" && i === state.friend - 1 ? "go" : ""}`;
    b.setAttribute("aria-label", seen(i) ? VISITORS[i].name : "まだ見ぬお客");
    b.setAttribute("aria-pressed", i === k && !asking);
    portrait(b.firstChild, i);
  });
}
// お客の絵。まだ来ていないお客は影だけにする。
function portrait(c, i) {
  const main = g;
  g = c.getContext("2d");
  g.setTransform(2, 0, 0, 2, 44, 44);
  g.clearRect(-22, -22, 44, 44);
  VISITORS[i].draw(1);
  if (!seen(i)) { g.globalCompositeOperation = "source-in"; g.fillStyle = "#4a5a70"; g.fillRect(-22, -22, 44, 44); g.globalCompositeOperation = "source-over"; }
  g = main;
}
VISITORS.forEach((v, i) => {
  const b = document.createElement("button"), c = document.createElement("canvas");
  b.type = "button"; c.width = c.height = 88; b.append(c);
  b.addEventListener("click", (e) => { if (choices().some((q) => q.v === i)) choose(i); else { picked = i; book(); } if (e.detail) push.focus({ preventScroll: true }); });
  $("guests").append(b);
});
function spot(q) { const v = VISITORS[q.v]; return q.along && v.perch ? PERCH : v.at(q.i, calm ? 1 : clock); }
function guest(q) {
  const v = VISITORS[q.v], c = calm ? 1 : clock, [x, y] = spot(q), k = Math.min(1, q.born / .4), hop = calm ? 0 : Math.max(0, 1 - q.pop / .5);
  if (phase === "end" && !q.along) {
    const go = q.v === state.friend - 1;
    if (go) oval(x, y, 30, 30, "rgba(255,215,110,.35)");
    g.strokeStyle = "#ffd76e"; g.lineWidth = go ? 4 : 2; g.beginPath(); g.arc(x, y, 30, 0, 7); g.stroke();
  }
  g.save(); g.translate(x, y - Math.sin(hop * Math.PI) * 14); g.scale(1.2 * k, 1.2 * k); v.draw(c); g.restore();
  if (q.pop < 1.2) {
    g.globalAlpha = Math.min(1, (1.2 - q.pop) * 3);
    g.font = "700 24px system-ui, sans-serif"; g.textAlign = "center";
    const tx = Math.max(40, Math.min(W - 40, x)), ty = Math.max(30, y - 28 - q.pop * 14);
    g.strokeStyle = "#101418"; g.lineWidth = 5; g.lineJoin = "round"; g.strokeText(`+${q.plus}`, tx, ty);
    g.fillStyle = "#ffd76e"; g.fillText(`+${q.plus}`, tx, ty);
    g.globalAlpha = 1;
  }
}
function oval(x, y, rx, ry, color) { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); }
function line(color, x1, y1, cx, cy, x2, y2, w = 2) { g.strokeStyle = color; g.lineWidth = w; g.lineCap = "round"; g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(cx, cy, x2, y2); g.stroke(); g.lineCap = "butt"; }

function nextSeed() {
  const big = garden.length === SEEDS - 1;
  const kind = big ? BIG : KINDS[garden.length < 2 ? 0 : Math.floor(Math.random() * KINDS.length)];
  const limit = rnd(...kind.limit);
  seed = { kind, limit, tell: limit - rnd(...(kind.tell ?? TELL)), size: 0, time: 0, x: W / 2, y: BUD_Y };
  phase = "ready"; t = 0;
  if (big) say("大つぼみ！ 破裂すると、となりの花も散る", "gold");
  else say(garden.length ? `${kind.name}　あと${SEEDS - garden.length}つ` : "長押しでふくらむ。破裂する前に、はなす");
}
function restart() { gift = null; const p = storyNow(); townie = p ? null : TOWN[Math.floor(Math.random() * TOWN.length)]; order = p ? (typeof p.order === "number" ? ORDERS[p.order] : p.order) : ORDERS[Math.floor(Math.random() * ORDERS.length)]; orderDone = false; garden = []; tune = 0; strum = -1; strummed = false; total = 0; newBest = false; guests = []; picked = fresh = -1; nextSeed(); bring(); hud(); book(); asked(); }

function say(text, kind = "") { note.textContent = text; note.className = kind; }

// 物語の札。lead：地の文  who：話す人  lines：話す言葉（1行ずつ出る）  kind：金色にするなら "gold"
function tell(lead, who, lines, kind = "") {
  const box = $("story");
  box.className = kind;
  box.replaceChildren();
  if (lead) { const p = document.createElement("p"); p.className = "lead"; p.textContent = lead; box.append(p); }
  if (who) { const h = document.createElement("p"); h.className = "who"; h.textContent = who; box.append(h); }
  lines.forEach((text, i) => { const p = document.createElement("p"); p.className = "line"; p.textContent = text; p.style.animationDelay = `${calm ? 0 : .15 + i * .7}s`; box.append(p); });
}
// 花畑の初めに、いまの注文を頼みに来た人の言葉を出す。
function asked() {
  const p = storyNow();
  if (!p) { tell(state.ch === STORY.length && !state.town ? `${VOLUMES.at(-1).title}も、最後のページまでうまった。これからは、町の人がふらりと注文に来る。` : "", townie.who, [townie.ask]); return; }
  const v = volOf(state.ch);
  tell(state.ch === v.from ? v.lead : "", `${p.who}（${v.title} ${state.ch - v.from + 1}/${v.to - v.from}）`, p.ask);
}
// 花畑の終わりに、かなえたかどうかで言葉を返す。かなえたら、帳面が1ページ進む。
function answered() {
  const p = storyNow();
  if (!p) { if (orderDone) { state.town++; tell("", townie.who, [townie.thanks], "gold"); } return false; }
  if (!orderDone) { tell("", p.who, [p.again]); return false; }
  state.ch++;
  wrap(p);
  tell("", p.who, p.thanks, "gold");
  ledger();
  sound((at) => { for (const [k, f] of [392, 523, 659, 784].entries()) ring(f, at + .5 + k * .16, .12); });
  return true;
}
// 読み終えたページは、下の帳面でいつでも読み返せる。
function ledger() {
  const read = STORY.slice(0, state.ch);
  $("ledger").hidden = !read.length;
  $("ledger-count").textContent = `${state.ch}/${STORY.length}`;
  const out = [];
  read.forEach((p, i) => {
    const v = volOf(i);
    if (i === v.from) { const h = document.createElement("h3"); h.className = "vol"; h.textContent = v.title; out.push(h); }
    const a = document.createElement("article");
    const h = document.createElement("h3"); h.textContent = `${i - v.from + 1}. ${p.who}`;
    a.append(h, ...[...p.ask, "　", ...p.thanks].map((t) => { const q = document.createElement("p"); q.textContent = t; return q; }));
    out.push(a);
  });
  $("pages").replaceChildren(...out);
}
function hud() {
  $("score").textContent = total.toLocaleString("ja-JP");
  $("best").textContent = state.best.toLocaleString("ja-JP");
  $("count").textContent = state.count.toLocaleString("ja-JP");
  push.textContent = phase === "end" ? (state.friend ? `${VISITORS[state.friend - 1].name}と、もう一度` : "もう一度") : phase === "grow" ? "はなす" : "長押し";
}

function down() {
  if (holding) return;
  holding = true;
  state.count++;
  if (phase === "end") {
    holding = false;
    if (t > .6) restart();     // 花畑が出た直後の押し間違いでは始めない
    hud(); save();
    return;
  }
  if (phase === "ready") phase = "grow";
  hud(); save();
}
function up() {
  if (!holding) return;
  holding = false;
  if (phase === "grow") bloom();
}

function bloom() {
  const edge = seed.size >= seed.limit * helper("edge", EDGE), base = Math.max(1, Math.round(seed.size));
  garden.push({ size: seed.size, n: base, kind: seed.kind, edge, born: 0, rung: 9 });
  sound((at) => ringFlower(garden.at(-1), at));
  const points = (edge ? base * 2 : base) + help(seed.size);
  total += garden.at(-1).got = points;
  say(edge ? `ぎりぎり！ +${points}` : seed.size >= seed.tell ? `みごと +${points}` : `+${points}　まだふくらんだかも`, edge ? "gold" : "");
  spray(seed.x, seed.y, seed.kind.hue, edge ? 40 : 14);
  const paid = deliver();
  rest = visit(paid ? `注文どおり！ +${points + paid}` : `+${points}`) || paid || seed.kind === BIG ? 1.6 : .75;
  phase = "bloom"; t = 0; hud();
}
function burst() {
  holding = false;
  garden.push({ size: 0, n: 0, kind: seed.kind, born: 0, rung: 9 });
  sound(pop);
  const big = seed.kind === BIG, bang = big ? "どかんっ！" : "ぱんっ！", points = help(seed.size) - (big ? scatter() : 0);
  const text = points ? `${bang} ${points > 0 ? "+" : "−"}${Math.abs(points)}` : `${bang} 0点`;
  total += points;
  say(text, "bad");
  spray(seed.x, seed.y, seed.kind.hue, big ? 140 : 60);
  rest = visit(points ? text : bang) || big ? 1.6 : .75;
  phase = "bloom"; t = 0; hud();
}
// 注文を満たした時だけ、点を足して額を返す。
function deliver() {
  if (orderDone || order.count(garden) < order.need) return 0;
  orderDone = true; total += ORDER_PAY;
  say(`注文どおり！ +${ORDER_PAY}`, "gold");
  sound((at) => { ring(523, at + .15, .15); ring(659, at + .27, .15); ring(784, at + .39, .15); });
  hud();
  return ORDER_PAY;
}
// 最後の花の手前の SCATTER 本を散らし、失う点を返す。
function scatter() {
  let lost = 0;
  for (let i = SEEDS - 1 - SCATTER; i < SEEDS - 1; i++) {
    const f = garden[i];
    if (!f.n) continue;
    spray(headX(i), headY(i), f.kind.hue, 30);
    lost += f.got;
    Object.assign(f, { size: 0, n: 0, edge: false, born: 0 });
  }
  quake = 1;
  return lost;
}
function finish() {
  phase = "end"; t = 0; state.plays++; state.friend = 0; picked = fresh = -1;
  newBest = total > state.best;
  if (newBest) { state.best = total; state.ghost = garden.map((f) => [Math.round(f.size * 10) / 10, f.kind === BIG ? KINDS.length : KINDS.indexOf(f.kind), f.edge ? 1 : 0, f.run]); }
  const bloomed = garden.filter((f) => f.size).length, edges = garden.filter((f) => f.edge).length;
  const page = answered();
  say(page ? `帳面が1ページ進んだ（${volOf(state.ch - 1).title} ${state.ch - volOf(state.ch - 1).from}/${volOf(state.ch - 1).to - volOf(state.ch - 1).from}）${newBest ? "　いちばんの花畑！" : ""}` : `${newBest ? "いちばんの花畑！　" : ""}${bloomed}本咲いた${edges ? `　ぎりぎり${edges}本` : ""}`, page || newBest ? "gold" : "");
  hud(); book(); save();
}
// 終わった花畑は、左から1本ずつ鳴る。そのあとは、なぞって鳴らせる。破裂した所は鳴らない。
const TUNE_START = .6, TUNE_STEP = .2;
let tune = 0, strum = -1, strummed = false;   // tune：次に鳴らす花の番号  strum：なぞっている花の番号（-1 はなし）  strummed：この花畑をなぞったことがあるか
function pluck(i) {
  const f = garden[i];
  if (!f?.size) return;
  f.rung = 0;
  sound((at) => ringFlower(f, at));
}
function slide(i) {
  if (i === strum) return;
  const d = Math.sign(i - strum);
  if (strum < 0) pluck(i); else for (let k = strum + d; k !== i + d; k += d) pluck(k);
  strum = i; strummed = true; tune = SEEDS;
}
function spray(x, y, hue, n) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, Math.PI * 2), v = rnd(60, 260);
    bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, r: rnd(3, 7), hue: hue + rnd(-15, 15), life: rnd(.5, 1.1), a });
  }
}

function step(dt) {
  t += dt; quake = Math.max(0, quake - dt * 2);
  for (const f of garden) { f.born += dt; f.rung += dt; }
  for (const q of guests) { q.born += dt; q.pop += dt; }
  bits = bits.filter((b) => (b.life -= dt) > 0);
  for (const b of bits) { b.vy += 420 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += dt * 5; }
  if (phase === "grow") {
    seed.time += dt;
    seed.size += (15 + 13 * seed.time) * seed.kind.speed * (seed.size >= seed.tell ? helper("slow", 1) : 1) * dt;
    if (seed.size >= seed.limit) burst();
  } else if (phase === "bloom" && t > rest) {
    garden.at(-1).run = total;
    if (garden.length >= SEEDS) finish(); else { nextSeed(); hud(); }
  } else if (phase === "end" && tune < SEEDS && t > TUNE_START + tune * TUNE_STEP) pluck(tune++);
}

function petals(x, y, r, n, hue, light, turn = 0) {
  g.fillStyle = `hsl(${hue} 80% ${light}%)`;
  for (let i = 0; i < n; i++) {
    const a = turn + i / n * Math.PI * 2;
    g.beginPath();
    g.ellipse(x + Math.cos(a) * r * .55, y + Math.sin(a) * r * .55, r * .5, r * .3, a, 0, 7);
    g.fill();
  }
}
function flower(f, i) {
  const x = slotX(i), k = Math.min(1, f.born / .5), ease = 1 - (1 - k) ** 3;
  if (!f.size) {
    g.strokeStyle = "#5a6a58"; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x, GROUND); g.quadraticCurveTo(x, GROUND - 14, x + 9 * ease, GROUND - 12); g.stroke();
    return;
  }
  const top = x + (headX(i) - x) * ease, h = stem(f.size) * ease, r = radius(f) * ease, lit = Math.max(0, 1 - f.rung / .5), sway = Math.sin(clock * 1.4 + i) * 3 + (calm ? 0 : Math.sin(f.rung * 25) * lit * 8);
  g.strokeStyle = "#4f9a5c"; g.lineWidth = 4;
  g.beginPath(); g.moveTo(x, GROUND); g.quadraticCurveTo(x, GROUND - h * .6, top + sway, GROUND - h); g.stroke();
  g.fillStyle = "#4f9a5c";
  g.beginPath(); g.ellipse(x + 8, GROUND - h * .35, 9 * ease, 4 * ease, -.6, 0, 7); g.fill();
  const y = GROUND - h;
  if (lit) oval(top + sway, y, r * 2, r * 2, `rgba(255,255,255,${lit * .35})`);
  if (f.edge) { g.fillStyle = "rgba(255,215,110,.25)"; g.beginPath(); g.arc(top + sway, y, r * 1.6, 0, 7); g.fill(); petals(top + sway, y, r * 1.25, f.kind.petals, 45, 65, .3); }
  petals(top + sway, y, r, f.kind.petals, f.kind.hue, 70);
  g.fillStyle = "#ffe08a"; g.beginPath(); g.arc(top + sway, y, r * .3, 0, 7); g.fill();
}
// いちばんの花畑は、同じ場所に線だけで薄く出す。いまの花はその手前に咲く。
function shade(gf, i) {
  const [size, k, edge] = gf, kind = k === KINDS.length ? BIG : KINDS[k] ?? KINDS[0];
  if (!size) return;
  const x = slotX(i), r = 7 + size * (kind === BIG ? .34 : .24), top = Math.min(x, W - r * 1.2), y = GROUND - stem(size), sway = Math.sin(clock * 1.4 + i) * 3;
  g.strokeStyle = edge ? "rgba(255,215,110,.4)" : "rgba(230,237,245,.25)"; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x, GROUND); g.quadraticCurveTo(x, GROUND - stem(size) * .6, top + sway, y); g.stroke();
  for (let p = 0; p < kind.petals; p++) {
    const a = p / kind.petals * Math.PI * 2;
    g.beginPath(); g.ellipse(top + sway + Math.cos(a) * r * .55, y + Math.sin(a) * r * .55, r * .5, r * .3, a, 0, 7); g.stroke();
  }
}
// いちばんの花畑と、同じ本数の所で比べた点の差。
function race() {
  const n = garden.length;
  if (!state.ghost || !n || phase === "end") return;
  const d = (garden[n - 1].run ?? total) - state.ghost[n - 1][3];
  g.font = "700 24px system-ui, sans-serif"; g.textAlign = "center";
  const txt = d > 0 ? `いちばんより +${d.toLocaleString("ja-JP")}` : d === 0 ? "いちばんと同じ" : `いちばんまで あと${(-d).toLocaleString("ja-JP")}`;
  g.strokeStyle = "rgba(16,20,24,.8)"; g.lineWidth = 5; g.lineJoin = "round"; g.strokeText(txt, W / 2, 70);
  g.fillStyle = d > 0 ? "#ffd76e" : "#c4ccd8";
  g.fillText(txt, W / 2, 70);
}
function bud() {
  const s = seed.size, warn = phase === "grow" && s >= seed.tell, [base, k] = seed.kind.bud ?? [12, .8], r = base + s * k;
  const shake = warn && !calm ? 3 + (s - seed.tell) * .25 : 0;
  const x = seed.x + rnd(-shake, shake), y = seed.y + rnd(-shake, shake) + (phase === "ready" ? Math.sin(clock * 3) * 3 : 0);
  g.fillStyle = `hsl(${seed.kind.hue} ${warn ? 95 : 65}% ${warn ? 78 : 58}%)`;
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  if (warn) { g.strokeStyle = "#fff"; g.lineWidth = 3; g.stroke(); }
  g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 2;
  for (const d of [-.45, 0, .45]) { g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x + r * d * 2, y, x, y + r); g.stroke(); }
  g.fillStyle = "#4f9a5c";
  g.beginPath(); g.moveTo(x - r * .5, y + r * .85); g.lineTo(x, y + r * 1.3); g.lineTo(x + r * .5, y + r * .85); g.fill();
  if (phase === "grow") { g.fillStyle = "#fff"; g.font = "700 24px system-ui, sans-serif"; g.textAlign = "center"; g.fillText(Math.round(s), x, y + 8); }
}
let clock = 0;
// 空。帳面が進むほど夜が明けていき、最後のページをかなえると朝になる。
const STARS = Array.from({ length: 28 }, (_, i) => [(i * 137.5) % W, 14 + ((i * 71) % 190), 1 + (i % 3) * .5]);
const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
function sky() {
  const v1 = VOLUMES[0].to, k = Math.min(1, state.ch / v1), warm = Math.max(0, k * 1.6 - .6);
  const k2 = Math.max(0, Math.min(1, (state.ch - v1) / (VOLUMES[1].to - v1)));   // 二冊目：朝から夕焼けへ
  let top = mix([20, 28, 40], [120, 170, 215], k ** 1.5), low = mix(mix([28, 38, 52], [70, 90, 130], k), [240, 178, 130], warm);
  if (k2) { top = mix(top, [62, 58, 112], k2); low = mix(mix([200, 220, 235], [252, 132, 84], k2), low, Math.max(0, 1 - k2 * 3)); }
  const sk = g.createLinearGradient(0, 0, 0, GROUND);
  sk.addColorStop(0, `rgb(${top})`); sk.addColorStop(1, `rgb(${low})`);
  g.fillStyle = sk; g.fillRect(-20, -20, W + 40, GROUND + 20);
  const night = Math.max(1 - k, k2 > .8 ? (k2 - .8) * 2 : 0);   // 二冊目の終わりに、一番星がまた出る
  for (const [x, y, r] of STARS) { const a = night * .7 * (calm ? 1 : .6 + .4 * Math.sin(clock * 1.3 + x)); if (a > .02) oval(x, y, r, r, `rgba(255,255,240,${a})`); }
}
// 帳面の注文をかなえた花畑は、咲いた花から花束を作って見せる。大きい順に7本まで。
let gift = null;
function wrap(p) {
  const flowers = garden.map((f, i) => ({ f, i })).filter((q) => q.f.size).sort((a, b) => b.f.size - a.f.size).slice(0, 7).sort((a, b) => a.i - b.i).map((q) => q.f);
  gift = flowers.length ? { flowers, name: p.name } : null;
}
function bouquet() {
  if (!gift || phase !== "end") return;
  const a = calm ? 1 : Math.min(1, t / .4) * Math.min(1, Math.max(0, (3.6 - t) / .5));
  if (a <= 0) return;
  const n = gift.flowers.length, cx = W / 2, base = 300, grow = calm ? 1 : 1 - (1 - Math.min(1, t / .6)) ** 3;
  g.globalAlpha = a * .75; g.fillStyle = "#101418"; g.fillRect(0, 0, W, H); g.globalAlpha = a;
  gift.flowers.forEach((f, k) => {
    const ang = (n === 1 ? 0 : (k / (n - 1) - .5) * 1.5) * grow, len = (110 + Math.min(f.size, 130) * .5) * grow;
    const x = cx + Math.sin(ang) * len, y = base - Math.cos(ang) * len, r = (8 + Math.min(f.size, 160) * .16) * grow;
    g.strokeStyle = "#4f9a5c"; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, base + 40); g.lineTo(x, y); g.stroke();
    if (f.edge) petals(x, y, r * 1.25, f.kind.petals, 45, 65, .3);
    petals(x, y, r, f.kind.petals, f.kind.hue, 70);
    g.fillStyle = "#ffe08a"; g.beginPath(); g.arc(x, y, r * .3, 0, 7); g.fill();
  });
  g.fillStyle = "#e8c8e0"; g.beginPath(); g.moveTo(cx - 34, base - 6); g.lineTo(cx + 34, base - 6); g.lineTo(cx + 12, base + 46); g.lineTo(cx - 12, base + 46); g.fill();
  oval(cx - 14, base + 18, 14, 7, "#ffd76e"); oval(cx + 14, base + 18, 14, 7, "#ffd76e"); oval(cx, base + 18, 6, 6, "#f0b840");
  g.font = "700 24px system-ui, sans-serif"; g.textAlign = "center";
  const txt = `${gift.name}の花束`;
  g.strokeStyle = "rgba(16,20,24,.8)"; g.lineWidth = 5; g.lineJoin = "round"; g.strokeText(txt, cx, 40); g.fillStyle = "#ffd76e"; g.fillText(txt, cx, 40);
  g.globalAlpha = 1;
}
// 上の注文の札。満たすと金色になる。
function ticket() {
  if (!order) return;
  const n = Math.min(order.need, order.count(garden));
  const from = `${storyNow()?.name ?? townie?.name ?? "町の人"}の注文`;
  const txt = orderDone ? `${from} ${order.text}　できた！` : `${from} ${order.text}　${n}/${order.need}`;
  g.font = "700 22px system-ui, sans-serif"; g.textAlign = "center";
  const w = g.measureText(txt).width + 28;
  g.fillStyle = orderDone ? "rgba(70,56,20,.9)" : "rgba(26,32,40,.85)"; g.fillRect(W / 2 - w / 2, 12, w, 34);
  g.strokeStyle = orderDone ? "#ffd76e" : "#2a3a4e"; g.lineWidth = 2; g.strokeRect(W / 2 - w / 2, 12, w, 34);
  g.fillStyle = orderDone ? "#ffd76e" : "#e6edf5"; g.fillText(txt, W / 2, 37);
}
function draw() {
  g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  g.clearRect(0, 0, W, H);
  if (quake && !calm) g.translate(rnd(-12, 12) * quake, rnd(-12, 12) * quake);
  sky();
  g.fillStyle = "#26352c"; g.fillRect(-20, GROUND, W + 40, H);
  for (let i = garden.length; i < SEEDS; i++) { g.fillStyle = "#1a2620"; g.beginPath(); const k = i === SEEDS - 1 ? 1.9 : 1; g.ellipse(slotX(i), GROUND + 12, 12 * k, 4 * k, 0, 0, 7); g.fill(); }
  state.ghost?.forEach(shade);
  garden.forEach(flower);
  race();
  ticket();
  if (guests.some((q) => q.along && VISITORS[q.v].perch)) { line("#6b5540", 0, 84, 60, 62, 124, 68, 6); oval(118, 60, 9, 4, "#4f9a5c"); oval(30, 86, 9, 4, "#4f9a5c"); }
  guests.forEach(guest);
  if (phase === "ready" || phase === "grow") bud();
  if (phase === "end" && tune >= SEEDS && !strummed && garden.some((f) => f.size)) {
    g.fillStyle = "#e6edf5"; g.font = "700 24px system-ui, sans-serif"; g.textAlign = "center";
    const txt = state.mute ? "花をなぞると、ゆれる" : "花をなぞると、鳴る";
    g.strokeStyle = "rgba(16,20,24,.8)"; g.lineWidth = 5; g.lineJoin = "round"; g.strokeText(txt, W / 2, 76); g.fillText(txt, W / 2, 76);
  }
  bouquet();
  for (const b of bits) { g.globalAlpha = Math.min(1, b.life * 2); g.fillStyle = `hsl(${b.hue} 80% 70%)`; g.beginPath(); g.ellipse(b.x, b.y, b.r, b.r * .5, b.a, 0, 7); g.fill(); }
  g.globalAlpha = 1;
}
function fit() { const d = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(cv.clientWidth * d); cv.height = Math.round(cv.width * H / W); }

function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000 || 0);
  last = now; clock += dt;
  step(dt); draw(); hum();
  requestAnimationFrame(frame);
}

// 終わった花畑をさわっても、次は始めない。近くに選べるお客がいれば選び、いなければ花を鳴らす。
const place = (e) => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * W, (e.clientY - b.top) / b.height * H]; };
const under = (x) => Math.max(0, Math.min(SEEDS - 1, Math.floor(x / W * SEEDS)));
function touch(e) {
  const [x, y] = place(e);
  const far = (q) => { const [a, c] = spot(q); return Math.hypot(a - x, c - y); };
  const near = choices().sort((a, c) => far(a) - far(c))[0];
  if (near && far(near) < 44) choose(near.v); else slide(under(x));
}
for (const el of [push, cv]) {
  el.addEventListener("pointerdown", (e) => { if (e.button) return; e.preventDefault(); $("options").open = false; push.focus({ preventScroll: true }); wake(); if (el === cv && phase === "end") touch(e); else down(); });
  el.addEventListener("contextmenu", (e) => e.preventDefault());
}
cv.addEventListener("pointermove", (e) => { if (strum >= 0 && phase === "end") slide(under(place(e)[0])); });
addEventListener("pointerup", () => { strum = -1; if (ac || holding) wake(); up(); });
addEventListener("pointercancel", () => { strum = -1; up(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) { up(); hum(); } });
addEventListener("blur", up);
push.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) { wake(); down(); } } });
push.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); up(); } });
addEventListener("resize", fit);
$("sound").checked = !state.mute;
$("sound").addEventListener("change", (e) => { state.mute = e.target.checked ? 0 : 1; save(); wake(); if (out) out.gain.value = state.mute ? 0 : .5; });

fit(); ledger(); restart();
requestAnimationFrame(frame);
