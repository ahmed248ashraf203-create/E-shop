import { Link } from "../context/RouterContext";
import { useStore } from "../context/store-state";

const pages: Record<string, { en: string; ar: string; note: string }> = {
  "/about": { en: "About Rovanda", ar: "عن روفاندا", note: "Add the approved Rovanda brand story here." },
  "/contact": { en: "Contact us", ar: "تواصلي معنا", note: "Add the verified customer service email, phone, and working hours here." },
  "/shipping": { en: "Shipping & delivery", ar: "الشحن والتوصيل", note: "Add the current delivery areas, fees, and estimated delivery times from WooCommerce settings." },
  "/returns": { en: "Returns & refunds", ar: "الاستبدال والاسترجاع", note: "Add the approved return window, eligibility rules, and refund process here." },
  "/privacy": { en: "Privacy policy", ar: "سياسة الخصوصية", note: "Add the legally approved privacy policy and data handling details here." },
  "/terms": { en: "Terms & conditions", ar: "الشروط والأحكام", note: "Add the approved terms of sale and use here." },
  "/faq": { en: "Frequently asked questions", ar: "الأسئلة الشائعة", note: "Add customer support answers based on Rovanda's confirmed policies here." },
};

function PrivacyContent({ language }: { language: "en" | "ar" }) {
  if (language === "ar") return <>
    <p>قد لا يعمل الموقع بالشكل الصحيح.</p>
    <h2>كيف نستخدم المعلومات التي نجمعها</h2>
    <p>تجمع روفاندا المعلومات الشخصية للمستخدمين وتستخدمها للأغراض التالية:</p>
    <ul>
      <li><b>تحسين خدمة العملاء:</b> تساعدنا معلوماتك على الرد بفاعلية أكبر على طلبات خدمة العملاء واحتياجات الدعم.</li>
      <li><b>تخصيص تجربة المستخدم:</b> قد نستخدم المعلومات المجمعة لفهم كيفية استخدام المستخدمين للخدمات والموارد المتاحة على الموقع.</li>
      <li><b>تحسين الموقع:</b> نعمل باستمرار على تحسين الموقع بناءً على المعلومات والملاحظات التي نتلقاها.</li>
      <li><b>معالجة الطلبات:</b> نستخدم المعلومات التي تقدمها عند الطلب لتقديم الخدمة المرتبطة به، ولا نشاركها مع أطراف خارجية إلا بالقدر اللازم لتقديم الخدمة.</li>
      <li><b>إدارة محتوى الموقع والعروض والاستبيانات:</b> لإرسال معلومات وافق المستخدم على تلقيها حول موضوعات قد تهمه.</li>
      <li><b>إرسال رسائل البريد الإلكتروني:</b> يُستخدم البريد الإلكتروني المقدم لمعالجة الطلب لإرسال معلومات وتحديثات تخص الطلب، والرد على الاستفسارات. إذا اشترك المستخدم في القائمة البريدية، فقد تصله أخبار وتحديثات ومعلومات عن المنتجات أو الخدمات. ويمكنه إلغاء الاشتراك عبر التعليمات في الرسائل أو بالتواصل معنا.</li>
    </ul>
    <h2>كيف نحمي معلوماتك</h2>
    <p>نتبع ممارسات مناسبة لجمع المعلومات وتخزينها ومعالجتها، ونتخذ تدابير أمنية للحماية من الوصول غير المصرح به إلى المعلومات الشخصية أو تغييرها أو الإفصاح عنها أو إتلافها، بما في ذلك بيانات تسجيل الدخول والمعاملات المخزنة على الموقع.</p>
    <p>تواصل معنا إذا كانت لديك أسئلة حول سياسة الخصوصية أو ممارسات الموقع أو تعاملاتك معنا.</p>
  </>;
  return <>
    <p>Site may not function properly.</p>
    <h2>How we use collected information</h2>
    <p>Rovanda collects and uses Users’ personal information for the following purposes:</p>
    <ul>
      <li><b>To improve customer service.</b> Your information helps us respond more effectively to customer service requests and support needs.</li>
      <li><b>To personalize user experience.</b> We may use information in aggregate to understand how Users use the services and resources provided on our Site.</li>
      <li><b>To improve our Site.</b> We continually work to improve our website based on the information and feedback we receive.</li>
      <li><b>To process transactions.</b> We use information provided when placing an order to provide service for that order. We do not share it with outside parties except as needed to provide the service.</li>
      <li><b>To administer content, promotions, surveys, or other Site features.</b> We may send Users information they agreed to receive about topics we think may interest them.</li>
      <li><b>To send periodic emails.</b> The email address provided for order processing is used for order information and updates, and to respond to inquiries. If a User opts in to our mailing list, they may receive company news, updates, and related product or service information. Users can unsubscribe using the instructions in those emails or contact us.</li>
    </ul>
    <h2>How we protect your information</h2>
    <p>We adopt appropriate data collection, storage, and processing practices and security measures to protect against unauthorized access, alteration, disclosure, or destruction of personal information, usernames, passwords, transaction information, and data stored on our Site.</p>
    <p>If you have questions about this Privacy Policy, the practices of this Site, or your dealings with us, please contact us through the Contact Us page.</p>
  </>;
}

