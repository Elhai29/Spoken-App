# שרת SPOKEN על Cloudflare

שרת ה-API של spoken IL: חשבונות אמיתיים, מופע ומשתתפים משותפים לכל
המבקרים, תמונות וסרטונים ב-R2, והתראות Push כשנקבע מועד חדש עם
אישור הגעה (קהל / מקריא שירה / לא מגיע).

- **Worker** (`src/index.js`) — ה-API עצמו, JavaScript בלי תלויות.
- **D1** (`spoken-db`) — מסד הנתונים: משתמשים, משתתפים, מופע, התראות, RSVP, מנויי Push, אודישנים.
- **R2** (`spoken-media`) — תמונות פרופיל וסרטונים של משתתפים.

> **סודות:** `JWT_SECRET` ו-`VAPID_PRIVATE_KEY` לא נמצאים בקוד,
> לא ב-`wrangler.toml` ולא נשלחים בצ'אט. מגדירים אותם רק עם
> `wrangler secret put` מהמחשב שלך.

## שלבי פריסה (פעם אחת)

כל הפקודות מתיקיית `server/`:

```bash
cd server
npm install -D wrangler   # אם wrangler לא מותקן
npx wrangler login        # התחברות לחשבון Cloudflare שלך בדפדפן
```

1. **יצירת מסד נתונים D1:**

   ```bash
   npx wrangler d1 create spoken-db
   ```

   הפקודה מדפיסה `database_id`. מעתיקים אותו ל-`wrangler.toml`
   במקום `REPLACE_WITH_D1_DATABASE_ID`.

2. **יצירת הטבלאות והנתונים ההתחלתיים:**

   ```bash
   npx wrangler d1 execute spoken-db --remote --file=./schema.sql
   ```

3. **אחסון מדיה R2 — אופציונלי, לא מופעל:** Cloudflare דורש
   הפעלת R2 מהדשבורד ולעיתים אמצעי תשלום. בלי R2 הכול עובד
   חוץ מהעלאת תמונות/סרטונים לשרת. להפעלה בעתיד:
   `npx wrangler r2 bucket create spoken-media` והוספת בלוק
   `[[r2_buckets]]` ל-`wrangler.toml` (מופיע שם כהערה).

4. **מפתחות Push (VAPID):**

   ```bash
   node scripts/generate-vapid.mjs
   ```

   - את המפתח **הציבורי** שמים ב-`wrangler.toml` תחת `VAPID_PUBLIC_KEY`.
   - את המפתח **הפרטי** שמים כסוד (הפקודה תבקש להדביק אותו):

     ```bash
     npx wrangler secret put VAPID_PRIVATE_KEY
     ```

   - ב-`wrangler.toml` מעדכנים גם `VAPID_SUBJECT` למייל שלך,
     למשל `mailto:you@example.com`.

5. **סוד חתימה להתחברות** — מחרוזת אקראית ארוכה (לפחות 32 תווים):

   ```bash
   npx wrangler secret put JWT_SECRET
   ```

6. **פריסה:**

   ```bash
   npx wrangler deploy
   ```

   בסוף הפקודה תופיע כתובת ה-Worker, למשל
   `https://spoken-api.<your-subdomain>.workers.dev`.

7. **חיבור האפליקציה:** מעתיקים את כתובת ה-Worker ל-`API_BASE_URL`
   ב-`data.js` שבתיקיית האפליקציה, ואז מפרסמים את האפליקציה מחדש.

8. **חשוב — הירשם ראשון כבעלים:** מיד אחרי החיבור, הירשם באפליקציה
   עם שם המשתמש `אלחי`. ההרשמה הראשונה עם השם הזה מקבלת הרשאות
   מנהל־על. אל תשאיר את השרת פתוח בלי להירשם, כדי שמישהו אחר לא
   יתפוס את השם.

## בדיקת תקינות

```bash
curl https://spoken-api.<your-subdomain>.workers.dev/api/health
curl https://spoken-api.<your-subdomain>.workers.dev/api/state
```

## מה כל endpoint עושה

| נתיב | מי יכול | מה עושה |
|---|---|---|
| `GET /api/health` | כולם | בדיקת חיים |
| `POST /api/auth/register` | כולם | הרשמה `{username, password}`; `אלחי` מקבל owner |
| `POST /api/auth/login` | כולם | התחברות, מחזיר token ל-30 יום |
| `GET /api/me` | מחובר | `{username, role, permissions}` |
| `GET /api/state` | כולם (אורח מותר) | מופע, משתתפים, התראה אחרונה; למחובר גם `myRsvp` ו-`me`; סיכום RSVP למנהלים; `managers` לבעלים בלבד |
| `PUT /api/show` | `editShow` | עדכון מופע; שינוי תאריך מאפס ליינאפ, יוצר התראה ושולח Push לכל הנרשמים |
| `PUT /api/participants` | `editParticipants` | החלפת רשימת המשתתפים המלאה |
| `POST /api/participants/me/media` | מחובר | העלאת תמונת פרופיל/סרטון של עצמך ל-R2 (multipart: `kind`, `title`, `file`) |
| `GET /media/<key>` | כולם | הגשת קובץ מ-R2 עם cache ארוך |
| `POST /api/rsvp` | מחובר | אישור הגעה `{choice: audience/reader/not-coming}` להתראה האחרונה |
| `GET /api/push/vapid-public-key` | כולם | המפתח הציבורי להפעלת התראות בדפדפן |
| `POST /api/push/subscribe` | מחובר | שמירת מנוי Push של המכשיר |
| `DELETE /api/push/subscribe` | מחובר | ביטול מנוי Push לפי `endpoint` |
| `PUT /api/managers` | owner בלבד | מינוי מנהלים והרשאות אישיות; מנהל שעדיין לא נרשם יוכל להשלים הרשמה עם אותו שם |
| `POST /api/auditions` | כולם | שליחת טופס אודישנים עם בדיקת טלפון ישראלי |

## הערות

- סיסמאות נשמרות כ-PBKDF2-SHA256 עם salt (100,000 סבבים), לא כטקסט.
- מנוי Push שמחזיר 404/410 נמחק אוטומטית בשליחה הבאה.
- CORS פתוח רק ל-`https://spoken-il.netlify.app` ול-localhost לפיתוח
  (משנים ב-`ALLOWED_ORIGIN` ב-`wrangler.toml`).
- בדיקות: `npm test` מתיקיית `server/`.
