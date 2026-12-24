/**
 * 医療費控除で戻る額の計算（給与所得だけの人・2026 年分の所得税と 2027 年度の住民税）。
 * ブラウザ（/kakei/iryohi-kojo-10man/）とビルド（記事の早見表・tests/verify.mjs）で同じ式を使う。
 *
 * ・控除額 =（支払った医療費 − 補てんされる金額）− 10 万円（総所得金額等 200 万円未満は 5%）。上限 200 万円（国税庁 No.1120）
 * ・所得税は「控除前の税額 − 控除後の税額」で出す。税率を掛けるだけだと、税率の境目をまたぐ人でずれる（No.2260 の速算表、復興特別所得税 2.1% 込み）
 * ・給与所得控除と基礎控除は 2026 年分（No.1410・No.1199）。給与所得は No.1410 の表の式で計算し、別表第五の端数処理は省く
 * ・住民税は控除額 × 10%（総務省「個人住民税」）。住民税の基礎控除は 43 万円。均等割・調整控除の増減・非課税の判定は扱わない
 */
(function (root) {
  "use strict";

  var f1000 = function (x) { return Math.max(0, Math.floor(x / 1000) * 1000); };
  var num = function (v) { var n = Number(v); return isFinite(n) && n > 0 ? Math.floor(n) : 0; };

  function kyuyoKojo(s) {
    if (s <= 2200000) return Math.min(s, 740000);
    if (s <= 3600000) return Math.floor(s * 0.3) + 80000;
    if (s <= 6600000) return Math.floor(s * 0.2) + 440000;
    if (s <= 8500000) return Math.floor(s * 0.1) + 1100000;
    return 1950000;
  }
  function basicIt(g) {
    return g <= 4890000 ? 1040000 : g <= 6550000 ? 670000 : g <= 23500000 ? 620000 : g <= 24000000 ? 480000 : g <= 24500000 ? 320000 : g <= 25000000 ? 160000 : 0;
  }
  function basicRt(g) {
    return g <= 24000000 ? 430000 : g <= 24500000 ? 290000 : g <= 25000000 ? 150000 : 0;
  }
  function incomeTax(t) {
    if (t <= 0) return 0;
    if (t <= 1949000) return t * 0.05;
    if (t <= 3299000) return t * 0.10 - 97500;
    if (t <= 6949000) return t * 0.20 - 427500;
    if (t <= 8999000) return t * 0.23 - 636000;
    if (t <= 17999000) return t * 0.33 - 1536000;
    if (t <= 39999000) return t * 0.40 - 2796000;
    return t * 0.45 - 4796000;
  }
  /** 課税所得 → 税率（%）。課税所得 0 円は 0 */
  function rateOf(t) {
    return t <= 0 ? 0 : t <= 1949000 ? 5 : t <= 3299000 ? 10 : t <= 6949000 ? 20 : t <= 8999000 ? 23 : t <= 17999000 ? 33 : t <= 39999000 ? 40 : 45;
  }
  /** 所得税＋復興特別所得税。浮動小数の誤差で 1 円落ちないよう、先に 1/1000 円まで丸めてから切り捨てる */
  var taxWithFukko = function (t) { return Math.floor(Math.round(incomeTax(t) * 1021) / 1000); };

  /** 年収からの概算。shaho（社会保険料）が空なら年収の 15%、other はそのほかの所得控除の合計 */
  function fromSalary(i) {
    var s = num(i.salary);
    var shaho = i.shaho === "" || i.shaho == null ? Math.floor(s * 0.15) : num(i.shaho);
    var g = Math.max(0, s - kyuyoKojo(s));
    return base(g, shaho + num(i.other) + basicIt(g), null);
  }
  /** 源泉徴収票から。shotoku = 給与所得控除後の金額、kojo = 所得控除の額の合計額（基礎控除を含む）、zei = 源泉徴収税額 */
  function fromGensen(i) {
    return base(num(i.shotoku), num(i.kojo), i.zei === "" || i.zei == null ? null : num(i.zei));
  }
  function base(g, kojo, zei) {
    var kazei = f1000(g - kojo);
    return { g: g, kojo: kojo, zei: zei, kazei: kazei, rate: rateOf(kazei), rtRoom: Math.max(0, g - kojo + basicIt(g) - basicRt(g)) };
  }

  /** 医療費 iryo・補てん hoten を入れたときに戻る額 */
  function refund(b, iryo, hoten) {
    var net = Math.max(0, num(iryo) - num(hoten));
    var five = b.g < 2000000;
    var line = five ? Math.floor(b.g * 0.05) : 100000;
    var kojo = Math.min(2000000, Math.max(0, net - line));
    var after = f1000(b.g - b.kojo - kojo);
    var it = kojo > 0 ? taxWithFukko(b.kazei) - taxWithFukko(after) : 0;
    var capped = b.zei !== null && it > b.zei;
    if (capped) it = b.zei;
    var rt = Math.floor(Math.min(kojo, b.rtRoom) / 10);
    return { net: net, five: five, line: line, kojo: kojo, it: it, rt: rt, total: it + rt, rate: b.rate, rateAfter: rateOf(after), capped: capped };
  }

  /** 早見表用: 税率（%）と控除額だけで出す目安（税率の境目をまたがない場合） */
  function byRate(kojo, ratePct) {
    return Math.floor(kojo * ratePct * 1021 / 100000) + Math.floor(kojo / 10);
  }

  var api = { kyuyoKojo: kyuyoKojo, fromSalary: fromSalary, fromGensen: fromGensen, refund: refund, byRate: byRate, rateOf: rateOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.IryohiCalc = api;
})(this);
