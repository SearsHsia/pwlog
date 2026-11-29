// 單元測試：從 index.html 抽出 Core 計算邏輯
const fs = require('fs'), assert = require('assert');
const html = fs.readFileSync(process.argv[2], 'utf8');
const src = html.match(/\/\* ===== CORE-START[\s\S]*?\*\/([\s\S]*?)\/\* ===== CORE-END/)[1];
const Core = new Function(src + '; return Core;')();
let n = 0; const t = (name, fn) => { fn(); n++; console.log('✓', name); };

const H = { payType: 'hourly', rate: 300, trialOn: true, trialRate: 200, trialUntil: '2026-11-10', roundUnit: 1, roundMode: 'round' };
t('分鐘計算扣休息', () => assert.equal(Core.rawMinutes({ start: '2026-11-20T20:00', end: '2026-11-20T22:30', breakMin: 15 }), 135));
t('時間顛倒不為負', () => assert.equal(Core.rawMinutes({ start: '2026-11-20T22:00', end: '2026-11-20T20:00' }), 0));
t('跨日打卡', () => assert.equal(Core.rawMinutes({ start: '2026-11-20T23:00', end: '2026-11-21T01:30' }), 150));
t('試用期內用試用時薪（含截止日）', () => assert.equal(Core.amount({ start: '2026-11-10T20:00', end: '2026-11-10T22:00' }, H), 400));
t('試用期後用正式時薪', () => assert.equal(Core.amount({ start: '2026-11-11T20:00', end: '2026-11-11T22:00' }, H), 600));
t('關閉試用期', () => assert.equal(Core.amount({ start: '2026-11-01T20:00', end: '2026-11-01T21:00' }, { ...H, trialOn: false }), 300));
t('30分捨去', () => assert.equal(Core.billMinutes({ start: '2026-11-20T20:00', end: '2026-11-20T22:10' }, { roundUnit: 30, roundMode: 'floor' }), 120));
t('30分進位', () => assert.equal(Core.billMinutes({ start: '2026-11-20T20:00', end: '2026-11-20T22:10' }, { roundUnit: 30, roundMode: 'ceil' }), 150));
t('15分四捨五入', () => assert.equal(Core.roundMinutes(52, 15, 'round'), 45));
t('按件', () => assert.equal(Core.amount({ start: '2026-11-20T20:00', end: '2026-11-20T21:00', qty: 4 }, { payType: 'piece', pieceRate: 80 }), 320));
t('ISO 週（跨年）', () => { assert.equal(Core.isoWeek('2026-01-01'), '2026-W01'); assert.equal(Core.isoWeek('2027-01-01'), '2026-W53'); assert.equal(Core.isoWeek('2026-11-27'), '2026-W48'); });
t('週期 key', () => { assert.equal(Core.periodKey('2026-11-27', 'month'), '2026-11'); assert.equal(Core.periodKey('2026-11-27', 'year'), '2026'); assert.equal(Core.periodKey('2026-11-27', 'day'), '2026-11-27'); });
t('每月重複遇月底', () => assert.deepEqual(Core.repeatDates('2026-01-31', 'monthly', 3), ['2026-01-31', '2026-02-28', '2026-03-31']));
t('每週重複', () => assert.deepEqual(Core.repeatDates('2026-11-27', 'weekly', 3), ['2026-11-27', '2026-12-04', '2026-12-11']));
t('不重複只一筆', () => assert.equal(Core.repeatDates('2026-11-27', 'none', 5).length, 1));
t('彙總依期間與案件', () => {
  const st = { cases: [{ id: 'a', ...H, period: 'month' }, { id: 'b', payType: 'piece', pieceRate: 50, period: 'week' }], sessions: [
    { id: 1, caseId: 'a', start: '2026-11-05T20:00', end: '2026-11-05T21:00' },
    { id: 2, caseId: 'a', start: '2026-11-20T20:00', end: '2026-11-20T21:00', sig: 'x' },
    { id: 3, caseId: 'b', start: '2026-11-20T20:00', end: '2026-11-20T21:00', qty: 2 },
    { id: 4, caseId: 'b', start: '2026-10-20T20:00', end: '2026-10-20T21:00', qty: 9 },
    { id: 5, caseId: 'a', start: '2026-11-21T20:00' } // 進行中不計
  ] };
  const R = Core.summarize(st, '2026-11-01', '2026-11-30');
  assert.equal(R.total, 200 + 300 + 100);
  assert.equal(R.rows[0].c.id, 'a'); assert.equal(R.rows[0].unsigned, 1); assert.deepEqual(R.rows[0].periods, { '2026-11': 500 });
  assert.deepEqual(R.rows[1].periods, { '2026-W47': 100 });
});
t('同步合併：較新者勝、刪除墓碑生效', () => {
  const L = { cases: [{ id: 'a', title: '新', u: 2 }, { id: 'c', u: 1 }], events: [], sessions: [], deleted: ['x'] };
  const R = { cases: [{ id: 'a', title: '舊', u: 1 }, { id: 'b', u: 1 }, { id: 'x', u: 9 }], events: [], sessions: [], deleted: ['c'] };
  const m = Core.merge(L, R);
  assert.deepEqual(m.cases.map(c => c.id).sort(), ['a', 'b']); assert.equal(m.cases.find(c => c.id === 'a').title, '新');
});
t('Base64 中文來回', () => { const s = '王先生 簽名 ✓ ' + 'x'.repeat(100000); assert.equal(Core.b64dec(Core.b64enc(s)), s); });
t('CSV 跳脫', () => assert.equal(Core.toCSV([['a,b', 'c"d', '中文']]), '﻿"a,b","c""d",中文'));
console.log(`\n全部 ${n} 項通過`);
