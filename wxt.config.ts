import { defineConfig } from 'wxt';

export default defineConfig({
  // Firefox gets MV2: its MV3 background is suspended after 30 s, which would
  // unload the models in the middle of a video.
  manifestVersion: undefined,
  manifest: ({ browser, manifestVersion }) => {
    const csp = "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'";
    return {
      name: 'Kakadub',
      description: '__MSG_description__',
      default_locale: 'en',
      // The content script only matches www.youtube.com. The one extra host is
      // Mozilla's model registry, which sends no CORS headers; Firefox may use
      // Mozilla's CDN instead and needs no host at all.
      permissions: ['storage', 'unlimitedStorage', ...(browser === 'firefox' ? [] : ['offscreen'])],
      icons: { 16: '/icon/16.png', 32: '/icon/32.png', 48: '/icon/48.png', 128: '/icon/128.png' },
      content_security_policy: (manifestVersion === 2 ? csp : { extension_pages: csp }) as any,
      ...(browser === 'firefox'
        ? {
            browser_specific_settings: {
              gecko: {
                id: 'kakadub@digital-bombyx.github.io',
                strict_min_version: '140.0',
                data_collection_permissions: { required: ['none'] },
              },
            } as any,
          }
        : {
            minimum_chrome_version: '116',
            host_permissions: ['https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/*'],
          }),
    };
  },
});
