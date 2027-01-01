// Words of the Fair play page in English and Persian, kept apart from the page so tests can read them.
export const WORDS = {
  en: { title: 'Fair play', lead: 'Signs that large traders are bending this market against small ones, now. Warnings with a confidence, not proof.', check: 'Check', market: 'Market', frame: 'Bars', reading: 'Reading the book a few times…', none: 'No sign', low: 'Low', medium: 'Medium', high: 'High', protect: 'Protect yourself', limits: 'Limits', intel: 'Hacks, scams and enforcement', watch: 'Coins you watch', show: 'Show', watching: 'You watch', open: 'Open now', missing: 'No answer from', empty: 'Nothing in these days.', lack: 'Not enough data', foot: 'ARX Arena cannot place orders. This is not financial advice.', kinds: { hack: 'Hack', scam: 'Scam', manipulation: 'Manipulation', enforcement: 'Enforcement', warning: 'Warning', status: 'Exchange' } },
  fa: { title: 'بازی عادلانه', lead: 'نشانه‌هایی که معامله‌گرهای بزرگ همین حالا این بازار را به ضرر کوچک‌ها خم می‌کنند. هشدار با درصد اطمینان، نه اثبات.', check: 'بررسی', market: 'بازار', frame: 'کندل', reading: 'دفتر سفارش چند بار خوانده می‌شود…', none: 'نشانه‌ای نیست', low: 'کم', medium: 'متوسط', high: 'زیاد', protect: 'مراقبت از خودت', limits: 'محدودیت', intel: 'هک، کلاهبرداری و پیگرد', watch: 'سکه‌هایی که دنبال می‌کنی', show: 'نمایش', watching: 'دنبالش می‌کنی', open: 'همین حالا باز', missing: 'جوابی نداد:', empty: 'در این روزها چیزی نیست.', lack: 'داده کافی نیست', foot: 'آرس آرنا نمی‌تواند سفارش ثبت کند. این توصیه‌ی مالی نیست.', kinds: { hack: 'هک', scam: 'کلاهبرداری', manipulation: 'دستکاری', enforcement: 'پیگرد', warning: 'هشدار', status: 'صرافی' } },
};

/** One finding as the page shows it. */
export function card(f, w) {
  const lack = f.facts?.enough === false;
  return { name: f.name, level: lack ? w.lack : w[f.level] ?? f.level, width: lack ? 0 : Math.round(f.confidence * 100), found: f.found, why: f.why, counter: f.found ? f.counter : null, limits: f.limits };
}
