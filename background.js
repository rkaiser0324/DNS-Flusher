// chrome.benchmarking only exists in document contexts (not MV3 service workers),
// so the actual flush happens in an offscreen document. See offscreen.js.
var creatingOffscreen = null;

async function ensureOffscreenDocument() {
    var url = chrome.runtime.getURL("offscreen.html");
    var contexts = await chrome.runtime.getContexts({
        contextTypes: ["OFFSCREEN_DOCUMENT"],
        documentUrls: [url],
    });
    if (contexts.length) {
        return;
    }
    if (!creatingOffscreen) {
        creatingOffscreen = chrome.offscreen.createDocument({
            url: "offscreen.html",
            reasons: ["DOM_PARSER"],
            justification: "Call chrome.benchmarking (only exposed to documents) to flush Chrome's DNS cache and sockets.",
        });
    }
    try {
        await creatingOffscreen;
    } finally {
        creatingOffscreen = null;
    }
}

async function flushDns() {
    await ensureOffscreenDocument();
    return chrome.runtime.sendMessage({ target: "offscreen", action: "flush" });
}

var flashAndReload = async function (noReload) {
    var result;
    try {
        result = await flushDns();
    } catch (e) {
        result = { success: false, error: String(e) };
    }
    console.log("[flushDns]", result);

    if (!result || !result.success) {
        // Most likely Chrome wasn't launched with --enable-net-benchmarking
        chrome.runtime.openOptionsPage();
        return;
    }

    var flashAndReloadComplete = function () {
        console.log("[flashAndReload]");
        chrome.storage.sync.remove(["overlay_dismissed"]);
    };

    chrome.tabs.query({ currentWindow: true, active: true }, function (tabArray) {
        console.log(tabArray);
        if (tabArray.length) {
            if (tabArray[0].url.match(/^http/)) {
                // Drop any Classic or Application Load Balancer cookies
                chrome.cookies.remove(
                    {
                        url: tabArray[0].url,
                        name: "AWSELB",
                    }).then(deleted_cookie => {
                        chrome.cookies.remove(
                            {
                                url: tabArray[0].url,
                                name: "AWSELBCORS",
                            })
                    }).then(deleted_cookie => {
                        chrome.cookies.remove(
                            {
                                url: tabArray[0].url,
                                name: "AWSALB",
                            })
                    }).then(deleted_cookie => {
                        chrome.cookies.remove(
                            {
                                url: tabArray[0].url,
                                name: "AWSALBCORS",
                            })
                    }).then(deleted_cookie => {
                        if (!noReload) {
                            chrome.tabs.reload(tabArray[0].id, { bypassCache: true }).then(_ => {
                                flashAndReloadComplete();
                            });
                        }
                        else {
                            flashAndReloadComplete();
                        }
                    });
            }
        }
    });
};

chrome.action.onClicked.addListener(function (tab) {
    flashAndReload();
});

chrome.commands.onCommand.addListener(function (cmd) {
    if (cmd === "flash-and-reload") {
        flashAndReload();
    }
});

var options = {
    interval: 0,
};

chrome.storage.sync.get(["auto_refresh_interval"], function (result) {
    // default to 0 if undefined
    options.interval = result.auto_refresh_interval || 0;

    //setAutoReload(options);
});

// var options = {
//   interval: 0 //(chrome.storage.local.getItem("auto.refresh.interval") || 0) / 1
// };

// var autoReload = null;

// function clearAutoReload() {
//   clearInterval(autoReload);
//   autoReload = null;
//   console.log("[AutoReload] stop");
// }

// function setAutoReload(options) {
//   if (options.interval > 0) {
//     if (autoReload) {
//       clearAutoReload();
//     }
//     autoReload = setInterval(() => {
//       flashAndReload(true);
//     }, options.interval * 1000);
//     console.log("[AutoReload] start");
//   } else if (autoReload) {
//     clearAutoReload();
//   }
// }

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
    if (sender.tab) {
        // From content script
        chrome.storage.sync.set({ overlay_dismissed: 1 }, function () {
            // value set
        });
    } else {
        // From options page
        // setAutoReload(message);
    }
    sendResponse({
        success: true,
    });
});

var page;

// https://github.com/PayscaleNateW/http-header-extension
chrome.webRequest.onHeadersReceived.addListener(
    function (details) {
        //debugger;
        console.log("onHeadersReceived");
        page = {
            instanceName: "",
            phpVersion: "",
            proxyCache: "",
        };
        for (var i in details.responseHeaders) {
            if (details.responseHeaders[i].name.toLowerCase() == "x-instance") {
                page.instanceName = details.responseHeaders[i].value;
            }
            if (details.responseHeaders[i].name.toLowerCase() == "x-php-version" && details.responseHeaders[i].value != "(null)") {
                page.phpVersion = details.responseHeaders[i].value;
            }
            if (details.responseHeaders[i].name.toLowerCase() == "x-proxycache") {
                page.proxyCache = details.responseHeaders[i].value;
            }
        }
    },
    { urls: [], types: ["main_frame"] },
    ["responseHeaders"]
);

