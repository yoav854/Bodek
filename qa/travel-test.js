/* בדיקות ל-travel.js (נסיעות לפי כתובת וגיל).
   הרצה: node qa/travel-test.js          בלי רשת (מיקומים קבועים של מרכזי ערים)
         node qa/travel-test.js --live   גם חיפוש כתובות אמיתי ב-OpenStreetMap (כתובות ציבוריות בלבד)
   קוד יציאה: 0 הכל עבר, 1 יש כישלון. */
'use strict';
const path = require('path');
const T = require(path.join(__dirname, '..', 'travel.js'));

let pass = 0, fail = 0;
function eq(name, got, want, tol) {
  const ok = typeof want === 'number' ? Math.abs(got - want) <= (tol || 0.005) : got === want;
  if (ok) pass++; else { fail++; console.log('FAIL', name, '| got', got, '| want', want); }
}
function throws(name, fn) {
  try { fn(); fail++; console.log('FAIL', name, '| did not throw'); } catch (e) { pass++; }
}

// מרכזי ערים (נקודות ציבוריות)
const TLV = {lat: 32.0853, lon: 34.7818}, JLM = {lat: 31.7683, lon: 35.2137};
const HOLON = {lat: 32.0114, lon: 34.7748}, BAT_YAM = {lat: 32.0171, lon: 34.7454};
const HAIFA = {lat: 32.7940, lon: 34.9896}, EILAT = {lat: 29.5577, lon: 34.9519};

// 1. מרחק
eq('תל אביב–ירושלים כ-54 ק"מ', Math.round(T.distanceKm(TLV, JLM)), 54);
eq('חולון–בת ים כ-3 ק"מ', Math.round(T.distanceKm(HOLON, BAT_YAM)), 3);
eq('מרחק סימטרי', T.distanceKm(TLV, HAIFA), T.distanceKm(HAIFA, TLV), 1e-9);
throws('בלי מיקום', () => T.distanceKm(null, TLV));

// 2. אזורים ומחירי נסיעה (bus.gov.il/FaresDistance)
eq('3 ק"מ צהוב', T.tierFor(3).zone, 'צהוב');
eq('15 ק"מ עדיין צהוב', T.tierFor(15).zone, 'צהוב');
eq('15.1 ק"מ ירוק', T.tierFor(15.1).zone, 'ירוק');
eq('54 ק"מ תכלת', T.tierFor(54).zone, 'תכלת');
eq('אילת–תל אביב אפור', T.tierFor(T.distanceKm(EILAT, TLV)).zone, 'אפור');
eq('נסיעה בודדת עד 15 ק"מ 8 ₪', T.estimate({km: 3, days: 1}).single, 8);
eq('נסיעה בודדת 15–40 ק"מ 14.5 ₪', T.estimate({km: 25, days: 1}).single, 14.5);
eq('רכבת עד 15 ק"מ 11.5 ₪', T.estimate({km: 10, days: 1, rail: true}).single, 11.5);
throws('מרחק שלילי', () => T.tierFor(-1));

// 3. גיל והנחת צעירים (bus.gov.il/discounts: 315 מלא, 210 צעיר)
eq('גיל 20 צעיר', T.profileFor(20).id, 'young');
eq('גיל 26 עדיין צעיר', T.profileFor(26).id, 'young');
eq('גיל 27 מלא', T.profileFor(27).id, 'full');
eq('גיל 42 מלא', T.profileFor(42).id, 'full');
eq('גיל 18 צעיר', T.profileFor(18).id, 'young');
eq('בלי גיל = מחיר מלא ומסומן', T.profileFor('').unknownAge, true);
eq('חופשי חודשי צעיר 210', T.estimate({km: 3, days: 20, age: 22}).monthly, 210);
eq('חופשי חודשי מלא 315', T.estimate({km: 3, days: 20, age: 35}).monthly, 315);
eq('משולב רכבת עד 40 ק"מ צעיר 215.33', T.estimate({km: 30, days: 20, age: 24, rail: true}).monthly, 215.33);
eq('משולב רכבת עד 75 ק"מ צעיר 309.33', T.estimate({km: 60, days: 20, age: 24, rail: true}).monthly, 309.33);
eq('משולב רכבת מעל 75 ק"מ מלא 684', T.estimate({km: 100, days: 20, age: 40, rail: true}).monthly, 684);

