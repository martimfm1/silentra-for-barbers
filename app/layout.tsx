import type { Metadata } from 'next';
import Script from 'next/script';
import { cookies, headers } from 'next/headers';
import { Geist_Mono, Source_Sans_3, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import './silentra-responsive.css';
import './silentra-design-system.css';
import { cn } from '@/lib/utils';
import { ClientShell } from '@/components/client-shell';
import { MotionConfig as FramerMotionConfig } from 'framer-motion';
import { MotionConfig as MotionReactConfig } from 'motion/react';
import { PlatformMaintenanceBanner } from '@/components/platform-maintenance-banner';
import { ProductionLogGuard } from '@/app/production-log-guard';
import { PwaRegistration } from '@/components/pwa-registration';
import { GrowthAttributionCapture } from '@/components/marketing/growth-attribution-capture';
import { LanguageProvider } from '@/context/LanguageContext';
import { guestMetadata } from '@/lib/site-metadata';
import { getTranslationsForLocale } from '@/lib/locale-translations';
import { ConsentedAnalytics } from '@/components/marketing/consented-analytics';
import { GOOGLE_TAG_MANAGER_ID } from '@/lib/analytics/config';
import {
  COOKIE_CONSENT_COOKIE,
  parseCookieConsent,
} from '@/lib/privacy/cookie-consent';


const WHOP_PIXEL_SCRIPT = `!function(w,d,s,u,n,a,b){if(w[n])return;a=w[n]={q:[],t:+new Date,s:[],o:u,track:function(){a.q.push([+new Date].concat([].slice.call(arguments)))},setScope:function(){a.s=[].slice.call(arguments).filter(function(x){return typeof x==="string"});a.q.push([+new Date,"setScope"].concat(a.s))},scope:function(){var c=[].slice.call(arguments);return{track:function(){a.q.push([+new Date].concat([].slice.call(arguments)).concat([{__scope:c}]))}}}};b=d.createElement(s);b.async=1;b.src=u+"/s.js";d.getElementsByTagName(s)[0].parentNode.insertBefore(b,d.getElementsByTagName(s)[0])}(window,document,"script","https://t.whop.tw","whop");whop.setScope("biz_edgYPA5mT3GkKH");whop.track("page");`;

// Read the tracking capability and scrub the fragment before analytics/pixels
// execute. The fragment is not sent to the server, and after this bootstrap the
// canonical page URL contains no bearer token for GTM/Whop page-view events.
const TRACKING_TOKEN_BOOTSTRAP_SCRIPT = `(()=>{try{if(window.location.pathname==="/marketplace/track"){const params=new URLSearchParams(window.location.hash.slice(1));const token=params.get("token");if(token){let pendingToken=token;window.__SILENTRA_CONSUME_MARKETPLACE_TRACKING_TOKEN__=()=>{const value=pendingToken;pendingToken=null;return value}}window.history.replaceState(null,"",window.location.pathname+window.location.search);return}const url=new URL(window.location.href);const reviewToken=url.searchParams.get("review_token");if(reviewToken&&/^[A-Za-z0-9_-]{43}$/.test(reviewToken)){window.__SILENTRA_REVIEW_TOKEN__=reviewToken;url.searchParams.delete("review_token");window.history.replaceState(null,"",url.pathname+url.search+url.hash)}}catch{}})();`;

// One-time global session/cache reset. It removes only Silentra Supabase Auth
// material and this origin's CacheStorage entries; preferences and user data
// stored elsewhere in the browser are left untouched.
const GLOBAL_SESSION_RESET_SCRIPT = `(()=>{const key="silentra:global-session-reset:2026-12-09";try{if(localStorage.getItem(key)==="done")return;let hadSession=false;const authKey=/^sb-.+-auth-token(?:\\.\\d+)?$/;for(let i=localStorage.length-1;i>=0;i--){const name=localStorage.key(i);if(name&&authKey.test(name)){hadSession=true;localStorage.removeItem(name)}}for(const item of document.cookie.split(";")){const name=item.trim().split("=")[0];if(/^sb-.+-auth-token(?:\\.\\d+)?$/.test(name)||/^sb-.+-auth-token-code-verifier$/.test(name)){hadSession=true;document.cookie=name+"=; Max-Age=0; Path=/; SameSite=Lax"}}localStorage.setItem(key,"done");const clearCaches=window.caches?caches.keys().then(names=>Promise.all(names.map(name=>caches.delete(name)))):Promise.resolve();Promise.resolve(clearCaches).finally(()=>{const isAuthRoute=location.pathname==="/login"||location.pathname.startsWith("/auth/")||location.pathname.startsWith("/registo");if(hadSession&&!isAuthRoute)location.replace("/login?reason=session-reset")})}catch(error){console.warn("[SILENTRA_SESSION_RESET]",error);location.replace("/login?reason=session-reset")}})();`;

const jetbrainsMonoHeading = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-heading',
  preload: false,
});
const sourceSans3 = Source_Sans_3({
  subsets: ['latin'],
  variable: '--font-sans',
});
const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
  preload: false,
});

