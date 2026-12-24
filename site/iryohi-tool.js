/* 医療費控除の計算ツールの画面（/kakei/iryohi-kojo-10man/）。計算は iryohi-calc.js（window.IryohiCalc）。
   見た目は furusato-tool.css の .ft-* をそのまま使う（data-mode="notice" はここでは「源泉徴収票から」）。
   入力はブラウザの外へ送らない。保存もしない。 */
(function () {
  "use strict";
  var C = window.IryohiCalc;
  var root = document.getElementById("iryohi-tool");
  if (!C || !root) return;
  var peopleEl = document.getElementById("it-people");
  var resultEl = document.getElementById("it-result");
  var addEl = document.getElementById("it-add");
  var mode = "salary";
  var count = 1;

  var fmt = function (n) { return Math.round(n).toLocaleString("ja-JP"); };
  function toNum(v) {
    var s = String(v == null ? "" : v).replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/[,，、 　円]/g, "").replace(/．/g, ".");
    if (s === "") return "";
    var n = Number(s);
    return isFinite(n) && n >= 0 ? n : "";
  }
  var val = function (id) { return toNum(document.getElementById(id).value); };

  function field(name, label, unit, ph, hint) {
    return '<label class="ft-row"><span class="ft-row__label">' + label + (hint ? "<small>" + hint + "</small>" : "") + '</span><span class="ft-input"><input type="text" inputmode="decimal" autocomplete="off" data-k="' + name + '" placeholder="' + (ph || "") + '"><span>' + unit + "</span></span></label>";
  }
  function personHtml(k) {
    return '<fieldset class="ft-box" data-person="' + k + '"><legend>' + (k === 0 ? "申告する人" : "配偶者が申告した場合") + "</legend>" +
      (k === 1 ? '<button type="button" class="ft-remove" data-remove>比べるのをやめる</button>' : "") +
      '<div class="ft-salary-only">' +
      field("salary", "給与の年収（額面）", "万円", "500", "源泉徴収票の「支払金額」") +
      '<details class="ft-more"><summary>くわしく入れる（社会保険料・そのほかの控除）</summary>' +
      field("shaho", "社会保険料（年額）", "円", "空欄なら年収の 15%", "源泉徴収票の「社会保険料等の金額」") +
      field("other", "そのほかの所得控除の合計", "円", "0", "配偶者控除・扶養控除・生命保険料控除など。基礎控除は入れない") +
      "</details></div>" +
      '<div class="ft-notice-only">' +
      field("shotoku", "給与所得控除後の金額", "円", "3560000") +
      field("kojo", "所得控除の額の合計額", "円", "1790000") +
      field("zei", "源泉徴収税額", "円", "90300", "所得税の還付は、この額が限度") +
      "</div></fieldset>";
  }
  function read(k) {
    var v = {}, inputs = peopleEl.querySelectorAll('[data-person="' + k + '"] [data-k]');
    for (var i = 0; i < inputs.length; i++) v[inputs[i].getAttribute("data-k")] = toNum(inputs[i].value);
    return v;
  }
  function render() {
    var keep = [], k, name, el;
    for (k = 0; k < 2; k++) keep.push(read(k));
    peopleEl.innerHTML = personHtml(0) + (count > 1 ? personHtml(1) : "");
    for (k = 0; k < count; k++) for (name in keep[k]) {
      el = peopleEl.querySelector('[data-person="' + k + '"] [data-k="' + name + '"]');
      if (el) el.value = keep[k][name] === "" ? "" : String(keep[k][name]);
    }
    addEl.hidden = count > 1;
  }
  function setMode(m) {
    mode = m;
    root.setAttribute("data-mode", mode);
    var btns = root.querySelectorAll(".ft-mode__btn");
    for (var i = 0; i < btns.length; i++) btns[i].setAttribute("aria-selected", String(btns[i].getAttribute("data-mode") === mode));
    resultEl.hidden = true;
  }
  function baseOf(v) {
    if (mode === "notice") return v.shotoku > 0 ? C.fromGensen(v) : null;
    return v.salary > 0 ? C.fromSalary({ salary: Math.round(v.salary * 10000), shaho: v.shaho, other: v.other }) : null;
  }

  var warn = function (t) { return '<p class="ft-warn">' + t + "</p>"; };
  function card(k, b, r) {
    var who = k === 0 ? "申告する人" : "配偶者が申告した場合";
    var lineText = r.five ? "所得の 5%（" + fmt(r.line) + " 円）" : "10 万円";
    var h = '<div class="ft-card"><p class="ft-card__who">' + who + "</p>";
    if (r.kojo <= 0) {
      return h + '<p class="ft-card__big">控除額は 0 円です</p><p class="ft-card__remain">差し引く線は ' + lineText + "。あと " + fmt(r.line - r.net + 1) + " 円以上の医療費があると対象になります。家族の分・薬代・通院の電車やバスの運賃が抜けていないか見直してください。</p></div>";
    }
    h += '<p class="ft-card__big">戻る額の目安 約 <span>' + fmt(r.total) + "</span> 円</p>" +
      '<table class="ft-detail"><tr><th>医療費控除の額</th><td>' + fmt(r.kojo) + " 円</td></tr>" +
      "<tr><th>差し引いた線</th><td>" + lineText + "</td></tr>" +
      "<tr><th>所得税の還付（口座に振込）</th><td>" + fmt(r.it) + " 円</td></tr>" +
      "<tr><th>住民税の減額（翌年度）</th><td>" + fmt(r.rt) + " 円</td></tr>" +
      "<tr><th>所得税の税率</th><td>" + (r.rate ? r.rate + "%" + (r.rateAfter !== r.rate ? " → " + r.rateAfter + "%" : "") : "課税所得 0 円") + "</td></tr></table>";
    if (r.capped) h += warn("所得税の還付は、源泉徴収税額の " + fmt(b.zei) + " 円までにしました。住宅ローン控除がある人は、住民税側の控除も変わることがあります。");
    else if (r.it === 0) h += warn("所得税がかかっていない見込みなので、所得税の還付はありません。" + (r.rt > 0 ? "住民税だけが減る見込みです。金額と手続きは、お住まいの市区町村で確認してください。" : "住民税も減らない見込みです。"));
    if (mode === "salary" && b.g > 6550000) h += warn("年収 850 万円を超えて子どもなどがいる人は、所得金額調整控除で変わります。「源泉徴収票から」で計算してください。");
    return h + "</div>";
  }

  function calc() {
    var iryo = val("it-iryo"), hoten = val("it-hoten");
    var cards = [], res = [], miss = [];
    if (!(iryo > 0)) miss.push("医療費の合計");
    for (var k = 0; k < count; k++) {
      var b = baseOf(read(k));
      if (!b) { miss.push((k === 0 ? "申告する人の" : "配偶者の") + (mode === "notice" ? "給与所得控除後の金額" : "年収")); continue; }
      if (iryo > 0) { var r = C.refund(b, iryo, hoten); res.push(r); cards.push(card(k, b, r)); }
    }
    resultEl.hidden = false;
    if (miss.length) { resultEl.innerHTML = warn(miss.join("と、") + "を入れてください。"); return; }
    var html = '<div class="ft-cards">' + cards.join("") + "</div>";
    if (res.length > 1 && (res[0].total || res[1].total)) {
      var d = res[0].total - res[1].total;
      html += '<p class="ft-sum">' + (d === 0 ? "どちらが申告しても、目安は同じです。" : (d > 0 ? "申告する人（1 人目）" : "配偶者") + "のほうが、約 <b>" + fmt(Math.abs(d)) + " 円</b>多く戻る計算です。") + "申告できるのは、その医療費を支払った人です。</p>";
    }
    if (document.getElementById("it-onestop").checked && res.some(function (r) { return r.kojo > 0; })) {
      html += warn("ワンストップ特例は、確定申告をすると使えなくなります。ふるさと納税の寄附金額も、同じ申告書に入れてください。");
    }
    resultEl.innerHTML = html;
    if (typeof window.gtag === "function") window.gtag("event", "iryohi_calc", { mode: mode === "notice" ? "gensen" : "salary", people: count });
    resultEl.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
  }

  root.addEventListener("click", function (e) {
    var t = e.target, m = t.closest(".ft-mode__btn");
    if (m) { setMode(m.getAttribute("data-mode")); return; }
    if (t.id === "it-add") { count = 2; render(); return; }
    if (t.hasAttribute("data-remove")) { count = 1; render(); resultEl.hidden = true; return; }
    if (t.id === "it-calc") calc();
  });
  root.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); calc(); } });
  render();
})();
