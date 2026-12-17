# نبراس | Nebras Platform

**نتعلّم معاً، ونعلّم بعضنا.**

غرف عربية مجانية لتبادل العلوم والمهارات. يشرف عضو واحد على مادة واحدة في كل غرفة بعد موافقة الإدارة، ويستطيع التعلم في غرف أخرى.

- [خطة المنتج والمهام الخمس واختبارات القبول](docs/PLAN-V1.md)
- [الهوية البصرية ونظام التصميم](docs/DESIGN-SYSTEM.md)

## بدء جلسة تطوير

اقرأ الملفين وآخر تقرير متاح. نفّذ مرحلة واحدة فقط وفق القسمين 10 و12 من الخطة. اختبر في السحابة وارفع الفرع وافتح طلب دمج وأرفق تقريراً. يبقى الدمج لاعتماد المالك.

| المرحلة | الهدف | الحالة |
|---|---|---|
| NB-01 | التأسيس والهوية والحسابات | بانتظار مراجعة المالك |
| NB-02 | الغرف والعضويات | لم تبدأ |
| NB-03 | التعليم والتقييم | لم تبدأ |
| NB-04 | التواصل والمتابعة الذكية | لم تبدأ |
| NB-05 | الإدارة والجودة والنسخة التشغيلية | لم تبدأ |

بعد المرحلة الخامسة تُختبر النسخة محلياً ثم على استضافة بنطاق أو نطاق فرعي مؤقت. لا حاجة إلى تثبيت محلي أثناء المراحل.

## مراجعة NB-01

[تقرير الاختبارات والصور](docs/reports/NB-01.md) · [لوحة المراحل](review/roadmap/index.html) · [الشعار](public/logo.svg)

تُفتح لوحة المراحل كملف HTML من نسخة المستودع. لا تتطلب اتصالاً بالخادم. تُعرض في GitHub كملف مصدر.

### تشغيل بيئة تطوير معزولة

PHP 8.4 مع PDO MySQL وملحقات Laravel وDOM وXML وmbstring وfileinfo وintl، وComposer 2 وNode 24 وMySQL 8.4. أنشئ قواعد مستقلة باسم nebras وnebras_test وnebras_browser. لا تستخدم بيانات تشغيلية في قواعد الاختبار.

```sh
cp .env.example .env
composer install
npm ci
php artisan key:generate
```

اضبط بيانات MySQL في .env وعنوان APP_URL وفق خادم التطوير. أبقِ MAIL_MAILER=log في الاختبار فقط. استخدم عنواناً تجريبياً غير حقيقي. لا تشارك السجل فهو يحوي رموز التفعيل والاستعادة.

```sh
php artisan migrate
npm run build
php artisan serve
```

بعد تفعيل حساب الإدارة نفّذ `php artisan nebras:admin owner@example.com` مع استبدال البريد ببريد الحساب المؤكد. لا توجد بيانات مسؤول افتراضية.

### إعادة الفحص في السحابة

```sh
vendor/bin/pest
vendor/bin/pint --test
vendor/bin/phpstan analyse --memory-limit=768M
npm run lint
npm test
npx playwright install chromium
DB_DATABASE=nebras_browser php artisan migrate
DB_DATABASE=nebras_browser MAIL_MAILER=log APP_URL=http://127.0.0.1:8137 npm run e2e
```

يبدأ Playwright خادم PHP على المنفذ 8137 ويستخدم سجل البريد الافتراضي. ينشئ حساباً إدارياً تجريبياً ويحدّث صور التقرير. خصص له قاعدة فارغة وسجلاً معزولاً. في الجلسة السحابية استُخدم CLOUD_CHROME لمسار Chromium المعزول.
