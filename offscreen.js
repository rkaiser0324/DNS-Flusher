// chrome.benchmarking is not a real extension API: it is a V8 binding that Chrome
// injects into *document* contexts when launched with --enable-net-benchmarking.
// MV3 service workers aren't documents, so the calls must be made from here.
chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
    if (message.target !== "offscreen" || message.action !== "flush") {
        return;
    }

    var bm = window.chrome && chrome.benchmarking;
    if (!bm) {
        sendResponse({ success: false, error: "benchmarking-unavailable" });
        return;
    }

    try {
        bm.clearHostResolverCache();
        if (bm.clearPredictorCache) bm.clearPredictorCache();
        bm.closeConnections();
        sendResponse({ success: true });
    } catch (e) {
        sendResponse({ success: false, error: String(e) });
    }
});
