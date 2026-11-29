/* Cursor experiments for riteshsharma.me
   modes: block | ring | spotlight | off
   - default comes from data-default on the <script> tag (config.yaml → site.cursor)
   - visitors can switch with the shell command `cursor <mode>` (saved in localStorage)
   - only for fine pointers (mouse/trackpad); touch devices are untouched
   - prefers-reduced-motion: no blinking/easing */
(function () {
    "use strict";
    var fine = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    var reduce = (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) || document.documentElement.getAttribute("data-motion") === "off";
    var script = document.currentScript;
    var DEFAULT = (script && script.getAttribute("data-default")) || "off";
    var MODES = ["block", "ring", "spotlight", "off"];
    var root = document.documentElement;

    var INTERACTIVE = "a[href], button, summary, label, [role=button], .cmd-run, .sh-chips button, input[type=submit]";
    var TEXTY = "p, li, dd, dt, h1, h2, h3, h4, td, th, blockquote, pre, code, .sh-out, .tagline, .hero-lead, input, textarea";

    var mode = "off", el = null, raf = 0, x = -100, y = -100, rx = -100, ry = -100, idleT = 0, hoverEl = null, visible = false;

    function saved() { try { return localStorage.getItem("cursor"); } catch (e) { return null; } }

    function teardown() {
        cancelAnimationFrame(raf);
        if (el) el.remove();
        el = null; hoverEl = null;
        MODES.forEach(function (m) { root.classList.remove("cur-" + m); });
        root.style.removeProperty("--mx"); root.style.removeProperty("--my");
    }

    function setMode(m, persist) {
        if (MODES.indexOf(m) === -1) return false;
        teardown();
        mode = m;
        if (persist) { try { localStorage.setItem("cursor", m); } catch (e) {} }
        if (!fine || m === "off") return true;
        root.classList.add("cur-" + m);
        el = document.createElement("div");
        el.className = "cur cur-" + m + "-el";
        el.setAttribute("aria-hidden", "true");
        if (m === "spotlight") el.className = "cur-spot";
        document.body.appendChild(el);
        if (m === "ring") loop();
        place();
        return true;
    }
    window.setCursorMode = setMode;
    window.getCursorMode = function () { return { mode: mode, modes: MODES, supported: fine }; };

    function target(node) {
        if (!node || !node.closest) return null;
        var i = node.closest(INTERACTIVE);
        if (i) return { kind: "link", el: i };
        if (node.closest(TEXTY)) return { kind: "text", el: null };
        return { kind: "none", el: null };
    }

    function place() {
        if (!el) return;
        if (mode === "spotlight") {
            root.style.setProperty("--mx", x + "px");
            root.style.setProperty("--my", y + "px");
            return;
        }
        if (mode === "block") {
            var t = hoverEl;
            if (t && t.kind === "link") {
                var r = t.el.getBoundingClientRect();
                el.style.transform = "translate(" + r.left + "px," + (r.bottom + 1) + "px)";
                el.style.width = r.width + "px";
                el.style.height = "2px";
                el.className = "cur cur-block-el is-link";
            } else if (t && t.kind === "text") {
                el.style.transform = "translate(" + (x - 1) + "px," + (y - 10) + "px)";
                el.style.width = "2px";
                el.style.height = "20px";
                el.className = "cur cur-block-el is-text";
            } else {
                el.style.transform = "translate(" + x + "px," + y + "px)";
                el.style.width = "10px";
                el.style.height = "18px";
                el.className = "cur cur-block-el";
            }
            el.classList.toggle("idle", !reduce && Date.now() - idleT > 900 && !(t && t.kind === "link"));
            el.style.opacity = visible ? "1" : "0";
        }
    }

    function loop() {
        // ring eases toward the pointer
        var k = reduce ? 1 : 0.2;
        rx += (x - rx) * k; ry += (y - ry) * k;
        if (el) {
            var big = hoverEl && hoverEl.kind === "link";
            el.style.transform = "translate(" + (rx - 16) + "px," + (ry - 16) + "px) scale(" + (big ? 1.7 : 1) + ")";
            el.classList.toggle("is-link", !!big);
            el.style.opacity = visible ? "1" : "0";
        }
        raf = requestAnimationFrame(loop);
    }

    if (fine) {
        document.addEventListener("pointermove", function (e) {
            if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return;
            x = e.clientX; y = e.clientY; visible = true; idleT = Date.now();
            hoverEl = target(e.target);
            if (rx < -50) { rx = x; ry = y; }
            if (mode === "ring" && el) { el.classList.toggle("is-link", !!(hoverEl && hoverEl.kind === "link")); el.style.opacity = "1"; }
            else place();
        }, { passive: true });
        document.addEventListener("pointerdown", function () { if (el) { el.classList.remove("press"); void el.offsetWidth; el.classList.add("press"); } });
        document.addEventListener("mouseleave", function () { visible = false; if (mode !== "ring") place(); });
        window.addEventListener("scroll", function () { if (mode === "block" && hoverEl && hoverEl.kind === "link") place(); }, { passive: true });
        setInterval(function () { if (mode === "block") place(); }, 300);   // drives the idle blink
    }

    setMode(saved() || DEFAULT, false);
})();
