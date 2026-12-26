// The website's notifications. Add new ones to this list.
// The id is what marks a notification as read, so give every new one its own.
export function notificationsFor({ signedIn }) {
  return [
    signedIn
      ? { id: 'login-done', icon: '✅', title: 'تم تسجيل الدخول', text: 'تقدر دلوقتي تبدأ رحلتك على المنصة', action: { to: '/journey', label: 'ابدأ رحلتك' } }
      : { id: 'login-needed', icon: '🔒', title: 'سجّل الدخول', text: 'لازم تسجّل الدخول علشان تبدأ رحلتك', action: { to: '/login', label: 'تسجيل الدخول' } },
  ];
}
