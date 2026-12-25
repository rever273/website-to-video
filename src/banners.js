/**
 * Hides cookie banners and chat bubbles. Nothing is clicked, so no consent is given
 * and nothing is refused: the boxes are just not drawn.
 */

/** Containers used by common consent tools. */
export const CONSENT = [
  '#onetrust-consent-sdk', '#onetrust-banner-sdk', '#CybotCookiebotDialog', '#CybotCookiebotDialogBodyUnderlay',
  '#usercentrics-root', '#usercentrics-cmp-ui', '#didomi-host', '.qc-cmp2-container', '#qc-cmp2-container',
  '#truste-consent-track', '.truste_overlay', '.truste_box_overlay', '#trustarc-banner-overlay', '.osano-cm-window',
  '.cky-consent-container', '.cky-overlay', '#cookie-law-info-bar', '.cli-modal-backdrop', '#cmplz-cookiebanner-container',
  '.cmplz-cookiebanner', '#iubenda-cs-banner', '.klaro', '#cookiescript_injected', '#cookiescript_injected_wrapper',
  '.cc-window', '.cc-banner', '#cc-main', '#cookieConsent', '#cookie-consent', '#cookie-banner', '#cookie-notice',
  '#gdpr-cookie-message', '.fc-consent-root', '#sp_message_container', '[id^="sp_message_container"]', '#cookieChoiceInfo',
  '#termly-code-snippet-support', '#shopify-pc__banner', '#hs-eu-cookie-confirmation', '#tarteaucitronRoot', '#axeptio_overlay',
  '#moove_gdpr_cookie_info_bar', '#BorlabsCookieBox', '#cookiefirst-root', '#ketch-consent', '#transcend-consent-manager',
  '#ccpa-banner', '#ez-cookie-dialog-wrapper', 'ytd-consent-bump-v2-lightbox', '.evidon-banner', '#cookie-information-template-wrapper',
];

/** Containers used by common chat widgets. */
const CHAT = [
  '#intercom-container', '.intercom-lightweight-app', '#drift-widget-container', '#drift-frame-controller', '.crisp-client',
  '#hubspot-messages-iframe-container', '#launcher[title]', '.tawk-min-container', 'iframe[title="chat widget"]', '#tidio-chat', '#fc_frame', '#chat-widget-container',
];

/** Plain scrolling without snapping, plus everything the user or the list wants gone. */
export function styles({ hide, keepBanners }) {
  const gone = [...(keepBanners ? [] : [...CONSENT, ...CHAT]), ...hide];
  return [
    'html,body{scroll-behavior:auto!important}',
    '*{scroll-snap-type:none!important}',
    // One rule each: a mistake in one selector must not switch the others off.
    ...gone.map((selector) => `${selector}{display:none!important}`),
  ].join('\n');
}

/**
 * Runs in the page and looks for banners the list does not know.
 * @param {string[]} consent the ones it does know, which may have locked the page as well
 */
export function hideBanners(consent) {
  const words = /cookie|куки|consent|gdpr|datenschutz|privacidad|privacidade|confidentialit|ciasteczk|çerez|쿠키|个人信息|クッキー|閲覧履歴|外部送信|利用者情報|ملفات تعريف الارتباط/i;
  const { innerWidth: w, innerHeight: h } = window;
  const spots = [0.08, 0.5, 0.92].flatMap((x) => [0.06, 0.5, 0.8, 0.95].map((y) => [x * w, y * h]));
  let hidden = false;

  const fixedAbove = (element) => {
    for (let node = element; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
      if (/fixed|sticky/.test(getComputedStyle(node).position)) return node;
    }
  };
  const drop = (element) => {
    element.style.setProperty('display', 'none', 'important');
    hidden = true;
  };

  for (const [x, y] of spots) {
    for (const element of document.elementsFromPoint(x, y)) {
      const box = fixedAbove(element);
      if (!box || box.matches('header, nav, main') || box.querySelector('main, h1')) continue;
      const inside = box.shadowRoot ?? box;
      let text = box.innerText || '';
      if (!text) for (const part of inside.children) if (!/^(style|script|template)$/i.test(part.tagName)) text += part.innerText ?? '';
      // A footer or a menu with a "Cookies" link is not a banner. A banner says it in its own words.
      const { width, height } = box.getBoundingClientRect();
      const wholePage = width * height > w * h * 0.8 && text.length > document.body.innerText.length / 2;
      if (text.length > 2500 || wholePage) continue;
      for (const link of inside.querySelectorAll('a')) text = text.replace(link.innerText, '');
      if (words.test(text) && inside.querySelector('button, a, input, [role="button"]')) drop(box);
    }
  }
  const locked = [document.documentElement, document.body].some((root) => getComputedStyle(root).position === 'fixed');
  const tool = globalThis.__websiteToVideo;
  if (!tool.scroller) tool.findScroller();
  const stuck = () => tool.range() < 40 && consent.some((selector) => document.querySelector(selector));
  if (hidden || locked || stuck()) tool.unlock();
  if (!hidden) return;

  // The grey sheet behind a dialog.
  for (const element of document.elementsFromPoint(w / 2, h / 2)) {
    const box = fixedAbove(element);
    if (!box || box.innerText?.trim() || box.querySelector('canvas, img, video, svg')) continue;
    const { width, height } = box.getBoundingClientRect();
    if (width >= w * 0.95 && height >= h * 0.95 && getComputedStyle(box).backgroundImage === 'none') drop(box);
  }
}
