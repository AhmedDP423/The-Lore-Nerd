# مسابقة دحيح اللولي — دليل التشغيل السريع

## أول مرة فقط: تثبيت المتطلبات
لازم يكون عندك [Node.js](https://nodejs.org) متثبت على جهازك (نسخة 18 أو أحدث). لو مش متثبت، نزّله من الموقع وثبّته زي أي برنامج عادي.

## التشغيل (من غير Terminal/CMD)
بعد ما تفك ضغط المشروع:

- **ويندوز**: دبل كليك على ملف **`start.bat`**
- **ماك**: دبل كليك على ملف **`start.command`**
  - لو ظهرت رسالة أمان من macOS أول مرة ("لا يمكن فتحه لأنه من مطوّر غير معروف")، اضغط يمين على الملف → Open، وأكّد مرة واحدة بس، وبعدها هيفتح عادي في كل مرة.
- **Linux**: افتح Terminal في مجلد المشروع واكتب `./start.sh` مرة واحدة بس (أو دبل كليك لو الـfile manager بيدعم ده)

أول مرة هياخد شوية وقت (بيثبت المكتبات المطلوبة). من ثاني مرة، هيفتح المتصفح تلقائيًا خلال ثواني على طول.

**علشان تقفل اللعبة**: ارجع للنافذة السودة (Terminal/CMD) اللي فتحت مع اللعبة واضغط أي زرار، أو اقفلها عادي.

## هل بياناتي (الأسئلة، المساعدين، إلخ) بتتحفظ؟
أيوه، أوتوماتيك، على طول أي تعديل، جوه المتصفح نفسه (`localStorage`). مفيش حفظ يدوي مطلوب، ومفيش حاجة بتتمسح إلا لو دُست بنفسك على زرار **"حذف كل البيانات"** في الأدمن (وتقدر ترجّع عناصر اللعبة الأصلية بزرار **"استعادة عناصر اللعبة"** الأخضر جنبه).

⚠️ ملحوظة مهمة: البيانات دي مرتبطة بالمتصفح والجهاز اللي شغّلت عليه اللعبة (`localStorage`)، لو فتحتها من متصفح أو جهاز تاني هتلاقيها فاضية. عشان كده فيه زرار **"⬇ تصدير نسخة احتياطية"** في الشاشة الرئيسية للأدمن بينزّلك ملف JSON فيه كل حاجة (أسئلة، مساعدين، إعدادات)، وزرار **"⬆ استيراد نسخة احتياطية"** يرجّعها تاني على أي جهاز/متصفح. خد نسخة احتياطية بين وقت وآخر خصوصًا قبل أي تحديث كبير.

## لو حابب تشغّله بالطريقة التقنية العادية
```bash
npm install   # أول مرة بس
npm start     # أو npm run dev
```

## Data & images (important)
When you run the app with `start.bat` (dev server), everything you add in the admin panel is saved as real files inside the project:
- `public/content/` – all game data, split into organized files: `AR_EGY/questions/<region>.json` (one file per region), `AR_EGY/helpers.json`, `AR_EGY/regions.json` (region settings), `AR_EGY/intro-texts.json`, `shared/player-icons.json`, plus a `manifest.json`. (The old single `public/seed-data.json` is still loaded if `content/` doesn't exist.)
- `public/user-images/` – every image you upload.

Commit and push these two folders with the rest of the code, and anyone who opens the app sees your content.

Use the admin button **تصدير إلى ملفات التطبيق** to gather every image/data into these files without duplicates (identical images are stored once, named by their content hash).