// https://github.com/tinybigideas/WebsiteIP
chrome.webRequest.onCompleted.addListener(
    function (info) {
        console.log("onCompleted");
        chrome.storage.sync.get(["overlay_dismissed"], function (result) {
            var dismissed = result.overlay_dismissed || 0;

            if (!dismissed) {
                chrome.tabs.query({ currentWindow: true, active: true }, function (tabArray) {
                    console.log(tabArray);
                    if (tabArray.length) {
                        if (info.tabId == tabArray[0].id) {
                            if (info.url.match(/^http/)) {
                                page.ip = info.ip;
                                console.log("executing updateDnsFlusherStatusUI", page);

                                chrome.scripting.executeScript({
                                    target: { tabId: info.tabId },
                                    func: updateDnsFlusherStatusUI,
                                    args: [JSON.stringify(page)],
                                });
                            }
                        }
                    }
                });
            }
        });
    },
    { urls: [], types: ["main_frame"] },
    []
);

function updateDnsFlusherStatusUI(pageJson) {
    var page = JSON.parse(pageJson);

    var element = document.getElementById("dns_flusher_page_status");
    if (!(typeof element != "undefined" && element != null)) {
        var div = document.createElement("div");
        div.id = "dns_flusher_page_status";

        var div_dismiss = document.createElement("div");
        div_dismiss.className = "dismiss";
        div_dismiss.innerHTML = '<a href="#">&times;</a>';

        var div_info = document.createElement("div");
        div_info.className = "info";

        var div_ip = document.createElement("div");
        div_ip.className = "ip";
        div_instance = document.createElement("div");
        div_instance.className = "instance";
        div_php_version = document.createElement("div");
        div_php_version.className = "php_version";
        div_proxy_cache = document.createElement("div");
        div_proxy_cache.className = "proxy_cache";

        div_info.appendChild(div_ip);
        div_info.appendChild(div_instance);
        div_info.appendChild(div_php_version);
        div_info.appendChild(div_proxy_cache);
        div.appendChild(div_dismiss);
        div.appendChild(div_info);
        document.body.appendChild(div);

        document.querySelector("#dns_flusher_page_status .ip").innerText = page.ip;
        document.querySelector("#dns_flusher_page_status .instance").innerText =
            page.instanceName;
        document.querySelector("#dns_flusher_page_status .php_version").innerText =
            page.phpVersion == "" ? "" : "PHP " + page.phpVersion;
        document.querySelector("#dns_flusher_page_status .proxy_cache").innerText =
            page.proxyCache == "" ? "" : "Cache " + page.proxyCache;

        document.querySelector("#dns_flusher_page_status a").addEventListener(
            "click",
            function (event) {
                event.preventDefault();
                var elem = document.querySelector("#dns_flusher_page_status");
                elem.parentNode.removeChild(elem);

                chrome.runtime.sendMessage({ action: "dismiss" }, function (response) {
                    //console.log(response);
                });
            },
            false
        );

        /**
         * Makes an element draggable.
         *
         * https://jsfiddle.net/remarkablemark/93gfvjmw/
         *
         * @param {HTMLElement} element - The element.
         */
        function draggable(element) {
            var isMouseDown = false;

            // initial mouse X and Y for `mousedown`
            var mouseX;
            var mouseY;

            // https://gist.github.com/joshcarr/2f861bd37c3d0df40b30
            var w = window,
                d = document,
                e = d.documentElement,
                g = d.getElementsByTagName("body")[0],
                windowWidth = w.innerWidth || e.clientWidth || g.clientWidth,
                windowHeight = w.innerHeight || e.clientHeight || g.clientHeight;

            // element X and Y before and after move
            var elementX = windowWidth - 5 - 150;
            var elementY = 5;

            // mouse button down over the element
            element.addEventListener("mousedown", onMouseDown);

            /**
             * Listens to `mousedown` event.
             *
             * @param {Object} event - The event.
             */
            function onMouseDown(event) {
                mouseX = event.clientX;
                mouseY = event.clientY;
                isMouseDown = true;
            }

            // mouse button released
            element.addEventListener("mouseup", onMouseUp);

            /**
             * Listens to `mouseup` event.
             *
             * @param {Object} event - The event.
             */
            function onMouseUp(event) {
                isMouseDown = false;
                elementX = parseInt(element.style.left) || 0;
                elementY = parseInt(element.style.top) || 0;
            }

            // need to attach to the entire document
            // in order to take full width and height
            // this ensures the element keeps up with the mouse
            document.addEventListener("mousemove", onMouseMove);

            /**
             * Listens to `mousemove` event.
             *
             * @param {Object} event - The event.
             */
            function onMouseMove(event) {
                if (!isMouseDown) return;
                var deltaX = event.clientX - mouseX;
                var deltaY = event.clientY - mouseY;
                element.style.left = elementX + deltaX + "px";
                element.style.top = elementY + deltaY + "px";
            }
        }

        draggable(div);
    }
};

console.log("background.js loaded");
