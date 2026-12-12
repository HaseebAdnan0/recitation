// Turns message keys into text in one language: safe to import from client and server.

import { createElement, Fragment, type ReactNode } from "react";
import type { Dictionary, Message, MessageKey } from "@/lib/i18n/dictionaries/en";
import { LOCALES, type Locale } from "@/lib/i18n/locales";

/** `count` also picks the plural form. */
export type MessageValues = Record<string, string | number>;

export interface Translator {
  (key: MessageKey, values?: MessageValues): string;
  /** A message with elements, such as links, in place of some of its {values}. */
  rich(key: MessageKey, values: Record<string, ReactNode>): ReactNode;
  locale: Locale;
  number(value: number): string;
  /** A day such as "12 December 2026", in the visitor's time zone when called in the browser. */
  day(date: Date): string;
}

const PLACEHOLDER = /\{(\w+)\}/;

/** Keeps an email or a Latin name in one piece inside right-to-left text. */
const isolate = (text: string) => `\u2068${text}\u2069`;

/** Western digits everywhere, because Node and browsers disagree on the default for Arabic. */
const intlTag = (locale: Locale) => `${locale}-u-nu-latn`;

export function createTranslator(locale: Locale, dictionary: Dictionary): Translator {
  const tag = intlTag(locale);
  const numbers = new Intl.NumberFormat(tag);
  const plurals = new Intl.PluralRules(tag);
  const days = new Intl.DateTimeFormat(tag, { dateStyle: "long" });
  const isRightToLeft = LOCALES[locale].dir === "rtl";

  function template(key: MessageKey, count: unknown): string {
    const message: Message = dictionary[key];
    if (typeof message === "string") return message;
    const form = typeof count === "number" ? plurals.select(count) : "other";
    return message[form] ?? message.other;
  }

  function show(value: string | number): string {
    if (typeof value === "number") return numbers.format(value);
    return isRightToLeft ? isolate(value) : value;
  }

  /** Text and placeholder names in turn: odd entries are names. */
  const pieces = (key: MessageKey, count: unknown) => template(key, count).split(PLACEHOLDER);

  const translate = (key: MessageKey, values: MessageValues = {}) =>
    pieces(key, values.count)
      .map((piece, index) => {
        if (index % 2 === 0) return piece;
        return piece in values ? show(values[piece]) : `{${piece}}`;
      })
      .join("");

  const rich = (key: MessageKey, values: Record<string, ReactNode>) =>
    pieces(key, values.count).map((piece, index) => {
      if (index % 2 === 0) return piece;
      const value = values[piece];
      const isText = typeof value === "string" || typeof value === "number";
      return createElement(Fragment, { key: index }, isText ? show(value) : value);
    });

  return Object.assign(translate, {
    rich,
    locale,
    number: (value: number) => numbers.format(value),
    day: (date: Date) => days.format(date),
  });
}
