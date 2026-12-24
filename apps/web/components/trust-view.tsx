
"use client";

import "../app/trust.css";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { useI18n } from "@/context/i18n-context";
import { TrustDetails } from "./trust-details";

const content = {
    en: {
        eyebrow: "RENTORA • TRUST & SAFETY",
        title: "Trust starts with transparency.",
        description: "Understand our listing guidelines, moderation process and how to stay safe.",
        sections: [
            {
                title: "Listing guidelines",
                text: "Listings should contain accurate details, appropriate photographs and truthful prices. Misleading, fraudulent or duplicate listings may be rejected.",
            },
            {
                title: "Listing moderation",
                text: "Listings can be pending review, approved, rejected or archived. Approval does not guarantee the accuracy of information supplied by an owner.",
            },
            {
                title: "Privacy",
                text: "Rentora uses account and listing information to provide its services. A detailed privacy policy covering data processing, retention and user rights is being prepared.",
            },
            {
                title: "Safety and reporting",
                text: "Avoid sending advance payments without verifying the property and the person offering it. Report suspicious listings or behavior to our support team.",
            },
        ],
        support: "Contact support",
    },
    ru: {
        eyebrow: "RENTORA • ДОВЕРИЕ И БЕЗОПАСНОСТЬ",
        title: "Доверие начинается с прозрачности.",
        description: "Узнайте о правилах объявлений, модерации и безопасном использовании Rentora.",
        sections: [
            {
                title: "Правила объявлений",
                text: "Указывайте достоверные характеристики, фотографии и цены. Недостоверные, мошеннические и повторяющиеся объявления могут быть отклонены.",
            },
            {
                title: "Модерация",
                text: "Объявление может ожидать проверки, быть одобренным, отклонённым или архивным. Одобрение не гарантирует достоверность информации владельца.",
            },
            {
                title: "Конфиденциальность",
                text: "Rentora использует данные аккаунтов и объявлений для работы сервиса. Подробная политика обработки данных, сроков хранения и прав пользователей находится в подготовке.",
            },
            {
                title: "Безопасность и жалобы",
                text: "Не отправляйте предоплату, пока не проверите объект и его владельца. Сообщайте о подозрительных объявлениях и действиях в поддержку.",
            },
        ],
        support: "Связаться с поддержкой",
    },
    am: {
        eyebrow: "RENTORA • ՎՍՏԱՀՈՒԹՅՈՒՆ ԵՎ ԱՆՎՏԱՆԳՈՒԹՅՈՒՆ",
        title: "Վստահությունը սկսվում է թափանցիկությունից։",
        description: "Ծանոթացեք հայտարարությունների կանոններին, ստուգման գործընթացին և անվտանգության խորհուրդներին։",
        sections: [
            {
                title: "Հայտարարությունների կանոններ",
                text: "Ներկայացրեք գույքի ճշգրիտ տվյալներ, իրական լուսանկարներ և ճիշտ գներ։ Ապակողմնորոշող, կեղծ կամ կրկնվող հայտարարությունները կարող են մերժվել։",
            },
            {
                title: "Հայտարարությունների ստուգում",
                text: "Հայտարարությունը կարող է սպասել ստուգման, հաստատվել, մերժվել կամ տեղափոխվել արխիվ։ Հաստատումը չի երաշխավորում սեփականատիրոջ տրամադրած տվյալների ճշգրտությունը։",
            },
            {
                title: "Գաղտնիություն",
                text: "Rentora-ն օգտագործում է հաշիվների և հայտարարությունների տվյալները ծառայության աշխատանքի համար։ Տվյալների մշակման, պահպանման ժամկետների և օգտատերերի իրավունքների մանրամասն քաղաքականությունը պատրաստման փուլում է։",
            },
            {
                title: "Անվտանգություն և բողոքներ",
                text: "Մի կատարեք կանխավճար՝ առանց գույքն ու այն առաջարկող անձին ստուգելու։ Կասկածելի հայտարարությունների մասին տեղեկացրեք աջակցության թիմին։",
            },
        ],
        support: "Կապվել աջակցության հետ",
    },
};

export function TrustView() {
    const { locale } = useI18n();
    const language = locale === "ru" || locale === "am" ? locale : "en";
    const copy = content[language];

    return (
        <main className="trust-page">
            <div className="trust-page__container">
                <header className="trust-page__hero">
                    <span className="trust-page__eyebrow">{copy.eyebrow}</span>
                    <h1>{copy.title}</h1>
                    <p>{copy.description}</p>
                    <div className="trust-page__hero-art" aria-hidden="true">
                        <div className="trust-page__shield"><ShieldCheck size={76} strokeWidth={1.25} /></div>
                    </div>
                </header>

                <div className="trust-page__grid">
                    {copy.sections.map((section, index) => (
                        <section className="trust-page__card" key={index}>
                            <span className="trust-page__number">
                                {String(index + 1).padStart(2, "0")}
                            </span>
                            <h2>{section.title}</h2>
                            <p>{section.text}</p>
                        </section>
                    ))}
                </div>

                <TrustDetails summaries={copy.sections.map((section) => section.text)} supportLabel={copy.support} />

                <div className="trust-page__contact">
                    <Link href="/support">{copy.support} →</Link>
                </div>
            </div>
        </main>
    );
}
