/* תלושי – נסיעות לפי כתובת וגיל.
   מחשב מרחק בקו אווירי בין המגורים לעבודה, מחיר נסיעה בודדת וחופשי חודשי, וכמה המעסיק אמור לשלם.

   מקור המחירים: הרשות הארצית לתחבורה ציבורית, bus.gov.il/FaresDistance ו-bus.gov.il/discounts
   (רפורמת "צדק תחבורתי", בתוקף מ-25.4.2025, נבדק 1.12.2026).
   הכלל: צו ההרחבה בדבר השתתפות המעסיק בהוצאות נסיעה (2016) – עד 22.60 ₪ ליום עבודה.
   כשחופשי חודשי זול יותר, המעסיק רשאי לשלם את מחירו. יש מעסיקים שמשלמים תמיד לפי חופשי חודשי ממקום המגורים.
   הנחת צעירים (18–26): 33% על חופשי חודשי בלבד, לא על נסיעה בודדת.

   אין כאן כתובות קבועות. הכתובות שהעובד מקליד נשלחות רק לשירות המפות של OpenStreetMap (Nominatim)
   כדי למצוא את המיקום, ולא נשמרות בשרת של תלושי.
   בדפדפן: window.TlushiTravel. ב-Node: require('./travel.js').
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TlushiTravel = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CHECKED = '2026-12-01';
  const DAY_CAP = 22.60;
  const YOUNG_MIN = 18, YOUNG_MAX = 26;

  // אזורי מרחק (ק"מ בקו אווירי): נסיעה בודדת באוטובוס וברכבת, חופשי חודשי באוטובוס ובשילוב רכבת ישראל
  const TIERS = [
    {max: 15, zone: 'צהוב', bus: 8, rail: 11.5, monthBus: 315, monthRail: 323},
    {max: 40, zone: 'ירוק', bus: 14.5, rail: 21, monthBus: 315, monthRail: 323},
    {max: 75, zone: 'תכלת', bus: 19, rail: 27, monthBus: 315, monthRail: 464},
    {max: 120, zone: 'כחול', bus: 19, rail: 30.5, monthBus: 315, monthRail: 684},
    {max: 225, zone: 'סגול', bus: 30.5, rail: 52.5, monthBus: 315, monthRail: 684},
    {max: Infinity, zone: 'אפור', bus: 74, rail: null, monthBus: 315, monthRail: 684},
  ];

  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

  function distanceKm(a, b) {
    const ok = (p) => p && isFinite(p.lat) && isFinite(p.lon);
    if (!ok(a) || !ok(b)) throw new Error('חסר מיקום');
    const R = 6371.0088, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function tierFor(km) {
    if (!(km >= 0)) throw new Error('מרחק לא תקין');
    return TIERS.find((t) => km <= t.max);
  }

  // הפרופיל לפי גיל: 18–26 צעיר (33% הנחה על החופשי החודשי). אחרת מחיר מלא.
  function profileFor(age) {
    const a = Number(age);
    if (!isFinite(a) || a <= 0) return {id: 'full', name: 'מחיר מלא', factor: 1, unknownAge: true};
    if (a >= YOUNG_MIN && a <= YOUNG_MAX) return {id: 'young', name: 'צעיר/ה 18–26 (33% הנחה)', factor: 2 / 3};
    return {id: 'full', name: 'מחיר מלא', factor: 1};
  }

  /* opts:
       km        מרחק בקו אווירי
       age       גיל העובד (קובע הנחת צעירים)
       days      מספר ימי עבודה עם נסיעה הלוך-חזור אחת (ברירת מחדל)
       tripsByDay  במקום days: מערך, לכל יום כמה פעמים נסעת הלוך-חזור (2 כשהיו שתי משמרות נפרדות)
       rail      true אם הדרך עוברת ברכבת ישראל
     מחזיר: האזור, מחיר נסיעה, החזר לפי ימים (עם התקרה היומית), מחיר החופשי החודשי, והצפוי = הזול מביניהם */
  function estimate(opts) {
    const o = opts || {};
    const tier = tierFor(Number(o.km));
    const rail = !!o.rail && tier.rail != null;
    const single = rail ? tier.rail : tier.bus;
    const roundTrip = r2(single * 2);
    const trips = Array.isArray(o.tripsByDay) ? o.tripsByDay.map(Number) : Array(Math.max(0, Math.floor(Number(o.days) || 0))).fill(1);
    if (trips.some((n) => !(n >= 0))) throw new Error('מספר נסיעות לא תקין');
    const workDays = trips.filter((n) => n > 0).length;
    const byDays = r2(trips.reduce((s, n) => s + Math.min(n * roundTrip, n > 0 ? DAY_CAP : 0), 0));
    const prof = profileFor(o.age);
    const monthlyFull = rail ? tier.monthRail : tier.monthBus;
    const monthly = r2(monthlyFull * prof.factor);
    const expected = workDays ? Math.min(byDays, monthly) : 0;
    return {
      km: r2(Number(o.km)), zone: tier.zone, rail, single, roundTrip, dayCap: DAY_CAP,
      workDays, trips: trips.reduce((s, n) => s + n, 0), byDays,
      profile: prof.id, profileName: prof.name, unknownAge: !!prof.unknownAge,
      monthlyFull, monthly, expected: r2(expected),
      basis: !workDays ? 'none' : byDays <= monthly ? 'days' : 'monthly',
      pensionEmployee: r2(expected * 0.05), pensionEmployer: r2(expected * 0.05),
      checked: CHECKED,
    };
  }

  // השוואה למה ששולם בתלוש. פער רק כששולם פחות מהזול מבין שתי הדרכים.
  function compare(paid, est) {
    const p = r2(Number(paid) || 0);
    const gap = r2(est.expected - p);
    return {paid: p, expected: est.expected, gap: gap > 0.5 ? gap : 0, status: gap > 0.5 ? 'gap' : 'ok'};
  }

  // מציאת מיקום לכתובת (OpenStreetMap Nominatim, בישראל בלבד). מחזיר {lat, lon, label} או null.
  const cache = new Map();
  async function geocode(address, fetchImpl) {
    const q = String(address || '').trim();
    if (q.length < 3) return null;
    if (cache.has(q)) return cache.get(q);
    const f = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
    if (!f) throw new Error('אין גישה לרשת');
    const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=il&accept-language=he&q=' + encodeURIComponent(q);
    const res = await f(url, {headers: {'Accept': 'application/json'}});
    if (!res.ok) throw new Error('שירות המפות לא זמין (' + res.status + ')');
    const arr = await res.json();
    const hit = Array.isArray(arr) && arr[0] ? {lat: Number(arr[0].lat), lon: Number(arr[0].lon), label: String(arr[0].display_name || q)} : null;
    cache.set(q, hit);
    return hit;
  }

  // הכל ביחד: שתי כתובות, גיל וימים, ומה צפוי בתלוש.
  async function fromAddresses(home, work, opts, fetchImpl) {
    const [h, w] = await Promise.all([geocode(home, fetchImpl), geocode(work, fetchImpl)]);
    if (!h) return {error: 'home', message: 'לא מצאתי את כתובת המגורים. נסה לכתוב רחוב, מספר ועיר.'};
    if (!w) return {error: 'work', message: 'לא מצאתי את כתובת העבודה. נסה לכתוב רחוב, מספר ועיר.'};
    const km = distanceKm(h, w);
    return Object.assign(estimate(Object.assign({}, opts, {km})), {home: h, work: w});
  }

  return {CHECKED, DAY_CAP, TIERS, distanceKm, tierFor, profileFor, estimate, compare, geocode, fromAddresses};
});
