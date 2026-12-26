const features = [
  { icon: '🏆', title: 'سباق المُرسي الشهري', text: 'لوحة صدارة تنافسية بين زملائك، وتكريم للأبطال كل شهر' },
  { icon: '🧠', title: 'مذاكرة فعلية ذكية', text: 'نقاط تُمنح على المذاكرة وحل الكويزات' },
  { icon: '🎯', title: 'بنك الأخطاء الذكي', text: 'تتبع تلقائي لأخطائك وتسجيلها، لتعيد حلها وتتعلم منها' },
  { icon: '🎬', title: 'مجلد الشروحات', text: 'فيديوهات شرح الدروس والحصص والأجزاء المهمة' },
  { icon: '💬', title: 'شات ذكي', text: 'اسأل المدرس أي سؤال تريده في شات المرحلة الدراسية' },
];

export default function WhyMorsi() {
  return (
    <section className="why" aria-labelledby="why-title">
      <h2 id="why-title">ليه المُرسي؟</h2>
      <p className="why-lead">
        <span>مش مجرد موقع…</span> <strong>دا منصة تعليمية كاملة</strong>
      </p>
      <ul className="why-cards">
        {features.map(({ icon, title, text }) => (
          <li key={title} className="why-card">
            <span className="why-icon" aria-hidden="true">{icon}</span>
            <div>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
