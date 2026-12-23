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
    "revision": "7d5eaf36396e44703b16b487a2bbe4d6"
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
    "revision": "e54a7da48d2002c573a1210a172cee21"
  }, {
    "url": "assets/web-tDWIbD67.js",
    "revision": null
  }, {
    "url": "assets/web-ktMxUB-E.js",
    "revision": null
  }, {
    "url": "assets/web-DQH08Czj.js",
    "revision": null
  }, {
    "url": "assets/web-Bw76AiIM.js",
    "revision": null
  }, {
    "url": "assets/web-BCK8o57R.js",
    "revision": null
  }, {
    "url": "assets/vendor-ui-DLGQGQJf.js",
    "revision": null
  }, {
    "url": "assets/vendor-react-DJk8kE27.js",
    "revision": null
  }, {
    "url": "assets/vendor-maps-Din1YSf_.js",
    "revision": null
  }, {
    "url": "assets/vendor-firebase-Bk1KPC4E.js",
    "revision": null
  }, {
    "url": "assets/useSocialStore-GEx0gdSh.js",
    "revision": null
  }, {
    "url": "assets/src-rDr2ezwZ.js",
    "revision": null
  }, {
    "url": "assets/src-DsXH4RG3.css",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-BLXQ4ufn.js",
    "revision": null
  }, {
    "url": "assets/monetization-BEckj0f9.js",
    "revision": null
  }, {
    "url": "assets/marketplacePrefs-BQo1XZSk.js",
    "revision": null
  }, {
    "url": "assets/main-5IUgakg0.js",
    "revision": null
  }, {
    "url": "assets/landing-DCPavASX.js",
    "revision": null
  }, {
    "url": "assets/admin-BI-dP79G.js",
    "revision": null
  }, {
    "url": "assets/activeProfileHeaders-D-Q5-oxV.js",
    "revision": null
  }, {
    "url": "assets/VerifiedBadge-DHh0nFmt.js",
    "revision": null
  }, {
    "url": "assets/SwipeableRow-B4NJtZuK.js",
    "revision": null
  }, {
    "url": "assets/StoryViewerModal-QlLxoj9C.js",
    "revision": null
  }, {
    "url": "assets/SearchView-BRmkb7QW.js",
    "revision": null
  }, {
    "url": "assets/RequestVerificationModal-CX0XjTGS.js",
    "revision": null
  }, {
    "url": "assets/PublicProfileView-D5_kAcBC.js",
    "revision": null
  }, {
    "url": "assets/ProfileView-UflwFQrl.js",
    "revision": null
  }, {
    "url": "assets/ProfileSettingsView-OizBtWiC.js",
    "revision": null
  }, {
    "url": "assets/ProfileHeaderSection-lDFkTtv-.js",
    "revision": null
  }, {
    "url": "assets/ProductDetailPage-DTuAPD43.js",
    "revision": null
  }, {
    "url": "assets/PodcastSessionHost-CZJ4L5XL.js",
    "revision": null
  }, {
    "url": "assets/PodcastLauncherModal-DWRX5R-A.js",
    "revision": null
  }, {
    "url": "assets/OrderReceiptModal-DTZF2gwq.js",
    "revision": null
  }, {
    "url": "assets/OnboardingFlow-CjIpg3uk.js",
    "revision": null
  }, {
    "url": "assets/NotificationsView-2BekbrqC.js",
    "revision": null
  }, {
    "url": "assets/MarketplaceView-CR1dS56a.js",
    "revision": null
  }, {
    "url": "assets/MarketplaceMaps-CHan_-W_.js",
    "revision": null
  }, {
    "url": "assets/LegalDocumentView-wBO9ysby.js",
    "revision": null
  }, {
    "url": "assets/LandingPageApp-CTVb6hvH.js",
    "revision": null
  }, {
    "url": "assets/IncomingCallModal-CBIAewIu.js",
    "revision": null
  }, {
    "url": "assets/GifPickerModal-DkiWfWoO.js",
    "revision": null
  }, {
    "url": "assets/CreatePostModal-B8JbMhKo.js",
    "revision": null
  }, {
    "url": "assets/CookieConsentBanner-C704jiop.js",
    "revision": null
  }, {
    "url": "assets/ConnectionsView-DuXoCJ80.js",
    "revision": null
  }, {
    "url": "assets/CommentThreadView-CJKpJwkS.js",
    "revision": null
  }, {
    "url": "assets/ChatView-Dvq56Y7p.js",
    "revision": null
  }, {
    "url": "assets/CallRoomModal-BUpbJE-Q.js",
    "revision": null
  }, {
    "url": "assets/BusinessProfilePage-DTY_8gyf.js",
    "revision": null
  }, {
    "url": "assets/BusinessProfileModal-CsZFtQVl.js",
    "revision": null
  }, {
    "url": "assets/AdminApp-BZ55o3mQ.js",
    "revision": null
  }, {
    "url": "assets/AddStoryModal-DdmO-PWv.js",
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
    "revision": "7ec47da58c5753ef11b683943b4ac3c9"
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
