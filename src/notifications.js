import { METHODS, daysLeft, formatDate, statusOf } from './subscription.js';

// The website's notifications, newest first.
// The id is what marks a notification as read, so every new event needs its own.
export function notificationsFor({ signedIn, isAdmin, subscription, requests = [] }) {
  if (!signedIn) return [{ id: 'login-needed', icon: '🔒', title: 'سجّل الدخول', text: 'لازم تسجّل الدخول علشان تبدأ رحلتك' }];
  const welcome = { id: 'login-done', icon: '✅', title: 'تم تسجيل الدخول', text: 'تقدر دلوقتي تبدأ رحلتك على المنصة' };

  if (isAdmin) {
    const items = requests.map(({ uid, name, method, requestedAt }) => ({
      id: `new-${uid}-${requestedAt?.toMillis()}`, icon: '💰', title: 'طلب دفع جديد',
      text: `${name} - ${METHODS[method]?.name}`, to: '/students', action: 'عرض الطلبات',
    }));
    return [...items, welcome];
  }

  const status = statusOf(subscription);
  const sent = subscription?.requestedAt?.toMillis();
  const until = subscription?.paidUntil?.toMillis();
  const link = { to: '/journey', action: 'عرض' };
  const items = [];
  if (status === 'pending' && sent) items.push({ id: `sent-${sent}`, icon: '⏳', title: 'طلبك قيد المراجعة', text: 'هنبلغك هنا لما المستر يأكد الدفع', ...link });
  if (status === 'rejected') items.push({ id: `rejected-${sent}`, icon: '❌', title: 'لم يتم تأكيد الدفع', text: 'راجع البيانات وابعت الطلب تاني', ...link });
  if (status === 'expired') items.push({ id: `expired-${until}`, icon: '🔴', title: 'اشتراكك انتهى', text: 'جدّد الاشتراك علشان تكمل رحلتك', ...link });
  if (status === 'active') {
    const days = daysLeft(subscription);
    if (days <= 5) items.push({ id: `soon-${until}`, icon: '🟠', title: 'اشتراكك قرب يخلص', text: `باقي ${days.toLocaleString('ar-EG')} يوم` });
    items.push({ id: `paid-${until}`, icon: '🎉', title: 'تم تأكيد الدفع', text: `اشتراكك فعّال حتى ${formatDate(subscription.paidUntil)}`, ...link });
  }
  return [...items, welcome];
}
