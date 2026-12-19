# توافق PHP 8.3
التاريخ: 2026-12-19؛ الفرع `fix/php83-compatibility`؛ الأساس main `7be36c9`. لا دمج قبل اعتماد المالك.

## السبب
تضبط استضافة 20i المشتركة إصدار PHP على مستوى الحساب كله ولا تخصصه لكل نطاق فرعي، ورفع الحساب إلى PHP 8.4 يؤثر على المشاريع الأخرى. المطلوب تشغيل نبراس على PHP 8.3 دون حذف أي وظيفة أو تصميم أو ميزة أو تبسيطها، مع الاحتفاظ بـ Laravel 12.

## التشخيص
- كان `composer.json` يتطلب `php ^8.4`، وكان ملف القفل يحوي 9 مكونات من Symfony 8 تتطلب `>=8.4.1`. لا توجد حزمة أخرى في الإنتاج أو التطوير تتطلب 8.4.
- مصدر هذه المكونات أن Laravel 12 وCarbon و`web-auth/webauthn-lib` (عبر `laravel/passkeys`) و`tijsverkoyen/css-to-inline-styles` تقبل Symfony 7 أو 8، فاختار Composer الإصدار 8 لأن بيئة التطوير كانت PHP 8.4.
- مكتبات التطوير والاختبار متوافقة أصلاً: Pest 4.7.8 وpest-plugin-laravel 4.1.0 وPint 1.33.0 (`^8.3`)، وPHPUnit 12.5.33 (`>=8.3`)، وParatest 7.20.0 (`~8.3 || ~8.4 || ~8.5`)، وLarastan 3.16.0 (`^8.2`).

## التعديلات
| الملف | التعديل |
|---|---|
| `composer.json` | `php ^8.3`، و`config.platform.php = 8.3.0`؛ أي `composer update` يختار حزماً تعمل على أي إصدار 8.3 حتى لو نُفذ على PHP أحدث |
| `composer.lock` | 9 مكونات Symfony من 8.x إلى أحدث 7.4 LTS، وتحديثات طفيفة متوافقة (الجدول التالي)؛ `platform-overrides` = 8.3.0 |
| `phpstan.neon` | `phpVersion: 80300` لتحليل الكود وفق PHP 8.3 حتى لو شُغّل على 8.4 |
| `routes/web.php` | رمز تحقق الإدارة: `PASSWORD_BCRYPT` بتكلفة 12 صراحةً بدلاً من `PASSWORD_DEFAULT` (انظر مراجعة الكود) |
| `tests/Feature/FoundationTest.php` | تأكيد أن تجزئة رمز الإدارة bcrypt بتكلفة 12 على أي إصدار PHP |
| README، دليل النشر، قرارات المالك، CHANGELOG | تحديث المتطلب إلى PHP 8.3 وتعليمات 20i |

لا تغييرات في الواجهات أو قاعدة البيانات أو الترحيلات أو حزم npm.

## الحزم التي تغيرت
| الحزمة | قبل | بعد | PHP قبل | PHP بعد |
|---|---|---|---|---|
| `symfony/clock` | v8.2.0 | v7.4.21 | >=8.4.1 | >=8.2 |
| `symfony/css-selector` | v8.2.1 | v7.4.26 | >=8.4.1 | >=8.2 |
| `symfony/event-dispatcher` | v8.2.1 | v7.4.17 | >=8.4.1 | >=8.2 |
| `symfony/property-access` | v8.2.2 | v7.4.27 | >=8.4.1 | >=8.2 |
| `symfony/property-info` | v8.2.2 | v7.4.27 | >=8.4.1 | >=8.2 |
| `symfony/serializer` | v8.1.15 | v7.4.27 | >=8.4.1 | >=8.2 |
| `symfony/string` | v8.2.2 | v7.4.27 | >=8.4.1 | >=8.2 |
| `symfony/translation` | v8.1.15 | v7.4.27 | >=8.4.1 | >=8.2 |
| `symfony/type-info` | v8.2.1 | v7.4.26 | >=8.4.1 | >=8.2 |
| `laravel/passkeys` | v0.3.0 | v0.3.1 | ^8.2 | ^8.2 |
| `nesbot/carbon` | 3.15.2 | 3.16.0 | ^8.1 | ^8.1 |
| `league/commonmark` | 2.10.14 | 2.10.15 | ^7.4 \|\| ^8.0 | ^7.4 \|\| ^8.0 |