function PolicyContent({ path, language }: { path: string; language: "en" | "ar" }) {
  if (path === "/shipping") return language === "en" ? <><p>Shipping takes 5 to 15 days.</p><p>Delivery is free on orders of EGP 2,000 or more. Otherwise, the shipping cost depends on the governorate and is shown at checkout.</p></> : <><p>مدة الشحن من 5 إلى 15 يوم.</p><p>التوصيل مجاني للطلبات من 2,000 جنيه. وفي غير ذلك، تختلف تكلفة الشحن حسب المحافظة وتظهر عند إتمام الطلب.</p></>;
  if (path === "/returns") return language === "en" ? <><p>You can exchange an order within 14 days.</p><p>You can request a return or refund within 3 days from the date you receive the order.</p></> : <><p>يمكنكِ استبدال الطلب خلال 14 يومًا.</p><p>يمكنكِ طلب الإرجاع أو استرداد المبلغ خلال 3 أيام من تاريخ استلام الطلب.</p></>;
  if (path === "/terms") return language === "en" ? <><h2>Payment</h2><p>Cash on delivery is available now. Online payment will be added later.</p><h2>Shipping</h2><p>Shipping takes 5 to 15 days. Delivery is free on orders of EGP 2,000 or more; otherwise, the cost depends on the governorate and appears at checkout.</p><h2>Exchanges and returns</h2><p>Exchanges are available within 14 days. Return or refund requests must be made within 3 days of receiving the order.</p></> : <><h2>الدفع</h2><p>الدفع عند الاستلام متاح حاليًا، وسيُضاف الدفع أونلاين لاحقًا.</p><h2>الشحن</h2><p>مدة الشحن من 5 إلى 15 يوم. التوصيل مجاني للطلبات من 2,000 جنيه، وإلا فتختلف التكلفة حسب المحافظة وتظهر عند إتمام الطلب.</p><h2>الاستبدال والاسترجاع</h2><p>الاستبدال متاح خلال 14 يومًا. ويجب تقديم طلب الإرجاع أو استرداد المبلغ خلال 3 أيام من استلام الطلب.</p></>;
  if (path === "/faq") return language === "en" ? <><h2>How long does shipping take?</h2><p>Shipping takes 5 to 15 days.</p><h2>Can I exchange my order?</h2><p>Yes, within 14 days.</p><h2>Can I request a return or refund?</h2><p>Yes, within 3 days from receiving the order.</p><h2>How can I pay?</h2><p>Cash on delivery is available now. Online payment will be added later.</p><h2>Is shipping free?</h2><p>Delivery is free on orders of EGP 2,000 or more. Otherwise, the cost depends on the governorate and appears at checkout.</p></> : <><h2>ما مدة الشحن؟</h2><p>مدة الشحن من 5 إلى 15 يوم.</p><h2>هل يمكنني استبدال الطلب؟</h2><p>نعم، خلال 14 يومًا.</p><h2>هل يمكنني طلب الإرجاع أو استرداد المبلغ؟</h2><p>نعم، خلال 3 أيام من استلام الطلب.</p><h2>كيف يمكنني الدفع؟</h2><p>الدفع عند الاستلام متاح حاليًا، وسيُضاف الدفع أونلاين لاحقًا.</p><h2>هل الشحن مجاني؟</h2><p>التوصيل مجاني للطلبات من 2,000 جنيه. وفي غير ذلك، تختلف التكلفة حسب المحافظة وتظهر عند إتمام الطلب.</p></>;
  return <p>{language === "en" ? pages[path].note : "يُرجى إضافة المحتوى المعتمد لهذه الصفحة في إعدادات الموقع."}</p>;
}

export function InfoPage({ path }: { path: string }) {
  const language = useStore().language;
  const page = pages[path];
  return <main className="info-page section-wrap">
    <div className="breadcrumbs"><Link to="/">{language === "en" ? "Home" : "الرئيسية"}</Link><span>/</span><b>{page[language]}</b></div>
    <header><p className="eyebrow">ROVANDA</p><h1>{page[language]}</h1></header>
    <section className="info-page-content">{path === "/privacy" ? <PrivacyContent language={language}/> : ["/shipping", "/returns", "/terms", "/faq"].includes(path) ? <PolicyContent path={path} language={language}/> : <p>{language === "en" ? page.note : "يُرجى إضافة المحتوى المعتمد لهذه الصفحة في إعدادات الموقع."}</p>}</section>
  </main>;
}