// 4. הצפוי = הזול מבין ימים × הלוך-חזור (עד 22.60 ליום) לבין חופשי חודשי
const oct = T.estimate({km: 3, days: 5, age: 22});           // אוקטובר 2026 אמיתי: 5 משמרות = 80 ₪
eq('אוקטובר: 5 ימים × 16 = 80', oct.expected, 80);
eq('אוקטובר: לפי ימים', oct.basis, 'days');
const nov = T.estimate({km: 3, age: 22, tripsByDay: [2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1]}); // 22 ימים, 24 נסיעות
eq('נובמבר: לפי ימים 365.20 (יום עם 2 נסיעות עד 22.60)', nov.byDays, 20 * 16 + 2 * 22.60);
eq('נובמבר: צעיר מקבל 210', nov.expected, 210);
eq('נובמבר: לפי חופשי חודשי', nov.basis, 'monthly');
eq('נובמבר: מעל 26 מקבל 315', T.estimate({km: 3, age: 30, tripsByDay: nov.trips && [2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1]}).expected, 315);
eq('25 ק"מ: הלוך-חזור 29 נחתך ל-22.60', T.estimate({km: 25, days: 10, age: 40}).byDays, 226);
eq('25 ק"מ, 20 ימים: חופשי חודשי זול יותר', T.estimate({km: 25, days: 20, age: 40}).expected, 315);
eq('אין ימים = 0', T.estimate({km: 3, days: 0, age: 22}).expected, 0);
eq('אין ימים = basis none', T.estimate({km: 3, days: 0}).basis, 'none');
eq('פנסיה על נסיעות 5%', T.estimate({km: 3, days: 20, age: 22}).pensionEmployer, 10.5);
throws('מספר נסיעות שלילי', () => T.estimate({km: 3, tripsByDay: [1, -1]}));

// 5. השוואה לתלוש
eq('שולם 210, צפוי 210: תקין', T.compare(210, nov).status, 'ok');
eq('שולם 92.66 במקום 210: פער', T.compare(92.66, nov).gap, 117.34);
eq('שולם יותר: תקין', T.compare(300, nov).status, 'ok');
eq('הפרש של 30 אגורות: תקין', T.compare(209.7, nov).status, 'ok');

// 6. חיפוש כתובת עם fetch מדומה (בלי רשת)
(async () => {
  const fake = (pts) => async (url) => {
    const q = decodeURIComponent(url.split('&q=')[1]);
    const p = pts[q];
    return {ok: true, status: 200, json: async () => (p ? [{lat: String(p.lat), lon: String(p.lon), display_name: q}] : [])};
  };
  const f = fake({'בית א': HOLON, 'עבודה ב': BAT_YAM});
  const res = await T.fromAddresses('בית א', 'עבודה ב', {age: 22, days: 5}, f);
  eq('כתובות מדומות: צהוב', res.zone, 'צהוב');
  eq('כתובות מדומות: 80', res.expected, 80);
  const miss = await T.fromAddresses('לא קיים', 'עבודה ב', {age: 22, days: 5}, f);
  eq('כתובת לא נמצאה', miss.error, 'home');
  eq('כתובת קצרה מדי', await T.geocode('א', f), null);
  const down = async () => ({ok: false, status: 503});
  try { await T.geocode('דיזנגוף 1 תל אביב', down); fail++; console.log('FAIL שירות לא זמין | did not throw'); } catch (e) { pass++; }

  // 7. חי (רק עם --live): כתובות ציבוריות
  if (process.argv.includes('--live')) {
    // Nominatim דורש זיהוי של התוכנה (דפדפן שולח לבד). ב-Node מוסיפים User-Agent כללי.
    const nf = (url, init) => fetch(url, {headers: Object.assign({}, init && init.headers, {'User-Agent': 'tlushi-qa/1.0 (travel test)'})});
    const a = await T.geocode('כיכר רבין, תל אביב', nf);
    await new Promise((r) => setTimeout(r, 1100)); // מדיניות השירות: עד בקשה אחת בשנייה
    const b = await T.geocode('הכנסת, ירושלים', nf);
    eq('חי: נמצאה כיכר רבין', !!a, true);
    eq('חי: נמצאה הכנסת', !!b, true);
    if (a && b) eq('חי: תל אביב–ירושלים כ-53 ק"מ', T.distanceKm(a, b), 53, 3);
  }
  console.log(`travel: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
