
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
    ArrowRight, CheckCircle2, ChevronDown, ClipboardCheck, FileText, LifeBuoy,
    LockKeyhole, Search, Send, ShieldAlert, X, XCircle,
} from "lucide-react";
import { useI18n } from "@/context/i18n-context";

type Rule = {
    title: string;
    text: string;
};

type RuleGroup = {
    title: string;
    description: string;
    rules: Rule[];
};

const translations: Record<string, {
    heading: string;
    description: string;
    groups: RuleGroup[];
}> = {
    en: {
        heading: "Explore the rules in detail",
        description: "Select a question to read the relevant guidelines.",
        groups: [
            {
                title: "01 — Listing guidelines",
                description: "What property owners should know before publishing.",
                rules: [
                    {
                        title: "Accurate information",
                        text: "Describe the actual property. Address, city, area, rooms, price and available facilities should be truthful and kept up to date. Do not advertise a property that does not exist or that you are not authorized to offer."
                    },
                    {
                        title: "Photographs",
                        text: "Use images that accurately represent the advertised property. Do not use photographs of unrelated homes or intentionally misleading edits. Avoid uploading documents containing private information."
                    },
                    {
                        title: "Prices and additional costs",
                        text: "State the correct price and currency. Explain significant deposits, fees or additional charges before making an agreement. Do not publish an unrealistically low price to attract inquiries."
                    },
                    {
                        title: "Duplicates and misleading listings",
                        text: "Avoid repeatedly publishing the same property to dominate search results. Do not use false descriptions, misleading locations or fabricated characteristics."
                    },
                    {
                        title: "Owner responsibilities",
                        text: "The person publishing a listing is responsible for keeping it accurate, responding appropriately to inquiries and removing or archiving it when it is no longer available."
                    }
                ]
            },
            {
                title: "02 — Listing moderation",
                description: "How listing statuses and reviews work.",
                rules: [
                    {
                        title: "Pending review",
                        text: "A new listing may remain pending until its publication is reviewed. Pending listings should not be treated as publicly approved."
                    },
                    {
                        title: "Approved listings",
                        text: "An approved listing can appear publicly while its publication and listing statuses permit it. Approval is not a guarantee of ownership, legal status or accuracy."
                    },
                    {
                        title: "Rejected listings",
                        text: "A listing may be rejected because of misleading details, inappropriate content, suspicious activity or a violation of platform rules. Contact support if you believe a decision needs clarification."
                    },
                    {
                        title: "Archived listings",
                        text: "Archived listings are no longer active public offers. Availability and restoration depend on the platform's existing listing rules and account limits."
                    },
                    {
                        title: "Changes after publication",
                        text: "Owners should keep listings accurate after approval. Important changes may require further review under platform policy; do not assume every edit receives an automatic new review."
                    }
                ]
            },
            {
                title: "03 — Privacy and platform terms",
                description: "How your information is used and what to consider.",
                rules: [
                    {
                        title: "Account information",
                        text: "Rentora uses account details such as name, contact information and login credentials to provide account functionality. The exact processing purposes and retention periods must be documented in the final Privacy Policy."
                    },
                    {
                        title: "Public listing information",
                        text: "Details published in an active property listing may be visible to other users. Avoid placing identity documents, private passwords or unnecessary personal information in titles, descriptions or images."
                    },
                    {
                        title: "Messages and communication",
                        text: "Use messages responsibly and avoid sharing financial credentials or security codes. The final Privacy Policy must explain the actual message storage, access and deletion practices."
                    },
                    {
                        title: "Your account and rights",
                        text: "Keep your login credentials secure and contact support about account or personal-data questions. Available deletion and correction rights, procedures and limitations must be defined in the final policy."
                    },
                    {
                        title: "Terms of use",
                        text: "Users should provide accurate information, respect other users and avoid fraudulent or unlawful activity. These guidelines are not a substitute for the formally approved Terms of Service."
                    }
                ]
            },
            {
                title: "04 — Safety and reporting",
                description: "Practical steps to protect yourself.",
                rules: [
                    {
                        title: "Avoid suspicious advance payments",
                        text: "Do not send money simply because someone claims a property is reserved for you. Verify the property, the person offering it and the payment conditions before making financial commitments."
                    },
                    {
                        title: "Check the property",
                        text: "Whenever possible, arrange a safe viewing and verify the property's condition, location and advertised characteristics."
                    },
                    {
                        title: "Protect personal information",
                        text: "Never share passwords, one-time login codes or banking credentials with people contacting you about a listing."
                    },
                    {
                        title: "Report suspicious listings",
                        text: "Use the available reporting or support tools when you encounter misleading descriptions, suspicious payment requests, harassment or suspected fraud."
                    },
                    {
                        title: "Disputes and responsibility",
                        text: "Rentora is a property discovery and communication platform. Users should independently verify the information and terms of any transaction. The platform's legal responsibilities must be set out in its approved terms."
                    }
                ]
            }
        ]
    },
    ru: {
        heading: "Подробные правила Rentora",
        description: "Выберите интересующий вопрос, чтобы узнать больше.",
        groups: [
            {
                title: "01 — Правила объявлений",
                description: "Что необходимо знать перед публикацией недвижимости.",
                rules: [
                    {
                        title: "Достоверность информации",
                        text: "Указывайте реальные характеристики недвижимости: адрес, город, площадь, количество комнат, стоимость и удобства. Нельзя размещать вымышленные объекты или предлагать недвижимость без соответствующих полномочий."
                    },
                    {
                        title: "Фотографии недвижимости",
                        text: "Фотографии должны соответствовать предлагаемому объекту. Не используйте изображения чужой недвижимости или обработку, вводящую пользователей в заблуждение. Не размещайте документы с личными данными."
                    },
                    {
                        title: "Цена и дополнительные расходы",
                        text: "Указывайте действительную цену и валюту. До заключения соглашения сообщайте о существенных залогах, комиссиях и дополнительных платежах. Не используйте ложную низкую цену для привлечения клиентов."
                    },
                    {
                        title: "Дубликаты и ложные объявления",
                        text: "Не публикуйте многократно один и тот же объект ради продвижения в поиске. Запрещается намеренно указывать ложное расположение, характеристики или описание."
                    },
                    {
                        title: "Обязанности владельца",
                        text: "Автор объявления отвечает за актуальность сведений, корректное общение с заинтересованными пользователями и архивирование объявления, если объект больше недоступен."
                    }
                ]
            },
            {
                title: "02 — Модерация объявлений",
                description: "Статусы объявлений и процесс проверки.",
                rules: [
                    {
                        title: "Ожидает проверки — Pending",
                        text: "Новое объявление может находиться на рассмотрении до разрешения публикации. Такой статус не означает, что объявление уже одобрено."
                    },
                    {
                        title: "Одобрено — Approved",
                        text: "Одобренное объявление может отображаться публично при соблюдении действующих статусов публикации и активности. Одобрение не гарантирует право собственности или абсолютную достоверность данных."
                    },
                    {
                        title: "Отклонено — Rejected",
                        text: "Причинами отклонения могут быть недостоверные сведения, неподходящий контент, подозрительная активность или нарушение правил. За разъяснением решения можно обратиться в поддержку."
                    },
                    {
                        title: "В архиве — Archived",
                        text: "Архивное объявление не считается активным публичным предложением. Возможность восстановления зависит от существующих правил платформы и ограничений аккаунта."
                    },
                    {
                        title: "Изменения после одобрения",
                        text: "После публикации владелец должен поддерживать информацию в актуальном состоянии. Существенные изменения могут требовать повторной проверки согласно правилам платформы; не следует считать, что она уже выполняется автоматически."
                    }
                ]
            },
            {
                title: "03 — Конфиденциальность и условия",
                description: "Использование персональных данных и правила сервиса.",
                rules: [
                    {
                        title: "Данные аккаунта",
                        text: "Rentora обрабатывает необходимые для работы аккаунта сведения, включая имя, контактные данные и данные авторизации. Конкретные цели обработки и сроки хранения должны быть закреплены в окончательной Политике конфиденциальности."
                    },
                    {
                        title: "Публичные данные объявлений",
                        text: "Сведения активного объявления могут быть доступны другим пользователям. Не публикуйте документы, пароли и лишние персональные данные в описаниях и фотографиях."
                    },
                    {
                        title: "Сообщения и переписка",
                        text: "Пользуйтесь сообщениями ответственно. Не отправляйте платёжные реквизиты с секретными данными и коды подтверждения. Правила хранения, доступа и удаления переписки должны быть отражены в окончательной политике."
                    },
                    {
                        title: "Аккаунт и персональные данные",
                        text: "Защищайте пароль и обращайтесь в поддержку по вопросам аккаунта и данных. Процедуры исправления и удаления информации, а также применимые ограничения необходимо определить в окончательной политике."
                    },
                    {
                        title: "Условия использования",
                        text: "Пользователи должны предоставлять достоверную информацию, уважать других участников и не совершать мошеннических или незаконных действий. Данный раздел не заменяет официально утверждённые Условия использования."
                    }
                ]
            },
            {
                title: "04 — Безопасность и жалобы",
                description: "Как избежать мошенничества и обратиться за помощью.",
                rules: [
                    {
                        title: "Подозрительная предоплата",
                        text: "Не переводите деньги только на основании обещания забронировать недвижимость. Сначала проверьте объект, личность предлагающего его человека и условия платежа."
                    },
                    {
                        title: "Проверка недвижимости",
                        text: "По возможности лично осмотрите жильё в безопасных условиях и проверьте его расположение, состояние и соответствие описанию."
                    },
                    {
                        title: "Защита личной информации",
                        text: "Никогда не сообщайте другим пользователям пароли, одноразовые коды входа или секретные банковские данные."
                    },
                    {
                        title: "Как пожаловаться",
                        text: "При подозрении на мошенничество, обман, требования подозрительных переводов или оскорбительное поведение используйте доступную функцию жалобы или обращайтесь в поддержку."
                    },
                    {
                        title: "Споры и ответственность",
                        text: "Rentora помогает находить недвижимость и общаться с участниками. Перед сделкой необходимо самостоятельно проверить сведения и условия. Юридические обязанности платформы должны быть определены утверждёнными условиями сервиса."
                    }
                ]
            }
        ]
    },
    am: {
        heading: "Rentora-ի մանրամասն կանոնները",
        description: "Ընտրեք ձեզ հետաքրքրող հարցը՝ մանրամասներին ծանոթանալու համար։",
        groups: [
            {
                title: "01 — Հայտարարությունների կանոններ",
                description: "Ինչ պետք է իմանալ անշարժ գույքի հայտարարություն տեղադրելուց առաջ։",
                rules: [
                    {
                        title: "Տվյալների ճշգրտություն",
                        text: "Նշեք գույքի իրական հասցեն, քաղաքը, մակերեսը, սենյակների քանակը, գինը և հարմարությունները։ Չի թույլատրվում ներկայացնել գոյություն չունեցող գույք կամ առաջարկել այն առանց համապատասխան իրավասության։"
                    },
                    {
                        title: "Լուսանկարներ",
                        text: "Լուսանկարները պետք է համապատասխանեն առաջարկվող գույքին։ Մի օգտագործեք այլ գույքի լուսանկարներ կամ մոլորեցնող փոփոխված պատկերներ։ Մի հրապարակեք անձնական տվյալներ պարունակող փաստաթղթեր։"
                    },
                    {
                        title: "Գին և լրացուցիչ վճարներ",
                        text: "Նշեք իրական գինն ու արժույթը։ Համաձայնություն կնքելուց առաջ տեղեկացրեք էական ավանդների, միջնորդավճարների և լրացուցիչ ծախսերի մասին։ Մի օգտագործեք կեղծ ցածր գին՝ մարդկանց գրավելու նպատակով։"
                    },
                    {
                        title: "Կրկնվող և կեղծ հայտարարություններ",
                        text: "Մի հրապարակեք նույն գույքը բազմիցս՝ որոնման արդյունքներում առավելություն ստանալու համար։ Մի ներկայացրեք կեղծ հասցե, բնութագրեր կամ նկարագրություն։"
                    },
                    {
                        title: "Հայտարարություն տեղադրողի պարտականությունները",
                        text: "Հայտարարություն տեղադրողը պատասխանատու է տվյալների արդիականության, օգտատերերի հետ պատշաճ հաղորդակցության և այլևս անհասանելի գույքի հայտարարությունն արխիվացնելու համար։"
                    }
                ]
            },
            {
                title: "02 — Հայտարարությունների ստուգում",
                description: "Ստուգման ընթացքը և հայտարարությունների կարգավիճակները։",
                rules: [
                    {
                        title: "Սպասում է ստուգման — Pending",
                        text: "Նոր հայտարարությունը կարող է սպասել ստուգման մինչև հրապարակման հաստատումը։ Այս կարգավիճակը չի նշանակում, որ հայտարարությունն արդեն հաստատվել է։"
                    },
                    {
                        title: "Հաստատված — Approved",
                        text: "Հաստատված հայտարարությունը կարող է հրապարակային ցուցադրվել, եթե հրապարակման և ակտիվության կարգավիճակները դա թույլ են տալիս։ Հաստատումը չի երաշխավորում սեփականության իրավունքը կամ տվյալների լիարժեք ճշգրտությունը։"
                    },
                    {
                        title: "Մերժված — Rejected",
                        text: "Հայտարարությունը կարող է մերժվել կեղծ տեղեկությունների, անպատշաճ բովանդակության, կասկածելի գործողությունների կամ կանոնների խախտման պատճառով։ Պարզաբանում ստանալու համար կարող եք դիմել աջակցությանը։"
                    },
                    {
                        title: "Արխիվացված — Archived",
                        text: "Արխիվացված հայտարարությունն այլևս ակտիվ հրապարակային առաջարկ չէ։ Վերականգնման հնարավորությունը կախված է հարթակի գործող կանոններից և հաշվի սահմանափակումներից։"
                    },
                    {
                        title: "Փոփոխություններ հաստատումից հետո",
                        text: "Հրապարակումից հետո անհրաժեշտ է պահպանել տվյալների ճշգրտությունը։ Էական փոփոխությունները կարող են պահանջել նոր ստուգում՝ համաձայն հարթակի կանոնների։ Մի ենթադրեք, որ բոլոր փոփոխություններն արդեն ինքնաբերաբար վերաստուգվում են։"
                    }
                ]
            },
            {
                title: "03 — Գաղտնիություն և օգտագործման պայմաններ",
                description: "Անձնական տվյալների օգտագործումը և հարթակի պայմանները։",
                rules: [
                    {
                        title: "Հաշվի տվյալներ",
                        text: "Rentora-ն հաշվի աշխատանքի համար մշակում է անհրաժեշտ տեղեկություններ, այդ թվում՝ անուն, կոնտակտային տվյալներ և մուտքի տվյալներ։ Մշակման հստակ նպատակներն ու պահպանման ժամկետները պետք է սահմանվեն վերջնական Գաղտնիության քաղաքականությամբ։"
                    },
                    {
                        title: "Հրապարակային հայտարարությունների տվյալներ",
                        text: "Ակտիվ հայտարարության տեղեկությունները կարող են տեսանելի լինել այլ օգտատերերի։ Նկարագրություններում և լուսանկարներում մի հրապարակեք անձը հաստատող փաստաթղթեր, գաղտնաբառեր կամ ավելորդ անձնական տվյալներ։"
                    },
                    {
                        title: "Հաղորդագրություններ և հաղորդակցություն",
                        text: "Հաղորդագրություններից օգտվեք պատասխանատու կերպով։ Մի փոխանցեք գաղտնի բանկային տվյալներ կամ հաստատման կոդեր։ Նամակագրության պահպանման, հասանելիության և հեռացման իրական կարգը պետք է նկարագրվի վերջնական քաղաքականությամբ։"
                    },
                    {
                        title: "Հաշիվ և անձնական տվյալներ",
                        text: "Պահպանեք ձեր գաղտնաբառի անվտանգությունը և տվյալներին առնչվող հարցերով դիմեք աջակցությանը։ Տվյալների ուղղման և հեռացման ընթացակարգերը պետք է սահմանվեն վերջնական քաղաքականությամբ։"
                    },
                    {
                        title: "Օգտագործման պայմաններ",
                        text: "Օգտատերերը պետք է տրամադրեն հավաստի տեղեկություններ, հարգեն մյուս մասնակիցներին և խուսափեն խարդախ կամ անօրինական գործողություններից։ Այս բաժինը չի փոխարինում պաշտոնապես հաստատված Օգտագործման պայմաններին։"
                    }
                ]
            },
            {
                title: "04 — Անվտանգություն և բողոքներ",
                description: "Ինչպես խուսափել խարդախությունից և օգնություն ստանալ։",
                rules: [
                    {
                        title: "Կասկածելի կանխավճարներ",
                        text: "Մի փոխանցեք գումար միայն այն խոստման հիման վրա, որ գույքը ձեզ համար ամրագրված է։ Նախ ստուգեք գույքը, այն առաջարկող անձին և վճարման պայմանները։"
                    },
                    {
                        title: "Գույքի ստուգում",
                        text: "Հնարավորության դեպքում անվտանգ պայմաններում անձամբ այցելեք գույքը և ստուգեք դրա գտնվելու վայրը, վիճակն ու հայտարարության տվյալներին համապատասխանությունը։"
                    },
                    {
                        title: "Անձնական տվյալների պաշտպանություն",
                        text: "Այլ օգտատերերին երբեք մի հայտնեք գաղտնաբառեր, միանգամյա մուտքի կոդեր կամ բանկային գաղտնի տեղեկություններ։"
                    },
                    {
                        title: "Ինչպես ներկայացնել բողոք",
                        text: "Խարդախության, կեղծ տեղեկությունների, կասկածելի վճարման պահանջների կամ վիրավորական վարքագծի դեպքում օգտագործեք բողոքարկման հասանելի գործիքները կամ դիմեք աջակցության թիմին։"
                    },
                    {
                        title: "Վեճեր և պատասխանատվություն",
                        text: "Rentora-ն օգնում է գտնել անշարժ գույք և կապ հաստատել մասնակիցների հետ։ Գործարքից առաջ անհրաժեշտ է ինքնուրույն ստուգել տվյալներն ու պայմանները։ Հարթակի իրավական պարտավորությունները պետք է սահմանվեն հաստատված պայմաններով։"
                    }
                ]
            }
        ]
    }
};

