(function () {
    var root = document.documentElement;
    root.classList.remove("no-js");

    // Theme toggle (initial theme is set inline in <head> to avoid a flash)
    var toggle = document.getElementById("themeToggle");
    if (toggle) {
        toggle.addEventListener("click", function () {
            var next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
            root.setAttribute("data-theme", next);
            try { localStorage.setItem("theme", next); } catch (e) {}
        });
    }

    // Mobile menu
    var menu = document.getElementById("menuToggle");
    var links = document.getElementById("navLinks");
    if (menu && links) {
        menu.addEventListener("click", function () {
            var open = links.classList.toggle("open");
            menu.setAttribute("aria-expanded", String(open));
        });
        links.addEventListener("click", function (e) {
            if (e.target.tagName === "A") { links.classList.remove("open"); menu.setAttribute("aria-expanded", "false"); }
        });
    }

    // Reveal on scroll
    var reveals = document.querySelectorAll(".reveal");
    if ("IntersectionObserver" in window) {
        var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (en) {
                if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
            });
        }, { rootMargin: "0px 0px -8% 0px" });
        reveals.forEach(function (el) { io.observe(el); });
    } else {
        reveals.forEach(function (el) { el.classList.add("in"); });
    }

    // Table of contents: highlight the section being read
    var tocLinks = document.querySelectorAll(".toc a");
    if (tocLinks.length && "IntersectionObserver" in window) {
        var map = {};
        tocLinks.forEach(function (a) { map[decodeURIComponent(a.hash.slice(1))] = a; });
        var heads = Object.keys(map).map(function (id) { return document.getElementById(id); }).filter(Boolean);
        var tio = new IntersectionObserver(function (entries) {
            entries.forEach(function (en) {
                if (en.isIntersecting) {
                    tocLinks.forEach(function (a) { a.classList.remove("active"); });
                    map[en.target.id].classList.add("active");
                }
            });
        }, { rootMargin: "-80px 0px -70% 0px" });
        heads.forEach(function (h) { tio.observe(h); });
    }

    // Copy buttons on code blocks
    document.querySelectorAll(".prose .highlight").forEach(function (block) {
        var btn = document.createElement("button");
        btn.className = "copy-btn";
        btn.type = "button";
        btn.textContent = "Copy";
        btn.addEventListener("click", function () {
            var code = block.querySelector("code") || block.querySelector("pre");
            if (!navigator.clipboard) return;
            navigator.clipboard.writeText(code.innerText).then(function () {
                btn.textContent = "Copied";
                setTimeout(function () { btn.textContent = "Copy"; }, 1500);
            });
        });
        block.appendChild(btn);
    });

    // Terminal theme: type out `$ command` lines as they scroll into view
    var reduce = (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) || document.documentElement.getAttribute("data-motion") === "off";
    var cmds = Array.prototype.filter.call(document.querySelectorAll(".cmd"), function (c) { return c.textContent.trim(); });
    if (cmds.length && !reduce && "IntersectionObserver" in window) {
        var type = function (el) {
            var html = el.innerHTML, text = el.textContent, i = 0;
            el.textContent = "";
            var caret = document.createElement("span");
            caret.className = "typed-caret";
            var node = document.createTextNode("");
            el.appendChild(node); el.appendChild(caret);
            (function tick() {
                node.data = text.slice(0, ++i);
                if (i < text.length) setTimeout(tick, 22 + Math.random() * 30);
                else setTimeout(function () { el.innerHTML = html; }, 250);
            })();
        };
        var cio = new IntersectionObserver(function (entries) {
            entries.forEach(function (en) {
                if (en.isIntersecting) { cio.unobserve(en.target); type(en.target); }
            });
        }, { rootMargin: "0px 0px -10% 0px" });
        cmds.forEach(function (c) { cio.observe(c); });
    }

    // Footer year
    var y = document.getElementById("year");
    if (y) y.textContent = new Date().getFullYear();
})();

