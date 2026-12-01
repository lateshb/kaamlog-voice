function indiaParts(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone:'Asia/Kolkata', year:'numeric', month:'2-digit', day:'2-digit'
  }).formatToParts(date);
  return Object.fromEntries(parts.map(part => [part.type, part.value]));
}
function addDays(base, days) {
  const p = indiaParts(base);
  return new Date(Date.UTC(Number(p.year), Number(p.month)-1, Number(p.day)+days));
}
function iso(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,'0')}-${String(date.getUTCDate()).padStart(2,'0')}`;
}
function extractDue(text, base = new Date()) {
  const lower = String(text).toLowerCase();
  // Hindi "kal" and "parso" can refer to either side of today. Never guess.
  if (/\bkal\b|कल|\bparso\b|परसों/.test(lower)) {
    return {date:'', raw:lower.match(/\bkal\b|कल|\bparso\b|परसों/)[0], ambiguous:true,
      question:'“kal/parso” can mean a past or future day. Confirm the exact follow-up date.'};
  }
  if (/\byesterday\b/.test(lower)) {
    return {date:'', raw:'yesterday', ambiguous:true,
      question:'The spoken date is in the past. Confirm the intended follow-up date.'};
  }
  if (/\bday after tomorrow\b/.test(lower)) return {date:iso(addDays(base,2)),raw:'day after tomorrow'};
  if (/\btomorrow\b/.test(lower)) return {date:iso(addDays(base,1)),raw:'tomorrow'};
  const days = lower.match(/(\d+)\s*(din|days?)\s*(mein|me|in|tak)?/);
  if (days) return {date:iso(addDays(base,Number(days[1]))),raw:days[0]};
  const name = lower.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/);
  if (name) {
    const p = indiaParts(base);
    const today = new Date(Date.UTC(Number(p.year),Number(p.month)-1,Number(p.day)));
    const target = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'].indexOf(name[1]);
    const delta = (target-today.getUTCDay()+7)%7 || 7;
    return {date:iso(addDays(base,delta)),raw:name[1]};
  }
  return null;
}
module.exports = {extractDue};
