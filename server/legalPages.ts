const EFFECTIVE_DATE = 'December 26, 2026';
const CONTACT_EMAIL = 'rahmanmdatikur6766@gmail.com';
const APP_NAME = 'Mishkat Wire Chat';

function renderLegalLayout(params: {
  title: string;
  pagePath: '/privacy' | '/terms';
  eyebrow: string;
  heading: string;
  intro: string;
  bodyHtml: string;
}): string {
  const isPrivacy = params.pagePath === '/privacy';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${params.title} — ${APP_NAME}</title>
  <meta name="description" content="${params.title} for ${APP_NAME}, explaining what data the app collects, how messaging, calls, AI tools, and TikTok integration work, and your choices." />
  <meta name="theme-color" content="#07051A" />
  <link rel="icon" type="image/png" sizes="192x192" href="/pwa-192x192.png?v=2" />
  <style>
    :root {
      color-scheme: dark;
      --bg: #07051a;
      --surface: rgba(16, 13, 39, 0.94);
      --surface-soft: rgba(255, 255, 255, 0.04);
      --border: rgba(148, 163, 184, 0.2);
      --accent: #38bdf8;
      --accent-2: #a78bfa;
      --text: #e2e8f0;
      --muted: #94a3b8;
      --heading: #f8fafc;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background:
        radial-gradient(65% 40% at 15% 0%, rgba(124, 58, 237, 0.22) 0%, transparent 65%),
        radial-gradient(60% 35% at 88% 5%, rgba(56, 189, 248, 0.16) 0%, transparent 65%),
        var(--bg);
      color: var(--text);
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.65;
      min-height: 100vh;
    }
    a {
      color: var(--accent);
      text-decoration: none;
    }
    a:hover { text-decoration: underline; }
    header {
      position: sticky;
      top: 0;
      z-index: 10;
      backdrop-filter: blur(12px);
      background: rgba(7, 5, 26, 0.88);
      border-bottom: 1px solid var(--border);
    }
    .header-inner {
      max-width: 860px;
      margin: 0 auto;
      padding: 14px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      color: var(--heading);
      font-weight: 800;
      font-size: 1rem;
      letter-spacing: -0.01em;
      text-decoration: none;
    }
    .brand:hover { text-decoration: none; opacity: 0.92; }
    .brand img {
      width: 30px;
      height: 30px;
      border-radius: 9px;
      border: 1px solid rgba(167, 139, 250, 0.45);
    }
    nav {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    nav a {
      padding: 6px 12px;
      border-radius: 8px;
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--muted);
      border: 1px solid transparent;
      text-decoration: none;
    }
    nav a:hover {
      color: var(--heading);
      background: var(--surface-soft);
      text-decoration: none;
    }
    nav a.active {
      color: var(--heading);
      background: rgba(124, 58, 237, 0.22);
      border-color: rgba(167, 139, 250, 0.4);
    }
    main {
      max-width: 860px;
      margin: 0 auto;
      padding: 36px 20px 64px;
    }
    .hero {
      padding: 28px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 18px;
      margin-bottom: 24px;
    }
    .eyebrow {
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: var(--accent-2);
      margin: 0 0 8px;
    }
    h1 {
      margin: 0 0 10px;
      font-size: clamp(1.75rem, 4vw, 2.3rem);
      line-height: 1.2;
      color: var(--heading);
      letter-spacing: -0.02em;
    }
    .meta {
      margin: 0 0 14px;
      font-size: 0.85rem;
      color: var(--muted);
    }
    .intro {
      margin: 0;
      font-size: 0.98rem;
      color: var(--text);
    }
    section {
      padding: 22px 26px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      margin-bottom: 16px;
    }
    h2 {
      margin: 0 0 10px;
      font-size: 1.15rem;
      color: var(--heading);
      letter-spacing: -0.01em;
    }
    h3 {
      margin: 16px 0 6px;
      font-size: 0.97rem;
      color: #cbd5e1;
    }
    p { margin: 0 0 10px; font-size: 0.94rem; }
    p:last-child { margin-bottom: 0; }
    ul {
      margin: 6px 0 12px;
      padding-left: 20px;
      font-size: 0.94rem;
    }
    ul:last-child { margin-bottom: 0; }
    li { margin-bottom: 6px; }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.85em;
      padding: 1px 6px;
      border-radius: 6px;
      background: rgba(148, 163, 184, 0.14);
      color: #f1f5f9;
    }
    .callout {
      margin-top: 12px;
      padding: 12px 14px;
      border-radius: 12px;
      border: 1px solid rgba(56, 189, 248, 0.3);
      background: rgba(56, 189, 248, 0.08);
      font-size: 0.9rem;
    }
    footer {
      max-width: 860px;
      margin: 0 auto;
      padding: 0 20px 40px;
      font-size: 0.85rem;
      color: var(--muted);
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .footer-links {
      display: flex;
      gap: 16px;
      flex-wrap: wrap;
    }
    @media (max-width: 560px) {
      main { padding: 20px 14px 48px; }
      .hero, section { padding: 18px; }
    }
  </style>
</head>
<body>
  <header>
    <div class="header-inner">
      <a class="brand" href="/">
        <img src="/pwa-192x192.png?v=2" alt="${APP_NAME}" />
        <span>${APP_NAME}</span>
      </a>
      <nav aria-label="Legal navigation">
        <a href="/privacy"${isPrivacy ? ' class="active"' : ''}>Privacy Policy</a>
        <a href="/terms"${!isPrivacy ? ' class="active"' : ''}>Terms of Service</a>
        <a href="/">Open App</a>
      </nav>
    </div>
  </header>
  <main>
    <div class="hero">
      <p class="eyebrow">${params.eyebrow}</p>
      <h1>${params.heading}</h1>
      <p class="meta">Effective date: ${EFFECTIVE_DATE} &middot; Contact: <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p>
      <p class="intro">${params.intro}</p>
    </div>
    ${params.bodyHtml}
  </main>
  <footer>
    <span>&copy; 2026 ${APP_NAME}. These pages are publicly accessible without signing in.</span>
    <div class="footer-links">
      <a href="/privacy">Privacy Policy</a>
      <a href="/terms">Terms of Service</a>
      <a href="/">Home</a>
    </div>
  </footer>
</body>
</html>`;
}

export function renderPrivacyHtml(): string {
  return renderLegalLayout({
    title: 'Privacy Policy',
    pagePath: '/privacy',
    eyebrow: 'Legal & Privacy',
    heading: 'Privacy Policy',
    intro:
      'This Privacy Policy explains what information Mishkat Wire Chat ("MISKAT WIRE", "we", "our") actually collects, how we use and protect it, how optional TikTok and AI features handle data, and how you can control or delete your information.',
    bodyHtml: `
    <section>
      <h2>1. Account &amp; Authentication Information</h2>
      <p>When you register, sign in, or manage your profile in ${APP_NAME}, we collect and store:</p>
      <ul>
        <li><strong>Profile details:</strong> Bangladeshi phone number (<code>+880...</code>), display name, username, optional bio/about text, optional external links, and profile photo/avatar.</li>
        <li><strong>Security credentials:</strong> Salted and hashed versions of your personal access key, optional two-step verification PIN, and optional app-lock PIN (raw PINs/keys are not stored in plaintext).</li>
        <li><strong>Verification &amp; recovery records:</strong> One-time login OTP and forgot-key reset request entries (hashed OTP, expiration time, and attempt counts). Expired requests are purged periodically.</li>
        <li><strong>Sessions &amp; linked devices:</strong> Session tokens (retained until you explicitly log out or revoke them, up to 10 years), trusted device public keys (JWK), device labels/types (mobile, web, desktop), short-lived device pairing codes (expire after 5 minutes), and chat transfer codes.</li>
      </ul>
    </section>

    <section>
      <h2>2. Messages, Social Features &amp; Uploaded Media</h2>
      <p>To deliver real-time communication features across your devices, we process and store:</p>
      <ul>
        <li><strong>Direct &amp; group messaging:</strong> Text and emoji messages, replies, reactions, edits, deletions, pinned or starred messages, view-once flags, and optional disappearing-message expiration timers.</li>
        <li><strong>Rich message features:</strong> Polls, events, shared contact cards, and static or live location coordinates (only when you explicitly choose to share a location).</li>
        <li><strong>Social spaces:</strong> 24-hour status/stories (including view and reaction metadata, automatically expiring after 24 hours), groups, communities, channels, broadcast lists, saved contact names, blocked users, and abuse reports (reporter ID, reported user ID, reason, and timestamp).</li>
        <li><strong>Uploaded files &amp; media:</strong> Images, videos, voice notes, and documents you upload (up to 25 MB per file), stored on our server under <code>data/uploads/</code> and served through tokenized media links (<code>/api/media/...</code>).</li>
        <li><strong>Preferences:</strong> Privacy settings (Online, Last Seen, Profile Photo, About, Status visibility, Read Receipts, silence unknown callers), notification/ringtone choices, media auto-download and low-data call preferences, chat themes/wallpapers, and custom stickers.</li>
      </ul>
    </section>

    <section>
      <h2>3. Audio/Video Calls, Camera, Microphone &amp; Presence</h2>
      <ul>
        <li><strong>Call history:</strong> Records of 1:1 and group audio/video calls (participants, call type, status such as completed/missed/cancelled, timestamps, duration) and optional call links.</li>
        <li><strong>Camera &amp; microphone access:</strong> Requested only when you actively make or answer a voice/video call, capture media, or record a voice note.</li>
        <li><strong>Real-time transport:</strong> We use WebSockets for signaling and STUN/TURN configuration (<code>/api/rtc/ice-servers</code>) to connect WebRTC calls. Call audio and video streams are transmitted via WebRTC peer connections or configured relay servers and are not recorded by ${APP_NAME}.</li>
        <li><strong>Online status &amp; Last Seen:</strong> Presence, last-seen timestamps, and read receipts are filtered on the server strictly according to your chosen privacy rules (Everyone, My Contacts, Nobody, or Selected People) and block list.</li>
      </ul>
    </section>

    <section>
      <h2>4. Notifications &amp; On-Device Biometric Chat Lock</h2>
      <ul>
        <li><strong>Background push notifications:</strong> If you enable notifications, we store your browser Web Push subscription (endpoint URL, <code>p256dh</code> key, and <code>auth</code> key) and, in the Android app when configured, your Firebase Cloud Messaging (FCM) device token and platform so we can deliver message and call alerts while the app is closed or in the background.</li>
        <li><strong>Biometric &amp; screen-lock security:</strong> Chat Lock on Android invokes your phone's native <code>BiometricPrompt</code> / <code>KeyguardManager</code> (or WebAuthn platform verification on supported browsers). <strong>Your fingerprint, face data, pattern, or device PIN never leaves your device</strong>; the app only receives a pass/fail verification result.</li>
      </ul>
    </section>

    <section>
      <h2>5. TikTok Data &amp; Integration (Settings &rarr; Social Media &rarr; TikTok)</h2>
      <p>${APP_NAME} includes an optional TikTok integration built on official TikTok developer APIs. We only access TikTok account data when you explicitly choose to connect your TikTok account:</p>
      <ul>
        <li><strong>Authentication method:</strong> Official TikTok Login Kit (OAuth 2.0 with PKCE <code>S256</code>) and single-use CSRF state protection using <code>HttpOnly; Secure; SameSite=None</code> cookies (<code>oauth_state_nonce</code> for up to 10 minutes during sign-in, and <code>oauth_session</code> for up to 7 days while connected).</li>
        <li><strong>TikTok permissions (scopes):</strong> We request only the scopes configured by <code>TIKTOK_SCOPES</code>, defaulting to <code>user.info.basic</code>, <code>user.info.profile</code>, <code>user.info.stats</code>, and <code>video.list</code>.</li>
        <li><strong>Profile &amp; video data retrieved:</strong> When authorized, we fetch and display your TikTok profile details (<code>open_id</code>, <code>display_name</code>, <code>avatar_url</code>, <code>bio_description</code>, <code>profile_deep_link</code>, <code>is_verified</code>, <code>follower_count</code>, <code>following_count</code>, <code>likes_count</code>, <code>video_count</code>) and recent video metadata (<code>id</code>, <code>title</code>, <code>video_description</code>, <code>cover_image_url</code>, <code>share_url</code>, <code>duration</code>, <code>create_time</code>, <code>like_count</code>, <code>comment_count</code>, <code>share_count</code>, <code>view_count</code>; up to 20 items per request).</li>
        <li><strong>Token storage:</strong> TikTok access tokens and refresh tokens are kept <strong>only in server-side memory</strong> (bounded TTL session store, up to 7 days) tied to your authenticated ${APP_NAME} account. They are <strong>never</strong> exposed to browser JavaScript, never written to <code>data/mishkat_db.json</code>, and are cleared when the server restarts or when you disconnect.</li>
        <li><strong>Disconnect &amp; revocation:</strong> Selecting <strong>Disconnect</strong> in TikTok settings calls TikTok's official revocation endpoint (<code>https://open.tiktokapis.com/v2/oauth/revoke/</code>), removes your server-side TikTok session tokens, and clears the <code>oauth_session</code> cookie. You can also revoke access anytime in your TikTok app settings under Manage App Permissions.</li>
        <li><strong>Public TikTok video links (oEmbed &amp; player):</strong> If you paste a public <code>https://</code> TikTok link, our server validates the domain against official TikTok hosts (<code>tiktok.com</code>, <code>www.tiktok.com</code>, <code>m.tiktok.com</code>, <code>vm.tiktok.com</code>, <code>vt.tiktok.com</code>), fetches preview metadata from <code>https://www.tiktok.com/oembed</code>, and plays the video inside TikTok's official <code>embed/v2</code> iframe.</li>
        <li><strong>Android in-app TikTok viewer:</strong> Inside the Android APK, launching TikTok opens official <code>https://</code> TikTok domains (and SSO sign-in hosts such as Google, Facebook, or Apple) inside a restricted in-app WebView with local file/content access disabled. <strong>We do not collect, see, or store your TikTok password.</strong></li>
      </ul>
      <div class="callout">
        <strong>No sale or scraping:</strong> ${APP_NAME} does not sell, rent, or trade TikTok data or personal information, and does not perform unauthorized scraping of TikTok accounts or content.
      </div>
    </section>

    <section>
      <h2>6. Optional AI Features</h2>
      <p>When you choose to use <strong>Miskat AI</strong> chat, <strong>message translation</strong>, or the <strong>in-app guide</strong> (<code>/api/ai/chat</code>, <code>/api/ai/translate</code>, <code>/api/ai/guide</code>), the prompt text you submit (along with up to 14 recent AI conversation messages and any image you attach for analysis) is sent from our server to the Gemini API solely to generate the requested reply or translation. Requests are sent with <code>store: false</code>.</p>
    </section>

    <section>
      <h2>7. How We Store Data, Backups &amp; Retention</h2>
      <ul>
        <li><strong>Server storage:</strong> Core application records are stored on our server in <code>data/mishkat_db.json</code>, uploaded media in <code>data/uploads/</code>, and per-phone daily backup archives in <code>data/daily_backups/</code>.</li>
        <li><strong>Local device storage:</strong> The web app/PWA caches UI preferences, drafts, and session helpers in browser storage (<code>localStorage</code>, Cache Storage, and Service Worker caches).</li>
        <li><strong>Automatic expiration:</strong> Stories expire after 24 hours; disappearing messages expire after the selected duration; device pair codes expire after 5 minutes; OTP requests expire after 15 minutes and are purged shortly after.</li>
        <li><strong>TikTok sessions:</strong> Kept in memory only (up to 7 days) and cleared immediately upon disconnect or server restart.</li>
      </ul>
    </section>

    <section>
      <h2>8. How We Share Information</h2>
      <p>We do not use third-party advertising networks or sell personal data. Information is shared only:</p>
      <ul>
        <li><strong>With people you communicate with:</strong> Messages, media, group/channel posts, stories, calls, and profile info visible under your privacy settings.</li>
        <li><strong>With service providers needed for features you use:</strong> TikTok (when you connect TikTok, preview links, or open the in-app TikTok viewer), the Gemini API (when you invoke AI features), Firebase Cloud Messaging / browser push services (when push notifications are enabled), and STUN/TURN relay servers (during voice/video calls).</li>
        <li><strong>When legally required:</strong> To comply with applicable law or protect users from abuse, fraud, or security threats.</li>
      </ul>
    </section>

    <section>
      <h2>9. Your Choices, Deletion &amp; Security</h2>
      <ul>
        <li><strong>Controls in Settings:</strong> Manage privacy visibility, blocked users, linked devices, notification permissions, chat clearing, individual message/story deletion, and TikTok disconnection directly in the app.</li>
        <li><strong>Account deletion:</strong> You can delete your account inside the app (calling <code>DELETE /api/me</code>). To request manual removal of any residual backup archive or ask privacy questions, email <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</li>
        <li><strong>Security safeguards:</strong> We use salted/hashed credentials, origin/CSRF protections, PKCE <code>S256</code> for TikTok OAuth, <code>HttpOnly; Secure; SameSite=None</code> OAuth cookies, tokenized media routes, and HTTPS host allowlists. No online service can guarantee absolute security, so please protect your device and personal access key.</li>
      </ul>
    </section>

    <section>
      <h2>10. Children's Privacy &amp; Policy Updates</h2>
      <p>${APP_NAME} is not intended for children under 13 (or the minimum age required in your country, including TikTok's age requirements when using TikTok features). We may update this Privacy Policy as features evolve; the effective date at the top reflects the latest revision.</p>
      <p>For privacy inquiries or data deletion requests, contact: <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>
    </section>
    `,
  });
}

export function renderTermsHtml(): string {
  return renderLegalLayout({
    title: 'Terms of Service',
    pagePath: '/terms',
    eyebrow: 'Legal & Terms',
    heading: 'Terms of Service',
    intro:
      'These Terms of Service govern your access to and use of Mishkat Wire Chat ("MISKAT WIRE", "the Service"), including messaging, media sharing, stories, audio/video calling, optional AI tools, and optional TikTok integration.',
    bodyHtml: `
    <section>
      <h2>1. Acceptance of Terms</h2>
      <p>By creating an account, signing in, or using ${APP_NAME} (on web, PWA, or Android), you agree to these Terms and our <a href="/privacy">Privacy Policy</a>. If you do not agree, do not use the Service.</p>
    </section>

    <section>
      <h2>2. Eligibility &amp; Account Security</h2>
      <ul>
        <li>You must be at least 13 years old (or the minimum legal age in your country) to use ${APP_NAME}. When using TikTok features, you must also meet TikTok's minimum age and eligibility rules.</li>
        <li>You agree to register with a phone number you are authorized to use and not impersonate others or create misleading accounts.</li>
        <li>You are responsible for keeping your personal access key, optional two-step/app-lock PIN, and linked devices secure, and for activity carried out through your account.</li>
      </ul>
    </section>

    <section>
      <h2>3. Acceptable Use</h2>
      <p>You agree not to use ${APP_NAME} to:</p>
      <ul>
        <li>Send spam, harassment, threats, hate speech, fraud, scams, or unlawful content.</li>
        <li>Upload malware, malicious scripts, or files designed to harm other users or our servers.</li>
        <li>Attempt unauthorized access, scrape user data, bypass rate limits or security checks, or abuse OTP/login/calling endpoints.</li>
        <li>Infringe the intellectual property, privacy, or publicity rights of others.</li>
      </ul>
      <p>Users may block or report abusive accounts. We may restrict content or suspend/terminate accounts that violate these Terms or pose a security or safety risk.</p>
    </section>

    <section>
      <h2>4. Your Content &amp; Media Uploads</h2>
      <ul>
        <li>You retain ownership of the messages, voice notes, photos, videos, documents, stories, polls, and channel/community posts you submit.</li>
        <li>You grant ${APP_NAME} a limited, non-exclusive license to store, process, display, transmit, and back up your content solely as needed to operate and provide the Service to you and your chosen recipients.</li>
        <li>Uploaded files are subject to supported file formats and a 25 MB per-file size limit.</li>
        <li>24-hour status/stories and disappearing messages are removed automatically when their timer expires, though recipients may still have saved or captured copies before expiration.</li>
      </ul>
    </section>

    <section>
      <h2>5. Voice/Video Calls &amp; Location Sharing</h2>
      <ul>
        <li>Audio and video calls rely on WebRTC, internet connectivity, and available STUN/TURN relays. Call quality and availability are provided on a best-effort basis and are not guaranteed.</li>
        <li><strong>Not for emergencies:</strong> ${APP_NAME} is not a replacement for traditional mobile/telephone service and must not be used to place emergency calls.</li>
        <li>Static and live location sharing are strictly opt-in. Only share your location with people you trust.</li>
      </ul>
    </section>

    <section>
      <h2>6. Device Security &amp; Push Notifications</h2>
      <p>Chat Lock relies on your device's native biometric or screen-lock hardware/software (or browser WebAuthn). Background message and call notification delivery depends on your device settings, operating system battery rules, browser permissions, and network availability.</p>
    </section>

    <section>
      <h2>7. Optional AI Features</h2>
      <p>Miskat AI chat, translation, and in-app guide responses are generated automatically and may occasionally be inaccurate, incomplete, or unsuitable. Do not rely on AI outputs as professional medical, legal, financial, or emergency advice.</p>
    </section>

    <section>
      <h2>8. TikTok Integration &amp; Third-Party Services</h2>
      <p>${APP_NAME} offers optional TikTok integration in <strong>Settings &rarr; Social Media &rarr; TikTok</strong>, including:</p>
      <ul>
        <li>Connecting your TikTok account via official TikTok Login Kit (OAuth 2.0 + PKCE) to view your authorized profile info, stats, and recent videos.</li>
        <li>Previewing and playing public TikTok links through TikTok's official <code>oEmbed</code> API and <code>embed/v2</code> player.</li>
        <li>Opening TikTok in an in-app WebView on Android (restricted to official HTTPS TikTok and SSO sign-in hosts).</li>
      </ul>
      <p>${APP_NAME} is an independent application and is not sponsored by, endorsed by, or affiliated with TikTok. When you connect or use TikTok through ${APP_NAME}, you are also bound by TikTok's own Terms of Service and Privacy Policy. You can disconnect your TikTok account and revoke access at any time from TikTok settings in ${APP_NAME} or inside your TikTok account settings.</p>
    </section>

    <section>
      <h2>9. Disclaimers &amp; Limitation of Liability</h2>
      <p>${APP_NAME} is provided on an "as is" and "as available" basis without warranties of any kind, whether express or implied, including uninterrupted availability, error-free operation, or fitness for a particular purpose. To the fullest extent permitted by applicable law, ${APP_NAME} and its operator will not be liable for any indirect, incidental, special, consequential, or punitive damages, or any loss of data, arising from your use of or inability to use the Service or any third-party integration.</p>
    </section>

    <section>
      <h2>10. Termination, Changes &amp; Contact</h2>
      <p>You may stop using ${APP_NAME} and delete your account at any time from inside the app. We may modify, suspend, or discontinue features or update these Terms from time to time; the effective date above indicates the latest version. Continued use of the Service after updates take effect means you accept the revised Terms.</p>
      <p>Questions about these Terms can be sent to <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>
    </section>
    `,
  });
}
