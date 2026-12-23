// 2027 연봉 실수령액 계산 (브라우저와 node 공용). 근로자 부담분만 계산.
// 출처: 국민연금 10%(근로자 5%, 2025 연금개혁), 기준소득월액 41만~659만(2026.7~2027.6),
// 건강보험 7.19%(근로자 3.595%, 2027 동결, 2026.9.8 건정심), 장기요양 소득 대비 0.9994%(2026.10.30 장기요양위원회),
// 고용보험 근로자 0.9%, 소득세는 근로소득 간이세액표(소득세법 시행령 별표2, 2026.2.27 개정).
if (typeof module !== 'undefined') { var T = require('./taxtable.js'); var TAX_ROWS = T.TAX_ROWS, TAX_10M = T.TAX_10M; }

var RATE27 = { pension: 0.05, pMin: 410000, pMax: 6590000, health: 0.03595, ltcOfHealth: 0.9994 / 7.19, employ: 0.009 };
// 2026년 12월 비교용: 국민연금 9.5%(근로자 4.75%), 장기요양 0.9448%, 나머지와 상·하한(2026.7~)은 같음
var RATE26 = { pension: 0.0475, pMin: 410000, pMax: 6590000, health: 0.03595, ltcOfHealth: 0.9448 / 7.19, employ: 0.009 };
var floor10 = function (n) { return Math.floor(n / 10 + 1e-9) * 10; }; // 부동소수 오차 보정

// 간이세액표 세액 (가족 1~11명 열 기준)
function tableCol(pay, col) {
  if (pay >= 10000000) return TAX_10M[col];
  var k = pay / 1000, v = 0;
  for (var i = 0; i < TAX_ROWS.length && TAX_ROWS[i][0] <= k; i++) v = TAX_ROWS[i][col + 1];
  return v;
}

function tableTax(pay, n) {
  var base = n <= 11 ? tableCol(pay, n - 1)
    : Math.max(0, tableCol(pay, 10) - (tableCol(pay, 9) - tableCol(pay, 10)) * (n - 11));
  if (pay <= 10000000) return base;
  var b = [[14e6, 0, 10e6, 0.98 * 0.35, 25000], [28e6, 1397000, 14e6, 0.98 * 0.38, 0], [30e6, 6610600, 28e6, 0.98 * 0.40, 0],
           [45e6, 7394600, 30e6, 0.40, 0], [87e6, 13394600, 45e6, 0.42, 0], [Infinity, 31034600, 87e6, 0.45, 0]];
  for (var i = 0; pay > b[i][0]; i++);
  return base + b[i][1] + (pay - b[i][2]) * b[i][3] + b[i][4];
}

function childCut(kids) { return kids <= 0 ? 0 : kids === 1 ? 20830 : 45830 + 33330 * (kids - 2); }

// annual: 연봉(원), nontax: 월 비과세(원), family: 공제대상가족 수(본인 포함), kids: 8~20세 자녀 수, R: 요율(기본 2027)
function netPay(annual, nontax, family, kids, R) {
  var RATE = R || RATE27;
  var month = Math.floor(annual / 12);
  var taxable = Math.max(0, month - nontax);
  var pBase = Math.floor(Math.min(Math.max(taxable, RATE.pMin), RATE.pMax) / 1000) * 1000;
  var pension = floor10(pBase * RATE.pension);
  var health = floor10(taxable * RATE.health);
  var ltc = floor10(health * RATE.ltcOfHealth);
  var employ = floor10(taxable * RATE.employ);
  var income = floor10(Math.max(0, tableTax(taxable, Math.max(1, family)) - childCut(kids)));
  var local = floor10(income * 0.1);
  var total = pension + health + ltc + employ + income + local;
  return { month: month, pension: pension, health: health, ltc: ltc, employ: employ, income: income, local: local,
           total: total, net: month - total, netYear: (month - total) * 12 };
}

if (typeof module !== 'undefined') {
  module.exports = { netPay: netPay, tableTax: tableTax, RATE26: RATE26 };
  if (require.main === module) {
    var a = require('assert');
    a.strictEqual(tableTax(3000000, 1), 74350);          // 별표2 3,000~3,020천원 1명
    a.strictEqual(tableTax(3010000, 3), 31940);
    a.strictEqual(tableTax(10000000, 1), 1507400);
    a.strictEqual(tableTax(1000000, 1), 0);
    a.strictEqual(tableTax(12000000, 1), 1507400 + 2000000 * 0.98 * 0.35 + 25000);
    a.strictEqual(childCut(3), 45830 + 33330);
    var r = netPay(38400000, 200000, 1, 0);              // 월 320만, 과세 300만
    a.strictEqual(r.pension, 150000);
    a.strictEqual(r.health, 107850);
    a.strictEqual(r.ltc, 14990);                         // 107,850 x 13.9% = 14,991
    a.strictEqual(r.employ, 27000);
    a.strictEqual(r.income, 74350);
    a.strictEqual(r.local, 7430);
    a.strictEqual(r.net, 3200000 - (150000 + 107850 + 14990 + 27000 + 74350 + 7430));
    a.strictEqual(netPay(120000000, 0, 1, 0).pension, 329500);  // 상한 659만 x 5%
    a.strictEqual(netPay(3600000, 0, 1, 0).pension, 20500);     // 하한 41만 x 5%
    a.strictEqual(netPay(40000000, 200000, 2, 1).income, Math.max(0, tableTax(3133333, 2) - 20830));
    // 본문 '12월 vs 1월' 표·사례 숫자 (본인 1명, 식대 20만)
    [[30e6, 2244440, 2238060], [40e6, 2935813, 2927123], [50e6, 3571586, 3560576], [60e6, 4195410, 4182100], [80e6, 5367086, 5349146], [100e6, 6530923, 6512223]]
      .forEach(function (x) { a.strictEqual(netPay(x[0], 200000, 1, 0, RATE26).net, x[1]); a.strictEqual(netPay(x[0], 200000, 1, 0).net, x[2]); });
    var c1 = netPay(40e6, 200000, 1, 0);
    a.deepStrictEqual([c1.pension, c1.health, c1.ltc, c1.employ, c1.income, c1.local, c1.total], [156650, 112640, 15650, 28190, 84620, 8460, 406210]);
    var mw = netPay(10700 * 209 * 12, 200000, 1, 0), mw0 = netPay(10700 * 209 * 12, 0, 1, 0);  // 2027 최저임금 월 2,236,300원
    a.deepStrictEqual([mw.net, mw0.net, mw.net - mw0.net], [2010280, 1983220, 27060]);
    var up = netPay(42e6, 200000, 1, 0);
    a.deepStrictEqual([up.net - c1.net, up.month - c1.month, (up.total - c1.total)], [130027, 166667, 36640]);
    var hi = netPay(100e6, 200000, 1, 0);
    a.deepStrictEqual([hi.pension, hi.income, hi.local, hi.netYear], [329500, 986720, 98670, 78146676]);
    var html = require('fs').readFileSync(require('path').join(__dirname, 'index.html'), 'utf8');
    ['2,244,440', '2,935,813', '3,571,586', '4,195,410', '5,367,086', '6,530,923', '8,690', '18,700', '112,643', '15,656', '28,199', '2,010,280', '1,983,220', '27,060', '130,027', '36,640', '6,512,223', '986,720', '98,670']
      .forEach(function (s) { a.ok(html.indexOf(s) >= 0, '본문 숫자 ' + s); });
    console.log('salary.js 자체 검증 통과');
  }
}
