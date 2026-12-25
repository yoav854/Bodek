/* מריץ את QA_CASES מול check() של הדף, ועוד בדיקות מסך, אבטחה ושמירה. התוצאה נכתבת כ-JSON לאלמנט pre בשם qa-out.
   הרשת ל-Supabase חסומה כאן: שום בדיקה לא כותבת למסד הנתונים האמיתי. */
(async function(){
  const res = [];
  const ok = (area, name) => res.push({area, name, pass: true});
  const bad = (area, name, sev, problem, fix) => res.push({area, name, pass: false, sev, problem, fix});
  const posts = [];
  const realFetch = window.fetch;
  window.fetch = (u, o) => { if (String(u).includes('supabase.co')){ posts.push({u: String(u), body: o && o.body}); return Promise.resolve(new Response(null, {status: 204})); } return realFetch(u, o); };
  try {
    // 1. חישובים
    for (const c of window.QA_CASES){
      let r;
      try { r = check(c.slip, c.shifts, {profile: c.profile}); }
      catch (e){ bad('חישוב', c.name, 'קריטי', `check() קרס: ${e.message}`, 'לבדוק את המקרה הזה ב-check()'); continue; }
      const fails = [];
      for (const [title, status, amount] of c.expect){
        const got = r.checks.find(x => x.title === title);
        if (!got){ fails.push(`חסרה הבדיקה "${title}"`); continue; }
        if (got.status !== status) fails.push(`"${title}": צפוי ${status}, התקבל ${got.status}${got.amount ? ' ' + got.amount : ''}`);
        else if (amount != null && Math.abs((got.amount || 0) - amount) > 0.01) fails.push(`"${title}": צפוי ${amount} ₪, התקבל ${got.amount} ₪`);
      }
      fails.length ? bad('חישוב', c.name, 'קריטי', fails.join('; '), 'לתקן את החישוב ב-check()') : ok('חישוב', c.name);
    }

    // 2. מסך: בחירת תפקיד בכרטיס (בלי חלון קופץ), ובלי מדריך עמוס. ראש צוות פותח את שדות השכר, מאבטח סוגר אותם
    const roleLead = document.querySelector('input[name=role][value=lead]'), roleGuard = document.querySelector('input[name=role][value=guard]'), leadBox = document.getElementById('leadBox');
    if (!roleLead || !roleGuard || !leadBox) bad('מסך', 'בחירת תפקיד', 'גבוה', 'כרטיס התפקיד חסר', 'להחזיר את בחירת התפקיד בשלב 2');
    else {
      roleLead.checked = true; roleLead.dispatchEvent(new Event('change', {bubbles: true})); const opened = !leadBox.hidden;
      roleGuard.checked = true; roleGuard.dispatchEvent(new Event('change', {bubbles: true})); const closed = leadBox.hidden;
      (opened && closed && !document.getElementById('rolePick') && !document.getElementById('guideBox')) ? ok('מסך', 'בחירת תפקיד בכרטיס, בלי חלון קופץ') : bad('מסך', 'בחירת תפקיד', 'גבוה', `ראש צוות פותח שדות: ${opened}, מאבטח סוגר: ${closed}`, 'לבדוק את syncRole()');
    }

    // 3. מסך: חסימה כשחודש התלוש שונה מחודש הדיווח (החלטה 48)
    const s0 = window.QA_CASES[0].slip, cm = document.getElementById('calMonth'), go = document.getElementById('go'), err = document.getElementById('error'), out = document.getElementById('result');
    currentSlip = s0; go.disabled = false;
    cm.value = '2026-09'; out.innerHTML = ''; go.click();
    (!err.hidden && !out.innerText.trim()) ? ok('מסך', 'חודש לא תואם נחסם') : bad('מסך', 'חודש לא תואם נחסם', 'קריטי', 'בדיקה רצה כשהחודשים שונים', 'לבדוק את monthProblem() ב-go');
    const before = posts.length;
    cm.value = '2026-10'; go.click(); await new Promise(r => setTimeout(r, 300));
    (err.hidden && out.innerText.includes('תלוש')) ? ok('מסך', 'חודש תואם עובר') : bad('מסך', 'חודש תואם עובר', 'קריטי', 'בדיקה תקינה נחסמה', 'לבדוק את monthProblem()');

    // 4. שמירה: מה נשלח לסטטיסטיקה (בלי לשלוח באמת)
    const p = posts.slice(before).find(x => x.u.includes('record_check'));
    if (!p) bad('שמירה', 'רישום סטטיסטיקה', 'גבוה', 'בדיקה תקינה לא נשלחה לסטטיסטיקה', 'לבדוק את recordStats() אחרי go');
    else {
      const b = JSON.parse(p.body), probs = [];
      if (!/^[0-9a-f]{64}$/.test(b.p_fingerprint)) probs.push('טביעת אצבע לא תקינה');
      if (b.p_month !== '2026-10-01') probs.push('חודש שגוי: ' + b.p_month);
      if (typeof b.p_gap !== 'number' || b.p_gap < 0) probs.push('סכום לא תקין');
      const keys = Object.keys(b).sort().join(',');
      if (keys !== 'p_fingerprint,p_gap,p_has_gap,p_month') probs.push('נשלחים שדות נוספים: ' + keys);
      probs.length ? bad('שמירה', 'רישום סטטיסטיקה', 'קריטי', probs.join('; '), 'לתקן את recordStats()') : ok('שמירה', 'רישום סטטיסטיקה (רק 4 שדות, בלי פרטים)');
    }
    const fp1 = p && JSON.parse(p.body).p_fingerprint;
    // בדיקה חוזרת של אותו תלוש עם משמרות אחרות: אותה טביעת אצבע (החלטה 51)
    const counts0 = counts.morning; setCount('morning', 6); go.click(); await new Promise(r => setTimeout(r, 300)); setCount('morning', counts0);
    const p2 = posts.filter(x => x.u.includes('record_check')).pop();
    (p2 && JSON.parse(p2.body).p_fingerprint === fp1) ? ok('שמירה', 'בדיקה חוזרת מחליפה את הקודמת') : bad('שמירה', 'בדיקה חוזרת', 'גבוה', 'טביעת האצבע משתנה עם המשמרות, ובדיקות יספרו פעמיים', 'לבנות את טביעת האצבע מהתלוש בלבד');

    // 5. מסך: משמרות מהיומן נכנסות למונים
    if (window.__showCalendar){
      const ev = (d, s, e) => ({summary: 'משמרת', start: {dateTime: `2026-10-${d}T${s}:00`}, end: {dateTime: `2026-10-${d}T${e}:00`}});
      window.__showCalendar([ev('04', '07:00', '15:00'), ev('05', '07:00', '15:00')], '2026-10');
      counts.morning === 2 ? ok('מסך', 'משמרות מהיומן נספרות במונים') : bad('מסך', 'יומן למונים', 'גבוה', `נספרו ${counts.morning} בקרים במקום 2`, 'לבדוק את applySources()');
      calSel = []; setCount('morning', 0);
    }
    (!document.getElementById('freeText') && !document.getElementById('extraText')) ? ok('מסך', 'אין תיבות כתיבה חופשית במשמרות ובכסף נוסף') : bad('מסך', 'כתיבה חופשית', 'בינוני', 'נשארה תיבת טקסט חופשי', 'להסיר את freeText/extraText');

    // 5א. צהריים של שישי מהיומן (שבת מ-16:00 כל השנה)
    const fc = classifyEvents([{summary: 'משמרת', start: {dateTime: '2026-07-03T15:00:00+03:00'}, end: {dateTime: '2026-07-03T23:00:00+03:00'}}], '2026-07', new Set())[0];
    (fc && fc.type === 'friNoon') ? ok('מסך', 'צהריים של שישי מהיומן') : bad('מסך', 'צהריים של שישי מהיומן', 'גבוה', `זוהה כ-${fc && fc.type}`, 'לבדוק את classifyEvents()');
    // 5ג. כסף נוסף: שורות עבודה נכנסות לשעות הנוספות לפי היום, ושורות כסף נבדקות כסכום
    {
      const cm1 = cm.value, fire1 = el => { el.checked = true; el.dispatchEvent(new Event('change', {bubbles: true})); };
      fire1(document.querySelector('input[name=role][value=guard]'));
      cm.value = '2026-11'; setCount('morning', 3); setCount('noon', 0);
      const set = (row, sel, v) => { const el = row.querySelector(sel); el.value = v; el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', {bubbles: true})); };
      const mk = (why, rate, h, date, st, w) => { const r = addXRow(); set(r, '.xWhy', why); set(r, '.xRate', rate); set(r, '.xH', h); if (date){ set(r, '.xDate', date); set(r, '.xStart', st); set(r, '.xWith', w); } return r; };
      // 5.11 (חמישי) 15:00 עוד 45 דקות אחרי בוקר: בוקר של 8.75
      const r1 = mk('extend', 47, 0.75, '2026-11-05', '15:00', 'morning');
      const o1 = currentShifts()._ovr.find(o => o.type === 'morning');
      (o1 && o1.hours === 8.75) ? ok('מסך', 'כסף נוסף: הארכת משמרת נספרת כבוקר של 8.75') : bad('מסך', 'הארכת משמרת', 'גבוה', `התקבל ${JSON.stringify(o1)}`, 'לבדוק את xWork() ו-currentShifts()');
      r1.querySelector('.del').click();
      // מילוי שעות בערב של יום עם בוקר (19:00-23:00): היום הוא 12 שעות, 2 ב-125% ו-2 ב-150%
      const r2_ = mk('fill', 47, 4, '2026-11-10', '19:00', 'morning');
      const E2 = expectedHours(currentShifts());
      (E2.h125 === 2 && E2.h150 === 2) ? ok('מסך', 'כסף נוסף: מילוי שעות באותו יום עם משמרת = שעות נוספות לפי החוק') : bad('מסך', 'שעות נוספות ביום עם שתי עבודות', 'קריטי', `125%: ${E2.h125}, 150%: ${E2.h150} (צפוי 2 ו-2)`, 'לבדוק את xWork()');
      r2_.querySelector('.del').click();
      // שעות ביום בלי משמרת: משמרת נפרדת, בלי שעות נוספות. בשישי מ-16:00 הכל שבת
      const n0 = summarize(currentShifts()).count, r3 = mk('fill', 47, 4, '2026-11-12', '10:00', 'none');
      const S3 = currentShifts(), E3 = expectedHours(S3);
      (summarize(S3).count === n0 + 1 && E3.h125 === 0 && E3.h100 === 24 + 4) ? ok('מסך', 'כסף נוסף: שעות בלי משמרת נספרות כמשמרת נפרדת') : bad('מסך', 'שעות בלי משמרת', 'גבוה', `משמרות ${summarize(S3).count} (צפוי ${n0 + 1}), רגילות ${E3.h100}`, 'לבדוק את solo ב-xWork()');
      r3.querySelector('.del').click();
      const r4 = mk('fill', 47, 4, '2026-11-13', '16:00', 'none'), E4 = expectedHours(currentShifts());
      (E4.sh150 === 4) ? ok('מסך', 'כסף נוסף: שישי מ-16:00 נספר כשבת') : bad('מסך', 'שישי אחרי 16:00', 'גבוה', `שעות שבת ${E4.sh150} (צפוי 4)`, 'לבדוק את pre של friNoon ב-xWork()');
      r4.querySelector('.del').click();
      // הצמדה למשמרת שלא סומנה חוסמת את המעבר
      const r5 = mk('extend', 47, 1, '2026-11-10', '23:00', 'noon');
      /אין משמרת כזו/.test(xProblem()) ? ok('מסך', 'כסף נוסף: הצמדה למשמרת שלא סומנה חוסמת') : bad('מסך', 'הצמדה למשמרת חסרה', 'בינוני', 'לא נחסם: ' + xProblem(), 'לבדוק את need ב-xProblem()');
      r5.querySelector('.del').click();
      // שורה חסרה חוסמת, ושורת כסף נכנסת לפרופיל כתוספת בלי שעות
      const r6 = addXRow(); /בשורה 1 חסר/.test(xProblem()) ? ok('מסך', 'כסף נוסף: שורה חסרה חוסמת את ההמשך') : bad('מסך', 'שורה חסרה', 'בינוני', 'לא נחסם', 'לבדוק את xProblem()');
      r6.querySelector('.del').click();
      const r7 = mk('travel', 30, 2), v7 = getProfile().vars, E7 = expectedHours(currentShifts());
      (v7.length === 1 && v7[0].unit === 30 && v7[0].qty === 2 && E7.h100 === 24) ? ok('מסך', 'כסף נוסף: החזר נבדק כסכום, בלי שעות') : bad('מסך', 'שורת החזר', 'גבוה', `vars ${JSON.stringify(v7)}, רגילות ${E7.h100}`, 'לבדוק את getProfile().vars');
      r7.querySelector('.del').click();
      setCount('morning', 0); cm.value = cm1;
    }

    // 5ג2. משמרות נוספות באורך אחר (החלטה 62): לפי תאריך ושעות, וכמה משמרות זהות. שתיהן נוספות על המונים
    {
      const fails = [], cm = document.getElementById('calMonth'), cm0 = cm.value, fm0 = fillMethod, role0 = roleNow(), D = (d, t) => new Date(d + 'T' + t + ':00');
      const fireR = v => { const el = document.querySelector(`input[name=role][value=${v}]`); el.checked = true; el.dispatchEvent(new Event('change', {bubbles: true})); };
      const val = (row, sel, v) => { const el = row.querySelector(sel); el.value = v; el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', {bubbles: true})); };
      const sp = (d, a, b) => { const s = D(d, a), e = D(d, b); if (e <= s) e.setDate(e.getDate() + 1); return splitSpan(s, e, new Set(), 8); };
      const same = (a, b) => ['h100', 'h125', 'h150', 'sh150', 'sh175', 'sh200'].every(k => Math.abs((a[k] || 0) - (b[k] || 0)) < 0.01);
      // הדוגמה של יואב: שישי 07:00-19:00 = 8 רגילות, 1 ב-125%, 2 ב-175%, 1 ב-200%
      const fr = sp('2026-12-04', '07:00', '19:00');
      if (!same(fr, {h100: 8, h125: 1, sh175: 2, sh200: 1})) fails.push('שישי 07-19: ' + JSON.stringify(fr));
      // אותה תוצאה כמו סוגי המשמרות הקיימים
      for (const [id, d, a, b, h] of [['morning', '2026-12-01', '07:00', '15:00', 8], ['night', '2026-12-01', '23:00', '07:00', 8], ['friNoon', '2026-12-04', '15:00', '23:00', 8], ['friNight', '2026-12-04', '23:00', '07:00', 8], ['shabbat', '2026-12-05', '07:00', '19:00', 12], ['motzash', '2026-12-05', '23:00', '07:00', 8], ['morning', '2026-12-01', '07:00', '19:00', 12]])
        if (!same(sp(d, a, b), splitShift(id, h))) fails.push(`${id} ${a}-${b} שונה מ-splitShift`);
      // חג לפי הלוח העברי: יום כיפור 21.9.2026 (יום שני), בוקר = 8 שעות חג
      const yk = splitSpan(D('2026-09-21', '07:00'), D('2026-09-21', '15:00'), hebHolidays('2026-09'), 8);
      if (yk.sh150 !== 8) fails.push('יום כיפור: ' + JSON.stringify(yk));
      // במסך: שורה לפי תאריך ושתי משמרות זהות של 12 נוספות על המונים (+3 משמרות, +36 שעות)
      fireR('guard'); cm.value = '2026-12'; fillMethod = 'manual';
      document.querySelectorAll('#ovrs .ovr').forEach(r => r.remove());
      const S0 = summarize(counterShifts());
      const d1 = addOvdRow(); val(d1, '.dDate', '2026-12-04'); val(d1, '.dFrom', '07:00'); val(d1, '.dTo', '19:00');
      document.getElementById('addOvr').click(); const b1 = document.querySelector('#ovrs .ovr:not(.ovd)'); val(b1, '.oType', 'morning'); val(b1, '.oN', '2'); val(b1, '.oH', '12');
      const S1 = summarize(counterShifts());
      if (S1.count - S0.count !== 3 || Math.abs(S1.hours - S0.hours - 36) > 0.01) fails.push(`נוספות: ${S1.count - S0.count} משמרות, ${S1.hours - S0.hours} שעות (צפוי 3 ו-36)`);
      const nt = d1.querySelector('.oNote').textContent;
      if (!/שישי 4\/12/.test(nt) || !/1 ב-125%, 2 ב-175%, 1 ב-200%/.test(nt)) fails.push('הערה בשורה: ' + nt);
      const gd = shiftGroups(counterShifts()).find(g => g.span);
      if (!gd || !/שישי 4\/12/.test(whyG(gd))) fails.push('"איך זה חושב" לא מציג את התאריך');
      // אותן שעות גם ב"כסף נוסף": הערה בשתי השורות, ואפשר להמשיך
      const x1 = addXRow(); val(x1, '.xWhy', 'extend'); val(x1, '.xRate', 47); val(x1, '.xH', 2); val(x1, '.xDate', '2026-12-04'); val(x1, '.xStart', '15:00'); val(x1, '.xWith', 'morning');
      updateTotals();
      if (!/שים לב/.test(d1.querySelector('.oNote').textContent) || !/שים לב/.test(x1.querySelector('.xNote').textContent)) fails.push('אין הערה על שעות כפולות');
      if (/לפי תאריך/.test(stepProblem('shifts'))) fails.push('שעות כפולות חסמו את ההמשך');
      x1.querySelector('.del').click();
      // רמ"ש: נספר רק האורך, בתעריף האחיד
      const r0 = expectedHours(counterShifts()).r; fireR('ramash');
      const od = ovdRows()[0], r1 = expectedHours(counterShifts()).r;
      if (!od || od.type !== 'rFri' || r1 - r0 < 12 || !/תעריף רמ"ש/.test(d1.querySelector('.oNote').textContent)) fails.push(`רמ"ש: ${od && od.type}, ${r1 - r0} שעות`);
      const gr = shiftGroups(counterShifts()).find(g => g.label); if (!gr || !/שישי 4\/12/.test(whyG(gr))) fails.push('רמ"ש: אין תאריך ב"איך זה חושב"');
      fireR('guard');
      // שתי משמרות לפי תאריך שחופפות: הערה בלי חסימה
      const d3 = addOvdRow(); val(d3, '.dDate', '2026-12-04'); val(d3, '.dFrom', '09:00'); val(d3, '.dTo', '17:00'); updateTotals();
      if (!/חופפת למשמרת 2/.test(d1.querySelector('.oNote').textContent) || /לפי תאריך/.test(stepProblem('shifts'))) fails.push('חפיפה בין שתי משמרות לפי תאריך');
      // יותר מ-16 שעות חוסם (למשל 08:00 עד 07:00)
      val(d3, '.dFrom', '08:00'); val(d3, '.dTo', '07:00');
      if (!/עד 16 שעות, וזו 23/.test(stepProblem('shifts')) || /חסר/.test(stepProblem('shifts'))) fails.push('23 שעות: ' + stepProblem('shifts'));
      // מעבר שעון: נספר הזמן האמיתי, עם הערה (רק כשבאזור הזמן יש מעבר שעון באותו לילה)
      cm.value = '2026-10'; val(d3, '.dDate', '2026-10-24'); val(d3, '.dFrom', '23:00'); val(d3, '.dTo', '07:00'); updateTotals();
      const realH = (D('2026-10-25', '07:00') - D('2026-10-24', '23:00')) / 36e5, o3 = ovdRows().find(o => o.el === d3);
      if (!o3 || o3.h !== realH || (realH !== 8) !== /מזיזים את השעון/.test(d3.querySelector('.oNote').textContent)) fails.push(`מעבר שעון: ${o3 && o3.h} שעות, בפועל ${realH}`);
      d3.querySelector('.del').click(); cm.value = '2026-12';
      // "כסף נוסף": צהריים שהוארכה עד 01:00 היא משמרת לילה (7 רגילות, 2 ב-125%, 1 ב-150%)
      document.querySelectorAll('#ovrs .ovr').forEach(r => r.remove());
      const hn = splitShift('noon', 10), hf = splitShift('friNoon', 10);
      if (hn.h100 !== 7 || hn.h125 !== 2 || hn.h150 !== 1) fails.push('צהריים עד 01:00: ' + JSON.stringify(hn));
      if (hf.sh150 !== 6 || hf.sh175 !== 2 || hf.sh200 !== 1) fails.push('שישי צהריים עד 01:00: ' + JSON.stringify(hf));
      if (splitShift('noon', 8).h100 !== 8 || splitShift('morning', 12).h100 !== 8) fails.push('משמרת יום רגילה נספרה כלילה');
      // "כסף נוסף" בלי משמרת באותו יום שמתחיל מאוחר: 20:00-04:00 = לילה (7 ו-1 ב-125%), 12:00-00:00 = לילה (7, 2 ו-3)
      const xs1 = addXRow(); val(xs1, '.xWhy', 'work'); val(xs1, '.xRate', 47); val(xs1, '.xH', 8); val(xs1, '.xDate', '2026-12-01'); val(xs1, '.xStart', '20:00'); val(xs1, '.xWith', 'none');
      const xs2 = addXRow(); val(xs2, '.xWhy', 'work'); val(xs2, '.xRate', 47); val(xs2, '.xH', 12); val(xs2, '.xDate', '2026-12-02'); val(xs2, '.xStart', '12:00'); val(xs2, '.xWith', 'none');
      const SO = xWork().solo, q1 = SO.find(x => x.row.el === xs1), q2 = SO.find(x => x.row.el === xs2);
      const e1 = q1 && splitShift(q1.type.replace('L_', ''), q1.h, 8, q1.pre), e2 = q2 && splitShift(q2.type.replace('L_', ''), q2.h, 8, q2.pre);
      if (!e1 || e1.h100 !== 7 || e1.h125 !== 1) fails.push('כסף נוסף 20:00-04:00: ' + JSON.stringify(e1));
      if (!e2 || e2.h100 !== 7 || e2.h125 !== 2 || e2.h150 !== 3) fails.push('כסף נוסף 12:00-00:00: ' + JSON.stringify(e2));
      xs1.querySelector('.del').click(); xs2.querySelector('.del').click();
      const d1b = addOvdRow(); val(d1b, '.dDate', '2026-12-04'); val(d1b, '.dFrom', '07:00'); val(d1b, '.dTo', '19:00');
      // שורה חסרה או תאריך מחוץ לחודש חוסמים, עם הסבר
      const d2 = addOvdRow(); if (!/במשמרת 2 לפי תאריך חסר: תאריך, משעה, עד שעה/.test(stepProblem('shifts'))) fails.push('שורה ריקה: ' + stepProblem('shifts'));
      val(d2, '.dDate', '2026-11-30'); val(d2, '.dFrom', '07:00'); val(d2, '.dTo', '15:00');
      if (!/בחודש שבחרת/.test(stepProblem('shifts'))) fails.push('תאריך מחוץ לחודש לא נחסם');
      document.querySelectorAll('#ovrs .ovr').forEach(r => r.remove()); document.getElementById('ovrBox').open = false;
      cm.value = cm0; fillMethod = fm0; fireR(role0); updateTotals();
      fails.length ? bad('חישוב', 'משמרות נוספות לפי תאריך', 'גבוה', fails.join('; '), 'לבדוק את splitSpan(), ovdRows() ו-counterShifts()') : ok('חישוב', 'משמרות נוספות לפי תאריך: שישי 07-19, זהה לסוגים הקיימים, חג, נוספות על המונים, שעות כפולות, רמ"ש וחסימה');
    }

    // 5ד. שלבים: מסך אחד בכל פעם, ואי אפשר להמשיך בלי למלא
    {
      const vis = () => [...document.querySelectorAll('.wz')].filter(c => !c.hidden).map(c => c.dataset.step).join(',');
      const why = s => { const w = document.querySelector(`.wz[data-step="${s}"] .wz-why`); return w && !w.hidden ? w.textContent : ''; };
      const fails = [];
      document.querySelectorAll('input[name=role]').forEach(r => { r.checked = false; });
      goStep('start'); if (vis() !== 'start') fails.push('בפתיחה: ' + vis());
      document.getElementById('wzStart').click(); if (vis() !== 'mode') fails.push('אחרי התחל: ' + vis());
      document.querySelector('.pick[data-mode="slip"]').click(); if (vis() !== 'role') fails.push('אחרי חישוב תלוש: ' + vis());
      document.querySelector('.wz[data-step="role"] .wz-next').click(); if (vis() !== 'role' || !why('role')) fails.push('תפקיד ריק לא נחסם');
      const lead = document.querySelector('input[name=role][value=lead]'); lead.checked = true; lead.dispatchEvent(new Event('change', {bubbles: true}));
      document.getElementById('leadRate').value = ''; document.querySelector('.wz[data-step="role"] .wz-next').click(); if (vis() !== 'role') fails.push('ראש צוות בלי שכר לא נחסם');
      const g = document.querySelector('input[name=role][value=guard]'); g.checked = true; g.dispatchEvent(new Event('change', {bubbles: true}));
      document.querySelector('.wz[data-step="role"] .wz-next').click(); if (vis() !== 'shifts') fails.push('אחרי תפקיד: ' + vis());
      document.getElementById('calMonth').value = ''; document.querySelector('.wz[data-step="shifts"] .wz-next').click(); if (vis() !== 'shifts' || !/חודש/.test(why('shifts'))) fails.push('חודש ריק לא נחסם');
      document.getElementById('calMonth').value = '2026-10'; fillMethod = ''; document.getElementById('manual').hidden = true;
      document.querySelector('.wz[data-step="shifts"] .wz-next').click(); if (!/איך למלא/.test(why('shifts'))) fails.push('בלי שיטת מילוי לא נחסם');
      document.getElementById('manBtn').click(); if (document.getElementById('manual').hidden) fails.push('מילוי ידני לא פתח את המונים');
      document.querySelector('.wz[data-step="shifts"] .wz-next').click(); if (vis() !== 'shifts' || !/אף משמרת/.test(why('shifts'))) fails.push('בלי משמרות לא נחסם');
      setCount('morning', 10); document.querySelector('.wz[data-step="shifts"] .wz-next').click(); if (vis() !== 'extra') fails.push('אחרי משמרות: ' + vis());
      const nx = document.querySelector('.wz[data-step="extra"] .wz-next'); if (nx.textContent !== 'אין לי, המשך') fails.push('כפתור כסף נוסף: ' + nx.textContent);
      nx.click(); if (vis() !== 'travel') fails.push('אחרי כסף נוסף: ' + vis());
      // נסיעות: בלי בחירה נחסם. "מגיע בעצמי" בלי חישוב נחסם. "אין לי נסיעות" ממשיך לתלוש
      travelMode = ''; travelEst = null; document.querySelectorAll('.pick[data-travel]').forEach(x => x.setAttribute('aria-pressed', 'false'));
      const tnx = document.querySelector('.wz[data-step="travel"] .wz-next');
      tnx.click(); if (vis() !== 'travel' || !/מגיע בעצמי/.test(why('travel'))) fails.push('נסיעות בלי בחירה לא נחסם');
      document.querySelector('.pick[data-travel="self"]').click(); if (document.getElementById('trBox').hidden) fails.push('מגיע בעצמי לא פתח את הכתובות');
      tnx.click(); if (vis() !== 'travel' || !/חשב נסיעות/.test(why('travel'))) fails.push('נסיעות בלי חישוב לא נחסם');
      document.querySelector('.pick[data-travel="none"]').click(); if (!document.getElementById('trBox').hidden) fails.push('אין נסיעות לא סגר את הכתובות');
      tnx.click(); if (vis() !== 'tax') fails.push('אחרי נסיעות: ' + vis());
      document.querySelector('.wz[data-step="tax"] .wz-next').click(); if (vis() !== 'file') fails.push('אחרי מס הכנסה: ' + vis());
      const goB = document.getElementById('go'), fileCard = document.querySelector('.wz[data-step="file"]');
      if (!fileCard.contains(goB) || goB.textContent !== 'חישוב התלוש') fails.push('כפתור החישוב לא בשלב התלוש');
      document.querySelector('.wz[data-step="file"] .wz-back').click(); if (vis() !== 'tax') fails.push('חזור לא חזר');
      // חישוב משמרות: בלי שלב תלוש, והכפתור בשלב מס הכנסה (האחרון). בלי רישום סטטיסטיקה
      goStep('mode'); document.querySelector('.pick[data-mode="shifts"]').click(); goStep('tax');
      const exCard = document.querySelector('.wz[data-step="tax"]');
      if (!exCard.contains(goB) || goB.textContent !== 'חישוב המשמרות' || goB.disabled) fails.push('כפתור חישוב המשמרות');
      const np = posts.length; goB.click(); await new Promise(r => setTimeout(r, 200));
      const rt = document.getElementById('result').innerText;
      if (!/10 משמרות/.test(rt) || !/התלוש הצפוי/.test(rt)) fails.push('סיכום המשמרות: ' + rt.slice(0, 80));
      if (posts.slice(np).some(x => x.u.includes('record_check'))) fails.push('חישוב משמרות נרשם בסטטיסטיקה');
      goStep('mode'); document.querySelector('.pick[data-mode="slip"]').click(); setCount('morning', 0); goStep('start');
      fails.length ? bad('מסך', 'שלבים', 'קריטי', fails.join('; '), 'לבדוק את goStep() ו-stepProblem()') : ok('מסך', 'שלבים: מסך אחד בכל פעם, חסימה כשחסר, חזור, ושני מסלולים');
    }

    // 5ה. שלב הנסיעות: כתובות וגיל, עם שירות מפות מדומה (בלי רשת ובלי כתובות אמיתיות)
    {
      const fails = [], $ = id => document.getElementById(id);
      const PTS = {'בית בדיקה 1': {lat: 32.0114, lon: 34.7748}, 'עבודה בדיקה 2': {lat: 32.0171, lon: 34.7454}};
      const realFetch = window.__travelFetch, seen = [];
      window.__travelFetch = async url => { const q = decodeURIComponent(url.split('&q=')[1]); seen.push(url); const p = PTS[q]; return {ok: true, status: 200, json: async () => (p ? [{lat: String(p.lat), lon: String(p.lon), display_name: q}] : [])}; };
      setCount('morning', 10);
      goStep('travel'); document.querySelector('.pick[data-travel="self"]').click();
      $('trHome').value = 'בית בדיקה 1'; $('trWork').value = 'עבודה בדיקה 2'; $('trAge').value = '';
      await calcTravel(); if (!/גיל/.test(stepProblem('travel') + (document.querySelector('.wz[data-step="travel"] .wz-why').textContent))) fails.push('בלי גיל לא נחסם');
      $('trAge').value = '22'; await calcTravel();
      if (!travelEst || travelEst.expected !== 160 || travelEst.zone !== 'צהוב') fails.push('צעיר, 10 משמרות: ' + JSON.stringify(travelEst && {e: travelEst.expected, z: travelEst.zone}));
      if (stepProblem('travel')) fails.push('אחרי חישוב עדיין נחסם: ' + stepProblem('travel'));
      if (!/160\.00 ₪ נסיעות בחודש/.test($('trOut').innerText)) fails.push('התוצאה לא מוצגת: ' + $('trOut').innerText.slice(0, 60));
      if (!getProfile().travel || getProfile().travel.age !== 22) fails.push('הנסיעות לא נכנסו לפרופיל');
      setCount('morning', 20); if (!/חשב נסיעות/.test(stepProblem('travel'))) fails.push('שינוי במשמרות לא דרש חישוב מחדש');
      await calcTravel(); if (travelEst.expected !== 210 || travelEst.basis !== 'monthly') fails.push('צעיר, 20 משמרות: ' + travelEst.expected);
      $('trAge').value = '35'; await calcTravel(); if (travelEst.expected !== 315) fails.push('גיל 35: ' + travelEst.expected);
      $('trHome').value = 'כתובת שלא קיימת'; await calcTravel(); if (travelEst || !/מגורים/.test(document.querySelector('.wz[data-step="travel"] .wz-why').textContent)) fails.push('כתובת שלא נמצאה לא נחסמה');
      if (seen.some(u => !u.startsWith('https://nominatim.openstreetmap.org/'))) fails.push('כתובת נשלחה למקום אחר');
      // חישוב משמרות מציג את הנסיעות
      $('trHome').value = 'בית בדיקה 1'; $('trAge').value = '22'; await calcTravel();
      mode = 'shifts'; shiftsSummary(); if (!/210\.00 ₪ נסיעות בחודש/.test($('result').textContent) || ![...$('result').querySelectorAll('.slipform tr')].some(r => /^נסיעות/.test(r.cells[0].textContent) && /210\.00/.test(r.textContent))) fails.push('סיכום המשמרות בלי נסיעות (בפירוט ובשורת התלוש)');
      mode = 'slip'; $('result').innerHTML = '';
      document.querySelector('.pick[data-travel="none"]').click(); if (getProfile().travel) fails.push('אין נסיעות אבל נשאר בפרופיל');
      travelMode = ''; travelEst = null; $('trHome').value = $('trWork').value = $('trAge').value = ''; $('trOut').innerHTML = '';
      document.querySelectorAll('.pick[data-travel]').forEach(x => x.setAttribute('aria-pressed', 'false'));
      window.__travelFetch = realFetch; setCount('morning', 0); goStep('start');
      fails.length ? bad('מסך', 'נסיעות', 'גבוה', fails.join('; '), 'לבדוק את calcTravel() ו-travel.js') : ok('מסך', 'נסיעות: כתובות וגיל, צעיר/מלא, חסימה, חישוב מחדש, סיכום משמרות');
    }

    // 5ו. חישוב משמרות מציג כסף: התלוש הצפוי (ברוטו, ניכויים, נטו, הפקדות) ונקודות זיכוי בבחירה מרובה
    {
      const fails = [], $ = id => document.getElementById(id), near = (a, b) => Math.abs(a - b) < 0.015;
      const g = document.querySelector('input[name=role][value=guard]'); g.checked = true; g.dispatchEvent(new Event('change', {bubbles: true}));
      const cm = $('calMonth'), cm0 = cm.value; cm.value = '2026-11';
      // 10 בקרים: 80 × 47 + הבראה 131.20 = 3,891.20. ב"ל 166.15, פנסיה 272.38, קרן 74.08 (בסיס 2,963.20), מס 0
      setCount('morning', 10);
      let X = expectedSlip(currentShifts(), getProfile(), '2026-11');
      if (!X || !near(X.gross, 3891.2) || !near(X.bl, 166.15) || !near(X.pensEe, 272.38) || !near(X.kerenEe, 74.08) || X.tax(2.25) !== 0 || !near(X.net(2.25), 3378.59)) fails.push('10 בקרים: ' + JSON.stringify(X && {g: X.gross, bl: X.bl, p: X.pensEe, k: X.kerenEe, n: X.net(2.25)}));
      // חודש כמו נובמבר: 8 בקרים, 6 צהריים, 7 לילות, 3 מוצ"ש. 167 רגילות, 15 שבת, 10 ב-125% = 9,494 + הבראה 298.48
      setCount('morning', 8); setCount('noon', 6); setCount('night', 7); setCount('motzash', 3);
      X = expectedSlip(currentShifts(), getProfile(), '2026-11');
      if (!near(X.gross, 9792.48)) fails.push('חודש מלא, ברוטו ' + X.gross);
      if (!near(X.tax(2.25), 308.4)) fails.push('מס עם 2.25 נקודות ' + X.tax(2.25));
      if (X.tax(4.25) !== 0) fails.push('מס עם 4.25 נקודות ' + X.tax(4.25));
      if (!near(X.sev, r2((8554 + 298.48) * 0.0833 + (587.5 + 352.5) * 0.06))) fails.push('פיצויים ' + X.sev);
      mode = 'shifts'; shiftsSummary();
      const res = $('result'), netEl = res.querySelector('[data-slip="net"]');
      if (!/נטו צפוי/.test(res.innerText) || !/9,792\.48|9792\.48/.test(res.innerText)) fails.push('הכסף לא מוצג: ' + res.innerText.slice(0, 120));
      const before = netEl && netEl.textContent;
      // נקודות הזיכוי מגיעות משלב מס הכנסה: חייל משוחרר, שירות מלא, השתחרר ביוני 2026
      $('txSoldier').checked = true; $('txSvc').value = '2'; $('txDis').value = '2026-06-15';
      shiftsSummary();
      const res2 = $('result'), net2 = res2.querySelector('[data-slip="net"]');
      if (!net2 || net2.textContent === before || net2.textContent !== fmt(X.net(4.25))) fails.push(`נטו לא לפי נקודות השלב: ${before} → ${net2 && net2.textContent}`);
      if (!/חייל\/ת משוחרר\/ת 2/.test(res2.querySelector('.slip-pts').textContent)) fails.push('פירוט הנקודות מתחת לתלוש: ' + res2.querySelector('.slip-pts').textContent);
      // 5ז. התלוש כטופס: כותרת וחותמת "לא תלוש רשמי", בלי שם מעסיק, סכומים שמתיישבים, והדפסה של התלוש בלבד
      const f = $('result').querySelector('.slipform'), num = t => parseFloat(String(t).replace(/[^\d.]/g, ''));
      if (!f) fails.push('אין טופס תלוש'); else {
        if (!/תלוש שכר צפוי/.test(f.textContent) || !/לא תלוש רשמי/.test(f.textContent)) fails.push('בטופס חסרים הכותרת או "לא תלוש רשמי"');
        if (/רשף|MED ONE|מד וואן/i.test(f.textContent)) fails.push('שם מעסיק בטופס');
        const g = num(f.querySelector('.sf-cols tfoot td.n').textContent), d = num(f.querySelector('.sf-sum [data-slip="ded"]').textContent), n = num(f.querySelector('.sf-sum [data-slip="net"]').textContent);
        if (Math.abs(g - d - n) > 0.011) fails.push(`ברוטו פחות ניכויים לא שווה נטו: ${g} - ${d} ≠ ${n}`);
        const payRows = [...f.querySelectorAll('.sf-cols section:first-child tbody tr')].reduce((a, r) => a + num(r.cells[3].textContent), 0);
        if (Math.abs(payRows - g) > 0.011) fails.push(`סכום שורות התשלום ${payRows} ≠ ברוטו ${g}`);
        if (num(f.querySelector('[data-slip="pts"]').textContent) !== 4.25) fails.push('נקודות הזיכוי בטופס לא התעדכנו');
        const realPrint = window.print; let printed = 0; window.print = () => { printed++; };
        res.querySelector('.slip-print').click();
        const ps = document.getElementById('printSlip');
        if (printed !== 1 || !ps || !ps.querySelector('.slipform') || !document.documentElement.classList.contains('ps')) fails.push('כפתור ההדפסה לא הכין את התלוש להדפסה');
        window.print = realPrint; dispatchEvent(new Event('afterprint'));
        if (document.getElementById('printSlip') || document.documentElement.classList.contains('ps')) fails.push('אחרי ההדפסה העותק נשאר');
      }
      $('txSoldier').checked = false; $('txSvc').value = ''; $('txDis').value = '';
      mode = 'slip'; res.innerHTML = ''; ['morning', 'noon', 'night', 'motzash'].forEach(t => setCount(t, 0)); cm.value = cm0;
      fails.length ? bad('מסך', 'חישוב משמרות: כסף', 'גבוה', fails.join('; '), 'לבדוק את expectedSlip() ו-slipHtml()') : ok('מסך', 'חישוב משמרות: ברוטו, ניכויים, נטו, הפקדות, ונקודות זיכוי שמעדכנות את הנטו');
    }

    // 5ח. ראש צוות בשכר גלובלי: אפשר לבחור בשלב התפקיד, חסימה בלי סכום, תלוש צפוי עם הגלובלי ותוספות בלבד, וניחוש השורה בתלוש
    {
      const fails = [], $ = id => document.getElementById(id), near = (a, b) => Math.abs(a - b) < 0.015;
      const ld = document.querySelector('input[name=role][value=lead]'); ld.checked = true; ld.dispatchEvent(new Event('change', {bubbles: true}));
      const pg = document.querySelector('input[name=payType][value=global]'), ph = document.querySelector('input[name=payType][value=hourly]');
      if (pg.closest('.seg').hidden || $('leadBox').hidden) fails.push('אין בחירה של שכר גלובלי');
      pg.checked = true; pg.dispatchEvent(new Event('change', {bubbles: true}));
      $('leadGlobal').value = ''; $('leadRate').value = '';
      if (!/גלובלי/.test(stepProblem('role'))) fails.push('גלובלי בלי סכום לא נחסם: ' + stepProblem('role'));
      $('leadGlobal').value = '9100';
      if (stepProblem('role')) fails.push('גלובלי עם סכום נחסם: ' + stepProblem('role'));
      // 10 בקרים של 10 שעות: 80 רגילות (בגלובלי), 20 ב-125%. ערך שעה 9100/182 = 50. תוספת 20 × 50 × 0.25 = 250
      const cm = $('calMonth'), cm0 = cm.value; cm.value = '2026-11';
      const X = expectedSlip({L_morning: 10, _ovr: [{type: 'L_morning', n: 10, hours: 10}]}, getProfile(), '2026-11');
      const gl = X && X.lines.find(l => l.name === 'שכר גלובלי'), ot = X && X.lines.find(l => /תוספת/.test(l.name));
      if (!gl || gl.amount !== 9100) fails.push('אין שורת שכר גלובלי 9,100');
      if (!ot || !near(ot.amount, 250) || ot.qty !== 20) fails.push('תוספת שעות נוספות: ' + JSON.stringify(ot));
      if (X && X.lines.some(l => /שעות רגילות/.test(l.name))) fails.push('שעות רגילות שולמו בנוסף לגלובלי');
      $('leadHour').value = '60'; const X2 = expectedSlip({L_morning: 10, _ovr: [{type: 'L_morning', n: 10, hours: 10}]}, getProfile(), '2026-11');
      if (!near(X2.lines.find(l => /תוספת/.test(l.name)).amount, 300)) fails.push('ערך שעה שהוקלד לא נכנס לתוספת');
      // ניחוש השורה בתלוש לפי הסכום
      const keep = currentSlip; currentSlip = {lines: [{name: 'נסיעות', amount: 200}, {name: 'משכורת', amount: 9100}], month: {ym: '2026-11'}};
      $('leadLine').value = ''; fillLineSelects();
      if ($('leadLine').value !== '1' || $('gLineBox').hidden) fails.push('השורה הגלובלית לא נוחשה: ' + $('leadLine').value);
      currentSlip = keep; $('leadLine').value = ''; fillLineSelects();
      $('leadGlobal').value = $('leadHour').value = ''; ph.checked = true; ph.dispatchEvent(new Event('change', {bubbles: true}));
      const g = document.querySelector('input[name=role][value=guard]'); g.checked = true; g.dispatchEvent(new Event('change', {bubbles: true})); cm.value = cm0;
      fails.length ? bad('מסך', 'ראש צוות גלובלי', 'גבוה', fails.join('; '), 'לבדוק את stepProblem(role), expectedSlip() ו-fillLineSelects()') : ok('מסך', 'ראש צוות גלובלי: בחירה, חסימה, תלוש צפוי עם תוספות בלבד וניחוש השורה');
    }

    // 5ט. דוח שעות מהמעסיק (Excel ו-PDF): קובץ פיקטיבי של ספטמבר 2026 עם ראש השנה ויום כיפור
    {
      const fails = [], $ = id => document.getElementById(id);
      const g = document.querySelector('input[name=role][value=guard]'); g.checked = true; g.dispatchEvent(new Event('change', {bubbles: true}));
      const cm = $('calMonth'), cm0 = cm.value; cm.value = '';
      SHIFT_TYPES.forEach(t => setCount(t.id, 0));
      if (!$('fileBtn') || !$('shiftFile')) fails.push('אין כפתור דוח שעות');
      if (!window.QA_SHIFT_XLSX) fails.push('חסר הקובץ הפיקטיבי'); else {
        const bin = Uint8Array.from(atob(window.QA_SHIFT_XLSX), c => c.charCodeAt(0));
        pickFill('file'); await handleShiftFile(new File([bin], 'דוח.xlsx'));
        if (cm.value !== '2026-09') fails.push('החודש לא נקבע מהדוח: ' + cm.value);
        const want = {morning: 2, noon: 1, night: 2, friNoon: 3, friNight: 2, shabbat: 1, motzash: 2, holiday: 2};
        const got = Object.fromEntries(Object.entries(counts).filter(([, v]) => v));
        if (JSON.stringify(Object.keys(want).sort().map(k => [k, want[k]])) !== JSON.stringify(Object.keys(got).sort().map(k => [k, got[k]]))) fails.push('ספירה: ' + JSON.stringify(got));
        const ov = counterShifts()._ovr;
        if (ov.length !== 1 || ov[0].type !== 'morning' || ov[0].hours !== 12) fails.push('משמרת 12 שעות: ' + JSON.stringify(ov));
        const rows = [...document.querySelectorAll('#calList .calitem')];
        if (rows.length !== 16) fails.push('שורות ברשימה: ' + rows.length + ' (צריך 16, בלי השורה מאוגוסט)');
        const miss = rows.find(r => /חסרה שעת יציאה/.test(r.textContent));
        if (!miss || miss.querySelector('input').checked) fails.push('שורה בלי יציאה נספרה או לא סומנה');
        if (/עובד לדוגמה|000000/.test($('calList').textContent + $('calMsg').textContent)) fails.push('שם העובד מוצג');
        if (!/משמרת אחת בלי שעת יציאה/.test($('calMsg').textContent) || !/מחודש אחר/.test($('calMsg').textContent)) fails.push('הודעה: ' + $('calMsg').textContent);
        miss.querySelector('input').click(); if (counts.noon !== 2) fails.push('סימון השורה בלי יציאה לא הוסיף צהריים');
        miss.querySelector('input').click();
        if (stepProblem('shifts')) fails.push('שלב המשמרות נחסם: ' + stepProblem('shifts'));
        // אותו דוח כ-PDF אמיתי מ-Excel: אותן משמרות, שורה מול שורה, ובלי שם או מספר העובד
        const list = () => [...document.querySelectorAll('#calList .calitem')].map(r => r.textContent.replace(/[\s-]/g, '')).join('|'), xl = list();
        if (!window.QA_SHIFT_PDF) fails.push('חסרים קובצי ה-PDF הפיקטיביים');
        for (const [k, b64] of Object.entries(window.QA_SHIFT_PDF || {})){
          cm.value = '2026-09'; await handleShiftFile(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'דוח.pdf'));
          const c2 = Object.fromEntries(Object.entries(counts).filter(([, v]) => v));
          if (list() !== xl || Object.keys(want).some(t => c2[t] !== want[t])) fails.push('PDF מ-Excel (' + k + ') שונה מה-Excel: ' + JSON.stringify(c2) + ' ' + $('calMsg').textContent.slice(0, 60));
          if (/עובד לדוגמה|000000/.test($('calList').textContent)) fails.push('PDF (' + k + '): פרטי העובד מוצגים');
        }
        // חודש שבחרו שונה מהדוח: לא ממלאים
        cm.value = '2026-10'; await handleShiftFile(new File([bin], 'דוח.xlsx'));
        if (summarize(counterShifts()).count || !/הדוח הוא של/.test($('calMsg').textContent)) fails.push('דוח מחודש אחר מילא משמרות');
      }
      // דוחות PDF במבנים שונים: הערה עם שעה, עמודה ריקה, סה"כ עשרוני, שני זוגות בשורה, שני דפים, בלי שנה, שורת תחתית
      if (!window.QA_PDF_CASES) fails.push('חסרים מבני ה-PDF');
      for (const [n, C] of Object.entries(window.QA_PDF_CASES || {})){
        const pages = C.pages.map(p => p.map(([s, x, y, w]) => ({s, x, y, w}))), rows = pdfRows(pages, '2026-09'), R = reportRows(rows, '2026-09');
        if (n === 'split_cols'){ if (R.length || !/מפוצלות בין דפים/.test(reportProblem(rows, pages, '2026-09', R.unread))) fails.push('עמודות מפוצלות בלי הסבר'); continue; }
        const g = R.map(r => JSON.stringify([r.date.getDate(), r.a, r.b])).sort().join(), w = C.want.map(r => JSON.stringify(r)).sort().join();
        if (g !== w || R.some(r => r.check) || R.unread.length) fails.push('PDF ' + n + ': נקראו ' + R.length + ' מתוך ' + C.want.length + ', או שעות שגויות');
        if (n === 'noyear_ltr' && !/אין שנה/.test(reportProblem(pdfRows(pages, ''), pages, '', []))) fails.push('תאריך בלי שנה בלי הסבר');
      }
      // שעות שלא מתאימות לסה"כ, או שלא נקראות: לא נספרות, ומופיעה הודעה. סה"כ עשרוני הוא שעות
      {
        const h = 'תאריך,אתר,כניסה,יציאה,סהכ\n';
        cm.value = '2026-09'; await handleShiftFile(new File([h + '06/09/2026,א,15:00,08:00,08:00\n07/09/2026,א,07:00,15:30,8.5\n08/09/2026,א,7:0x,15:00,08:00\n'], 'דוח.csv'));
        const m = $('calMsg').textContent, bx = [...document.querySelectorAll('#calList .calitem')];
        if (bx.length !== 2 || bx[0].querySelector('input').checked || !/לא מתאימות/.test(bx[0].textContent) || !/משמרת אחת לא נספרה/.test(m)) fails.push('שעות שלא מתאימות לסה"כ נספרו: ' + m);
        if (!/בתאריכים 8\/9/.test(m)) fails.push('שורה שלא נקראה בלי הודעה: ' + m);
        if (bx[1] && !/8[.½]/.test(bx[1].querySelector('.kind').textContent)) fails.push('סה"כ 8.5: ' + bx[1].textContent);
        if (totMin(8.5) !== 510 || totMin(1 / 3) !== 480 || totMin('8.00') !== 480) fails.push('totMin');
      }
      // PDF: שורת כותרות, ושורה עם תא חסר (בלי יציאה) לא מזיזה עמודות. מימין לשמאל
      const P = (s, x, y) => ({s, x, y, w: 20});
      const hdr = ['תאריך', 'אתר', 'עובד', 'כניסה', 'יציאה', 'סהכ', 'ת. כניסה', 'ת. יציאה'].map((s, i) => P(s, 700 - i * 80, 800));
      const r1 = ['06/09/2026', 'אתר בדיקה', 'עובד לדוגמה - 000000', '23:00', '07:00', '08:00', '00:00', '00:00'].map((s, i) => P(s, 700 - i * 80, 780));
      const r2 = [['07/09/2026', 0], ['אתר בדיקה', 1], ['עובד לדוגמה - 000000', 2], ['15:02', 3], ['00:00', 6], ['00:00', 7]].map(([s, i]) => P(s, 700 - i * 80, 760));
      const PR = reportRows(pdfRows([[...hdr, ...r1, ...r2]]));
      if (PR.length !== 2 || PR[0].a !== 1380 || PR[0].b !== 420 || PR[1].a !== 902 || PR[1].b !== null) fails.push('PDF עם כותרות: ' + JSON.stringify(PR.map(r => [r.a, r.b])));
      // PDF בלי כותרות, בסדר הפוך: כניסה ויציאה לפי הזוג שההפרש שלו הוא הסה"כ
      const noH = reportRows(pdfRows([['00:00', '08:00', '15:00', '07:00', 'אתר', '08/09/2026'].map((s, i) => P(s, 100 + i * 80, 500))]));
      if (noH.length !== 1 || noH[0].a !== 420 || noH[0].b !== 900) fails.push('PDF בלי כותרות: ' + JSON.stringify(noH));
      // אקסל עם תאריך ושעה כמספרים
      if (dKey(cellDate(46271)) !== '2026-09-06' || cellMin(0.9583333) !== 1380) fails.push('מספרי אקסל: ' + dKey(cellDate(46271)) + ' ' + cellMin(0.9583333));
      // חגים מהלוח העברי: ראש השנה, יום כיפור, ויום העצמאות 2027 (ה' באייר ביום רביעי)
      const h26 = hebHolidays('2026-09'), h27 = hebHolidays('2027-05');
      if (!h26.has('2026-09-12') || !h26.has('2026-09-13') || !h26.has('2026-09-21') || h26.has('2026-09-20') || !h27.has('2027-05-12')) fails.push('חגים: ' + [...h26, ...h27].join(','));
      // בחירת הקובץ בלי סינון (בטלפונים הסינון השאיר רק PDF), תמונה נדחית בהסבר, ו-CSV נקרא
      if ($('shiftFile').hasAttribute('accept')) fails.push('לבחירת הקובץ יש סינון סוגים: ' + $('shiftFile').getAttribute('accept'));
      cm.value = '2026-09';
      await handleShiftFile(new File([new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0, 0])], 'צילום.jpg'));
      if (!/תמונה/.test($('calMsg').textContent)) fails.push('תמונה לא נדחתה בהסבר: ' + $('calMsg').textContent);
      await handleShiftFile(new File(['\uFEFFתאריך,אתר,עובד,כניסה,יציאה,סהכ\n06/09/2026,אתר בדיקה,עובד לדוגמה - 000000,07:00,15:00,08:00\n'], 'דוח.csv'));
      if (counts.morning !== 1 || summarize(counterShifts()).count !== 1) fails.push('CSV: ' + JSON.stringify(Object.fromEntries(Object.entries(counts).filter(([, v]) => v))));
      calSel = []; pickFill('man'); SHIFT_TYPES.forEach(t => setCount(t.id, 0)); fillMethod = ''; cm.value = cm0;
      fails.length ? bad('מסך', 'דוח שעות מהמעסיק', 'גבוה', fails.join('; '), 'לבדוק את handleShiftFile(), reportRows(), pdfRows() ו-hebHolidays()') : ok('מסך', 'דוח שעות: Excel ו-PDF, סוג לפי יום ושעה, חגים מהלוח, שורה בלי יציאה, אורך אחר, חודש אחר');
    }

    // 5י. שלב מס הכנסה: חישוב נקודות הזיכוי לפי מה שסומן, לפי החודש (מקורות: כל זכות, 2026)
    {
      const fails = [], $ = id => document.getElementById(id), cm = $('calMonth'), cm0 = cm.value;
      const reset = () => { document.querySelectorAll('.tx input[type=checkbox]').forEach(c => { c.checked = false; }); $('txKidRows').innerHTML = ''; $('txDegRows').innerHTML = '';
        ['txSvc', 'txDis', 'txResDays', 'txAliyah'].forEach(id => { $(id).value = ''; }); };
      const T = ym => taxPoints(ym).total;
      reset(); cm.value = '2026-11';
      if (T('2026-11') !== 2.25) fails.push('בסיס ' + T('2026-11'));
      $('txWoman').checked = true; if (T('2026-11') !== 2.75) fails.push('אישה ' + T('2026-11')); $('txWoman').checked = false;
      // חייל משוחרר: מהחודש שאחרי השחרור, 36 חודשים
      $('txSoldier').checked = true; $('txSvc').value = '1'; $('txDis').value = '2026-11-20';
      if (T('2026-11') !== 2.25) fails.push('חייל בחודש השחרור'); if (T('2026-12') !== 3.25) fails.push('חייל חודש אחרי');
      if (T('2029-11') !== 3.25 || T('2029-12') !== 2.25) fails.push('חייל אחרי 36 חודשים: ' + T('2029-11') + '/' + T('2029-12'));
      $('txDis').value = ''; if (!/תאריך השחרור/.test(taxPoints('2026-11').problem)) fails.push('חייל בלי חודש לא נחסם'); $('txSoldier').checked = false;
      // ילדים: אב לילד בשנת לידה ולילד בן 8 = 2.5 + 1; אם = 2.5 + 2; ילד עם מוגבלות +2; הורה יחיד +1
      $('txKids').checked = true; const k1 = addKidRow(), k2 = addKidRow(); k1.querySelector('.kYear').value = '2026'; k2.querySelector('.kYear').value = '2018';
      if (T('2026-11') !== 2.25 + 3.5) fails.push('אב, ילדים ' + T('2026-11'));
      $('txWoman').checked = true; if (T('2026-11') !== 2.75 + 4.5) fails.push('אם, ילדים ' + T('2026-11'));
      k2.querySelector('.kDis').checked = true; $('txSingle').checked = true; if (T('2026-11') !== 2.75 + 4.5 + 2 + 1) fails.push('מוגבלות והורה יחיד ' + T('2026-11'));
      if (T('2027-11') !== 2.75 + 4.5 + 2 + 2 + 1) fails.push('ילד בן שנה בשנה הבאה ' + T('2027-11'));
      reset();
      // מילואים: 2026 לפי 2025. 29 ימים 0, 30 = 0.5, 45 = 0.75, 64 = 1.5, 200 = 4. בשנת 2028: 20 ימים = 0.75
      $('txReserve').checked = true;
      for (const [d, want] of [[29, 0], [30, 0.5], [45, 0.75], [64, 1.5], [200, 4]]){ $('txResDays').value = String(d); if (T('2026-11') !== 2.25 + want) fails.push(`מילואים ${d} ימים: ${T('2026-11')}`); }
      $('txResDays').value = '20'; if (T('2028-03') !== 3) fails.push('מילואים 2028: ' + T('2028-03')); if (T('2025-11') !== 2.25) fails.push('מילואים לפני 2026');
      reset();
      // עולה: עלה ב-2022 ומעלה: חודש 1 = 1, חודש 13 = 3, חודש 31 = 2, חודש 55 = 0. לפני 2022: חודש 1 = 3
      $('txOleh').checked = true; $('txAliyah').value = '2025-01';
      if (T('2025-01') !== 3.25 || T('2026-01') !== 5.25 || T('2027-07') !== 4.25 || T('2029-07') !== 2.25) fails.push('עולה 2025: ' + [T('2025-01'), T('2026-01'), T('2027-07'), T('2029-07')]);
      $('txAliyah').value = '2021-03'; if (T('2021-03') !== 5.25) fails.push('עולה 2021 ' + T('2021-03'));
      reset();
      // תואר ראשון שסיים ב-2025 אחרי 3 שנים: נקודה ב-2026, 2027, 2028. תואר שני שסיים 2025 אחרי שנתיים: חצי ב-2026, 2027
      $('txDeg').checked = true; const d1 = addDegRow(), d2 = addDegRow();
      d1.querySelector('.dType').value = 'ba'; d1.querySelector('.dYear').value = '2025'; d1.querySelector('.dLen').value = '3';
      d2.querySelector('.dType').value = 'ma'; d2.querySelector('.dYear').value = '2025'; d2.querySelector('.dLen').value = '2';
      if (T('2025-11') !== 2.25 || T('2026-11') !== 3.75 || T('2028-11') !== 3.25 || T('2029-11') !== 2.25) fails.push('תארים ' + [T('2025-11'), T('2026-11'), T('2028-11'), T('2029-11')]);
      d1.querySelector('.dLen').value = ''; if (!/כמה שנים למדת/.test(taxPoints('2026-11').problem)) fails.push('תואר בלי שנות לימוד לא נחסם');
      reset();
      // בבדיקת תלוש: נקודות שחסרות בתלוש מול מה שסומן
      const sl = JSON.parse(JSON.stringify(window.QA_CASES[0].slip));
      sl.lines = [{name: 'שכר יסוד', qty: 182, rate: 47, amount: 8554}, {name: 'הבראה', qty: 182, rate: 1.64, amount: 298.48}]; sl.gross = 8852.48; sl.creditPoints = 2.25; sl.deductions = {'מס הכנסה': 300};
      const c1 = check(sl, {morning: 23}, {profile: {role: 'guard', vars: [], points: 4.25, pointsParts: [['תושב/ת ישראל', 2.25], ['חייל/ת משוחרר/ת', 2]]}}).checks.find(c => c.title === 'נקודות זיכוי');
      if (!c1 || c1.status !== 'info' || !/חסרות 2 נקודות/.test(c1.why) || !/טופס 101/.test(c1.why)) fails.push('כרטיס נקודות חסרות: ' + (c1 && c1.why));
      if (check(sl, {morning: 23}, {profile: {role: 'guard', vars: []}}).checks.some(c => c.title === 'נקודות זיכוי')) fails.push('כרטיס נקודות בלי סימון');
      cm.value = cm0;
      fails.length ? bad('חישוב', 'נקודות זיכוי', 'גבוה', fails.join('; '), 'לבדוק את taxPoints(), reservePts(), olehPts(), degPts() והכרטיס בבדיקה') : ok('חישוב', 'נקודות זיכוי: בסיס, אישה, חייל, ילדים, מוגבלות, הורה יחיד, מילואים, עולה, תארים, והשוואה לתלוש');
    }

    // 5יב. כפתור ההתחל והעולם הכחול, החלקה אחורה, התפקיד הבכיר, וגרפי העוגה בתלוש הצפוי
    {
      const fails = [], $ = id => document.getElementById(id), html = document.documentElement, wait = ms => new Promise(r => setTimeout(r, ms));
      goStep('start');
      if (html.classList.contains('wz-blue')) fails.push('מסך הפתיחה כחול');
      $('wzStart').click();
      if (stepNow !== 'mode' || !html.classList.contains('wz-blue')) fails.push('אחרי התחל: ' + stepNow + ' כחול=' + html.classList.contains('wz-blue'));
      // החלקה במגע: גרירה שמאלה מחזירה שלב. גרירה קצרה או ימינה לא
      goStep('role'); goStep('shifts'); await wait(520); // כמו משתמש: מחליקים אחרי שהשלב סיים להיכנס
      const card = wzCard('shifts'), h2 = card.querySelector('h2'), P = (t, x, y) => h2.dispatchEvent(new PointerEvent(t, {pointerType: 'touch', pointerId: 7, clientX: x, clientY: y, bubbles: true}));
      // כמו אצבע: אירוע כל 16 מילישניות
      const drag = async pts => { P('pointerdown', ...pts[0]); for (const q of pts.slice(1, -1)){ await wait(16); P('pointermove', ...q); } await wait(16); P('pointerup', ...pts[pts.length - 1]); await wait(450); };
      // באמצע הגרירה: השלב הקודם כבר על המסך, מימין, וזז עם האצבע
      P('pointerdown', 300, 200); for (const x of [285, 260, 230]){ await wait(16); P('pointermove', x, 201); }
      const peek = wzCard('role'), tx = v => parseFloat((v.match(/translateX\((-?[\d.]+)px/) || [0, NaN])[1]);
      const p1 = tx(peek.style.transform), c1 = tx(card.style.transform);
      if (peek.hidden || !(p1 > 0) || !(c1 < 0)) fails.push(`באמצע הגרירה: קודם מוסתר=${peek.hidden} קודם=${p1} נוכחי=${c1}`);
      // הערה: כרום שקוף לא מריץ אנימציות CSS (הן נתקעות בפריים הראשון), ולכן "האם הכרטיס באמת זז על המסך" נבדק בכרום אמיתי (הסקיל payroll-demo)
      if (Math.abs(peek.getBoundingClientRect().top - card.getBoundingClientRect().top) > 24) fails.push(`השלב הקודם לא באותו גובה: ${Math.round(peek.getBoundingClientRect().top)} מול ${Math.round(card.getBoundingClientRect().top)}`);
      await wait(16); P('pointermove', 200, 202);
      if (!(tx(peek.style.transform) < p1)) fails.push('השלב הקודם לא זז עם האצבע');
      await wait(16); P('pointermove', 160, 203); await wait(16); P('pointerup', 160, 203); await wait(450);
      if (stepNow !== 'role') fails.push('החלקה שמאלה לא חזרה שלב: ' + stepNow);
      goStep('shifts'); await drag([[300, 200], [290, 200], [280, 200], [270, 200], [260, 200]]);
      if (stepNow !== 'shifts') fails.push('גרירה קצרה החזירה שלב');
      if (!wzCard('role').hidden || wzCard('role').style.position) fails.push('אחרי גרירה קצרה השלב הקודם נשאר על המסך');
      await drag([[100, 200], [120, 200], [200, 200], [300, 200], [300, 200]]);
      if (stepNow !== 'shifts') fails.push('גרירה ימינה החזירה שלב');
      await drag([[300, 100], [302, 160], [250, 240], [200, 300], [200, 300]]);
      if (stepNow !== 'shifts') fails.push('גלילה למטה נחשבה להחלקה');
      if (card.style.transform) fails.push('הכרטיס נשאר מוזז');
      goStep('start'); if (html.classList.contains('wz-blue')) fails.push('חזרה לפתיחה נשארה כחולה');
      // התפקיד הבכיר: מאבטח שעבד גם משמרת רמ"ש נרשם רמ"ש
      if (seniorRole({morning: 5, rDay: 1, _ovr: []}, 'guard') !== 'ramash' || seniorRole({morning: 5, _ovr: []}, 'guard') !== 'guard' || seniorRole({L_morning: 2, rDay: 1, _ovr: []}, 'lead') !== 'lead') fails.push('תפקיד בכיר');
      const cm = $('calMonth'), cm0 = cm.value; cm.value = '2026-11';
      const g = document.querySelector('input[name=role][value=guard]'); g.checked = true; g.dispatchEvent(new Event('change', {bubbles: true}));
      setCount('morning', 8); setCount('noon', 6); setCount('night', 7); setCount('motzash', 3); setCount('rDay', 1);
      mode = 'shifts'; shiftsSummary();
      const res = $('result'), num = t => parseFloat(String(t).replace(/[^\d.]/g, ''));
      if (!/התפקיד: רמ"ש/.test(res.querySelector('.role-line') ? res.querySelector('.role-line').textContent : '')) fails.push('שורת התפקיד: ' + (res.querySelector('.role-line') || {}).textContent);
      const pies = res.querySelectorAll('.slip-tools .pie');
      if (pies.length !== 2 || !res.querySelector('.slip-tools .slip-charts + .slip-print')) fails.push('שני גרפי עוגה מעל כפתור ההדפסה');
      else {
        const X = expectedSlip(currentShifts(), getProfile(), '2026-11'), pts = getProfile().points;
        const sum = f => [...f.querySelectorAll('.pie-legend .v')].reduce((a, v) => a + num(v.textContent.split('·')[0]), 0);
        if (Math.abs(sum(pies[0]) - X.gross) > 0.05) fails.push(`עוגת התשלומים ${sum(pies[0])} ≠ ברוטו ${X.gross}`);
        const ded = r2(X.tax(pts) + X.bl + X.pensEe + X.kerenEe);
        if (Math.abs(sum(pies[1]) - ded) > 0.05) fails.push(`עוגת הניכויים ${sum(pies[1])} ≠ ${ded}`);
        if (pies[0].querySelectorAll('.pie-s').length > 6 || pies[0].querySelectorAll('.pie-s').length !== pies[0].querySelectorAll('.pie-legend button').length) fails.push('מספר חלקים ומקרא');
        const s0 = pies[0].querySelector('.pie-s'); s0.dispatchEvent(new MouseEvent('click', {bubbles: true}));
        if (!s0.classList.contains('on') || !pies[0].classList.contains('has-on') || !/×/.test(pies[0].querySelector('.pie-how').textContent)) fails.push('לחיצה על חלק: ' + pies[0].querySelector('.pie-how').textContent);
        s0.dispatchEvent(new MouseEvent('click', {bubbles: true}));
        if (s0.classList.contains('on') || pies[0].classList.contains('has-on')) fails.push('לחיצה שנייה לא החזירה');
        pies[1].querySelector('.pie-legend button').click();
        if (!pies[1].querySelector('.pie-s.on') || !/נקודות זיכוי|ביטוח|%/.test(pies[1].querySelector('.pie-how').textContent)) fails.push('לחיצה במקרא של הניכויים');
        if (document.getElementById('printSlip')) fails.push('הדפסה פתוחה');
      }
      mode = 'slip'; res.innerHTML = ''; ['morning', 'noon', 'night', 'motzash', 'rDay'].forEach(t => setCount(t, 0)); cm.value = cm0; goStep('start');
      fails.length ? bad('מסך', 'פתיחה, החלקה ועוגות', 'גבוה', fails.join('; '), 'לבדוק את takeover(), swipeBack, seniorRole() ו-pieHtml()') : ok('מסך', 'פתיחה כחולה, החלקה אחורה, תפקיד בכיר ושני גרפי עוגה עם פירוט בלחיצה');
    }

    // 5ב. חג = שבת ביומן: ערב חג בצהריים 1+7, הלילה שבו החג נכנס 8, ביום החג 8, מוצאי חג 5
    const hv2 = (d1, h1, d2, h2) => ({summary: 'משמרת', start: {dateTime: `2026-09-${d1}T${h1}:00+03:00`}, end: {dateTime: `2026-09-${d2}T${h2}:00+03:00`}});
    const hc = classifyEvents([hv2('21', '15:00', '21', '23:00'), hv2('21', '23:00', '22', '07:00'), hv2('22', '07:00', '22', '15:00'), hv2('22', '23:00', '23', '07:00')], '2026-09', new Set(['2026-09-22'])).map(x => x.type).join(',');
    hc === 'friNoon,holiday,holiday,motzash' ? ok('מסך', 'חג כמו שבת ביומן') : bad('מסך', 'חג כמו שבת ביומן', 'גבוה', `התקבל ${hc}, צפוי friNoon,holiday,holiday,motzash`, 'לבדוק את classifyEvents()');

    // 5ב. כניסה לגוגל: הודעה שונה לכל סוג כישלון, כדי שהמשתמש ידע אם הדפדפן חסם את החלון, שהוא נסגר, או שגוגל דחתה
    {
      const msgEl = document.getElementById('calMsg'), say = (c, d) => { googleFailed(c, d); return msgEl.textContent; };
      const mPopup = say('popup'), mClosed = say('closed'), mOauth = say('oauth', 'invalid_request'), mDenied = say('denied');
      (/חלונות קופצים/.test(mPopup) && /נסגר/.test(mClosed) && /invalid_request/.test(mOauth) && /לא התקבל אישור/.test(mDenied) && new Set([mPopup, mClosed, mOauth, mDenied]).size === 4)
        ? ok('מסך', 'כניסה לגוגל: הודעה שונה לחלון חסום, חלון שנסגר, שגיאה ודחייה')
        : bad('מסך', 'הודעות הכניסה לגוגל', 'בינוני', 'ההודעות לא מבדילות בין חלון חסום, נסגר, שגיאה ודחייה', 'לבדוק את googleFailed() ואת error_callback');
      msgEl.hidden = true; msgEl.textContent = '';
    }

    // 6. אבטחה: טקסט זדוני בשורת תלוש לא רץ
    window.__xss = 0;
    const evil = JSON.parse(JSON.stringify(s0)); evil.lines[0].name = '<img src=x onerror="window.__xss=1">שכר יסוד'; evil.employer = '<script>window.__xss=1<\/script>';
    showResult(evil, {morning: 10}, false, {role: 'guard', vars: [{name: '<b onmouseover=x>שם</b>', unit: 1, qty: 1, line: ''}]});
    await new Promise(r => setTimeout(r, 200));
    window.__xss ? bad('אבטחה', 'XSS', 'קריטי', 'קוד מתוך התלוש רץ בדף', 'לעבור כל טקסט מהתלוש דרך esc()') : ok('אבטחה', 'XSS נחסם');

    // 7. עיגול התמיכה (החלטה 52): התאמת שאלות, מחיקת פרטים, מה נשלח, ו-XSS בהודעה
    const sb = window.__supportBot;
    if (!sb || !document.getElementById('sbOpen')) bad('תמיכה', 'עיגול התמיכה', 'גבוה', 'העיגול לא קיים בדף', 'להחזיר את supportBot()');
    else {
      const want = [['האם התלוש שלי נשמר?', 'privacy'], ['כמה הבראה מגיע', 'havraa'], ['אני רמ"ש 12 שעות', 'ramash'], ['למה הכפתור חסום', 'month'], ['איך מחושבות שעות נוספות בשבת', 'overtime'], ['מותר להוריד לי כסף על מטווח?', 'deduct'], ['שילמו לי 9% במקום שעות נוספות', 'nine'], ['מגיעה לי קרן השתלמות על שעות נוספות?', 'keren'], ['מה שכר המינימום בענף', 'minwage'], ['מה החוק אומר על נסיעות', 'travel'], ['כמה שעות מותר לעבוד ברצף', 'hours'], ['איך מגישים תלונה', 'gap'], ['מה הזכויות שלי', 'rights'], ['שישי צהריים כמה מגיע', 'overtime'], ['משמרת שישי 15:00', 'overtime'], ['משמרת צהריים בשישי', 'overtime'], ['כמה מקבלים בערב חג', 'overtime']];
      const miss = want.filter(([q, id]) => (sb.match(q) || {}).id !== id).map(([q, id]) => `"${q}"→${(sb.match(q) || {}).id || 'כלום'} (צפוי ${id})`);
      miss.length ? bad('תמיכה', 'התאמת שאלות', 'בינוני', miss.join('; '), 'לעדכן מילות מפתח ב-FAQ') : ok('תמיכה', 'התאמת שאלות');
      const s = sb.scrub('ת"ז 123456789, קיבלתי 4,350.20 ₪, מייל a.b@test.com, 8 שעות');
      (/\d{5}|4,350|@/.test(s) || !s.includes('8 שעות')) ? bad('תמיכה', 'מחיקת פרטים אישיים', 'קריטי', 'נשאר: ' + s, 'לתקן את scrub()') : ok('תמיכה', 'מחיקת פרטים אישיים לפני שליחה');
      const s2 = sb.scrub('שילמו 850 ולא 3200, תעריף 47.5, ב-5/10 עבדתי 8 שעות');
      (/850|3200|47\.5/.test(s2) || !s2.includes('5/10') || !s2.includes('8 שעות')) ? bad('תמיכה', 'מחיקת סכומים קצרים', 'בינוני', 'נשאר: ' + s2, 'לתקן את scrub(): כל מספר של 3 ספרות ומעלה') : ok('תמיכה', 'מחיקת סכומים קצרים, תאריך ושעות נשארים');
      const noMatch = [['מתי מגיע התלוש של החודש', 'month'], ['קיבלתי 1250 בונוס', 'overtime']].filter(([q, id]) => (sb.match(q) || {}).id === id).map(([q, id]) => `"${q}"→${id}`);
      noMatch.length ? bad('תמיכה', 'התאמה שגויה', 'בינוני', noMatch.join('; '), 'לבדוק את match(): מילה שלמה ומספר עומד לבד') : ok('תמיכה', 'אין התאמה לחלק ממילה או ממספר');
      const R = RULESETS[0], hv = sb.FAQ.find(f => f.id === 'havraa').a;
      hv.includes(fmt(R.havraaPerHour)) ? ok('תמיכה', 'תשובות מתאימות לכללי הבודק') : bad('תמיכה', 'תשובות', 'גבוה', 'תשובת ההבראה לא תואמת ל-RULESETS', 'לבנות את התשובה מ-RULESETS');
      const nb = posts.length;
      document.getElementById('sbOpen').click();
      document.getElementById('sbBug').click();
      document.getElementById('sbText').value = '<img src=x onerror="window.__xss=2">הכפתור לא עובד 0501234567';
      document.getElementById('sbForm').requestSubmit();
      await new Promise(r => setTimeout(r, 300));
      const fb = posts.slice(nb).find(x => x.u.includes('submit_feedback'));
      if (!fb) bad('תמיכה', 'שליחת דיווח', 'גבוה', 'דיווח תקלה לא נשלח', 'לבדוק את send() בעיגול');
      else {
        const b = JSON.parse(fb.body), pr = [];
        if (b.p_kind !== 'bug') pr.push('סוג ' + b.p_kind);
        if (/0501234567/.test(b.p_text)) pr.push('מספר טלפון נשלח');
        if (Object.keys(b).sort().join(',') !== 'p_faq,p_kind,p_screen,p_text') pr.push('שדות נוספים');
        pr.length ? bad('תמיכה', 'שליחת דיווח', 'קריטי', pr.join('; '), 'לתקן את send()') : ok('תמיכה', 'דיווח תקלה נשלח בלי פרטים מזהים');
      }
      window.__xss === 2 ? bad('אבטחה', 'XSS בעיגול', 'קריטי', 'קוד מהודעת המשתמש רץ', 'להעביר את ההודעה דרך esc()') : ok('אבטחה', 'XSS בעיגול נחסם');
      // תקציר: שתי שאלות בלי תשובה, הראשונה נשלחת כתקלה. בתקציר נשארת רק השנייה. פתיחה חוזרת שולחת רק את מה שחדש
      const ask = async q => { document.getElementById('sbText').value = q; document.getElementById('sbForm').requestSubmit(); await new Promise(r => setTimeout(r, 100)); };
      await ask('זברה סגולה אחת'); await ask('זברה סגולה שתיים');
      const btns = [...document.querySelectorAll('#sbLog button.linkish')]; btns[btns.length - 2].click(); await new Promise(r => setTimeout(r, 200));
      const ns = posts.length; document.getElementById('sbClose').click(); await new Promise(r => setTimeout(r, 200));
      const sum1 = posts.slice(ns).find(x => x.u.includes('submit_feedback') && JSON.parse(x.body).p_kind === 'summary');
      const t1 = sum1 ? JSON.parse(sum1.body).p_text : '';
      (t1.includes('שתיים') && !t1.includes('אחת')) ? ok('תמיכה', 'תקציר בלי השאלה שכבר נשלחה כתקלה') : bad('תמיכה', 'תקציר', 'בינוני', 'בתקציר: ' + (t1 || 'לא נשלח'), 'לבדוק את unanswered ב-onclick');
      document.getElementById('sbOpen').click(); await ask('זברה סגולה שלוש');
      const ns2 = posts.length; document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'})); await new Promise(r => setTimeout(r, 200));
      const sum2 = posts.slice(ns2).find(x => x.u.includes('submit_feedback') && JSON.parse(x.body).p_kind === 'summary');
      const t2 = sum2 ? JSON.parse(sum2.body).p_text : '';
      (document.getElementById('sbPanel').hidden && t2.includes('שלוש') && !t2.includes('שתיים')) ? ok('תמיכה', 'Esc סוגר, ותקציר שני שולח רק את החדש') : bad('תמיכה', 'תקציר שני / Esc', 'בינוני', `נסגר: ${document.getElementById('sbPanel').hidden}, בתקציר: ${t2 || 'לא נשלח'}`, 'לבדוק את sendSummary() ואת Esc');
    }

    // 7ב. תיקוני סבב ה-QA של העיצוב החדש
    {
      const sl = ms => new Promise(r => setTimeout(r, ms));
      const frameOf = (w, h) => new Promise(res => { // עותק של הדף בחלון בגודל נתון, בלי חבילת הבדיקות, כדי למדוד כמו מכשיר אמיתי
        const html = '<!doctype html>' + document.documentElement.outerHTML.replace(/<script>(?:(?!<\/script>)[^])*?(?:qa-out|__qaErr)(?:(?!<\/script>)[^])*<\/script>/g, '');
        const f = document.createElement('iframe'); f.style.cssText = `position:fixed;left:-9999px;top:0;width:${w}px;height:${h}px;border:0`;
        f.srcdoc = html; f.onload = () => setTimeout(() => res(f), 700); document.body.appendChild(f);
      });
      const fire = el => { el.checked = true; el.dispatchEvent(new Event('change', {bubbles: true})); };
      const rl = document.querySelector('input[name=role][value=lead]'), rg = document.querySelector('input[name=role][value=guard]');
      // עיגול העזרה: הכפתור הכתום הראשי לא מועך את תיבת הכתיבה
      document.getElementById('sbOpen').click(); await sl(200);
      const sbT = document.getElementById('sbText'), sbS = document.querySelector('.sb-send');
      (sbT && sbS && sbT.getBoundingClientRect().width >= 120 && sbS.getBoundingClientRect().width <= 200) ? ok('מסך', 'תיבת הכתיבה בעיגול העזרה בגודל סביר')
        : bad('מסך', 'תיבת הכתיבה בעיגול העזרה', 'גבוה', `תיבה ${sbT && Math.round(sbT.getBoundingClientRect().width)}px, כפתור שלח ${sbS && Math.round(sbS.getBoundingClientRect().width)}px`, 'לא להחיל את .primary על .sb-send');
      const sbX = document.getElementById('sbClose'); if (sbX) sbX.click();

      // תוצאה עם פירוט שעות נוספות: רשת הבדיקות לא נעשית כרטיס לבן
      const otc = window.QA_CASES.find(c => c.name.indexOf('לילה עם שעה נוספת תקינה') >= 0);
      showResult(otc.slip, otc.shifts, false, otc.profile); await sl(150);
      const chk = [...document.querySelectorAll('#result .checks')].find(x => x.querySelector('.tbl-wrap')) || document.querySelector('#result .checks'), cs = getComputedStyle(chk);
      !chk.querySelector('.tbl-wrap') ? bad('מסך', 'רשת הבדיקות עם פירוט', 'בינוני', 'בתרחיש אין פירוט שעות נוספות, אי אפשר לבדוק', 'לבחור תרחיש עם שעות נוספות')
        : (cs.backgroundColor === 'rgba(0, 0, 0, 0)' && parseFloat(cs.paddingTop) === 0) ? ok('מסך', 'רשת הבדיקות לא הופכת לכרטיס לבן כשיש פירוט')
        : bad('מסך', 'רשת הבדיקות עם פירוט', 'גבוה', `רקע ${cs.backgroundColor}, ריפוד ${cs.paddingTop}`, 'לצמצם את כלל הכרטיסים הלבנים ב-#result');

      // סדר התוצאה: קודם החסר, התקינים מקופלים לשורה אחת, וכפתור היומן נקרא מימין לשמאל
      const gx = window.QA_CASES.find(c => { const ch = check(c.slip, c.shifts, {profile: c.profile}).checks; return ch.some(x => x.status === 'gap') && ch.some(x => x.status === 'ok'); });
      showResult(gx.slip, gx.shifts, false, gx.profile); await sl(150);
      const firstCk = document.querySelector('#result .check'), og = document.querySelector('#result details.okgroup');
      (firstCk && firstCk.classList.contains('gap') && og && !og.open && og.querySelectorAll('.check.ok').length > 0 && !document.querySelector('#result > .checks .check.ok')) ? ok('מסך', 'בתוצאה קודם מה שחסר, והבדיקות התקינות מקופלות לשורה אחת')
        : bad('מסך', 'סדר התוצאה', 'בינוני', `ראשון: ${firstCk && firstCk.className}, קבוצת תקינים: ${!!og}${og && og.open ? ' (פתוחה)' : ''}`, 'לבדוק את open/oks ב-renderResult()');
      const calSp = document.querySelector('#calBtn > span');
      (calSp && calSp.getAttribute('dir') === 'rtl' && calSp.querySelector('bdi')) ? ok('מסך', 'הכפתור "מלא מ-Google Calendar" כתוב מימין לשמאל')
        : bad('מסך', 'כיוון הטקסט בכפתור היומן', 'נמוך', 'הטקסט בתוך כפתור LTR', 'dir="rtl" על ה-span ו-bdi סביב Google Calendar');

      // פער אחד בלשון יחיד, ושם התפקיד בכותרת התוצאה
      const g1 = window.QA_CASES.find(c => check(c.slip, c.shifts, {profile: c.profile}).checks.filter(x => x.status === 'gap').length === 1 && c.profile && c.profile.role === 'guard');
      showResult(g1.slip, g1.shifts, false, g1.profile); await sl(150);
      const rt = document.getElementById('result').innerText;
      (rt.includes('נמצא פער אחד') && !rt.includes('נמצאו 1 פערים') && rt.includes('נבדק כמאבטח')) ? ok('מסך', 'פער אחד ביחיד, והתוצאה אומרת לפי איזה תפקיד נבדקה')
        : bad('מסך', 'ניסוח התוצאה', 'בינוני', 'חסר "נמצא פער אחד" או "נבדק כמאבטח"', 'לבדוק את renderResult()');

      // מונים מוסתרים של ראש צוות לא נספרים כשהתפקיד אחר
      const cm0 = document.getElementById('calMonth').value;
      calSel = []; lastFill = null; fire(rg); applySources();
      const base0 = summarize(currentShifts()).count;
      setCount('L_morning', 2);
      const hid = summarize(currentShifts()).count === base0;
      fire(rl); const vis = summarize(currentShifts()).count === base0 + 2;
      fire(rg); setCount('L_morning', 0);
      (hid && vis) ? ok('מסך', 'מונים מוסתרים של ראש צוות לא נספרים בתפקיד אחר') : bad('מסך', 'מונים מוסתרים', 'גבוה', `מוסתר לא נספר: ${hid}, גלוי נספר: ${vis}`, 'לסנן ב-currentShifts()');

      // "סך הכל" על המסך: מונה מוסתר לא נשאר בסיכום אחרי החלפת תפקיד
      setCount('L_morning', 2); fire(rl); const shown1 = Number(document.getElementById('shiftCount').textContent);
      fire(rg); const shown2 = Number(document.getElementById('shiftCount').textContent); setCount('L_morning', 0);
      (shown1 === base0 + 2 && shown2 === base0) ? ok('מסך', '"סך הכל" מתעדכן בהחלפת תפקיד') : bad('מסך', '"סך הכל" אחרי החלפת תפקיד', 'בינוני', `בראש צוות ${shown1} (צפוי ${base0 + 2}), במאבטח ${shown2} (צפוי ${base0})`, 'לקרוא ל-updateTotals() ב-syncRole()');

      // החלפת תפקיד אחרי מילוי מהיומן: המשמרות עוברות ולא נספרות פעמיים
      document.getElementById('calMonth').value = '2026-11';
      window.__showCalendar([{summary: 'משמרת', start: {dateTime: '2026-11-01T07:00:00'}, end: {dateTime: '2026-11-01T15:00:00'}}], '2026-11'); await sl(100);
      const a1 = counts.morning;
      fire(rl); await sl(100); const a2 = [counts.morning, counts.L_morning];
      fire(rg); await sl(100); const a3 = [counts.morning, counts.L_morning];
      (a1 === 1 && a2[0] === 0 && a2[1] === 1 && a3[0] === 1 && a3[1] === 0) ? ok('מסך', 'החלפת תפקיד מעבירה את משמרות היומן ולא סופרת פעמיים')
        : bad('מסך', 'החלפת תפקיד אחרי מילוי', 'גבוה', `מאבטח ${a1}, ראש צוות ${a2}, חזרה ${a3}`, 'לבדוק את applySources() ו-syncRole()');
      calSel = []; setCount('morning', 0);
      document.getElementById('calMonth').value = cm0;

      // תשובת הבוט על רמ"ש מפנה לספירה הידנית
      const fa = sb && sb.match('אני רמ"ש 12 שעות');
      (fa && /מילוי ידני/.test(fa.a)) ? ok('תמיכה', 'תשובת הבוט על רמ"ש מפנה למילוי הידני') : bad('תמיכה', 'תשובת הבוט על רמ"ש', 'בינוני', 'התשובה לא מזכירה את "מילוי ידני"', 'לעדכן את התשובה ב-FAQ');

      // "ראש משמרת" מגיע לתשובת רמ"ש
      const fb = sb && sb.match('אני ראש משמרת');
      (fb && fb.id === 'ramash') ? ok('תמיכה', '"אני ראש משמרת" מגיע לתשובת רמ"ש') : bad('תמיכה', '"ראש משמרת"', 'בינוני', `התשובה: ${fb ? fb.id : 'כלום'}`, 'להוסיף "ראש משמרת" למילות המפתח של ramash');

      // נגישות: קישור דילוג, ניווט אחד עם שם, בלי landmark מיותר
      (document.querySelector('a.skip[href="#pageMain"]') && document.querySelector('.rail nav[aria-label]') && !document.querySelector('aside.rail')) ? ok('מסך', 'קישור דילוג וניווט עם שם') : bad('מסך', 'נגישות הסרגל', 'בינוני', 'חסר קישור דילוג או שם לניווט', 'להחזיר skip ו-aria-label');

      // מבנה: אזור main אחד, וסמל אתר
      (document.querySelector('main#pageMain') && document.querySelector('a.skip[href="#pageMain"]') && document.querySelector('link[rel=icon]')) ? ok('מסך', 'אזור main וסמל אתר') : bad('מסך', 'אזור main וסמל אתר', 'בינוני', 'חסר main#pageMain או סמל האתר', 'להחזיר אותם');
      // בלי גלישה אופקית בטלפון, והסרגל לא נחתך בסוף העמוד במסך 1440x900
      const f375 = await frameOf(375, 800), ow = f375.contentDocument.documentElement.scrollWidth; f375.remove();
      ow <= 376 ? ok('מסך', 'אין גלישה אופקית ב-375 (הכלי)') : bad('מסך', 'גלישה אופקית בטלפון', 'גבוה', `רוחב התוכן ${ow} בחלון של 375`, 'למצוא את האלמנט שרחב מדי');
      const f14 = await frameOf(1440, 900); f14.contentWindow.scrollTo(0, 1e7); await sl(300);
      const rr = f14.contentDocument.querySelector('.rail').getBoundingClientRect(); f14.remove();
      const navOrder = [...document.querySelectorAll('.rail nav .rb')].map(b => b.dataset.label).join('|');
          navOrder === ['בית', 'איך זה עובד', 'בדיקת תלוש', 'פרטיות', 'הזכויות שלך'].join('|') && !document.querySelector('.logo') ? ok('מסך', 'סרגל: אותו סדר בכל הדפים, בלי לוגו (הכלי)') : bad('מסך', 'סדר הסרגל (הכלי)', 'בינוני', 'הסדר: ' + navOrder, 'בית, איך זה עובד, בדיקת תלוש, פרטיות, הזכויות שלך');
      (rr.top >= 0) ? ok('מסך', 'הסרגל לא נחתך בסוף העמוד') : bad('מסך', 'הסרגל בסוף העמוד', 'בינוני', `ראש הסרגל ${Math.round(rr.top)}`, 'להוריד ריפוד תחתון מהגוף');

      // 7א. "איך זה עובד": בלי סרטון. שלב 1 בלי הנפשה, שלב 2 לחיצות עד 3 שניות, ואז ירידה לשלב 3 (מדפסת וסריקה)
      {
        const fails = [], how = document.getElementById('wzHow'), lis = how ? [...how.children] : [];
        if (document.querySelector('video') || new RegExp('<' + 'video', 'i').test(document.documentElement.outerHTML)) fails.push('יש עדיין סרטון בדף'); // הדפוס בנוי מחלקים, כדי שהבדיקה לא תמצא את עצמה
        if (lis.length !== 3) fails.push('מספר השלבים: ' + lis.length);
        if (lis[0] && lis[0].querySelector('.ha')) fails.push('בשלב 1 יש הנפשה');
        if (!(lis[1] && lis[1].querySelector('.ha-q[aria-hidden="true"]'))) fails.push('חסרה הנפשה מוסתרת מקוראי מסך בשלב 2');
        if (!(lis[2] && lis[2].querySelector('.ha-print[aria-hidden="true"]'))) fails.push('חסרה הנפשה מוסתרת מקוראי מסך בשלב 3');
        const P = window.__howAnim && window.__howAnim.PLAN, at = c => ((P || []).find(x => x[1] === c) || [])[0];
        if (!P) fails.push('אין __howAnim');
        else {
          if (!(at('s-t1') < at('s-p2') && at('s-p2') < at('s-t2') && at('s-t2') < at('s-p3') && at('s-cal') < 3000)) fails.push('הלחיצות בשלב 2 לא לפי הסדר או אחרי 3 שניות');
          if (at('s-drop') !== 3000 || !(at('s-print') > at('s-drop') && at('s-scan') > at('s-print') && at('s-done') > at('s-scan'))) fails.push('הירידה לשלב 3 לא ב-3 שניות, או סדר ההדפסה');
        }
        // מדידה בשלושה רוחבים: ההנפשה לא עולה על הטקסט, לא יוצאת מהכרטיס, והדף יורד בדיוק מעל המדפסת
        for (const [w, h] of [[1280, 800], [375, 812], [320, 640]]) {
          const f = await frameOf(w, h), W = f.contentWindow, d = f.contentDocument;
          if (W.goStep) W.goStep('start'); await sl(60);
          const card = d.querySelector('.wz[data-step="start"]').getBoundingClientRect(), q = d.querySelector('.ha-q').getBoundingClientRect(), pr = d.querySelector('.ha-print').getBoundingClientRect();
          [...d.querySelectorAll('#wzHow li')].forEach((li, i) => {
            const t = li.querySelector(':scope>span').getBoundingClientRect(), a = li.querySelector('.ha');
            if (a){ const r = a.getBoundingClientRect(); if (r.right > t.left + 1) fails.push(`${w}: בשלב ${i + 1} ההנפשה עולה על הטקסט`); if (r.left < card.left || r.right > card.right) fails.push(`${w}: בשלב ${i + 1} ההנפשה יוצאת מהכרטיס`); }
          });
          if (Math.abs((q.left + q.right) / 2 - (pr.left + pr.right) / 2) > 1.5 || pr.top < q.bottom) fails.push(`${w}: המדפסת לא מתחת לשלב הכחול`);
          if (d.documentElement.scrollWidth > w + 1) fails.push(`${w}: גלישה אופקית`);
          f.remove();
        }
        fails.length ? bad('מסך', 'הנפשות "איך זה עובד"', 'בינוני', fails.join('; '), 'לבדוק את howAnim() ואת ה-CSS של .ha ב-check.html') : ok('מסך', 'הנפשות "איך זה עובד": בלי סרטון, לחיצות בשלב 2, הדפסה בשלב 3, ב-1280/375/320');
      }
    }

    // 8. אבטחה: אין סודות בקוד הדף
    const html = document.documentElement.outerHTML;
    // הדפוס בנוי מחלקים, כדי שהבדיקה לא תמצא את עצמה
    new RegExp([['service', 'role'].join('_'), ['sb', 'secret', ''].join('_'), ['GOCSPX', ''].join('-')].join('|')).test(html) ? bad('אבטחה', 'סודות בדף', 'קריטי', 'מפתח סודי מופיע בקוד הדף', 'להסיר מיד ולהחליף את המפתח') : ok('אבטחה', 'אין סודות בדף');
  } catch (e){ bad('כללי', 'הרצה', 'קריטי', 'חבילת הבדיקות קרסה: ' + e.message, 'לבדוק את הדף ואת runner.js'); }
  const pre = document.createElement('pre'); pre.id = 'qa-out'; pre.textContent = JSON.stringify(res); document.body.appendChild(pre);
  document.title = 'QA_DONE';
})();