export const metadata: Metadata = guestMetadata;
export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#09090b',
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const requestHeaders = await headers();
  const nonce = requestHeaders.get('x-nonce') ?? undefined;
  const storedLocale = cookieStore.get('locale')?.value;
  const initialLocale = storedLocale === 'en' ? 'en' : 'pt';
  const initialTranslations = getTranslationsForLocale(initialLocale);
  const enableVercelTelemetry = process.env.NODE_ENV === 'production';
  const cookieConsent = parseCookieConsent(
    cookieStore.get(COOKIE_CONSENT_COOKIE)?.value,
  );
  const allowAnalytics = cookieConsent?.analytics === true;
  const allowMarketing = cookieConsent?.marketing === true;
  const googleConsentModeBootstrapScript = `
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function(){ window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'denied',
      functionality_storage: 'granted',
      personalization_storage: 'denied',
      security_storage: 'granted',
      wait_for_update: 500
    });
    window.gtag('js', new Date());
    window.gtag('consent', 'update', {
      ad_storage: '${allowMarketing ? 'granted' : 'denied'}',
      ad_user_data: '${allowMarketing ? 'granted' : 'denied'}',
      ad_personalization: '${allowMarketing ? 'granted' : 'denied'}',
      analytics_storage: '${allowAnalytics ? 'granted' : 'denied'}',
      functionality_storage: 'granted',
      personalization_storage: '${allowMarketing ? 'granted' : 'denied'}',
      security_storage: 'granted'
    });
  `;
  // GTM can execute tags from multiple categories, so it loads only when the
  // visitor has explicitly enabled both analytics and marketing.

  return (
    <html
      lang={initialLocale === 'pt' ? 'pt-PT' : 'en'}
      dir="ltr"
      className={cn(
        'dark h-full scroll-smooth antialiased',
        geistMono.variable,
        'font-sans',
        sourceSans3.variable,
        jetbrainsMonoHeading.variable,
      )}
    >
      <head>
        <link
          rel="describedby"
          href="/llms.txt"
          type="text/markdown"
          title="Silentra for Barbers — AI-readable public information"
        />
        <script
          id="google-consent-mode-bootstrap"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: googleConsentModeBootstrapScript }}
        />
        <script
          id="marketplace-tracking-token-bootstrap"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: TRACKING_TOKEN_BOOTSTRAP_SCRIPT }}
        />
        <script
          id="global-session-cache-reset"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: GLOBAL_SESSION_RESET_SCRIPT }}
        />
      </head>
      <body className="min-h-full bg-background text-foreground">
        {allowAnalytics && allowMarketing ? (
          <noscript>
            <iframe
              src={`https://www.googletagmanager.com/ns.html?id=${GOOGLE_TAG_MANAGER_ID}`}
              height="0"
              width="0"
              style={{ display: 'none', visibility: 'hidden' }}
            />
          </noscript>
        ) : null}
        {allowMarketing ? (
          <Script id="whop-pixel" strategy="afterInteractive" nonce={nonce}>
            {WHOP_PIXEL_SCRIPT}
          </Script>
        ) : null}
        <ConsentedAnalytics
          nonce={nonce}
          enableGoogleTagManager={allowAnalytics && allowMarketing}
          enableVercelTelemetry={enableVercelTelemetry && allowAnalytics}
        />
        <LanguageProvider initialLocale={initialLocale} initialTranslations={initialTranslations}>
          <ProductionLogGuard />
          <PwaRegistration />
          <GrowthAttributionCapture enabled={allowMarketing} />
          <PlatformMaintenanceBanner />
          <FramerMotionConfig
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            reducedMotion="user"
          >
            <MotionReactConfig
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              reducedMotion="user"
            >
              <ClientShell>{children}</ClientShell>
            </MotionReactConfig>
          </FramerMotionConfig>
        </LanguageProvider>
      </body>
    </html>
  );
}
