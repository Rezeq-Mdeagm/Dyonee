import type { Locale } from "@dyonee/core";

export interface PrivacyText { title: string; updated: string; intro: string; sections: { title: string; body: string[] }[] }

export const PRIVACY_EMAIL = "dyonee.app@gmail.com";

/** Kept out of the shared texts, so the app and the other pages don't have to load it. */
export const PRIVACY: Record<Locale, PrivacyText> = {
  en: {
    title: "Privacy policy",
    updated: "Last updated: December 24, 2026",
    intro: "This page explains what Dyonee (the website and the Android app) keeps about you, why, and what you can do about it.",
    sections: [
      { title: "What we keep", body: [
        "Your sign-in: your email address and, if you use a password, a scrambled form of it that nobody can read.",
        "What you enter: accounts, the names, phone numbers, email addresses and photos of your customers or of people you owe, debts, payments, notes and reminders.",
        "Who did what: when several people share an account, changes are listed with the person who made them.",
        "Technical records, such as the internet address and type of device used, which our providers keep for a short time to run the service and stop abuse.",
      ] },
      { title: "If you sign in with Google", body: [
        "Google gives us your name, email address and profile picture. We use them only to sign you in and to recognize your account. We don't get your Google password, and we don't ask for access to your Gmail, contacts, files or anything else in your Google account.",
        "We don't sell this information, use it for advertising, or pass it on, except to the providers below that run Dyonee for us.",
      ] },
      { title: "Your phone", body: [
        "The app asks before it uses your phone's contacts, camera, photos or notifications. Contacts are used to fill in a customer you choose; your address book is not copied to us. Fingerprint or face unlock is done by your phone, and we never receive it.",
      ] },
      { title: "What we use it for", body: [
        "Only to run Dyonee: to show your debts, remind you, share an account with the people you invite, keep backups, fix problems and answer you. There are no ads, and we don't sell your information.",
      ] },
      { title: "Who can see it", body: [
        "You, and the people you share an account with.",
        "Dyonee's administrator can open accounts to give support, fix problems and stop abuse.",
        "Companies that run parts of Dyonee for us: Supabase (database and sign-in, on servers in Japan), Vercel (website), GitHub (backups), Google (sign-in) and, for notifications, Expo and Google. This means your information can be stored outside your country.",
        "When you send a reminder by WhatsApp or SMS, it leaves from your own phone or WhatsApp, under their rules.",
        "The authorities, only if the law requires it.",
      ] },
      { title: "How long we keep it", body: [
        "As long as you use your account. Deleted customers and debts stay in the trash for 30 days, so you can put them back, and are then removed. Backups are kept for 30 days.",
      ] },
      { title: "Your choices", body: [
        "You can correct your information in the app, and remove a whole account with its customers and debts under Settings.",
        "To delete your sign-in as well, or to ask what we keep about you, write to us. If a shop entered your details in Dyonee, you can ask the shop, or us, to correct or remove them.",
        "You can take back Dyonee's access to your Google account at any time in your Google account's settings.",
      ] },
      { title: "Security", body: [
        "The connection is encrypted, and the database only lets people open accounts they belong to. No system is perfectly safe, so use a strong password and lock your phone.",
      ] },
      { title: "Changes and contact", body: [
        "If this policy changes, the new version will be on this page with a new date. Questions or requests:",
      ] },
    ],
  },
  ar: {
    title: "سياسة الخصوصية",
    updated: "آخر تحديث: 24 ديسمبر 2026",
    intro: "توضح هذه الصفحة ما تحتفظ به ديوني (الموقع وتطبيق أندرويد) من معلومات عنك، ولماذا، وما الذي يمكنك فعله بشأنها.",
    sections: [
      { title: "ما الذي نحتفظ به", body: [
        "بيانات الدخول: بريدك الإلكتروني، وإن كنت تستخدم كلمة مرور فنحفظها بشكل مشفّر لا يستطيع أحد قراءته.",
        "ما تُدخله أنت: الحسابات، وأسماء زبائنك أو من تدين لهم وأرقام هواتفهم وبريدهم الإلكتروني وصورهم، والديون والدفعات والملاحظات والتذكيرات.",
        "من فعل ماذا: عندما يتشارك عدة أشخاص حساباً واحداً، تظهر التغييرات مع اسم من قام بها.",
        "سجلات تقنية، مثل عنوان الإنترنت ونوع الجهاز، يحتفظ بها مزودو الخدمة لفترة قصيرة لتشغيل الخدمة ومنع إساءة الاستخدام.",
      ] },
      { title: "إذا سجّلت الدخول عبر Google", body: [
        "تعطينا Google اسمك وبريدك الإلكتروني وصورة ملفك الشخصي. نستخدمها فقط لتسجيل دخولك والتعرّف على حسابك. لا تصلنا كلمة مرور Google، ولا نطلب الوصول إلى بريد Gmail أو جهات الاتصال أو الملفات أو أي شيء آخر في حسابك لدى Google.",
        "لا نبيع هذه المعلومات ولا نستخدمها للإعلانات ولا ننقلها إلى أحد، إلا إلى المزودين المذكورين أدناه الذين يشغّلون ديوني لصالحنا.",
      ] },
      { title: "هاتفك", body: [
        "يستأذنك التطبيق قبل استخدام جهات الاتصال أو الكاميرا أو الصور أو الإشعارات. تُستخدم جهات الاتصال لتعبئة بيانات زبون تختاره أنت، ولا يُنسخ دفتر عناوينك إلينا. فتح القفل بالبصمة أو الوجه يتم في هاتفك ولا يصلنا أبداً.",
      ] },
      { title: "لماذا نستخدمها", body: [
        "لتشغيل ديوني فقط: لعرض ديونك، وتذكيرك، ومشاركة الحساب مع من تدعوهم، وحفظ نسخ احتياطية، وإصلاح المشاكل، والرد عليك. لا توجد إعلانات، ولا نبيع معلوماتك.",
      ] },
      { title: "من يستطيع رؤيتها", body: [
        "أنت ومن تشاركهم الحساب.",
        "يستطيع مدير ديوني فتح الحسابات لتقديم الدعم وإصلاح المشاكل ومنع إساءة الاستخدام.",
        "شركات تشغّل أجزاء من ديوني لصالحنا: Supabase (قاعدة البيانات وتسجيل الدخول، على خوادم في اليابان)، وVercel (الموقع)، وGitHub (النسخ الاحتياطية)، وGoogle (تسجيل الدخول)، وللإشعارات Expo وGoogle. هذا يعني أن معلوماتك قد تُحفظ خارج بلدك.",
        "عندما ترسل تذكيراً عبر واتساب أو رسالة SMS، فإنه يُرسل من هاتفك أو من واتساب لديك ووفق قواعدهما.",
        "الجهات الرسمية، فقط إذا ألزمنا القانون بذلك.",
      ] },
      { title: "كم من الوقت نحتفظ بها", body: [
        "ما دمت تستخدم حسابك. يبقى الزبائن والديون المحذوفة في سلة المهملات 30 يوماً لتتمكن من استرجاعها، ثم تُزال. وتُحفظ النسخ الاحتياطية 30 يوماً.",
      ] },
      { title: "خياراتك", body: [
        "يمكنك تصحيح معلوماتك في التطبيق، وإزالة حساب كامل مع زبائنه وديونه من الإعدادات.",
        "لحذف بيانات دخولك أيضاً، أو لمعرفة ما نحتفظ به عنك، راسلنا. وإذا أدخل متجر بياناتك في ديوني، يمكنك أن تطلب من المتجر أو منا تصحيحها أو إزالتها.",
        "يمكنك إلغاء وصول ديوني إلى حسابك لدى Google في أي وقت من إعدادات حساب Google.",
      ] },
      { title: "الأمان", body: [
        "الاتصال مشفّر، وقاعدة البيانات لا تسمح لأحد بفتح إلا الحسابات التي ينتمي إليها. لا يوجد نظام آمن تماماً، لذا استخدم كلمة مرور قوية واقفل هاتفك.",
      ] },
      { title: "التغييرات والتواصل", body: [
        "إذا تغيّرت هذه السياسة، ستظهر النسخة الجديدة في هذه الصفحة بتاريخ جديد. للأسئلة والطلبات:",
      ] },
    ],
  },
  he: {
    title: "מדיניות פרטיות",
    updated: "עודכן לאחרונה: 24 בדצמבר 2026",
    intro: "העמוד הזה מסביר מה Dyonee (האתר ואפליקציית האנדרואיד) שומרת עליכם, למה, ומה אפשר לעשות בנוגע לזה.",
    sections: [
      { title: "מה אנחנו שומרים", body: [
        "פרטי הכניסה: כתובת האימייל, ואם אתם משתמשים בסיסמה, גרסה מוצפנת שלה שאיש אינו יכול לקרוא.",
        "מה שאתם מזינים: חשבונות, שמות, מספרי טלפון, כתובות אימייל ותמונות של לקוחות או של מי שאתם חייבים לו, חובות, תשלומים, הערות ותזכורות.",
        "מי עשה מה: כשכמה אנשים חולקים חשבון, השינויים מוצגים עם שם מי שביצע אותם.",
        "רישומים טכניים, כמו כתובת האינטרנט וסוג המכשיר, שהספקים שלנו שומרים לזמן קצר כדי להפעיל את השירות ולמנוע שימוש לרעה.",
      ] },
      { title: "אם נכנסים עם Google", body: [
        "Google מעבירה לנו את השם, כתובת האימייל ותמונת הפרופיל. אנחנו משתמשים בהם רק כדי להכניס אתכם ולזהות את החשבון. איננו מקבלים את סיסמת Google, ואיננו מבקשים גישה ל-Gmail, לאנשי הקשר, לקבצים או לכל דבר אחר בחשבון Google.",
        "איננו מוכרים את המידע הזה, לא משתמשים בו לפרסום ולא מעבירים אותו הלאה, מלבד לספקים שלמטה שמפעילים את Dyonee עבורנו.",
      ] },
      { title: "הטלפון שלכם", body: [
        "האפליקציה מבקשת רשות לפני שימוש באנשי הקשר, במצלמה, בתמונות או בהתראות. אנשי הקשר משמשים למילוי פרטי לקוח שבחרתם, וספר הכתובות אינו מועתק אלינו. פתיחה בטביעת אצבע או בזיהוי פנים נעשית בטלפון, ולעולם אינה מגיעה אלינו.",
      ] },
      { title: "למה המידע משמש", body: [
        "רק להפעלת Dyonee: להציג את החובות, להזכיר, לשתף חשבון עם מי שהזמנתם, לשמור גיבויים, לתקן תקלות ולענות לכם. אין פרסומות, ואיננו מוכרים את המידע שלכם.",
      ] },
      { title: "מי יכול לראות אותו", body: [
        "אתם, ומי שאתם חולקים איתו חשבון.",
        "מנהל Dyonee יכול לפתוח חשבונות כדי לתת תמיכה, לתקן תקלות ולמנוע שימוש לרעה.",
        "חברות שמפעילות עבורנו חלקים מ-Dyonee: Supabase (מסד הנתונים והכניסה, בשרתים ביפן), Vercel (האתר), GitHub (גיבויים), Google (כניסה), ולהתראות Expo ו-Google. לכן המידע עשוי להישמר מחוץ למדינה שלכם.",
        "כששולחים תזכורת ב-WhatsApp או ב-SMS, היא יוצאת מהטלפון או מה-WhatsApp שלכם, לפי הכללים שלהם.",
        "הרשויות, רק אם החוק מחייב זאת.",
      ] },
      { title: "כמה זמן אנחנו שומרים", body: [
        "כל עוד אתם משתמשים בחשבון. לקוחות וחובות שנמחקו נשארים בפח 30 יום, כדי שאפשר יהיה לשחזר אותם, ואז מוסרים. גיבויים נשמרים 30 יום.",
      ] },
      { title: "הבחירות שלכם", body: [
        "אפשר לתקן את המידע באפליקציה, ולהסיר חשבון שלם עם הלקוחות והחובות שלו בהגדרות.",
        "כדי למחוק גם את פרטי הכניסה, או לשאול מה אנחנו שומרים עליכם, כתבו לנו. אם חנות הזינה את הפרטים שלכם ב-Dyonee, אפשר לבקש מהחנות או מאיתנו לתקן או להסיר אותם.",
        "אפשר לבטל את הגישה של Dyonee לחשבון Google בכל עת בהגדרות חשבון Google.",
      ] },
      { title: "אבטחה", body: [
        "החיבור מוצפן, ומסד הנתונים מאפשר לכל אחד לפתוח רק חשבונות שהוא שייך אליהם. אין מערכת בטוחה לגמרי, לכן השתמשו בסיסמה חזקה ונעלו את הטלפון.",
      ] },
      { title: "שינויים ויצירת קשר", body: [
        "אם המדיניות תשתנה, הגרסה החדשה תופיע בעמוד הזה עם תאריך חדש. לשאלות ולבקשות:",
      ] },
    ],
  },
  ru: {
    title: "Политика конфиденциальности",
    updated: "Обновлено: 24 декабря 2026 г.",
    intro: "Здесь описано, что Dyonee (сайт и приложение для Android) хранит о вас, зачем и что вы можете с этим сделать.",
    sections: [
      { title: "Что мы храним", body: [
        "Данные для входа: адрес электронной почты и, если вы используете пароль, его зашифрованный вид, который никто не может прочитать.",
        "То, что вы вводите: счета, имена, телефоны, адреса почты и фотографии клиентов или тех, кому вы должны, долги, платежи, заметки и напоминания.",
        "Кто что сделал: если счётом пользуются несколько человек, изменения показаны с именем того, кто их внёс.",
        "Технические записи, например интернет-адрес и тип устройства: наши поставщики недолго хранят их для работы сервиса и защиты от злоупотреблений.",
      ] },
      { title: "Если вы входите через Google", body: [
        "Google передаёт нам ваше имя, адрес почты и фото профиля. Они нужны только для входа и чтобы узнать ваш аккаунт. Мы не получаем пароль Google и не просим доступ к Gmail, контактам, файлам или чему-либо ещё в вашем аккаунте Google.",
        "Мы не продаём эти данные, не используем их для рекламы и никому не передаём, кроме перечисленных ниже поставщиков, которые обеспечивают работу Dyonee.",
      ] },
      { title: "Ваш телефон", body: [
        "Приложение спрашивает разрешение, прежде чем использовать контакты, камеру, фото или уведомления. Контакты нужны, чтобы заполнить данные выбранного вами клиента; адресная книга к нам не копируется. Отпечаток пальца или лицо проверяет сам телефон, мы их никогда не получаем.",
      ] },
      { title: "Для чего мы это используем", body: [
        "Только для работы Dyonee: показывать долги, напоминать, давать доступ приглашённым вами людям, делать резервные копии, исправлять ошибки и отвечать вам. Рекламы нет, и мы не продаём ваши данные.",
      ] },
      { title: "Кто это видит", body: [
        "Вы и люди, с которыми вы делите счёт.",
        "Администратор Dyonee может открывать счета, чтобы помочь вам, исправить ошибку или остановить злоупотребление.",
        "Компании, которые обеспечивают работу Dyonee: Supabase (база данных и вход, серверы в Японии), Vercel (сайт), GitHub (резервные копии), Google (вход), а для уведомлений Expo и Google. Поэтому данные могут храниться за пределами вашей страны.",
        "Напоминания через WhatsApp или SMS уходят с вашего телефона или из вашего WhatsApp и подчиняются их правилам.",
        "Государственные органы, только если этого требует закон.",
      ] },
      { title: "Сколько мы храним данные", body: [
        "Пока вы пользуетесь аккаунтом. Удалённые клиенты и долги 30 дней лежат в корзине, чтобы их можно было вернуть, а затем удаляются. Резервные копии хранятся 30 дней.",
      ] },
      { title: "Что вы можете сделать", body: [
        "Исправить данные можно в приложении, а удалить весь счёт с клиентами и долгами в настройках.",
        "Чтобы удалить и данные для входа или узнать, что мы о вас храним, напишите нам. Если ваши данные внёс в Dyonee магазин, попросите магазин или нас исправить или удалить их.",
        "Отозвать доступ Dyonee к аккаунту Google можно в любое время в настройках аккаунта Google.",
      ] },
      { title: "Безопасность", body: [
        "Соединение зашифровано, а база данных открывает людям только те счета, к которым у них есть доступ. Полностью безопасных систем не бывает, поэтому выберите надёжный пароль и блокируйте телефон.",
      ] },
      { title: "Изменения и связь", body: [
        "Если политика изменится, новая версия появится на этой странице с новой датой. Вопросы и просьбы:",
      ] },
    ],
  },
};