const centerCopy = {
    en: {
        navigation: "Trust topics", search: "Search rules", results: "Search results",
        noResults: "No matching rules. Try a different search.", clear: "Clear search",
        flow: "Listing lifecycle", submitted: "Submission", review: "Review",
        approved: "Publication", rejected: "Rejection",
        supportTitle: "Need help with a safety concern?",
        supportCopy: "Contact Rentora support for questions or to report suspicious activity.",
    },
    ru: {
        navigation: "Разделы центра", search: "Поиск по правилам", results: "Результаты поиска",
        noResults: "Правила не найдены. Попробуйте другой запрос.", clear: "Очистить поиск",
        flow: "Жизненный цикл объявления", submitted: "Отправка", review: "Проверка",
        approved: "Публикация", rejected: "Отклонение",
        supportTitle: "Нужна помощь с вопросом безопасности?",
        supportCopy: "Обратитесь в поддержку Rentora с вопросом или сообщите о подозрительной активности.",
    },
    am: {
        navigation: "Կենտրոնի բաժիններ", search: "Որոնել կանոններում", results: "Որոնման արդյունքներ",
        noResults: "Համապատասխան կանոններ չկան։ Փորձեք այլ հարցում։", clear: "Մաքրել որոնումը",
        flow: "Հայտարարության ընթացքը", submitted: "Ուղարկում", review: "Ստուգում",
        approved: "Հրապարակում", rejected: "Մերժում",
        supportTitle: "Անվտանգության հարցով օգնությո՞ւն է պետք",
        supportCopy: "Հարցերի կամ կասկածելի գործողությունների մասին տեղեկացնելու համար դիմեք Rentora-ի աջակցությանը։",
    },
};

