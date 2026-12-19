# نبراس | Nebras Platform

**نتعلّم معاً، ونعلّم بعضنا.**

غرف عربية مجانية لتبادل العلوم والمهارات. يشرف عضو واحد على مادة واحدة في كل غرفة بعد موافقة الإدارة، ويستطيع التعلم في غرف أخرى.

- [خطة المنتج والمهام الخمس واختبارات القبول](docs/PLAN-V1.md)
- [الهوية البصرية ونظام التصميم](docs/DESIGN-SYSTEM.md)

## بدء جلسة تطوير

اقرأ الملفين وآخر تقرير متاح. نفّذ مرحلة واحدة فقط وفق القسمين 10 و12 من الخطة. اختبر في السحابة وارفع الفرع وافتح طلب دمج وأرفق تقريراً. يبقى الدمج لاعتماد المالك.

| المرحلة | الهدف | الحالة |
|---|---|---|
| NB-01 | التأسيس والهوية والحسابات | مكتملة ومدمجة |
| NB-02 | الغرف والعضويات | مكتملة ومدمجة · v0.2.0 |
| NB-03 | التعليم والتقييم | مكتملة ومدمجة · v0.3.0 |
| NB-04 | التواصل والمتابعة الذكية | مكتملة ومدمجة · v0.4.0 |
| NB-05 | الإدارة والجودة والنسخة التشغيلية | مرشح للمراجعة؛ لم يدمج |

بعد المرحلة الخامسة تُختبر النسخة محلياً ثم على استضافة بنطاق أو نطاق فرعي مؤقت. لا حاجة إلى تثبيت محلي أثناء المراحل.

## تقارير المراحل

[NB-04 والاختبارات والصور](docs/reports/NB-04.md) · [NB-03](docs/reports/NB-03.md) · [NB-02](docs/reports/NB-02.md) · [NB-01](docs/reports/NB-01.md) · [لوحة المراحل](review/roadmap/index.html) · [الشعار](public/logo.svg)

تُفتح لوحة المراحل كملف HTML من نسخة المستودع. لا تتطلب اتصالاً بالخادم. تُعرض في GitHub كملف مصدر.

### تشغيل بيئة تطوير معزولة

PHP 8.3 (الحد الأدنى `^8.3`؛ تُحَل اعتماديات Composer على منصة PHP 8.3.0 عبر `config.platform`، انظر [تقرير توافق PHP 8.3](docs/reports/PHP83-COMPATIBILITY.md)) مع PDO MySQL وملحقات Laravel وDOM وXML وmbstring وfileinfo وintl، وComposer 2 وNode 24 وMySQL 8.4. أنشئ قواعد مستقلة باسم nebras وnebras_test وnebras_browser. لا تستخدم بيانات تشغيلية في قواعد الاختبار.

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
export NEBRAS_DEMO_PASSWORD="$(openssl rand -hex 12)"
export DB_DATABASE=nebras_browser MAIL_MAILER=log APP_URL=http://127.0.0.1:8137
php artisan migrate:fresh --seed --seeder=RoomsDemoSeeder
npm run e2e -- foundation rooms
php artisan migrate:fresh --seed --seeder=RoomsDemoSeeder
npm run e2e -- learning
php artisan migrate:fresh --seed --seeder=RoomsDemoSeeder
npm run e2e -- communication followup
```

يبدأ Playwright خادم PHP على المنفذ 8137 ويستخدم سجل البريد الافتراضي. تنفذ رحلة الدعوة عامل طابور Laravel داخل الاختبار. ينشئ حساباً إدارياً تجريبياً ويحدّث صور التقرير. خصص قاعدة فارغة وسجلاً معزولاً. أمر migrate:fresh يحذف جداول قاعدة المتصفح التجريبية قبل إعادة تجهيزها. شغّل `php artisan queue:work` في بيئة التطبيق لمعالجة دعوات البريد. في الجلسة السحابية استُخدم CLOUD_CHROME لمسار Chromium المعزول.

اختبار عمليتي اعتماد وقبول متزامنتين بعد تجهيز قاعدة Pest المعزولة بتشغيل `DB_DATABASE=nebras_test php tests/room-races.php`.

يجهّز اختبار التدريس غرفة تجريبية إضافية فقط عند تشغيل Playwright على قاعدة المتصفح. اضبط توقيت الخادم على UTC. تتطلب مرفقات التطبيقات ضبط حد PHP لرفع الملفات إلى 5 ميغابايت على الأقل وحد طلب POST أكبر من ذلك.

يفحص الأمر `php artisan nebras:followup` دورات متابعة الغرف، وهو مجدول يوميًا في Laravel. في الاستضافة اربط `php artisan schedule:run` بمهام Cron ضمن تجهيز NB-05.

## NB-05

[تقرير المرحلة](docs/reports/NB-05.md) · [دليل النشر](docs/deployment/DEPLOYMENT-GUIDE.md) · [جاهزية MVP](docs/reports/MVP-READINESS.md) · [معرض الواجهات الحقيقي](review/gallery/index.html)

لتجربة الإدارة الجديدة في قاعدة المتصفح **المعزولة فقط**، بعد ضبط متغيرات الاختبار أعلاه، نفّذ:

```sh
php artisan migrate:fresh --seed --seeder=ReleaseDemoSeeder
npm run e2e -- release
```

راجع دليل النسخ والاستعادة قبل تنفيذ `php artisan nebras:backup`. لا تُستخدم بيانات التجربة أو أوامر الحذف في الإنتاج.
