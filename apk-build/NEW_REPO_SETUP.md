# MISKAT WIRE Version 4.5 (V4.5) — Complete Chat Bug Fix, Database Security & Release APK গাইড

## ১. V4.5-এ যা যা স্থায়ীভাবে সমাধান করা হয়েছে
1. **Critical Chat Privacy Isolation**:
   - ক্যানোনিকাল `conversationId` (`dm:<sortedIdA>__<sortedIdB>` / `group:<groupId>`) যুক্ত ও স্টার্টআপে অটো-অডিট/রিপেয়ার।
   - অ্যাকাউন্ট সুইচ করলে পুরোনো WebSocket তাৎক্ষণিকভাবে বন্ধ (`4002`) এবং অ্যাপের সব ইনবক্স/চ্যাট/কন্টাক্ট/নোটিফিকেশন স্টেট সম্পূর্ণ রিসেট হয়।
   - `sendToUser`, `message:new`, `message:updated`, রিঅ্যাকশন, পিন, স্টার, ডিলিট, ব্যাকআপ রিস্টোর এবং IndexedDB মিররে কঠোর অংশগ্রহণকারী (`senderId`/`receiverId`/group member) যাচাই যুক্ত।
2. **Message Disappearing Bug Fix**:
   - প্রতিটি মেসেজ ক্রিয়েশন, এডিট, ডিলিট, রিঅ্যাকশন, স্টার, পিন ও ক্লিয়ার এখন **synchronous atomic `persistNow()`** + রোলিং `.bak` ব্যাকআপ দিয়ে সরাসরি ডিস্কে সংরক্ষিত হয়।
   - ডাটাবেস ফাইল ক্ষতিগ্রস্ত হলে অটো-রিকভারি `.bak` ফাইল থেকে লোড হয়।
   - লোকাল আউটবক্স মার্জ (`mergeWithLocalOutbox`) চালু থাকায় থ্রেড রিফ্রেশ, অফলাইন/রিকানেক্ট বা সাময়িক `401`/`404`/`5xx` এররে মেসেজ কখনো উধাও হবে না।
3. **Black Screen Recovery**:
   - পুরো অ্যাপ ও সক্রিয় চ্যাট থ্রেড দুটোতেই ব্র্যান্ডেড React `ErrorBoundary` যুক্ত।
   - গ্লোবাল `unhandledrejection` গার্ড ও সেশন-চেক ১০ সেকেন্ডের সেফটি টাইমআউট যুক্ত।
4. **সব পুরোনো ফিচার অক্ষত**:
   - Bangladesh SIM ভেরিফিকেশন (`+880 13–19`) ও Fake নম্বর ব্লকিং।
   - Admin Panel-Only OTP (`01618071324` → **Settings → Admin Panel → লগইন OTP রিকোয়েস্ট**)।
   - **Settings → Game**-এর ভেতরে Online Multiplayer Ludo Game।
   - Permanent Account-Based Contact Save, In-App TikTok, Biometric Chat Lock, Voice/Video Call, Exact Last Seen, Notifications, `/privacy`, `/terms`।

## ২. AI Studio-তে অ্যাপ Publish করুন
1. AI Studio-র উপরের ডানদিকের **Publish** বাটনে ক্লিক করে নতুন **V4.5** ভার্সনটি লাইভ করুন।
2. লাইভ সার্ভার URL: `https://mishkat-bd-8900.ai.studio`

## ৩. নতুন GitHub Repository সেটআপ
1. GitHub-এ **New repository** → নাম দিন যেমন `miskat-wire-v4-5` → **Create repository**।
2. AI Studio থেকে সম্পূর্ণ Source Code Push/Sync করুন।
3. `.github/workflows/build-apk.yml` না থাকলে `apk-build/build-android-apk.yml` ফাইলের কনটেন্ট কপি করে ম্যানুয়ালি কমিট করুন।

## ৪. (ঐচ্ছিক) Release Signing Keystore Secrets
GitHub Repo → **Settings → Secrets and variables → Actions**:
- `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`
*(না দিলেও Workflow নিরাপদ temporary keystore তৈরি করে signed, installable APK বানাবে।)*

## ৫. (ঐচ্ছিক) Background Push Notification (FCM)
- GitHub Secret `GOOGLE_SERVICES_JSON`: `com.miskatwire.chat`-এর `google-services.json`।

## ৬. MISKAT WIRE v4.5 Signed Release APK Build ও Download
1. GitHub Repo → **Actions** ট্যাব → **Build MISKAT WIRE APK v4.5 (Release)**।
2. **Run workflow** ক্লিক করুন (URL: `https://mishkat-bd-8900.ai.studio`)।
3. সফল হলে **Artifacts** থেকে **`MISKAT-WIRE-v4.5-Release-APK`** ডাউনলোড ও unzip করুন।
4. ভেতরে পাবেন: **`MISKAT-WIRE-v4.5-release.apk`** (`versionName: 4.5`, `versionCode: 451+`)।

## ৭. রিলিজ-পূর্ব ১০-পয়েন্ট QA চেকলিস্ট
1. ২টি আলাদা অ্যাকাউন্টে (A ও B) রিয়েল-টাইম DM ও Seen/Delivered যাচাই।
2. ৩য় অ্যাকাউন্ট (C) দিয়ে A–B এর কোনো মেসেজ, ইনবক্স বা রিঅ্যাকশন দেখা/বদলানো যাচ্ছে না তা যাচাই।
3. অ্যাপ বন্ধ করে আবার খুলে মেসেজ অক্ষত আছে কিনা যাচাই।
4. চ্যাট থেকে বের হয়ে আবার ঢুকে মেসেজ অক্ষত আছে কিনা যাচাই।
5. নেটওয়ার্ক অফলাইন/অনলাইন করে পেন্ডিং মেসেজ ডেলিভারি যাচাই।
6. অ্যাকাউন্ট সুইচ (A ↔ B) করে পুরোনো চ্যাট স্ক্রিনে থেকে যাচ্ছে না তা যাচাই।
7. ব্ল্যাক স্ক্রিন না হয়ে এরর হলে রিকভারি স্ক্রিন আসছে কিনা যাচাই।
8. BD SIM ভেরিফিকেশন ও Admin Panel-Only OTP (`01618071324`) যাচাই।
9. `Settings → Game` Online Ludo, Permanent Contacts ও TikTok ইন-অ্যাপ যাচাই।
10. Voice/Video Call, Notifications, Biometric Chat Lock, `/privacy` ও `/terms` যাচাই।