const categoryIcons = [FileText, ClipboardCheck, LockKeyhole, ShieldAlert];
const cleanTitle = (title: string) => title.replace(/^\d+\s*[—–-]\s*/, "");

function TrustCenter({
    groups, language, summaries, supportLabel,
}: {
    groups: RuleGroup[];
    language: keyof typeof centerCopy;
    summaries: string[];
    supportLabel: string;
}) {
    const copy = centerCopy[language];
    const [selected, setSelected] = useState(0);
    const [query, setQuery] = useState("");
    const [openRule, setOpenRule] = useState<string | null>(null);
    const [flowStep, setFlowStep] = useState(1);
    const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const matches = useMemo(() => {
        const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
        return groups.map((group) => group.rules.map((rule, index) => ({ rule, index })).filter(({ rule }) => {
            const haystack = `${cleanTitle(group.title)} ${rule.title} ${rule.text}`.toLocaleLowerCase();
            return words.every((word) => haystack.includes(word));
        }));
    }, [groups, query]);
    const searching = terms.length > 0;
    const visibleGroups = searching
        ? groups.map((_, index) => index).filter((index) => matches[index].length > 0)
        : [selected];
    const flow = [
        { label: copy.submitted, icon: Send, rule: 0 },
        { label: copy.review, icon: ClipboardCheck, rule: 0 },
        { label: copy.approved, icon: CheckCircle2, rule: 1 },
        { label: copy.rejected, icon: XCircle, rule: 2 },
    ];

    return (
        <div className="trust-center">
            <aside className="trust-center__sidebar">
                <nav aria-label={copy.navigation}>
                    {groups.map((group, index) => {
                        const Icon = categoryIcons[index];
                        return (
                            <button
                                type="button" key={group.title}
                                className="trust-center__nav-item"
                                aria-current={!searching && selected === index ? "true" : undefined}
                                onClick={() => { setSelected(index); setQuery(""); setOpenRule(null); setFlowStep(1); }}
                            >
                                <Icon size={19} aria-hidden="true" />
                                <span>{cleanTitle(group.title)}</span>
                                <ArrowRight size={15} aria-hidden="true" />
                            </button>
                        );
                    })}
                </nav>
            </aside>

            <div className="trust-center__main">
                <div className="trust-center__search">
                    <Search size={19} aria-hidden="true" />
                    <input
                        type="search" value={query} placeholder={copy.search} aria-label={copy.search}
                        onChange={(event) => { setQuery(event.target.value); setOpenRule(null); }}
                    />
                    {query && <button type="button" aria-label={copy.clear} onClick={() => { setQuery(""); setOpenRule(null); }}><X size={17} /></button>}
                </div>

                <div className="trust-center__content" key={searching ? "search" : selected}>
                    {searching && <h2 className="trust-center__results-title">{copy.results}</h2>}
                    {visibleGroups.length === 0 && <p className="trust-center__empty" role="status">{copy.noResults}</p>}
                    {visibleGroups.map((groupIndex) => {
                        const group = groups[groupIndex];
                        const rules = searching ? matches[groupIndex] : group.rules.map((rule, index) => ({ rule, index }));
                        return (
                            <section className="trust-center__group" key={group.title}>
                                <header>
                                    <h2>{cleanTitle(group.title)}</h2>
                                    <p>{summaries[groupIndex] ?? group.description}</p>
                                </header>
                                {!searching && groupIndex === 1 && (
                                    <section className="trust-center__flow" aria-label={copy.flow}>
                                        <h3>{copy.flow}</h3>
                                        <div className="trust-center__steps">
                                            {flow.map(({ label, icon: Icon }, index) => (
                                                <button type="button" key={label} aria-pressed={flowStep === index} onClick={() => setFlowStep(index)}>
                                                    <Icon size={17} aria-hidden="true" />{label}
                                                </button>
                                            ))}
                                        </div>
                                        <p aria-live="polite">{group.rules[flow[flowStep].rule].text}</p>
                                    </section>
                                )}
                                <div className="trust-center__rules">
                                    {rules.map(({ rule, index }) => {
                                        const id = `trust-rule-${groupIndex}-${index}`;
                                        const expanded = openRule === id;
                                        return (
                                            <div className="trust-center__rule" key={id} data-open={expanded}>
                                                <button type="button" aria-expanded={expanded} aria-controls={id}
                                                    onClick={() => setOpenRule(expanded ? null : id)}>
                                                    <span>{rule.title}</span><ChevronDown size={18} aria-hidden="true" />
                                                </button>
                                                <div className="trust-center__answer" id={id} aria-hidden={!expanded}>
                                                    <div><p>{rule.text}</p></div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>
                        );
                    })}
                </div>

                <aside className="trust-center__support">
                    <span><LifeBuoy size={23} aria-hidden="true" /></span>
                    <div><h3>{copy.supportTitle}</h3><p>{copy.supportCopy}</p></div>
                    <Link href="/support">{supportLabel}<ArrowRight size={16} aria-hidden="true" /></Link>
                </aside>
            </div>
        </div>
    );
}

export function TrustDetails({ summaries, supportLabel }: { summaries: string[]; supportLabel: string }) {
    const { locale } = useI18n();
    const language = locale === "ru" || locale === "am" ? locale : "en";
    const copy = translations[language];

    return (
        <>
        <TrustCenter groups={copy.groups} language={language} summaries={summaries} supportLabel={supportLabel} />
        <section
            className="trust-details trust-details--legacy"
            aria-labelledby="trust-details-title"
        >
            <div className="trust-details__heading">
                <h2 id="trust-details-title">{copy.heading}</h2>
                <p>{copy.description}</p>
            </div>

            <div className="trust-details__groups">
                {copy.groups.map((group, groupIndex) => (
                    <details
                        className="trust-details__category"
                        key={groupIndex}
                    >
                        <summary className="trust-details__category-summary">
                            <span className="trust-details__category-content">
                                <strong>{group.title}</strong>
                                <span>{group.description}</span>
                            </span>

                            <span
                                className="trust-details__category-arrow"
                                aria-hidden="true"
                            >
                                +
                            </span>
                        </summary>

                        <div className="trust-details__category-body">
                            {group.rules.map((rule, ruleIndex) => (
                                <details
                                    className="trust-details__item"
                                    key={ruleIndex}
                                >
                                    <summary>{rule.title}</summary>

                                    <div className="trust-details__answer">
                                        <p>{rule.text}</p>
                                    </div>
                                </details>
                            ))}
                        </div>
                    </details>
                ))}
            </div>
        </section>
        </>
    );
}


