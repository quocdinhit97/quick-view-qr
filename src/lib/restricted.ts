/** Pages where browsers do not let extensions inject scripts or capture the tab. */
export function isRestrictedUrl(url?: string): boolean {
  if (!url) return true;
  const lower = url.toLowerCase();
  const blockedPrefixes = [
    'chrome://', 'chrome-extension://', 'edge://', 'extension://', 'brave://', 'opera://', 'vivaldi://',
    'about:', 'moz-extension://', 'view-source:', 'data:', 'javascript:', 'devtools://',
    'safari-web-extension://',
  ];
  const blockedHosts = [
    'chrome.google.com/webstore', 'chromewebstore.google.com', 'microsoftedge.microsoft.com/addons',
    'addons.mozilla.org', 'addons.opera.com',
  ];
  return blockedPrefixes.some((p) => lower.startsWith(p)) || blockedHosts.some((h) => lower.includes(h));
}
