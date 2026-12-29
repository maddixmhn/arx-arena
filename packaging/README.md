# ARX Arena packages

A stable tag such as `v1.2.3` runs the package workflow. It uploads the
`arena-release` artifact to Actions. It has no release write permission.
Update RELEASE.md in English before tagging. Extract the artifact and use
its notes and individual files for the GitHub release. Keep the filenames.
A zipped Actions artifact alone cannot trigger an update.

The Android job needs ANDROID_KEYSTORE_BASE64, ANDROID_STORE_PASSWORD,
ANDROID_KEY_ALIAS and ANDROID_KEY_PASSWORD. Keep the same signing identity
for upgrades. This workflow leaves Windows and macOS unsigned. Decide on
code signing and Apple notarization before distribution.

The live chart starts from local files. Market calls use the hosted Arena API.
The app checks the latest public GitHub release at startup. A missing digest,
an unavailable service or an older version leaves the chart alone. GitHub's
SHA-256 detects a damaged download. It cannot protect against someone who
controls the release. The system opens the checked package after consent.
Archive users extract it themselves. No package manager runs in the background.

For another app, change the repository in update.js and both native URL checks,
the identifiers, icons, staging routes, package names and release notes together.
Keep the tag version and Android version code in order. The code allocates
three decimal digits each to the minor and patch numbers.

Run `npm test` from the repository root. To exercise the prompt with a demo
release, run `node packaging/stage.mjs v1.0.0 arena.deb` and then
`node packaging/preview.mjs <chrome> <existing-output-directory>`.
The preview simulates the native installer. Test real upgrades on each target
before publishing.

## بسته‌های آرنا

با ثبت برچسبی مثل `v1.2.3`، گیت‌هاب بسته‌ها را می‌سازد و در فایل
`arena-release` در بخش Actions می‌گذارد. انتشار خودکار انجام نمی‌شود.
پیش از برچسب‌گذاری، متن انگلیسی RELEASE.md را به‌روز کنید. برای انتشار،
فایل فشرده را باز کنید و بسته‌ها را جداگانه با همان نام‌ها بارگذاری کنید.

برای اندروید چهار مقدار محرمانهٔ بخش انگلیسی لازم است. برای نسخه‌های بعدی
همان امضا را نگه دارید. فایل‌های ویندوز و مک امضا نمی‌شوند. پیش از توزیع،
دربارهٔ امضای آن‌ها و تأیید اپل تصمیم بگیرید.

نمودار از فایل‌های محلی و داده‌های بازار از سرویس آنلاین آرنا می‌آید.
برنامه هنگام شروع، آخرین انتشار عمومی گیت‌هاب را بررسی می‌کند. اگر نسخه
جدید نباشد، سرویس در دسترس نباشد یا مقدار SHA-256 موجود نباشد، اعلانی
نمی‌بینید. پس از موافقت شما، برنامه فایل را دریافت و بررسی می‌کند و آن را
با سیستم‌عامل باز می‌کند. فایل فشرده را خودتان باز کنید. بررسی فایل خرابی
دانلود را نشان می‌دهد. اگر حساب ناشر در اختیار فرد دیگری باشد، این بررسی
برای اطمینان از اصالت فایل کافی نیست.

برای برنامه‌ای دیگر، نشانی مخزن را در کد جاوااسکریپت و هر دو بخش بومی
تغییر دهید. شناسه‌ها، نشان، مسیرها، نام بسته‌ها و متن انتشار را هم هماهنگ کنید.
در کد نسخهٔ اندروید برای هر یک از دو بخش آخر نسخه سه رقم در نظر گرفته شده است.

دستورهای آزمون بالا را از ریشهٔ مخزن اجرا کنید. پیش‌نمایش، نصب را شبیه‌سازی
می‌کند. پیش از انتشار، ارتقای واقعی را روی هر سیستم‌عامل آزمایش کنید.
