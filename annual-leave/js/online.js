/* Annual Leave Planner — online backend for GitHub Pages.
   Unlocks with the staff dashboard PIN, then talks to Supabase through PIN-checked database functions.
   The shared front end (app.js) calls window.AL_API(method, url, body) with the same routes as the ASP.NET version. */
(function () {
    "use strict";

    const CFG = {
        url: "https://lvqzoqybrebkuskixkkr.supabase.co",
        key: "sb_publishable_iSmt5VSWg5Pa-36bVmhjIg_krtV4X0V",   // public key: it can only call the PIN-checked al_* functions
        organisation: "Government Services Centre - Gaafu Dhaalu Atoll",
        organisationDv: "ސަރުކާރުގެ ޚިދުމާތު މަރުކަޒު - ގދ. އަތޮޅު",
        entitlementDays: 30,
        weekendDays: [5, 6]
    };
    const PIN_KEY = "gscdash";   // same session key the staff dashboard uses
    const PIN_LEN = 4;

    let pin = null;
    let cache = { staff: [], events: [] };

    // ---------- Supabase ----------

    async function rpc(fn, args) {
        let res;
        try {
            res = await fetch(`${CFG.url}/rest/v1/rpc/${fn}`, {
                method: "POST",
                headers: { "Content-Type": "application/json", apikey: CFG.key },
                body: JSON.stringify(args)
            });
        } catch {
            throw new Error("Can't reach the leave database. Check the internet connection.");
        }
        let data = null;
        try { data = await res.json(); } catch { /* empty */ }
        if (!res.ok) throw new Error((data && (data.message || data.hint)) || `Server error (${res.status})`);
        if (data && data.ok === false) {
            const e = new Error(data.error === "PIN_NOT_SET" ? "The planner hasn't been activated yet." : data.error);
            e.code = data.error;
            throw e;
        }
        return data;
    }

    async function load() {
        const d = await rpc("al_load", { p_pin: pin });
        cache = { staff: d.staff || [], events: d.events || [] };
    }

    // ---------- dashboard PIN check (same encrypted payload as ../index.html) ----------

    async function dashboardPinIsValid(p) {
        const html = await (await fetch("../index.html", { cache: "no-store" })).text();
        const m = /const PAYLOAD = (\{[^;]*\});/.exec(html);
        if (!m) throw new Error("Couldn't read the dashboard to check the PIN.");
        const P = JSON.parse(m[1]);
        const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
        try {
            const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(p), "PBKDF2", false, ["deriveKey"]);
            const key = await crypto.subtle.deriveKey(
                { name: "PBKDF2", salt: b64(P.salt), iterations: P.iter, hash: "SHA-256" },
                base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
            await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(P.iv) }, key, b64(P.data));
            return true;
        } catch {
            return false;
        }
    }

    async function unlockWith(p) {
        pin = p;
        try {
            await load();
        } catch (e) {
            if (e.code !== "PIN_NOT_SET") throw e;
            // First use: activate the planner with the dashboard PIN.
            if (!(await dashboardPinIsValid(p))) throw new Error("Incorrect PIN.");
            await rpc("al_claim_pin", { p_pin: p });
            await load();
        }
        try { sessionStorage.setItem(PIN_KEY, p); } catch { /* private mode */ }
    }

    // ---------- lock screen ----------

    const lock = document.getElementById("lock");
    const dotsEl = document.getElementById("lockDots");
    const msgEl = document.getElementById("lockMsg");
    const padEl = document.getElementById("lockPad");
    let entered = "";
    let busy = false;
    let resolveReady;
    window.AL_READY = new Promise((r) => { resolveReady = r; });

    function drawDots(err) {
        dotsEl.innerHTML = Array.from({ length: PIN_LEN }, (_, i) => `<span class="ldot${i < entered.length ? " on" : ""}"></span>`).join("");
        dotsEl.classList.toggle("err", !!err);
    }
    function setMsg(text, bad) { msgEl.textContent = text || " "; msgEl.classList.toggle("bad", !!bad); }

    async function tryUnlock(p, silent) {
        busy = true;
        if (!silent) setMsg("Checking…");
        try {
            await unlockWith(p);
            lock.classList.add("hidden");
            document.body.classList.remove("locked");
            resolveReady();
        } catch (e) {
            pin = null;
            try { sessionStorage.removeItem(PIN_KEY); } catch { /* ignore */ }
            if (!silent) {
                setMsg(e.message, true);
                drawDots(true);
                const card = document.getElementById("lockCard");
                card.classList.remove("shake"); void card.offsetWidth; card.classList.add("shake");
            }
            setTimeout(() => { entered = ""; drawDots(); }, 450);
        }
        busy = false;
    }

    function press(k) {
        if (busy) return;
        if (k === "del") entered = entered.slice(0, -1);
        else if (entered.length < PIN_LEN) entered += k;
        drawDots();
        setMsg("");
        if (entered.length === PIN_LEN) tryUnlock(entered);
    }

    padEl.innerHTML = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"].map((k) =>
        k === "" ? "<span></span>"
            : k === "del" ? '<button class="lkey ghost" data-k="del" aria-label="Delete">&#9003;</button>'
                : `<button class="lkey" data-k="${k}">${k}</button>`).join("");
    padEl.addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (b) press(b.dataset.k); });
    document.addEventListener("keydown", (e) => {
        if (lock.classList.contains("hidden")) return;
        if (/^[0-9]$/.test(e.key)) press(e.key);
        else if (e.key === "Backspace") press("del");
    });
    drawDots();

    document.getElementById("lockBtn").addEventListener("click", () => {
        try { sessionStorage.removeItem(PIN_KEY); } catch { /* ignore */ }
        location.reload();
    });

    let saved = null;
    try { saved = sessionStorage.getItem(PIN_KEY); } catch { /* ignore */ }
    if (saved && /^[0-9]{4}$/.test(saved)) tryUnlock(saved, true);

    // ---------- API adapter (same routes as the ASP.NET version) ----------

    const toPerson = (s) => ({
        id: s.id, first: s.first, last: s.last, department: s.department, jobTitle: s.jobtitle,
        active: s.active, name: `${s.first} ${s.last}`.trim()
    });
    const day = (v) => (v ? String(v).slice(0, 10) : null);
    const isValid = (e) => e.start && e.end && day(e.end) > day(e.start);

    function upsert(list, item) {
        const i = list.findIndex((x) => x.id === item.id);
        if (i >= 0) list[i] = item; else list.push(item);
    }

    window.AL_REFRESH = load;

    window.AL_API = async function (method, url, body) {
        const u = new URL(url, location.href);
        const path = u.pathname.replace(/^.*\/api\//, "/api/");
        let m;

        if (method === "GET" && path === "/api/config") return CFG;

        if (method === "GET" && path === "/api/persons") {
            return cache.staff.map(toPerson).sort((a, b) =>
                a.first.localeCompare(b.first, undefined, { sensitivity: "base" }) || a.last.localeCompare(b.last, undefined, { sensitivity: "base" }));
        }

        if (method === "GET" && path === "/api/events") {
            const s = u.searchParams.get("start"), e = u.searchParams.get("end");
            return cache.events.filter((x) => isValid(x) && day(x.start) < e && day(x.end) > s);
        }

        if (method === "GET" && path === "/api/events/invalid") return cache.events.filter((x) => !isValid(x));

        if ((method === "POST" && path === "/api/events") || (method === "PUT" && (m = /^\/api\/events\/(\d+)$/.exec(path)))) {
            const d = await rpc("al_save_leave", {
                p_pin: pin, p_id: m ? Number(m[1]) : null, p_person: body.personId, p_start: day(body.start), p_end: day(body.end)
            });
            upsert(cache.events, d.event);
            return d.event;
        }

        if (method === "DELETE" && (m = /^\/api\/events\/(\d+)$/.exec(path))) {
            await rpc("al_delete_leave", { p_pin: pin, p_id: Number(m[1]) });
            cache.events = cache.events.filter((x) => x.id !== Number(m[1]));
            return null;
        }

        if ((method === "POST" && path === "/api/persons") || (method === "PUT" && (m = /^\/api\/persons\/(.+)$/.exec(path)))) {
            const d = await rpc("al_save_staff", {
                p_pin: pin, p_id: m ? decodeURIComponent(m[1]) : null, p_first: body.first || "", p_last: body.last || "",
                p_department: body.department || "", p_jobtitle: body.jobTitle || "", p_active: body.active !== false
            });
            upsert(cache.staff, d.staff);
            return toPerson(d.staff);
        }

        if (method === "DELETE" && (m = /^\/api\/persons\/(.+)$/.exec(path))) {
            const id = decodeURIComponent(m[1]);
            await rpc("al_delete_staff", { p_pin: pin, p_id: id });
            cache.staff = cache.staff.filter((x) => x.id !== id);
            return null;
        }

        throw new Error(`Unsupported request: ${method} ${path}`);
    };
})();
