# الماهر بالقرآن — جامع الإيمان، المزرعة

Monorepo أولي لتطبيق إدارة دورة التحفيظ الأسبوعية، مبني على Express/TypeScript وPrisma، ولوحة Next.js، وتطبيق Flutter.

## المتطلبات المحلية

- Node.js 20+ وnpm
- Docker Desktop لتشغيل PostgreSQL وRedis وMinIO
- Flutter SDK 3.33+ لتشغيل/اختبار تطبيق الهاتف (تم التحقق على 3.41.9)

## تشغيل الخدمات والتطبيقات

1. انسخ `apps/api/.env.example` إلى `apps/api/.env`، واستبدل أسرار JWT بقيم طويلة عشوائية. تعمل أوامر API وPrisma من مجلد الحزمة وتقرأ هذا الملف.
2. شغّل الخدمات: `docker compose up -d`
3. من جذر المشروع: `npm install`
4. أنشئ قاعدة البيانات: `npm run db:migrate -w @al-maher/api -- --name init`
5. أنشئ بيانات العرض: `npm run db:seed -w @al-maher/api`
6. شغّل API وDashboard في نافذتين: `npm run dev:api` و`npm run dev:web`
7. لتطبيق الهاتف (محاكي Android): من `apps/mobile` شغّل `flutter pub get` ثم `flutter run --dart-define=API_BASE_URL=http://10.0.2.2:4000`. على جهاز فعلي استبدل `10.0.2.2` بعنوان IP للحاسوب على الشبكة.

لرفع ملفات الفيديو/الصوت من محاكي أو جهاز فعلي، عيّن `S3_PUBLIC_ENDPOINT` في `apps/api/.env` إلى عنوان MinIO القابل للوصول من ذلك الجهاز، مثل `http://192.168.1.10:9000`؛ اترك `S3_ENDPOINT=http://localhost:9000` لاتصال الخادم الداخلي. أعد تشغيل API بعد التغيير.

Swagger: `http://localhost:4000/docs`. لوحة التحكم: `http://localhost:3000`. MinIO console: `http://localhost:9001`.

## حسابات التطوير

| الدور | اسم المستخدم | كلمة المرور |
|---|---|---|
| Admin | `admin` | `Admin123!` |
| Supervisor | `supervisor` | `Supervisor123!` |
| Student | `student` | `Student123!` |

هذه بيانات تطوير فقط؛ عيّن `SEED_ADMIN_PASSWORD` و`SEED_SUPERVISOR_PASSWORD` و`SEED_STUDENT_PASSWORD` قبل seed في أي بيئة مشتركة.

## الفحوص

- `npm run type-check`
- `npm run lint`
- `npm run test`
- `npm run build`
- من `apps/mobile`: `flutter gen-l10n`, `flutter analyze`، `flutter test`
- اختبار حمل: `k6 run infra/load-tests/api.js`

خدمة الإشعارات تتطلب `FCM_SERVICE_ACCOUNT_JSON`. مواقيت الصلاة تُحسب على الجهاز باستخدام `adhan`؛ يجب اختبار التنبيهات المجدولة على أجهزة Android/iOS حقيقية مع صلاحيات الإشعارات. قاعدة التطبيق تستخدم توقيت `Asia/Damascus`. يتطلب بناء Android تثبيت Android SDK، كما يتطلب بناء iOS جهاز macOS مع Xcode.

## التحديث والتحميل

- صفحة التنزيل الذكية: `http://localhost:3000/download`.
- عيّن `NEXT_PUBLIC_ANDROID_APK_URL` للرابط العام لملف APK قبل نشر لوحة التحكم.
- يمكن لجهاز Android تنزيل APK أو تثبيت PWA؛ ويعرض iOS دليل إضافة التطبيق للشاشة الرئيسية.
- GitHub Actions يبني `app-release.apk` عند Push أو Tag ويرفعه كـ Artifact، وينشئ Release عند Tag.
- لتفعيل Shorebird انسخ `apps/mobile/shorebird.yaml.example` إلى `apps/mobile/shorebird.yaml` واضبط معرّف التطبيق الخاص بك من أسرار CI؛ لا تحفظ الأسرار في المستودع.
