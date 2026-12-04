import { getLocale, LANGUAGES, type Locale } from '../i18n/index';
const faces: Record<string,string> = {latin:'Inter',ko:'Noto Sans KR',ja:'Noto Sans JP',sc:'Noto Sans SC',tc:'Noto Sans TC',thai:'Noto Sans Thai',deva:'Noto Sans Devanagari'};
export let FONT_INFO = 'Inter, sans-serif';
export let FONT_NUMERIC = FONT_INFO;
export let FONT_EMPHASIS = FONT_INFO;
export function setTypography(locale: Locale): void {
  const script = LANGUAGES.find(([id]) => id === locale)![2];
  const face = faces[script];
  FONT_INFO = `Inter, "${face}", sans-serif`;
  FONT_NUMERIC = FONT_EMPHASIS = FONT_INFO;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale;
    document.documentElement.style.setProperty('--font-info', FONT_INFO);
    document.documentElement.style.setProperty('--font-heading', FONT_INFO);
    document.documentElement.style.setProperty('--font-numeric', FONT_INFO);
  }
}
export async function loadTypography(): Promise<void> {
  const locale = getLocale(), script = LANGUAGES.find(([id]) => id === locale)![2];
  const sample = LANGUAGES.find(([id]) => id === locale)![1];
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.allSettled([document.fonts.load('650 16px Inter','0123456789'), document.fonts.load(`600 16px "${faces[script]}"`,sample), document.fonts.ready]),
      new Promise<void>(resolve => { timer = setTimeout(resolve, 2500); }),
    ]);
  } finally { clearTimeout(timer); }
}
