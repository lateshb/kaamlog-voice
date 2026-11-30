function iso(date) { return date.toISOString().slice(0,10); }
function addDays(base, days) { const copy = new Date(base); copy.setDate(copy.getDate()+days); return copy; }
function extractDue(text, base = new Date()) {
  const lower = String(text).toLowerCase();
  if (/\b(kal|tomorrow)\b/.test(lower) && /(tak|aayega|mangwa|due|by)/.test(lower)) return {date:iso(addDays(base,1)),raw:'kal'};
  if (/\b(parso|day after tomorrow)\b/.test(lower)) return {date:iso(addDays(base,2)),raw:'parso'};
  const days = lower.match(/(\d+)\s*(din|days?)\s*(mein|me|in|tak)?/); if (days) return {date:iso(addDays(base,Number(days[1]))),raw:days[0]};
  const name = lower.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/); if (name) { const target=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'].indexOf(name[1]); const date=new Date(base); date.setDate(date.getDate()+((target-date.getDay()+7)%7||7)); return {date:iso(date),raw:name[1]}; }
  return null;
}
module.exports = {extractDue};