بقيت دون تغيير: Laravel 12.77.0 (أحدث 12.x)، Inertia Laravel 2.0.28 (أحدث 2.x)، Fortify 1.45.0، Pest 4.7.8 (أحدث 4.x؛ Pest 5 يتطلب PHP ^8.4)، PHPUnit 12.5.33 (يتوفر 12.5.50، لكن Pest 4.7.8 يمنع ما بعد 12.5.33). أظهر `composer outdated --minor-only` أن كل الحزم المباشرة في أحدث إصدار متوافق، وأن الاستثناء الوحيد بين الحزم غير المباشرة هو PHPUnit للسبب السابق.

## مراجعة الكود
- فحص صياغة كل ملفات PHP المتتبعة (93 ملفاً) بـ `php -l` على PHP 8.3.38: لا أخطاء. هذا يلتقط صياغة 8.4 مثل property hooks وasymmetric visibility و`new Foo()->bar()`.
- بحث عن واجهات 8.4: `array_find/any/all`، `mb_trim`، `mb_ucfirst`، `bcround`، `request_parse_body`، `Dom\*`، `BcMath\Number`، `RoundingMode`، `#[\Deprecated]`، lazy objects، `DateTime::createFromTimestamp`… لا استخدام. أما `Pdo\Mysql` في `config/database.php` فلا يُقرأ إلا عند `PHP_VERSION_ID >= 80500`، فهو آمن على 8.3.
- PHPStan (المستوى 5 مع Larastan و`phpVersion: 80300`): لا أخطاء.
- اختلافات السلوك بين 8.3 و8.4:
  - رفع PHP 8.4 تكلفة `PASSWORD_DEFAULT` من 10 إلى 12، فكان رمز تحقق الإدارة سيُجزّأ بتكلفة 10 على 8.3. ثُبتت التكلفة 12 صراحةً للحفاظ على مستوى الحماية نفسه. `password_verify` يقرأ التكلفة من التجزئة، فلا يتغير التحقق.
  - `round()` في `FollowupController` يُستخدم لعرض الوقت المتوقع بخانة عشرية واحدة، وليس لتغيير خوارزمية 8.4 أثر عملي عليه.
  - كلمات مرور المستخدمين تُجزّأ عبر Laravel وفق `BCRYPT_ROUNDS`، فلا تتأثر بإصدار PHP.

## نتائج الفحص
البيئة: Windows 11، و**PHP 8.3.38 NTS x64** (نسخة windows.php.net الرسمية، طابقت SHA-256 المنشور)، وMySQL 8.4.13، وNode 24.24.0، وComposer 2.10.2، وChromium 158 (Playwright build 1254).

| الفحص | النتيجة على PHP 8.3.38 |
|---|---|
| `composer update` و`install` دون `--ignore-platform-reqs` | نجاح |
| `composer check-platform-reqs --lock --no-dev` | 16/16 متطلباً ناجحاً |
| `php -l` | 93/93 |
| Pest | 51 ناجحاً، و3 متجاوزة اختيارياً (اختبار التوسع)، 374 assertion |
| التوسع `NEBRAS_SCALE=1` على 100/1k/5k مستخدم | 3 ناجحة، 75 assertion |
| `tests/room-races.php` (تزامن الاعتماد والقبول) | `["200","409"]` و`count=1` للحالتين |
| PHPStan | لا أخطاء |
| Pint | نجاح |
| Vitest | 6/6 |
| ESLint وPrettier | نجاح |
| `npm run build` (vue-tsc وVite) | نجاح |
| Playwright على خادم PHP 8.3 | التشغيل الكامل: 24/24 (‏20 foundation/rooms، و1 learning، و2 communication/followup، و1 release). وعلى الـ commit النهائي: J20 وJ01–J17 ناجحة قبل أن يوقف النظام التشغيل لنقص الذاكرة، ثم J24 (release) ناجح وحده. الرحلات الثلاث التي تستخدم رمز الإدارة المعدَّل (J20 وrooms وJ24) نجحت على الـ commit النهائي |
| تثبيت إنتاجي نظيف (`--no-dev --optimize-autoloader`) | 0 حزم تطوير؛ `artisan optimize` نجح (config/events/routes/views)؛ `/up` و`/` و`/join` و`/login` و`/contact` و`/forgot-password` ‏200، و`/hub` و`/admin` ‏302، والمسار غير الموجود 404؛ لا سجلات أخطاء |
| PHP 8.4.29 (بيئة التطوير المحلية) | Pest ‏51 ناجحاً/374، وPHPStan بلا أخطاء |

