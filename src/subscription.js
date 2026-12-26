// The monthly subscription. If you change the price or a number, change it here only.
export const PRICE = 30;

export const METHODS = {
  vodafone: { name: 'فودافون كاش', icon: '📱', number: '01096344332' },
  instapay: { name: 'إنستاباي', icon: '⚡', number: '01558165669' },
  center: { name: 'في المقر', icon: '🏫' }, // cash to the teacher
};

// 'active' | 'pending' | 'rejected' | 'expired' | 'none'
export function statusOf(sub, now = Date.now()) {
  if (!sub) return 'none';
  if (sub.status !== 'active') return sub.status;
  return sub.paidUntil?.toMillis() > now ? 'active' : 'expired';
}

// the same day next month (31 January gives the last day of February)
export function oneMonthAfter(date = new Date()) {
  const next = new Date(date);
  next.setMonth(next.getMonth() + 1);
  if (next.getDate() !== date.getDate()) next.setDate(0);
  return next;
}

export const formatDate = (stamp) =>
  stamp ? stamp.toDate().toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

// whole days left in a running subscription, 0 if there is none
export const daysLeft = (sub) =>
  statusOf(sub) === 'active' ? Math.ceil((sub.paidUntil.toMillis() - Date.now()) / 86400000) : 0;

// red: not subscribed or must renew; orange: 5 days or less; green: more
export function colorOf(sub) {
  const days = daysLeft(sub);
  return days === 0 ? 'red' : days <= 5 ? 'orange' : 'green';
}
