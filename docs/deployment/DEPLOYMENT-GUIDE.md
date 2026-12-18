# دليل نشر نبراس — v0.5.0 (مرشح، لا نشر بدون اعتماد المالك)
## المتطلبات
PHP ^8.4 (اختُبر 8.4)، Laravel ^12، Composer 2، MySQL 8.4 مختبَر؛ MariaDB غير مختبَر لهذه المرحلة. ملحقات ctype, curl, dom, fileinfo, filter, hash, mbstring, openssl, pcre, PDO/pdo_mysql, session, tokenizer, xml, intl, zip، وmysqldump مطابق للخادم. Node 24 وnpm للبناء؛ لا يلزم Node عند رفع build حديث من بيئة بناء مستقلة. HTTPS إلزامي؛ SMTP حقيقي، cron كل دقيقة، عامل طوابير دائم، مجلد تخزين خاص قابل للكتابة، مساحة للبيانات والمرفقات ونسخها. لا تُعلن سعة إنتاج قبل القياس.
## تركيب جديد
1. بعد اعتماد المالك أنشئ نطاقاً فرعياً تجريبياً وSSL. أشر DocumentRoot إلى `public/` فقط، ولا تنقل Laravel كاملًا إلى مجلد عام. امنع الوصول إلى .env و.git وstorage.
2. أنشئ قاعدة MySQL منفصلة utf8mb4 ومستخدماً خاصاً بها بصلاحيات مقتصرة على القاعدة. لا تستخدم root في التطبيق.
3. اجلب commit المعتمد، لا فرعاً متغيراً. نفّذ `composer install --no-dev --prefer-dist --optimize-autoloader`، ثم `npm ci && npm run build` في بيئة البناء؛ انقل public/build إن لم تتوفر Node في الخادم.
4. انسخ .env.example إلى .env خارج public. APP_ENV=production، APP_DEBUG=false، APP_URL=https://النطاق، SESSION_SECURE_COOKIE=true، SESSION_ENCRYPT=true، DB_*، MAIL_MAILER=smtp وMAIL_* مناسبة؛ CACHE_STORE=database، QUEUE_CONNECTION=database، FILESYSTEM_DISK=local. اضبط LOG_LEVEL=warning. احفظ الأسرار خارج Git.
5. عند التركيب الجديد فقط `php artisan key:generate`؛ لا تغيّر المفتاح عند التحديث أو الاستعادة. احفظ المفتاح مشفراً في مخزن أسرار منفصل.
6. `php artisan migrate --force` بعد تأكيد القاعدة. لا تستخدم migrate:fresh أو seeders التجريبية. اضبط ملكية storage وbootstrap/cache لمستخدم PHP، لا 777. لا تربط private بالويب، ولا تنشئ storage:link إلا إذا دعت الحاجة لملفات public المسموح بها.
7. سجّل الحساب الإداري ببريد المالك، وثّقه عبر البريد، ثم `php artisan nebras:admin owner@example.com` مع البريد الفعلي. اختبر OTP.
8. `php artisan optimize` ثم اختبر /up عامة بلا أسرار ولوحة التشغيل الداخلية. شغّل `php artisan queue:work --sleep=3 --tries=3 --timeout=90` تحت Supervisor/systemd؛ راقب failed_jobs. Cron: `* * * * * cd /path/to/app && php artisan schedule:run >> /dev/null 2>&1`. نبضة العامل والمجدول تحتاج تحقق حداثتها.
9. أرسل بريد اختبار حقيقي للتفعيل والاستعادة والدعوات. تحقق من SSL وcookies ورفض طلبات الوصول غير المصرح. اختبر الرحلات من حسابات اختبار خاصة؛ راجع [UAT](../reports/UAT-CHECKLIST.md).
10. نفّذ نسخة احتياطية بعد وضع الصيانة وإيقاف العامل وفق دليل النسخ، واختبر استعادة معزولة. راقب المساحة وسجل الأخطاء؛ لا تسجل أسرار البريد أو request bodies.
## الاستضافة المشتركة مقابل VPS
الاستضافة المشتركة تحتاج DocumentRoot مخصصاً، PHP CLI بنفس الإصدار، Cron وعامل طابور دائم أو بديل مستضاف موثوق مع إشراف؛ إذا لم تسمح بذلك أو بقاعدة معزولة ونسخ خارجية، لا تعتمدها للإنتاج. على VPS استخدم PHP-FPM وخادم ويب مع TLS، مدير عمليات للعامل وCron منفصل، تحديث أمان ومراقبة؛ لا تعرض MySQL للعامة.
## التحديث والتراجع
أوقف الطلبات الكتابية والعمال تحت الصيانة؛ خذ نسخة موثقة وحدد commit سابقاً. جرّب الترحيلات على نسخة منعزلة قبل النشر. انشر commit الجديد ثم vendor/build، migrate --force، optimize، queue:restart، شغّل العمال واختبر ثم up. عند خلل، اوقف الكتابة، استعد الكود وملفات القاعدة والمرفقات من نقطة متسقة في قاعدة جديدة؛ لا تستعمل down إذا كان يفقد بيانات NB-05. أعد التطبيق للتشغيل بعد الاختبار فقط. النسخة قبل التحديث لا تشمل الكتابات اللاحقة؛ ناقش RPO مع المالك.
