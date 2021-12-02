(function () {
    if (!chrome.benchmarking) {
        document.getElementById("settings-form").style.display = "none";
        document.getElementById("benchmarking-notification").style.display = "block";
    }

    chrome.storage.sync.get(["auto_refresh_interval"], function (result) {
        const el = document.getElementById("interval");

        // default to 0 if undefined
        el.value = result.auto_refresh_interval || 0;

        el.addEventListener("input", (e) => {
            chrome.storage.sync.set({ auto_refresh_interval: e.target.value }, function () {
                //console.log('Value is set to ' + e.target.value);
            });
        });
    });
})();
