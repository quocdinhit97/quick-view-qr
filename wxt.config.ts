import { resolve } from 'node:path';
import { defineConfig } from 'wxt';

// Each browser gets its own generated manifest, so Chrome only sees
// `background.service_worker` and Firefox only sees `background.scripts`.
export default defineConfig({
  srcDir: 'src',
  outDir: '.output',
  imports: false,
  hooks: {
    // Ship the zxing decoder as a plain file so every context loads the same
    // wasm from the extension package (no inlining, no CDN).
    'build:publicAssets': (_wxt, files) => {
      files.push({
        absoluteSrc: resolve('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm'),
        relativeDest: 'zxing_reader.wasm',
      });
    },
    // The content script is registered at runtime only after the user grants
    // optional access for hover preview, so no host permission is requested up front.
    'build:manifestGenerated': (_wxt, manifest) => {
      delete manifest.host_permissions;
    },
  },
  vite: () => ({
    oxc: {
      jsx: { runtime: 'automatic' as const, importSource: 'preact' },
    },
  }),
  manifest: ({ browser }) => {
    const isFirefox = browser === 'firefox';
    return {
      name: '__MSG_extName__',
      description: '__MSG_extDescription__',
      default_locale: 'en',
      permissions: ['activeTab', 'scripting', 'contextMenus', 'storage', 'notifications'],
      // Only requested at runtime when the user turns on "hover preview".
      optional_host_permissions: ['<all_urls>'],
      content_security_policy: {
        extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
      },
      action: {
        default_title: '__MSG_actionTitle__',
      },
      commands: {
        'start-snip': {
          suggested_key: { default: 'Alt+Shift+Q' },
          description: '__MSG_cmdStartSnip__',
        },
        'scan-viewport': {
          suggested_key: { default: 'Alt+Shift+W' },
          description: '__MSG_cmdScanViewport__',
        },
      },
      homepage_url: 'https://github.com/quocdinhit97/quick-view-qr',
      // 'wasm-unsafe-eval' in the CSP needs Chrome 103+.
      ...(isFirefox ? {} : { minimum_chrome_version: '110' }),
      ...(isFirefox
        ? {
            browser_specific_settings: {
              gecko: {
                id: 'viewqr@quocdinh.dev',
                strict_min_version: '140.0',
                data_collection_permissions: { required: ['none'] },
              },
              gecko_android: { strict_min_version: '142.0' },
            },
          }
        : {}),
    };
  },
});
