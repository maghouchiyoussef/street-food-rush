import { AdMob, AdmobConsentStatus, BannerAdPluginEvents, BannerAdPosition, BannerAdSize, InterstitialAdPluginEvents, RewardAdPluginEvents } from '@capacitor-community/admob';
import { isNative } from './native';

// Ads (AdMob): a rewarded ad to double the coins, a rewarded ad for +20 seconds when the goal was missed,
// an interstitial every 2 levels (not in the first 2 minutes), and a small banner on the world / level
// screens only. Never a banner during play. Does nothing in the browser.
// The ad unit ids come from ads-config.json (Google test ids until the owner adds real ones).

interface Cfg { testMode: boolean; interstitialId: string; rewardedId: string; bannerId?: string }

// Build-time switch used only by browser tests (esbuild --define:__FAKE_ADS__=true). Undefined in the real build.
declare const __FAKE_ADS__: boolean | undefined;
const FAKE = typeof __FAKE_ADS__ !== 'undefined' && __FAKE_ADS__;

const NO_INTERSTITIAL_BEFORE_MS = 2 * 60 * 1000;
const INTERSTITIAL_EVERY = 2;

let cfg: Cfg | null = null;
let ready = false;
let interstitialLoaded = false;
let rewardedLoaded = false;
let privacyRequired = false;
let levelsSinceAd = 0;
let wantBanner = false;
let bannerCreated = false;
const startedAt = Date.now();

async function loadConfig(): Promise<Cfg | null> {
  try {
    const r = await fetch('js/ads-config.json');
    return r.ok ? ((await r.json()) as Cfg) : null;
  } catch { return null; }
}

export async function initAds(): Promise<void> {
  if (!isNative) return;
  cfg = await loadConfig();
  if (!cfg) return;
  try {
    await AdMob.initialize({ initializeForTesting: cfg.testMode });
    // موافقة المستخدم (GDPR / UMP): النافذة تظهر فقط حيث يلزم القانون (أوروبا وغيرها)
    try {
      let info = await AdMob.requestConsentInfo();
      if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) info = await AdMob.showConsentForm();
      privacyRequired = String(info.privacyOptionsRequirementStatus) === 'REQUIRED';
      if (info.canRequestAds === false) return;
    } catch { /* نكمل حتى إن فشلت الموافقة */ }

    AdMob.addListener(InterstitialAdPluginEvents.Dismissed, () => { interstitialLoaded = false; loadInterstitial(); });
    AdMob.addListener(InterstitialAdPluginEvents.FailedToLoad, () => { interstitialLoaded = false; });
    AdMob.addListener(RewardAdPluginEvents.FailedToLoad, () => { rewardedLoaded = false; });
    AdMob.addListener(BannerAdPluginEvents.SizeChanged, info => setBannerHeight(wantBanner ? info.height : 0));
    AdMob.addListener(BannerAdPluginEvents.FailedToLoad, () => setBannerHeight(0));
    ready = true;
    loadInterstitial();
    loadRewarded();
    applyBanner();
  } catch { ready = false; }
}

async function loadInterstitial() {
  if (!ready || !cfg) return;
  try { await AdMob.prepareInterstitial({ adId: cfg.interstitialId, isTesting: cfg.testMode }); interstitialLoaded = true; }
  catch { interstitialLoaded = false; }
}

async function loadRewarded() {
  if (!ready || !cfg) return;
  try { await AdMob.prepareRewardVideoAd({ adId: cfg.rewardedId, isTesting: cfg.testMode }); rewardedLoaded = true; }
  catch { rewardedLoaded = false; }
}

/** هل يوجد إعلان بمكافأة جاهز الآن؟ (لإظهار زر «ضاعف الدراهم») */
export const rewardedReady = () => FAKE || (ready && rewardedLoaded);

/** يعرض الإعلان بمكافأة. يرجع true إذا أكمل المستخدم المشاهدة واستحقّ المكافأة. */
export async function showRewarded(): Promise<boolean> {
  if (FAKE) return true;
  if (!rewardedReady()) return false;
  rewardedLoaded = false;
  try {
    const item = await AdMob.showRewardVideoAd();
    return !!item;
  } catch { return false; }
  finally { loadRewarded(); }
}

/** يُستدعى عند نهاية كل مهمّة. يعرض إعلانًا بينيًا كل مهمّتين، وليس في أوّل دقيقتين. */
export async function maybeInterstitial(): Promise<void> {
  levelsSinceAd++;
  if (!ready || !interstitialLoaded) return;
  if (Date.now() - startedAt < NO_INTERSTITIAL_BEFORE_MS) return;
  if (levelsSinceAd < INTERSTITIAL_EVERY) return;
  levelsSinceAd = 0;
  interstitialLoaded = false;
  try { await AdMob.showInterstitial(); } catch { loadInterstitial(); }
}

// ---- Banner: only on the world / level screens, never while playing ----
/** The screens leave this much room at the bottom so the banner never covers a button */
function setBannerHeight(px: number) {
  document.documentElement.style.setProperty('--banner-h', `${Math.max(0, Math.round(px))}px`);
}

async function applyBanner() {
  if (FAKE) { setBannerHeight(wantBanner ? 60 : 0); return; }
  if (!ready || !cfg?.bannerId) { setBannerHeight(0); return; }   // no banner until the owner adds a banner id
  try {
    if (!wantBanner) { if (bannerCreated) await AdMob.hideBanner(); setBannerHeight(0); return; }
    if (bannerCreated) await AdMob.resumeBanner();
    else {
      bannerCreated = true;
      await AdMob.showBanner({ adId: cfg.bannerId, isTesting: cfg.testMode, adSize: BannerAdSize.ADAPTIVE_BANNER, position: BannerAdPosition.BOTTOM_CENTER });
    }
  } catch { bannerCreated = false; setBannerHeight(0); }
}

/** Show the banner on menu screens (true) and hide it everywhere else (false) */
export function setBanner(show: boolean) {
  if (wantBanner === show) return;
  wantBanner = show;
  applyBanner();
}

/** زر «خيارات الخصوصية» في الإعدادات يظهر فقط حين يلزم (أوروبا). */
export const privacyOptionsRequired = () => privacyRequired;
export async function showPrivacyOptions() {
  try { await AdMob.showPrivacyOptionsForm(); } catch { /* */ }
}
