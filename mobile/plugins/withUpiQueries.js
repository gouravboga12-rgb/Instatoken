const { withAndroidManifest } = require('@expo/config-plugins');

const UPI_AND_COMMUNICATION_SCHEMES = [
  'upi',
  'tez',
  'phonepe',
  'paytmmp',
  'gpay',
  'bhim',
  'credpay',
  'amazonpay',
  'mobikwik',
  'freecharge',
  'razorpay',
  'tel',
  'mailto',
  'whatsapp',
];

/**
 * Injects Android 11+ <queries> intent schemes required by Razorpay Live UPI checkout,
 * phone dialing, email links, and WhatsApp alerts during Expo prebuild / EAS Cloud builds.
 */
module.exports = function withUpiQueries(config) {
  return withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;
    manifest.queries = manifest.queries || [];
    if (manifest.queries.length === 0) {
      manifest.queries.push({});
    }
    const queryBlock = manifest.queries[0];
    queryBlock.intent = queryBlock.intent || [];

    const existingSchemes = new Set();
    for (const intent of queryBlock.intent) {
      const dataArr = intent.data || [];
      for (const d of dataArr) {
        if (d?.$?.['android:scheme']) {
          existingSchemes.add(d.$['android:scheme']);
        }
      }
    }

    for (const scheme of UPI_AND_COMMUNICATION_SCHEMES) {
      if (!existingSchemes.has(scheme)) {
        queryBlock.intent.push({
          action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
          data: [{ $: { 'android:scheme': scheme } }],
        });
      }
    }

    return modConfig;
  });
};
