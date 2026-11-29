/* Interactive shell for riteshsharma.me
   - inline on the homepage (#shell-inline)
   - as an overlay on every page: press "/" or Cmd/Ctrl+K
   - keyboard shortcuts: g h / g b / g n / g m, t (theme)
   Data comes from /search.json, which build.py generates. */
(function () {
    "use strict";

    var DATA = null, loading = null;
    function load() {
        if (DATA) return Promise.resolve(DATA);
        if (!loading) loading = fetch("/search.json").then(function (r) { return r.json(); }).then(function (d) { DATA = d; return d; });
        return loading;
    }
    function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function pad(s, n) { s = String(s); return s + Array(Math.max(1, n - s.length + 1)).join(" "); }

    // ---------- visitor preferences (saved in localStorage "prefs") ----------
    var PREFS = {
        accent: { values: ["red", "blue", "green"], def: "red", attr: "data-accent" },
        text: { values: ["small", "normal", "large"], def: "normal", attr: "data-text" },
        motion: { values: ["on", "off"], def: "on", attr: "data-motion" }
    };
    function prefs() { try { return JSON.parse(localStorage.getItem("prefs") || "{}"); } catch (e) { return {}; } }
    function savePrefs(p) { try { localStorage.setItem("prefs", JSON.stringify(p)); } catch (e) {} }
    function applyPref(key, val) {
        var spec = PREFS[key], h = document.documentElement;
        if (val === spec.def) h.removeAttribute(spec.attr); else h.setAttribute(spec.attr, val);
    }
    function userName() { var u = prefs().user; return u ? String(u).slice(0, 16) : "ritesh"; }

    var DIRS = ["blog/", "notes/", "work/", "projects/", "links/"];
    var FILES = ["about.txt", "now.txt", "stack.txt", "work.txt", "projects.txt"];

    function cwdFromLocation() {
        var p = location.pathname;
        if (p.indexOf("/blogs") === 0) return "~/blog";
        if (p.indexOf("/notes") === 0) return "~/notes";
        return "~";
    }

    function Shell(host, opts) {
        opts = opts || {};
        this.host = host;
        this.history = [];
        this.hIndex = 0;
        this.last = [];          // items from the last listing, for `open N`
        this.cwd = cwdFromLocation();
        this.onExit = opts.onExit;
        host.classList.add("sh");
        host.innerHTML =
            '<div class="sh-out" aria-live="polite"></div>' +
            '<form class="sh-line" autocomplete="off">' +
            '<label class="sh-prompt"></label>' +
            '<span class="sh-field"><span class="sh-ghost" aria-hidden="true"><span class="sh-ghost-pre"></span><span class="sh-ghost-suf"></span></span>' +
            '<input class="sh-input" type="text" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Type a command, e.g. help"></span>' +
            '</form>' +
            (opts.chips ? '<div class="sh-chips"></div>' : "");
        this.out = host.querySelector(".sh-out");
        this.input = host.querySelector(".sh-input");
        this.promptEl = host.querySelector(".sh-prompt");
        this.ghostPre = host.querySelector(".sh-ghost-pre");
        this.ghostSuf = host.querySelector(".sh-ghost-suf");
        this.suggestion = "";
        this.renderPrompt();
        var self = this;
        host.querySelector("form").addEventListener("submit", function (e) { e.preventDefault(); self.submit(); });
        this.input.addEventListener("keydown", function (e) { self.keydown(e); });
        this.input.addEventListener("input", function () { self.updateGhost(); });
        this.input.addEventListener("blur", function () { self.setGhost(""); });
        this.input.addEventListener("focus", function () { self.updateGhost(); });
        load();
        host.addEventListener("click", function (e) {
            var run = e.target.closest("[data-run]");
            if (run) { e.preventDefault(); self.run(run.getAttribute("data-run")); self.input.focus(); return; }
            var link = e.target.closest(".sh-out a[href]");
            if (link && link.origin === location.origin && !link.hasAttribute("download") && !link.target) {
                var lu = new URL(link.href);
                if (lu.pathname !== location.pathname) saveSession(self);
                else if (lu.hash && self.onExit) self.onExit();
            }
            if (!e.target.closest("a") && window.getSelection().toString() === "") self.input.focus({ preventScroll: true });
        });
        if (opts.chips) {
            host.querySelector(".sh-chips").innerHTML = opts.chips.map(function (c) {
                return '<button type="button" data-run="' + esc(c) + '">' + esc(c) + "</button>";
            }).join("");
        }
        if (opts.boot) {
            var me = this;
            this.run(opts.boot, true).then(function () { if (opts.welcome) me.print(opts.welcome); });
        } else if (opts.welcome) this.print(opts.welcome);
    }

    Shell.prototype.renderPrompt = function () {
        this.promptEl.innerHTML = '<span class="sh-user">' + esc(userName()) + '@home<span class="sh-colon">:</span></span><span class="sh-cwd">' + esc(this.cwd) + "</span>$";
    };
    Shell.prototype.print = function (html, cls) {
        var div = document.createElement("div");
        div.className = "sh-row" + (cls ? " " + cls : "");
        div.innerHTML = html;
        this.out.appendChild(div);
        this.out.scrollTop = this.out.scrollHeight;
    };
    Shell.prototype.echo = function (cmd) {
        this.print('<span class="sh-user">' + esc(userName()) + '@home</span>:<span class="sh-cwd">' + esc(this.cwd) + "</span>$ " + esc(cmd), "sh-echo");
    };
    Shell.prototype.setGhost = function (full) {
        var v = this.input.value;
        this.suggestion = full && full !== v ? full : "";
        this.ghostPre.textContent = this.suggestion ? v : "";
        if (!this.suggestion) this.ghostSuf.textContent = "";
        else if (full.indexOf(v) === 0) this.ghostSuf.textContent = full.slice(v.length);        // extend
        else this.ghostSuf.textContent = "  → " + full.split(" ").slice(-1)[0];                  // replace last word
    };
    Shell.prototype.updateGhost = function () {
        var v = this.input.value;
        if (!v || this.input.selectionStart !== v.length || this.input.scrollWidth > this.input.clientWidth) return this.setGhost("");
        this.setGhost(suggest(v, this.history));
    };
    Shell.prototype.acceptGhost = function () {
        if (!this.suggestion) return false;
        this.input.value = this.suggestion;
        this.setGhost("");
        this.updateGhost();
        return true;
    };
    Shell.prototype.submit = function () {
        var cmd = this.input.value;
        this.input.value = "";
        this.setGhost("");
        this.run(cmd);
    };
    Shell.prototype.run = function (raw, quiet) {
        var cmd = raw.trim();
        this.echo(cmd);
        if (!cmd) return Promise.resolve();
        if (!quiet) { this.history.push(cmd); this.hIndex = this.history.length; }
        var parts = cmd.split(/\s+/), name = parts[0].toLowerCase(), args = parts.slice(1);
        var fn = COMMANDS[name] || ALIASES[name] && COMMANDS[ALIASES[name]];
        var self = this;
        if (window.track && !quiet) window.track("shell_command", { cmd: fn ? (COMMANDS[name] ? name : ALIASES[name]) : "unknown" });
        if (!fn) { this.print("command not found: " + esc(name) + '. try <a href="#" data-run="help">help</a>', "sh-err"); return Promise.resolve(); }
        return load().then(function (d) { fn.call(self, args, d); }).catch(function () {
            self.print("couldn't load site data. are you offline?", "sh-err");
        });
    };
    Shell.prototype.keydown = function (e) {
        if (e.key === "ArrowUp") {
            if (this.hIndex > 0) { this.hIndex--; this.input.value = this.history[this.hIndex]; }
            this.setGhost("");
            e.preventDefault();
        } else if (e.key === "ArrowDown") {
            if (this.hIndex < this.history.length - 1) { this.hIndex++; this.input.value = this.history[this.hIndex]; }
            else { this.hIndex = this.history.length; this.input.value = ""; }
            e.preventDefault();
        } else if (e.key === "ArrowRight" && this.suggestion && this.input.selectionStart === this.input.value.length) {
            e.preventDefault();
            this.acceptGhost();
        } else if (e.key === "Tab") {
            e.preventDefault();
            if (!this.acceptGhost()) this.complete();
        } else if (e.key === "l" && e.ctrlKey) {
            e.preventDefault();
            this.out.innerHTML = "";
        } else if (e.key === "Escape" && this.onExit) {
            this.onExit();
        }
    };
    Shell.prototype.complete = function () {
        var self = this, val = this.input.value, parts = val.split(/\s+/);
        load().then(function (d) {
            var pool;
            if (parts.length <= 1) pool = Object.keys(COMMANDS);
            else {
                var c = parts[0];
                if (c === "cd") pool = DIRS.concat(["stack/", "shell/", "about/", "contact/", "meet/", "~", ".."]);
                else if (c === "ls") pool = DIRS.concat(["~", ".."]);
                else if (c === "cat") pool = FILES.concat(allItems(d).map(function (i) { return i.slug; }));
                else if (c === "open") pool = allItems(d).map(function (i) { return i.slug; }).concat(Object.keys(d.shell.links || {}));
                else if (c === "theme") pool = ["light", "dark"];
                else if (c === "man") pool = ["ritesh"];
                else if (c === "cursor") pool = ["block", "ring", "spotlight", "off"];
                else if (PREFS[c]) pool = PREFS[c].values;
                else if (c === "export") pool = ["USER="];
                else pool = [];
            }
            var word = parts[parts.length - 1];
            var hits = pool.filter(function (p) { return p.indexOf(word) === 0; });
            if (hits.length === 1) {
                parts[parts.length - 1] = hits[0];
                self.input.value = parts.join(" ") + (hits[0].slice(-1) === "/" ? "" : " ");
            } else if (hits.length > 1) {
                self.echo(val);
                self.print(hits.map(esc).join("  "), "sh-dim");
            }
        });
    };

    var ORDER = ["help", "whoami", "neofetch", "man", "ls", "cat", "cd", "settings", "cursor", "accent", "text", "motion", "export", "reset", "grep", "open", "theme", "mail", "meet", "resume", "history", "clear", "date", "pwd", "echo", "exit"];
    function argPool(cmd) {
        var slugs = DATA ? allItems(DATA).map(function (i) { return i.slug; }) : [];
        if (cmd === "ls") return ["blog/", "notes/", "work/", "projects/", "links/"];
        if (cmd === "cd") return ["blog/", "notes/", "work/", "projects/", "stack/", "links/", "about/", "contact/", "shell/", "meet/", "~"];
        if (cmd === "cat") return FILES.concat(slugs);
        if (cmd === "open") return slugs.concat(DATA ? Object.keys(DATA.shell.links || {}) : ["github", "linkedin", "resume"]);
        if (cmd === "theme") return ["light", "dark"];
        if (cmd === "man") return ["ritesh"];
        if (cmd === "cursor") return ["block", "ring", "spotlight", "off"];
        if (PREFS[cmd]) return PREFS[cmd].values;
        if (cmd === "export") return ["USER="];
        if (cmd === "grep") return ["latency", "postgres", "python", "go", "database", "performance", "concurrency"];
        return [];
    }
    function suggest(v, history) {
        for (var i = history.length - 1; i >= 0; i--) {
            if (history[i].indexOf(v) === 0 && history[i] !== v) return history[i];
        }
        var parts = v.split(" ");
        if (parts.length === 1) {
            var c = ORDER.filter(function (x) { return x.indexOf(v) === 0; })[0];
            return c || "";
        }
        var word = parts[parts.length - 1], pool = argPool(parts[0]);
        if (!word && parts.length === 2) return pool.length ? v + pool[0] : "";
        var hit = pool.filter(function (p) { return p.indexOf(word) === 0 && p !== word; })[0];
        if (hit) return v + hit.slice(word.length);
        if ((parts[0] === "cat" || parts[0] === "open") && DATA && word.length >= 2) {
            var item = findItem(DATA, word);
            if (item) return parts.slice(0, -1).join(" ") + " " + item.slug;
        }
        return "";
    }

    function findItem(d, q) {
        q = q.toLowerCase().replace(/[-_]+/g, " ").trim();
        var items = allItems(d), slugQ = q.replace(/\s+/g, "-");
        return items.filter(function (i) { return i.slug.indexOf(slugQ) === 0; })[0] ||
            items.filter(function (i) { return i.title.toLowerCase().split(/[^a-z0-9+]+/).some(function (w) { return w.indexOf(q) === 0; }); })[0] ||
            items.filter(function (i) { return i.title.toLowerCase().indexOf(q) !== -1; })[0];
    }

    function setPref(shell, key, val) {
        var spec = PREFS[key];
        val = (val || "").toLowerCase();
        if (!val) { shell.print(key + ": " + (prefs()[key] || spec.def) + '  <span class="sh-dim">(options: ' + spec.values.join(", ") + ")</span>"); return; }
        if (spec.values.indexOf(val) === -1) { shell.print(key + ": unknown value '" + esc(val) + "'. try: " + spec.values.join(", "), "sh-err"); return; }
        var p = prefs();
        if (val === spec.def) delete p[key]; else p[key] = val;
        savePrefs(p);
        applyPref(key, val);
        shell.print('<span class="sh-dim">' + key + " set to " + val + ". type </span><a href=\"#\" data-run=\"settings\">settings</a><span class=\"sh-dim\"> to see everything.</span>");
        if (window.track) window.track("customize", { setting: key + ":" + val });
    }

    function allItems(d) {
        var out = [];
        Object.keys(d.sections).forEach(function (k) { out = out.concat(d.sections[k].items); });
        return out;
    }
    function listing(shell, items) {
        shell.last = items;
        if (!items.length) { shell.print("(empty)", "sh-dim"); return; }
        shell.print(items.map(function (it, i) {
            return '<span class="sh-dim">' + pad(i + 1, 3) + it.date + "</span>  " +
                '<a href="' + esc(it.url) + '">' + esc(it.title) + "</a>" +
                (it.mins ? ' <span class="sh-dim">' + it.mins + "m</span>" : "");
        }).join("<br>"));
        shell.print('<span class="sh-dim">tip: </span><a href="#" data-run="cat 1">cat 1</a><span class="sh-dim"> for its tl;dr, </span><a href="#" data-run="open 1">open 1</a><span class="sh-dim"> to read it</span>');
    }
    function kv(shell, rows, w) {
        shell.print(rows.map(function (r) {
            return '<span class="sh-key">' + esc(pad(r[0], w || 11)) + "</span>" + esc(r.slice(1).join("  "));
        }).join("<br>"));
    }
    var SESSION = "ritesh.shell";
    function saveSession(shell) {
        try {
            sessionStorage.setItem(SESSION, JSON.stringify({
                history: shell.history.slice(-50),
                out: shell.out.innerHTML.slice(-30000),
                at: Date.now()
            }));
        } catch (e) {}
    }
    function takeSession() {
        try {
            var s = JSON.parse(sessionStorage.getItem(SESSION));
            sessionStorage.removeItem(SESSION);
            return s && Date.now() - s.at < 120000 ? s : null;
        } catch (e) { return null; }
    }
    function go(shell, url) {
        var u = new URL(url, location.href);
        shell.print('<span class="sh-dim">→ ' + esc(u.pathname + u.hash) + "</span>");
        if (u.pathname === location.pathname && u.hash) {      // same page: just scroll there
            if (shell.onExit) shell.onExit();
            setTimeout(function () { location.hash = u.hash; }, 50);
            return;
        }
        saveSession(shell);
        setTimeout(function () { location.href = u.href; }, 200);
    }
    function dirOf(arg, cwd) {
        if (!arg) return cwd === "~" ? "" : cwd.replace("~/", "");
        return arg.replace(/^~\/?/, "").replace(/\/$/, "").replace(/^blogs$/, "blog");
    }

    var COMMANDS = {
        help: function () {
            kv(this, [
                ["whoami", "who is this?"],
                ["neofetch", "the summary card"],
                ["man ritesh", "the manual"],
                ["ls [dir]", "list blog/ notes/ work/ projects/ links/"],
                ["cat <file>", "about.txt now.txt stack.txt work.txt projects.txt"],
                ["cat <n|post>", "a post's tl;dr, e.g. ls blog then cat 2"],
                ["grep <word>", "search posts and notes"],
                ["open <n|name>", "open an item from the last list, or github, resume..."],
                ["cd <dir>", "go to a page: cd blog, cd notes, cd ~"],
                ["theme", "toggle light/dark (or: theme light)"],
                ["settings", "customize the site: theme, accent, cursor, text, motion"],
                ["cursor <mode>", "block, ring, spotlight or off"],
                ["accent <c>", "red, blue or green"],
                ["text <size>", "small, normal or large"],
                ["motion on|off", "turn animations off"],
                ["export USER=x", "make the prompt yours"],
                ["mail · meet", "get in touch"],
                ["history · clear", "the usual"]
            ], 16);
            this.print('<span class="sh-dim">keys: tab completes, ↑/↓ history, ctrl+l clears. anywhere on the site: / or ⌘K opens this shell, g b blog, g n notes, g h home, t theme.</span>');
        },
        whoami: function (a, d) { this.print(esc(d.shell.whoami)); },
        neofetch: function (a, d) {
            // pixel-art "RS" drawn as SVG so it renders crisply in any font
            var R = ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"];
            var S = [".####", "#....", "#....", ".###.", "....#", "....#", "####."];
            var cell = 9, gap = 2, rects = "";
            R.forEach(function (row, y) {
                (row + ".." + S[y]).split("").forEach(function (ch, x) {
                    if (ch === "#") rects += '<rect x="' + x * (cell + gap) + '" y="' + y * (cell + gap) + '" width="' + cell + '" height="' + cell + '" rx="1.5"/>';
                });
            });
            var w = 12 * (cell + gap) - gap, h = 7 * (cell + gap) - gap;
            var logo = '<svg class="nf-logo" viewBox="0 0 ' + w + " " + h + '" width="' + w + '" height="' + h + '" aria-hidden="true" fill="currentColor">' + rects + "</svg>";
            var posts = (d.sections.blog && d.sections.blog.items.length) || 0;
            var years = new Date().getFullYear() - 2022;
            var theme = document.documentElement.getAttribute("data-theme") || "dark";
            var rows = [
                ["role", "sr. forward deployed engineer"],
                ["company", "gnani.ai"],
                ["focus", "voice ai agents, python backends"],
                ["stack", "python · django · fastapi · llms · asr/tts"],
                ["uptime", "shipping since 2022 (" + years + "+ yrs)"],
                ["posts", posts + " on latency, databases, concurrency"],
                ["shell", "riteshsh 1.0 (type help)"],
                ["theme", theme + " · red / blue / green"]
            ];
            var info = '<div class="nf-head"><span class="sh-user">ritesh</span>@<span class="sh-cwd">riteshsharma.me</span></div>' +
                '<div class="nf-rule"></div>' +
                rows.map(function (r) { return '<div class="nf-row"><span class="sh-key">' + r[0] + "</span><span>" + esc(r[1]) + "</span></div>"; }).join("") +
                '<div class="nf-swatches"><span class="nf-sw nf-r"></span><span class="nf-sw nf-b"></span><span class="nf-sw nf-g"></span><span class="nf-sw nf-k"></span></div>';
            this.print('<div class="nf">' + logo + '<div class="nf-info">' + info + "</div></div>");
        },
        man: function (args) {
            var page = (args[0] || "").toLowerCase();
            if (!page) { this.print("what manual page do you want?  try: <a href=\"#\" data-run=\"man ritesh\">man ritesh</a>", "sh-dim"); return; }
            if (page !== "ritesh") { this.print("no manual entry for " + esc(page) + ". try <a href=\"#\" data-run=\"man ritesh\">man ritesh</a> or <a href=\"#\" data-run=\"help\">help</a>", "sh-dim"); return; }
            var H = function (s) { return '<span class="man-h">' + s + "</span>"; };
            this.print('<pre class="man">' +
                '<span class="sh-dim">RITESH(1)                  User Commands                  RITESH(1)</span>\n\n' +
                H("NAME") + "\n     ritesh — forward deployed engineer, voice ai, python backends\n\n" +
                H("SYNOPSIS") + "\n     ritesh [--voice-agents] [--performance] [--problem &lt;business&gt;]\n\n" +
                H("DESCRIPTION") + "\n     Turns business problems into voice agents and automations that\n     real customers talk to. Previously made Django backends fast.\n\n" +
                H("OPTIONS") +
                "\n     <b>--voice-agents</b>   llms, slms, asr, tts, agentic flows" +
                "\n     <b>--performance</b>    profiling, query tuning, caching, p99 hunting" +
                "\n     <b>--teach</b>          webinars, knowledge-sharing sessions\n\n" +
                H("BUGS") + "\n     Rewrites blog posts until happy with them.\n     Cannot leave an N+1 query alone.\n\n" +
                H("SEE ALSO") + '\n     <a href="#" data-run="ls blog">blog(1)</a>, <a href="#" data-run="ls notes">notes(1)</a>, <a href="/meet">meet(1)</a>, <a href="https://github.com/theriteshsharma" target="_blank" rel="noopener">github(1)</a>' +
                "</pre>");
        },
        ls: function (args, d) {
            var dir = dirOf(args[0], this.cwd);
            if (!dir || dir === ".") {
                this.print(DIRS.map(function (x) { return '<a href="#" data-run="ls ' + x + '" class="sh-dir">' + x + "</a>"; }).join("  ") +
                    "  " + FILES.map(function (f) { return '<a href="#" data-run="cat ' + f + '">' + f + "</a>"; }).join("  "));
                return;
            }
            if (d.sections[dir]) return listing(this, d.sections[dir].items);
            if (dir === "work") return kv(this, d.shell.work, 12);
            if (dir === "projects") return kv(this, d.shell.projects, 18);
            if (dir === "links") {
                var self = this;
                this.print(Object.keys(d.shell.links).map(function (k) { return '<a href="' + esc(d.shell.links[k]) + '"' + (/^http/.test(d.shell.links[k]) ? ' target="_blank" rel="noopener"' : "") + ">" + k + "</a>"; }).join("  "));
                return self;
            }
            this.print("ls: " + esc(args[0]) + ": no such directory", "sh-err");
        },
        cat: function (args, d) {
            var f = (args[0] || "").replace(/^~\//, "");
            if (f === "about.txt") { this.print(esc(d.shell.whoami)); if (document.getElementById("about")) this.print('<a href="/#about">read the full story ↓</a>'); else this.print('<a href="/#about">read the full story →</a>'); }
            else if (f === "now.txt") kv(this, d.shell.now);
            else if (f === "stack.txt") kv(this, d.shell.stack);
            else if (f === "work.txt") kv(this, d.shell.work, 12);
            else if (f === "projects.txt") kv(this, d.shell.projects, 18);
            else if (!f) this.print("usage: cat <file|post>  (try: cat now.txt, or ls blog then cat 1)", "sh-dim");
            else {
                var n = parseInt(f, 10), slug = f.replace(/^(blog|notes)\//, "").replace(/\.md$/, "");
                var post = (n && this.last[n - 1]) || findItem(d, slug);
                if (!post) { this.print("cat: " + esc(f) + ": no such file", "sh-err"); return; }
                this.print('<span class="sh-title">' + esc(post.title) + "</span>\n" +
                    '<span class="sh-dim">' + post.date + (post.mins ? " · " + post.mins + " min read" : "") +
                    (post.tags.length ? " · #" + post.tags.map(esc).join(" #") : "") + "</span>");
                this.print(esc(post.tldr || post.desc || "(no summary)"));
                this.print('<a href="' + esc(post.url) + '">read the full post →</a>');
            }
        },
        grep: function (args, d) {
            var q = args.join(" ").replace(/^-\w+\s*/, "").replace(/^["']|["']$/g, "").toLowerCase();
            if (!q) { this.print("usage: grep <word>  (try: grep postgres)", "sh-dim"); return; }
            var hits = allItems(d).filter(function (it) {
                return (it.title + " " + it.desc + " " + it.tags.join(" ")).toLowerCase().indexOf(q) !== -1;
            });
            if (!hits.length) { this.print("no matches for '" + esc(q) + "'", "sh-dim"); return; }
            listing(this, hits);
        },
        open: function (args, d) {
            var a = (args[0] || "").toLowerCase();
            if (!a) { this.print("usage: open <n|name>", "sh-dim"); return; }
            var n = parseInt(a, 10);
            if (n && this.last[n - 1]) return go(this, this.last[n - 1].url);
            var links = d.shell.links || {};
            if (links[a]) {
                if (/^(https?:|mailto:)/.test(links[a])) { this.print('<span class="sh-dim">→ ' + esc(links[a]) + "</span>"); window.open(links[a], /^mailto:/.test(links[a]) ? "_self" : "_blank", "noopener"); return; }
                return go(this, links[a]);
            }
            var item = findItem(d, args.join(" "));
            if (item) return go(this, item.url);
            this.print("open: nothing called '" + esc(a) + "'", "sh-err");
        },
        cd: function (args, d) {
            var dir = (args[0] || "~").replace(/\/$/, "");
            if (dir === "~" || dir === ".." || dir === "/" || dir === "~/") return go(this, "/");
            dir = dir.replace(/^~\//, "").replace(/^\.\//, "").toLowerCase();
            var ALIAS = { blogs: "blog", posts: "blog", writing: "blog", log: "notes", links: "contact", mail: "contact", skills: "stack" };
            dir = ALIAS[dir] || dir;
            if (d.sections[dir]) return go(this, d.sections[dir].path);
            var HOME = ["about", "shell", "work", "projects", "stack", "contact"];
            if (HOME.indexOf(dir) !== -1) return go(this, "/#" + dir);
            if (dir === "meet") return go(this, "/meet");
            if (dir === "resume" || dir === "resume.pdf") return COMMANDS.resume.call(this, [], d);
            this.print("cd: " + esc(args[0]) + ": no such directory", "sh-err");
        },
        settings: function () {
            var p = prefs(), cur = window.getCursorMode ? window.getCursorMode().mode : "off";
            var theme = document.documentElement.getAttribute("data-theme") || "dark";
            var opt = function (cmd, vals, now) {
                return vals.map(function (v) {
                    return v === now ? '<span class="sh-on">[' + v + "]</span>" : '<a href="#" data-run="' + cmd + " " + v + '">' + v + "</a>";
                }).join(" ");
            };
            var rows = [
                ["theme", opt("theme", ["dark", "light"], theme)],
                ["accent", opt("accent", PREFS.accent.values, p.accent || "red")],
                ["cursor", opt("cursor", ["block", "ring", "spotlight", "off"], cur)],
                ["text", opt("text", PREFS.text.values, p.text || "normal")],
                ["motion", opt("motion", PREFS.motion.values, p.motion || "on")],
                ["user", esc(userName()) + ' <span class="sh-dim">(export USER=yourname)</span>']
            ];
            this.print(rows.map(function (r) { return '<span class="sh-key">' + pad(r[0], 8) + "</span>" + r[1]; }).join("<br>"));
            this.print('<span class="sh-dim">click an option, or type it. </span><a href="#" data-run="reset">reset</a><span class="sh-dim"> restores defaults. saved in this browser only.</span>');
        },
        accent: function (args) { setPref(this, "accent", args[0]); },
        text: function (args) { setPref(this, "text", args[0]); },
        motion: function (args) { setPref(this, "motion", args[0]); },
        export: function (args) {
            var m = (args.join(" ").match(/^USER=["']?([^"']*)["']?$/i) || [])[1];
            if (m === undefined) { this.print("usage: export USER=yourname", "sh-dim"); return; }
            var name = m.toLowerCase().replace(/[^a-z0-9_.-]/g, "").slice(0, 16);
            var p = prefs();
            if (name) p.user = name; else delete p.user;
            savePrefs(p);
            this.renderPrompt();
            this.print(name ? "hi " + esc(name) + ". the prompt is yours now." : "USER cleared.", "sh-dim");
            if (window.track) window.track("customize", { setting: "user" });
        },
        reset: function () {
            savePrefs({});
            Object.keys(PREFS).forEach(function (k) { applyPref(k, PREFS[k].def); });
            try { localStorage.removeItem("cursor"); } catch (e) {}
            if (window.setCursorMode) window.setCursorMode((document.querySelector("script[data-default]") || {}).getAttribute ? document.querySelector("script[data-default]").getAttribute("data-default") : "off", false);
            this.renderPrompt();
            this.print("settings reset to defaults. theme left as is (theme dark|light).", "sh-dim");
        },
        cursor: function (args) {
            var info = window.getCursorMode ? window.getCursorMode() : null;
            if (!info) { this.print("cursor experiments aren't loaded on this page.", "sh-err"); return; }
            var m = (args[0] || "").toLowerCase();
            if (!m) {
                this.print("cursor: " + info.mode + '  <span class="sh-dim">(options: </span>' +
                    info.modes.map(function (x) { return '<a href="#" data-run="cursor ' + x + '">' + x + "</a>"; }).join(" ") +
                    '<span class="sh-dim">)</span>');
                if (!info.supported) this.print("custom cursors only run with a mouse or trackpad.", "sh-dim");
                return;
            }
            if (!window.setCursorMode(m, true)) { this.print("cursor: unknown mode '" + esc(m) + "'. try: " + info.modes.join(", "), "sh-err"); return; }
            this.print('<span class="sh-dim">cursor set to ' + esc(m) + (info.supported ? "" : " (needs a mouse to show)") + "</span>");
        },
        theme: function (args) {
            var root = document.documentElement;
            var next = args[0] === "light" || args[0] === "dark" ? args[0] : (root.getAttribute("data-theme") === "light" ? "dark" : "light");
            root.setAttribute("data-theme", next);
            try { localStorage.setItem("theme", next); } catch (e) {}
            this.print('<span class="sh-dim">theme set to ' + next + "</span>");
        },
        mail: function (a, d) { this.print('<a href="' + esc(d.shell.links.email) + '">' + esc(d.shell.links.email.replace("mailto:", "")) + '</a> <span class="sh-dim">or use the form in </span><a href="/#contact">07 contact</a>'); },
        meet: function () { go(this, "/meet"); },
        resume: function (a, d) { this.print('<a href="' + esc(d.shell.links.resume) + '" download>resume.pdf</a>'); },
        history: function () { this.print(this.history.map(function (h, i) { return '<span class="sh-dim">' + pad(i + 1, 4) + "</span>" + esc(h); }).join("<br>")); },
        clear: function () { this.out.innerHTML = ""; },
        date: function () { this.print(esc(new Date().toString())); },
        echo: function (args) { this.print(esc(args.join(" ").replace(/\$USER|\$\{USER\}/g, userName()))); },
        pwd: function () { this.print(esc(this.cwd.replace("~", "/home/ritesh"))); },
        sudo: function () { this.print("ritesh is not in the sudoers file. this incident will be reported. 🙂", "sh-err"); },
        rm: function () { this.print("nice try.", "sh-err"); },
        exit: function () { if (this.onExit) this.onExit(); else this.print("logout... just kidding, you're home.", "sh-dim"); }
    };
    var ALIASES = { "?": "help", fetch: "neofetch", config: "settings", prefs: "settings", customize: "settings", font: "text", color: "accent", colour: "accent", dir: "ls", ll: "ls", search: "grep", find: "grep", cls: "clear", contact: "mail", logout: "exit", quit: "exit" };

    // ---------- inline shell (homepage) ----------
    var inline = document.getElementById("shell-inline");
    if (inline) {
        new Shell(inline, {
            boot: "neofetch",
            welcome: '<span class="sh-dim">this is a real (tiny) shell. type </span><a href="#" data-run="help">help</a><span class="sh-dim">, or tap a suggestion below.</span>',
            chips: ["help", "settings", "man ritesh", "ls blog", "cursor ring", "accent blue"]
        });
    }

    // ---------- overlay shell (every page) ----------
    var overlay = null, overlayShell = null, lastFocus = null;
    function openOverlay(silent) {
        if (!silent && window.track) window.track("shell_open", { page: location.pathname });
        if (!overlay) {
            overlay = document.createElement("div");
            overlay.className = "sh-overlay";
            overlay.setAttribute("role", "dialog");
            overlay.setAttribute("aria-modal", "true");
            overlay.setAttribute("aria-label", "Command shell");
            overlay.innerHTML = '<div class="window sh-window"><div class="window-bar"><i></i><i></i><i></i><span>ritesh@home: ' + esc(cwdFromLocation()) + '</span><button type="button" class="sh-close" aria-label="Close">esc</button></div><div class="sh-host"></div></div>';
            document.body.appendChild(overlay);
            overlayShell = new Shell(overlay.querySelector(".sh-host"), {
                onExit: closeOverlay,
                boot: silent ? "" : "neofetch",
                welcome: silent ? "" : '<span class="sh-dim">type </span><a href="#" data-run="help">help</a><span class="sh-dim">, </span><a href="#" data-run="ls">ls</a><span class="sh-dim"> or </span><a href="#" data-run="grep latency">grep latency</a><span class="sh-dim">. esc to close.</span>'
            });
            overlay.addEventListener("mousedown", function (e) { if (e.target === overlay) closeOverlay(); });
            overlay.querySelector(".sh-close").addEventListener("click", closeOverlay);
            load();
        }
        lastFocus = document.activeElement;
        overlay.classList.add("open");
        document.documentElement.classList.add("sh-lock");
        setTimeout(function () { overlayShell.input.focus(); }, 10);
    }
    function closeOverlay() {
        if (!overlay) return;
        overlay.classList.remove("open");
        document.documentElement.classList.remove("sh-lock");
        if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
    window.shellRun = function (cmd) {
        openOverlay(true);
        overlayShell.run(cmd);
    };

    // clickable `$ command` lines on the page (data-cmd says what to run)
    document.querySelectorAll(".cmd[data-cmd]").forEach(function (el) {
        el.setAttribute("role", "button");
        el.setAttribute("tabindex", "0");
        el.setAttribute("title", "run in shell: " + el.getAttribute("data-cmd"));
        el.classList.add("cmd-run");
        var run = function () { if (window.track) window.track("cmd_click", { cmd: el.getAttribute("data-cmd").split(" ")[0] }); window.shellRun(el.getAttribute("data-cmd")); };
        el.addEventListener("click", run);
        el.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); run(); } });
    });

    var resumed = takeSession();
    if (resumed) {
        openOverlay(true);
        overlayShell.out.innerHTML = resumed.out || "";
        overlayShell.history = resumed.history || [];
        overlayShell.hIndex = overlayShell.history.length;
        overlayShell.print('<span class="sh-dim">now at ' + esc(location.pathname) + " · esc to close</span>");
    }

    document.querySelectorAll("[data-open-shell]").forEach(function (b) {
        b.addEventListener("click", function (e) { e.preventDefault(); openOverlay(); });
    });

    // ---------- global keyboard shortcuts ----------
    var pendingG = 0;
    document.addEventListener("keydown", function (e) {
        var t = e.target, typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); overlay && overlay.classList.contains("open") ? closeOverlay() : openOverlay(); return; }
        if (e.key === "Escape" && overlay && overlay.classList.contains("open")) { closeOverlay(); return; }
        if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.key === "/") { e.preventDefault(); openOverlay(); return; }
        if (pendingG && Date.now() - pendingG < 900) {
            pendingG = 0;
            var map = { h: "/", b: "/blogs/", n: "/notes/", m: "/meet" };
            if (map[e.key]) { location.href = map[e.key]; }
            return;
        }
        if (e.key === "g") { pendingG = Date.now(); return; }
        if (e.key === "t") { var b = document.getElementById("themeToggle"); if (b) b.click(); }
    });
})();