/* ---------- reading polish: progress bar, heading anchors, post link previews ---------- */
(function () {
    "use strict";
    var article = document.querySelector("article .prose");

    // 1. reading progress (post pages only)
    if (article && document.querySelector(".post-head")) {
        var bar = document.createElement("div");
        bar.className = "read-progress";
        bar.setAttribute("aria-hidden", "true");
        document.body.appendChild(bar);
        var tick = false;
        var update = function () {
            var r = article.getBoundingClientRect();
            var total = r.height - window.innerHeight * 0.6;
            var done = Math.min(1, Math.max(0, -r.top / Math.max(total, 1)));
            bar.style.transform = "scaleX(" + done + ")";
            tick = false;
        };
        window.addEventListener("scroll", function () { if (!tick) { tick = true; requestAnimationFrame(update); } }, { passive: true });
        window.addEventListener("resize", update);
        update();
    }

    // 2. heading anchors with copy-link
    document.querySelectorAll(".prose h2[id], .prose h3[id]").forEach(function (h) {
        var a = document.createElement("a");
        a.className = "anchor";
        a.href = "#" + h.id;
        a.setAttribute("aria-label", "Copy link to this section");
        a.textContent = "#";
        a.addEventListener("click", function (e) {
            var url = location.origin + location.pathname + "#" + h.id;
            history.replaceState(null, "", "#" + h.id);
            if (navigator.clipboard) {
                e.preventDefault();
                h.scrollIntoView({ behavior: "smooth", block: "start" });
                navigator.clipboard.writeText(url).then(function () {
                    a.textContent = "copied";
                    a.classList.add("done");
                    setTimeout(function () { a.textContent = "#"; a.classList.remove("done"); }, 1400);
                });
            }
        });
        h.appendChild(a);
    });

    // 3. hover previews for links to posts (pointer devices only)
    if (!window.matchMedia || !window.matchMedia("(hover: hover)").matches) return;
    var index = null, loading = null, card = null, showT = null, hideT = null;
    function load() {
        if (index) return Promise.resolve(index);
        if (!loading) loading = fetch("/search.json").then(function (r) { return r.json(); }).then(function (d) {
            index = {};
            Object.keys(d.sections).forEach(function (k) {
                d.sections[k].items.forEach(function (it) { if (it.url.indexOf("#") === -1) index[it.url] = it; });
            });
            return index;
        });
        return loading;
    }
    function keyFor(a) {
        if (a.origin !== location.origin) return null;
        var p = a.pathname.replace(/\.html$/, "").replace(/\/$/, "");
        return p === location.pathname.replace(/\.html$/, "").replace(/\/$/, "") ? null : p;
    }
    function esc(s) { var d = document.createElement("div"); d.textContent = s; return d.innerHTML; }
    function show(a, it) {
        if (!card) {
            card = document.createElement("div");
            card.className = "link-card";
            card.setAttribute("role", "tooltip");
            card.addEventListener("mouseenter", function () { clearTimeout(hideT); });
            card.addEventListener("mouseleave", hide);
            document.body.appendChild(card);
        }
        card.innerHTML = '<div class="lc-meta">' + it.date + " · " + it.mins + " min read" +
            (it.tags.length ? " · #" + it.tags.map(esc).join(" #") : "") + "</div>" +
            '<div class="lc-title">' + esc(it.title) + "</div>" +
            '<div class="lc-desc">' + it.desc + "</div>";
        var r = a.getBoundingClientRect(), w = Math.min(380, window.innerWidth - 24);
        var left = Math.min(Math.max(12, r.left), window.innerWidth - w - 12);
        card.style.width = w + "px";
        card.style.left = left + window.scrollX + "px";
        card.classList.add("on");
        var below = r.bottom + 10, h = card.offsetHeight;
        var top = below + h > window.innerHeight ? r.top - h - 10 : below;
        card.style.top = top + window.scrollY + "px";
    }
    function hide() { hideT = setTimeout(function () { if (card) card.classList.remove("on"); }, 120); }
    document.addEventListener("mouseover", function (e) {
        var a = e.target.closest && e.target.closest("a[href]");
        if (!a || a.closest(".link-card") || a.closest(".top") || a.closest(".foot")) return;
        var key = keyFor(a);
        if (!key) return;
        clearTimeout(hideT); clearTimeout(showT);
        showT = setTimeout(function () {
            load().then(function (idx) { if (idx[key]) show(a, idx[key]); });
        }, 280);
        a.addEventListener("mouseleave", function leave() { clearTimeout(showT); hide(); a.removeEventListener("mouseleave", leave); });
    });
})();

