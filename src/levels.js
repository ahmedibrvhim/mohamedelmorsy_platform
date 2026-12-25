// المراحل والصفوف والمواد: عدّل القوائم من هنا
// subject = المادة التي تُختار تلقائيًا عند اختيار المرحلة
export const stages = [
  { name: 'إعدادي', subject: 'الدراسات', levels: ['الصف الأول الإعدادي', 'الصف الثاني الإعدادي', 'الصف الثالث الإعدادي'] },
  { name: 'ثانوي', subject: 'التاريخ', levels: ['الصف الأول الثانوي', 'الصف الثاني الثانوي', 'الصف الثالث الثانوي'] },
];
export const levels = stages.flatMap((s) => s.levels);
export const subjects = stages.map((s) => s.subject);
export const stageOf = (level) => stages.find((s) => s.levels.includes(level));
