// True only in Google Chrome (computer, Android or iPhone) and the Google app on phones.
// Edge, Opera, Samsung Internet and browsers inside apps like Facebook are not counted.
export function isGoogleBrowser(nav = navigator) {
  const ua = nav.userAgent;
  // opened from an iPhone or iPad home screen icon: it does not say which browser added it
  if (nav.standalone === true) return true;
  // the Google app on Android and iPhone
  if (/GSA\//.test(ua)) return true;
  // browsers inside other apps
  if (/FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|Snapchat|; wv\)/i.test(ua)) return false;
  // Chrome on iPhone and iPad
  if (/CriOS\//.test(ua)) return true;
  // newer browsers say their real name here
  const brands = nav.userAgentData?.brands;
  if (brands?.length) return brands.some((b) => b.brand === 'Google Chrome');
  // older versions: Chrome, but not another browser built on it
  return /Chrome\//.test(ua) && nav.vendor === 'Google Inc.' && !/Edg|OPR|SamsungBrowser|UCBrowser|YaBrowser|MiuiBrowser|HuaweiBrowser/.test(ua);
}