المقارنة مع خط NB-05 على PHP 8.4: كان 51 اختباراً و370 assertion، والزيادة 4 من تأكيد تجزئة رمز الإدارة. وبقي Playwright عند 24، والتوسع عند 3 اختبارات و75 assertion.

## الأمان
- `composer audit` (الكل، و`--no-dev`، و`--locked`): لا تحذيرات أمنية، ولا حزم مهجورة.
- `npm audit` و`npm audit --omit=dev`: لا ثغرات (لم تتغير حزم npm).
- نتيجة الأداتين لا تضمن انعدام الثغرات.

## القيود المتبقية
1. **Laravel 12**: انتهت إصلاحات الأخطاء في 13 أغسطس 2026، وتنتهي الإصلاحات الأمنية في **24 فبراير 2027** (بعد نحو شهرين). Laravel 13 يتطلب PHP ^8.3، فالترقية ممكنة على الاستضافة نفسها، لكنها مهمة منفصلة تحتاج قرار المالك.
2. **PHP 8.3**: انتهى الدعم النشط في 31 ديسمبر 2025، والدعم الأمني حتى **31 ديسمبر 2027**. يُنصح بالانتقال إلى 8.4 (دعم أمني حتى 31 ديسمبر 2028) عندما تسمح الاستضافة: حدّث `config.platform.php` ثم نفّذ `composer update`.
3. ما دام `config.platform.php = 8.3.0` فستبقى مكونات Symfony على 7.4 LTS، وسيبقى Pest على 4.x (Pest 5 يتطلب 8.4)، وPHPUnit على 12.5.33 الذي يقيده Pest.
4. الفحص جرى محلياً على Windows لا على خادم 20i. يلزم على الخادم قبل النشر: `php -v` و`php -m` للويب وCLI معاً، و`composer check-platform-reqs --no-dev`، والتأكد من الملحقات المطلوبة في دليل النشر، ومن السماح بـ `proc_open` (يستخدمه `nebras:backup` لتشغيل mysqldump) وبـ `disk_free_space` (لوحة التشغيل).
5. يتوقع Playwright 1.66 بناء Chromium رقم 1259، واستُخدم البناء المثبت 1254 (Chromium 158) عبر `CLOUD_CHROME` الذي يدعمه `playwright.config.ts`. لقطات الشاشة التي تعيد الاختبارات توليدها لم تُضمَّن في الفرع لأنها تختلف باختلاف البيئة. راجعتُ نماذج منها يدوياً، فجاء اتجاه RTL والخطوط والبيانات مطابقاً. التقاط الصفحة الكاملة `05-central-overview` يُقصّ في هذه البيئة عند 1340px، والنتيجة مطابقة بايتاً ببايت عند تشغيل الرحلة نفسها على خادم PHP 8.4.29، فالسبب بيئة المتصفح المحلية وليس إصدار PHP. أما J18 وJ19 وlearning وcommunication/followup فلم تُعَد على الـ commit النهائي بعد إيقاف التشغيل، وهي لا تمر بالكود المعدَّل، وقد نجحت في التشغيل الكامل على PHP 8.3.
6. بيئة التطوير المحلية (`local.ps1` و`.local/runtime/php`، وكلاهما خارج Git) ما زالت على PHP 8.4. أضيفت بيئة PHP 8.3.38 في `.local/runtime/php83` (خارج Git) للتحقق. ولأن `config.platform` يساوي 8.3.0، فأي تحديث على 8.4 سيختار حزماً متوافقة مع 8.3. لمطابقة الإنتاج محلياً يمكن توجيه `local.ps1` إلى `php83`، وهذا قرار للمالك.
7. `APP_KEY` فارغ في `.env` المحلي، فشُغّلت الاختبارات وPHPStan بمفتاح مؤقت عبر متغيرات البيئة دون تعديل `.env`.

## التراجع
أعد ملفات هذا الفرع (revert)، ثم نفّذ `composer install` على PHP 8.4 لاستعادة القفل السابق. لا ترحيلات ولا تغييرات على البيانات.

## إعادة الفحص على PHP 8.3
```sh
composer install
composer check-platform-reqs --lock --no-dev
composer audit
vendor/bin/pest
NEBRAS_SCALE=1 vendor/bin/pest tests/Feature/ReleaseScaleTest.php
DB_DATABASE=nebras_test php tests/room-races.php
vendor/bin/phpstan analyse --memory-limit=768M
vendor/bin/pint --test
npm run lint && npm test && npm run build
```
تُشغَّل اختبارات Playwright كما في README، مع `php` في PATH يشير إلى PHP 8.3.
