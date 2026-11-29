/* Attribution + analytics glue for riteshsharma.me
   Loaded in <head> BEFORE the analytics snippet so providers see normalised UTMs.

   - ?ref=x / ?source=x  ->  utm_source=x&utm_medium=referral  (if no utm_source given)
   - first-touch + last-touch attribution kept in localStorage (visitor's browser only)
   - attribution attached to the contact form (form[data-attribution]) on submit
   - tracking params stripped from the address bar after analytics has read them
   - window.track(name, props): provider-agnostic custom events
   No cookies are set by this script. */
(function () {
    "use strict";
    var script = document.currentScript;
    var provider = (script && script.getAttribute("data-provider")) || "none";
    var UTM = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"];
    var STRIP = UTM.concat(["ref", "source", "fbclid", "gclid", "msclkid", "mc_cid", "mc_eid"]);
    var KEY = "ritesh.attribution";

    function store(get, set) { try { return get(); } catch (e) { return set; } }
    var params = new URLSearchParams(location.search);

    // 1. normalise ref/source into utm_source so every provider reads it the same way
    var ref = params.get("ref") || params.get("source");
    if (ref && !params.get("utm_source")) {
        params.set("utm_source", ref);
        if (!params.get("utm_medium")) params.set("utm_medium", "referral");
        history.replaceState(history.state, "", location.pathname + "?" + params.toString() + location.hash);
    }

    // 2. first/last touch
    var touch = {};
    UTM.forEach(function (k) { var v = params.get(k); if (v) touch[k] = v.slice(0, 120); });
    var extRef = "";
    try { if (document.referrer && new URL(document.referrer).host !== location.host) extRef = document.referrer.slice(0, 300); } catch (e) {}
    if (Object.keys(touch).length || extRef) {
        touch.referrer = extRef;
        touch.landing = location.pathname;
        touch.at = new Date().toISOString();
        var saved = store(function () { return JSON.parse(localStorage.getItem(KEY)) || {}; }, {});
        if (!saved.first) saved.first = touch;
        saved.last = touch;
        store(function () { localStorage.setItem(KEY, JSON.stringify(saved)); });
    }

    // 3. provider-agnostic events
    window.track = function (name, props) {
        props = props || {};
        try {
            if (provider === "plausible" && window.plausible) window.plausible(name, { props: props });
            else if (provider === "umami" && window.umami) window.umami.track(name, props);
            else if (provider === "ga4" && window.gtag) window.gtag("event", name, props);
            else if (provider === "goatcounter" && window.goatcounter && window.goatcounter.count) {
                var suffix = Object.keys(props).map(function (k) { return props[k]; }).join("/");
                window.goatcounter.count({ path: name + (suffix ? "/" + suffix : ""), title: name, event: true });
            }
        } catch (e) {}
    };

    // 4. strip tracking params once analytics has had a chance to read them
    if (STRIP.some(function (k) { return params.has(k); })) {
        window.addEventListener("load", function () {
            setTimeout(function () {
                var p = new URLSearchParams(location.search);
                STRIP.forEach(function (k) { p.delete(k); });
                var qs = p.toString();
                history.replaceState(history.state, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
            }, 1500);
        });
    }

    // 5. attach attribution to the contact form
    document.addEventListener("submit", function (e) {
        var form = e.target;
        if (!form.matches || !form.matches("form[data-attribution]")) return;
        var saved = store(function () { return JSON.parse(localStorage.getItem(KEY)) || {}; }, {});
        form.querySelectorAll("input[data-attr]").forEach(function (i) { i.remove(); });
        ["first", "last"].forEach(function (which) {
            var t = saved[which];
            if (!t) return;
            Object.keys(t).forEach(function (k) {
                var input = document.createElement("input");
                input.type = "hidden";
                input.name = which + "_" + k;
                input.value = t[k];
                input.setAttribute("data-attr", "");
                form.appendChild(input);
            });
        });
        window.track("contact_submit", { source: (saved.last && saved.last.utm_source) || "direct" });
    }, true);

    // 6. resume downloads + outbound clicks
    document.addEventListener("click", function (e) {
        var a = e.target.closest && e.target.closest("a[href]");
        if (!a) return;
        if (a.hasAttribute("download") || /\.pdf($|\?)/.test(a.getAttribute("href"))) { window.track("resume_download"); return; }
        if (a.host && a.host !== location.host && /^https?:/.test(a.protocol)) window.track("outbound", { host: a.host });
    }, true);
})();