/* ---------- select-to-share quotes (post pages) ---------- */
(function () {
    "use strict";
    var prose = document.querySelector("article .prose");
    var titleEl = document.querySelector(".post-head h1");
    if (!prose || !titleEl) return;
    var title = titleEl.textContent.trim();
    var canonical = (document.querySelector('link[rel="canonical"]') || {}).href || location.href.split("#")[0];
    var pop = document.createElement("div");
    pop.className = "share-pop";
    pop.setAttribute("role", "toolbar");
    pop.setAttribute("aria-label", "Share selected text");
    pop.innerHTML = '<button type="button" data-via="copy">copy quote</button><button type="button" data-via="x">share on x</button><button type="button" data-via="linkedin">linkedin</button>';
    document.body.appendChild(pop);
    var current = null;

    function nearestHeading(node) {
        var el = node.nodeType === 1 ? node : node.parentElement;
        while (el && el !== prose && !(el.parentElement === prose)) el = el.parentElement;
        for (var n = el; n; n = n.previousElementSibling) {
            if (/^H[23]$/.test(n.tagName) && n.id) return n.id;
        }
        return "";
    }
    function link(params, anchor) {
        return canonical + "?" + params + (anchor ? "#" + anchor : "");
    }
    function hide() { pop.classList.remove("on"); current = null; }
    function show() {
        var sel = window.getSelection();
        if (!sel || sel.isCollapsed || !sel.rangeCount) return hide();
        var text = sel.toString().replace(/\s+/g, " ").trim();
        var range = sel.getRangeAt(0);
        if (text.length < 12 || text.length > 600 || !prose.contains(range.commonAncestorContainer)) return hide();
        current = { text: text, anchor: nearestHeading(range.startContainer) };
        var r = range.getBoundingClientRect();
        var touch = window.matchMedia && window.matchMedia("(hover: none)").matches;
        pop.classList.toggle("below", touch);
        pop.classList.add("on");
        var w = pop.offsetWidth, h = pop.offsetHeight;
        var left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
        var top = touch ? r.bottom + 12 : r.top - h - 10;
        var header = document.querySelector(".top");
        var minTop = header ? header.getBoundingClientRect().bottom + 8 : 8;
        if (!touch && top < minTop) { top = r.bottom + 12; pop.classList.add("below"); }
        pop.style.left = left + window.scrollX + "px";
        pop.style.top = top + window.scrollY + "px";
        pop.style.setProperty("--arrow", Math.min(Math.max(12, r.left + r.width / 2 - left), w - 12) + "px");
    }
    document.addEventListener("mouseup", function (e) { if (!pop.contains(e.target)) setTimeout(show, 10); });
    document.addEventListener("keyup", function (e) { if (e.shiftKey) show(); });
    document.addEventListener("selectionchange", function () {
        var sel = window.getSelection();
        if (!sel || sel.isCollapsed) hide();
        else if (window.matchMedia && window.matchMedia("(hover: none)").matches) { clearTimeout(show.t); show.t = setTimeout(show, 350); }
    });
    window.addEventListener("scroll", function () { if (current) show(); }, { passive: true });
    pop.addEventListener("mousedown", function (e) { e.preventDefault(); });   // keep the selection
    pop.addEventListener("click", function (e) {
        var b = e.target.closest("button");
        if (!b || !current) return;
        var via = b.getAttribute("data-via"), q = current.text, shortQ = q.length > 220 ? q.slice(0, 217) + "…" : q;
        if (via === "copy") {
            var url = link("ref=quote", current.anchor);
            var payload = "“" + q + "”\n— Ritesh Sharma, " + title + "\n" + url;
            (navigator.clipboard ? navigator.clipboard.writeText(payload) : Promise.reject()).then(function () {
                b.textContent = "copied ✓";
                setTimeout(function () { b.textContent = "copy quote"; hide(); }, 1100);
            }, function () { b.textContent = "copy failed"; });
        } else if (via === "x") {
            var xu = link("utm_source=x&utm_medium=social&utm_campaign=quote", current.anchor);
            window.open("https://twitter.com/intent/tweet?text=" + encodeURIComponent("“" + shortQ + "”") + "&url=" + encodeURIComponent(xu), "_blank", "noopener,width=600,height=500");
            hide();
        } else if (via === "linkedin") {
            var lu = link("utm_source=linkedin&utm_medium=social&utm_campaign=quote", current.anchor);
            window.open("https://www.linkedin.com/sharing/share-offsite/?url=" + encodeURIComponent(lu), "_blank", "noopener,width=600,height=600");
            hide();
        }
        if (window.track) window.track("quote_share", { via: via });
    });
})();

/* ---------- mobile menu ---------- */
(function () {
    var btn = document.getElementById("menuBtn"), nav = document.getElementById("navLinks");
    if (!btn || !nav) return;
    function set(open) {
        nav.classList.toggle("open", open);
        btn.setAttribute("aria-expanded", String(open));
        btn.textContent = open ? "[close]" : "[menu]";
    }
    btn.addEventListener("click", function () { set(!nav.classList.contains("open")); });
    nav.addEventListener("click", function (e) { if (e.target.closest("a")) set(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && nav.classList.contains("open")) { set(false); btn.focus(); } });
    document.addEventListener("click", function (e) { if (nav.classList.contains("open") && !e.target.closest(".top")) set(false); });
    window.matchMedia("(min-width: 901px)").addEventListener("change", function (m) { if (m.matches) set(false); });
})();
