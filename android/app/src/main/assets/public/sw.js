/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-bb61c058'], (function (workbox) { 'use strict';

  importScripts("/sw-push-handler.js");
  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "sw-push-handler.js",
    "revision": "0612dcb0cbafd8fecfa8b79b1e75dd69"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "fe6be7bd717ce6883b2341e0b5888bef"
  }, {
    "url": "pwa-512x512.png",
    "revision": "5ce694add94f8ebd591bd44008109842"
  }, {
    "url": "pwa-192x192.png",
    "revision": "0d4d6ce69f05154ca1e633c16b2a9a34"
  }, {
    "url": "logo-transparent.svg",
    "revision": "95d356c5ffbd49715ea0f23f745cd1ee"
  }, {
    "url": "logo-black-white.svg",
    "revision": "f256fb952f425c91d5688009037e47f5"
  }, {
    "url": "index.html",
    "revision": "7ce776a50198714173d0ef7b1ff4f683"
  }, {
    "url": "icon.svg",
    "revision": "5eb91919b30f1f93ba8ce249d3a16b72"
  }, {
    "url": "favicon.svg",
    "revision": "5eb91919b30f1f93ba8ce249d3a16b72"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "916dc43cef61f00cad4a2a6ae6fed992"
  }, {
    "url": "landingpage/index.html",
    "revision": "7eddcb90afdce00b4068a631e273e48f"
  }, {
    "url": "assets/web-Cykv0AeA.js",
    "revision": null
  }, {
    "url": "assets/web-CpLFMy6j.js",
    "revision": null
  }, {
    "url": "assets/web-CJ8wACTZ.js",
    "revision": null
  }, {
    "url": "assets/web-BjM7GZ0G.js",
    "revision": null
  }, {
    "url": "assets/web-BT6MAtp2.js",
    "revision": null
  }, {
    "url": "assets/vendor-ui-BmM4xKaB.js",
    "revision": null
  }, {
    "url": "assets/vendor-react-DJk8kE27.js",
    "revision": null
  }, {
    "url": "assets/vendor-maps-Din1YSf_.js",
    "revision": null
  }, {
    "url": "assets/vendor-firebase-CTqUcD8B.js",
    "revision": null
  }, {
    "url": "assets/useSocialStore-Ck9ENRp7.js",
    "revision": null
  }, {
    "url": "assets/src-DDriVj-L.css",
    "revision": null
  }, {
    "url": "assets/src-Bf7ifPf_.js",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-BLXQ4ufn.js",
    "revision": null
  }, {
    "url": "assets/main-DEwCk3Co.js",
    "revision": null
  }, {
    "url": "assets/landing-DcC2lm1T.js",
    "revision": null
  }, {
    "url": "assets/admin-D71z0Y3-.js",
    "revision": null
  }, {
    "url": "assets/VerifiedBadge-Bd898v78.js",
    "revision": null
  }, {
    "url": "assets/SwipeableRow-B4NJtZuK.js",
    "revision": null
  }, {
    "url": "assets/StoryViewerModal-DEPZFG7H.js",
    "revision": null
  }, {
    "url": "assets/SearchView-BmoajQll.js",
    "revision": null
  }, {
    "url": "assets/RequestVerificationModal-DeVEy3_m.js",
    "revision": null
  }, {
    "url": "assets/PublicProfileView-L1LOnqKu.js",
    "revision": null
  }, {
    "url": "assets/ProfileView-BTI01Uu_.js",
    "revision": null
  }, {
    "url": "assets/ProfileSettingsView-CoBBz0eC.js",
    "revision": null
  }, {
    "url": "assets/ProductDetailPage-Bl_r63j0.js",
    "revision": null
  }, {
    "url": "assets/OrderReceiptModal-DZ8FoLmc.js",
    "revision": null
  }, {
    "url": "assets/OnboardingFlow-YN3X5aMH.js",
    "revision": null
  }, {
    "url": "assets/NotificationsView-CMcrWQAi.js",
    "revision": null
  }, {
    "url": "assets/MediaGalleryGrid-BLmJytft.js",
    "revision": null
  }, {
    "url": "assets/MarketplaceView-KMpD34x0.js",
    "revision": null
  }, {
    "url": "assets/MarketplaceMaps-D-AJ0nJ5.js",
    "revision": null
  }, {
    "url": "assets/LegalDocumentView-BUYmUnzJ.js",
    "revision": null
  }, {
    "url": "assets/LandingPageApp-DZT8D4is.js",
    "revision": null
  }, {
    "url": "assets/IncomingCallModal-BDJe5noC.js",
    "revision": null
  }, {
    "url": "assets/GifPickerModal-zjQsShzH.js",
    "revision": null
  }, {
    "url": "assets/CreatePostModal-DPRWK5Tr.js",
    "revision": null
  }, {
    "url": "assets/ConnectionsView-CvZXLc-u.js",
    "revision": null
  }, {
    "url": "assets/CommentThreadView-oNcnfohA.js",
    "revision": null
  }, {
    "url": "assets/ChatView-UE5tlyLL.js",
    "revision": null
  }, {
    "url": "assets/CallRoomModal-DWuqLowq.js",
    "revision": null
  }, {
    "url": "assets/BusinessProfilePage-CMchjZN1.js",
    "revision": null
  }, {
    "url": "assets/BusinessProfileModal-BoF5UZJ4.js",
    "revision": null
  }, {
    "url": "assets/AdminApp-DLG2NUDh.js",
    "revision": null
  }, {
    "url": "assets/AddStoryModal-BSCFz1Sl.js",
    "revision": null
  }, {
    "url": "assets/aistudio/styles_6c8e604c.css",
    "revision": null
  }, {
    "url": "assets/aistudio/index_1b8cdceb.html",
    "revision": null
  }, {
    "url": "assets/aistudio/file_0000000084ec81f4a332067721162b97_28cbc7a3.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261118-174431_ceb7e128.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261118-171545_fd6fe45f.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261118-171514_9b0e9377.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261118-171449_09f45599.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261118-171419_769adc08.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261118-171338_f17fe0f7.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261118-171239_4dedc009.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261118-082431_014b2671.png",
    "revision": null
  }, {
    "url": "artifacts/looma-story-viewer.png",
    "revision": "4851c282befd378cd27264fd6e3ced75"
  }, {
    "url": "artifacts/looma-settings.png",
    "revision": "56027899346f6a3f5ea8bb9dfa6085a5"
  }, {
    "url": "artifacts/looma-profile.png",
    "revision": "2546efbedbd05ea7afcc915860e4242a"
  }, {
    "url": "artifacts/looma-notifications.png",
    "revision": "a79493d4489ee2ca477fb9d6119072c0"
  }, {
    "url": "artifacts/looma-messages.png",
    "revision": "3445c54fb47940dba665a6c7fa1ab71a"
  }, {
    "url": "artifacts/looma-feed.png",
    "revision": "3a0f7499a9b9decbb95f6a00f00cd1fa"
  }, {
    "url": "artifacts/looma-create-post.png",
    "revision": "27c56213de39bb581b6e58ab65c8f5d2"
  }, {
    "url": "artifacts/looma-brand-modal.png",
    "revision": "1b4f57682ee245fd3d9d5362b1eaf117"
  }, {
    "url": "admin/index.html",
    "revision": "6a3ed34a9352f5e772061c0dc3be5449"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "916dc43cef61f00cad4a2a6ae6fed992"
  }, {
    "url": "favicon.svg",
    "revision": "5eb91919b30f1f93ba8ce249d3a16b72"
  }, {
    "url": "icon.svg",
    "revision": "5eb91919b30f1f93ba8ce249d3a16b72"
  }, {
    "url": "pwa-192x192.png",
    "revision": "0d4d6ce69f05154ca1e633c16b2a9a34"
  }, {
    "url": "pwa-512x512.png",
    "revision": "5ce694add94f8ebd591bd44008109842"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "fe6be7bd717ce6883b2341e0b5888bef"
  }, {
    "url": "sw-push-handler.js",
    "revision": "0612dcb0cbafd8fecfa8b79b1e75dd69"
  }, {
    "url": "manifest.webmanifest",
    "revision": "226ec1ec5989a3d5e97dce537ee16ddc"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//, /^\/admin(\/|$)/, /^\/seller(\/|$)/, /^\/landingpage(\/|$)/, /^\/landing(\/|$)/]
  }));
  workbox.registerRoute(/^\/api\/uploads\/.*/i, new workbox.StaleWhileRevalidate({
    "cacheName": "looma-media-uploads-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 160,
      maxAgeSeconds: 1209600
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/[a-z0-9-]+\.r2\.dev\/.*/i, new workbox.CacheFirst({
    "cacheName": "looma-r2-media-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 200,
      maxAgeSeconds: 2592000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^\/api\/.*/i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
