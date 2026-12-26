// The rules for a student's details, shared by the form and the "is the profile complete" check.
export const governorates = [
  'القاهرة', 'الجيزة', 'الإسكندرية', 'القليوبية', 'الدقهلية', 'الشرقية', 'الغربية', 'المنوفية', 'البحيرة',
  'كفر الشيخ', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس', 'شمال سيناء', 'جنوب سيناء', 'الفيوم', 'بني سويف',
  'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'الوادي الجديد', 'مطروح',
];

export const cleanName = (v = '') => v.trim().replace(/\s+/g, ' ');

// four words, all Arabic or all English
export const isFullName = (v) =>
  /^[\u0621-\u0652]+( [\u0621-\u0652]+){3}$/.test(cleanName(v)) || /^[A-Za-z]+( [A-Za-z]+){3}$/.test(cleanName(v));

// Arabic digits become 0-9, +20 becomes 0, anything that is not a digit is dropped
export const cleanPhone = (v = '') =>
  v.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .trim().replace(/^(\+|00)\s*20/, '0')
    .replace(/\D/g, '')
    .slice(0, 11);

export const isPhone = (v = '') => /^01[0125]\d{8}$/.test(v);
