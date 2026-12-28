// מזריק ל־dist/index.html את תגיות "הוספה למסך הבית" (אייפון + אנדרואיד).
// Expo מייצר את ה־HTML בעצמו, לכן מריצים את זה מיד אחרי `expo export`.
// הקבצים עצמם (אייקונים + manifest) נמצאים ב־public/ ומועתקים ל־dist.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const PWA_HEAD_TAGS = `<!-- SPOKEN IL: Add to Home Screen -->
<link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png" />
<link rel="apple-touch-icon" sizes="167x167" href="/icons/apple-touch-icon-167.png" />
<link rel="apple-touch-icon" sizes="152x152" href="/icons/apple-touch-icon-152.png" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-title" content="SPOKEN IL" />
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
<meta name="theme-color" content="#0A0A12" />
<link rel="manifest" href="/manifest.webmanifest" />`;

export function injectPwaHead(html) {
  if (html.includes('apple-touch-icon')) return html; // כבר הוזרק
  // Expo כבר מוסיף theme-color משלו — לא מכפילים
  const tags = html.includes('name="theme-color"')
    ? PWA_HEAD_TAGS.replace(/<meta name="theme-color"[^>]*>\n/, '')
    : PWA_HEAD_TAGS;
  if (!html.includes('</head>')) throw new Error('dist/index.html: לא נמצא </head>');
  return html.replace('</head>', `${tags}\n</head>`);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const distHtml = path.join(process.cwd(), 'dist', 'index.html');
  if (!existsSync(distHtml)) {
    console.error('לא נמצא dist/index.html — הרץ קודם expo export --platform web');
    process.exit(1);
  }
  const html = readFileSync(distHtml, 'utf8');
  writeFileSync(distHtml, injectPwaHead(html));
  console.log('✓ תגיות מסך הבית (apple-touch-icon + manifest) הוזרקו ל־dist/index.html');
}
