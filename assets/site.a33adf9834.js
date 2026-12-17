(() => {
    const S = window.SITE;
    const $ = (s) => document.querySelector(s);
    const $$ = (s) => [...document.querySelectorAll(s)];
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nf = (v, dec = 0) => v.toLocaleString(S.numberLocale, { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const tpl = (t, p) => t.replace(/:(\w+)/g, (_, k) => (k in p ? p[k] : ':' + k));
    const check = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

    /* Partner reference: a visitor who came from a partner's link (?ref=code, with ref_at = when the link was
       opened) is remembered for 30 days in this browser; the first partner within the 30 days keeps it. Links
       into the app (data-app) carry it along, so a trial request made there is credited to that partner. */
    const REF_KEY = 'hr_ref',
        REF_DAYS = 30,
        now = Math.floor(Date.now() / 1000);
    const readRef = () => {
        let v = null;
        try {
            v = JSON.parse(localStorage.getItem(REF_KEY) || 'null');
        } catch {
            /* storage blocked or bad value: ignore */
        }
        if (!v) {
            const m = document.cookie.match(/(?:^|; )hr_ref=([^;]*)/);
            if (m)
                try {
                    v = JSON.parse(decodeURIComponent(m[1]));
                } catch {
                    /* storage blocked or bad value: ignore */
                }
        }
        return v && /^[a-z0-9]{4,12}$/i.test(v.code) && now - v.at < REF_DAYS * 86400 ? v : null;
    };
    const query = new URLSearchParams(location.search);
    let ref = readRef();
    const incoming = query.get('ref');
    if (incoming && /^[a-z0-9]{4,12}$/i.test(incoming)) {
        if (!ref) {
            const at = parseInt(query.get('ref_at') || '', 10);
            const sig = query.get('ref_sig') || '';
            ref = { code: incoming.toLowerCase(), at: at > now - REF_DAYS * 86400 && at <= now + 300 ? at : now, sig, page: location.pathname };
            const json = JSON.stringify(ref);
            try {
                localStorage.setItem(REF_KEY, json);
            } catch {
                /* storage blocked or bad value: ignore */
            }
            document.cookie = `${REF_KEY}=${encodeURIComponent(json)}; max-age=${REF_DAYS * 86400}; path=/; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
        }
        query.delete('ref');
        query.delete('ref_at');
        query.delete('ref_sig');
        history.replaceState(null, '', location.pathname + (query.toString() ? '?' + query : '') + location.hash);
    }
    if (ref) {
        $$('a[data-app]').forEach((a) => {
            if (!/^https?:/i.test(a.getAttribute('href') || '')) return;
            const u = new URL(a.href);
            u.searchParams.set('ref', ref.code);
            u.searchParams.set('ref_at', String(ref.at));
            if (ref.sig) u.searchParams.set('ref_sig', ref.sig);
            u.searchParams.set('ref_page', ref.page || '/');
            a.href = u.toString();
        });
    }

    /* Language menu: opens on click, closes on a click outside or Esc; arrow keys move between languages */
    const lb = $('.lang-btn'),
        lm = $('#langmenu');
    if (lb && lm) {
        const items = () => [...lm.querySelectorAll('a')];
        const open = (v, focus) => {
            lm.hidden = !v;
            lb.setAttribute('aria-expanded', String(v));
            if (v && focus) (lm.querySelector('[aria-current]') || items()[0]).focus();
        };
        lb.addEventListener('click', () => open(lm.hidden, false));
        lb.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                open(true, true);
            }
        });
        lm.addEventListener('keydown', (e) => {
            const list = items(),
                k = list.indexOf(document.activeElement);
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                list[(k + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length].focus();
            }
        });
        document.addEventListener('click', (e) => !lm.hidden && !e.target.closest('#lang') && open(false));
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !lm.hidden) {
                open(false);
                lb.focus();
            }
        });
    }

    /* Today: the live day, as in the app: working time in green, each break in orange, then green again */
    const TOTAL = 75 * 60,
        SHIFT = 8 * 3600,
        C = 540.4;
    let left = TOTAL,
        on = false,
        day = [{ k: 'w', s: 150 * 60 }], // the day so far: work and break stretches, in seconds
        tick = null;
    const fmt = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    function drawRing() {
        $('#left').textContent = fmt(left);
        $('#left').style.color = on ? 'var(--peachd)' : '';
        $('#pr').style.strokeDashoffset = (C * (1 - left / TOTAL)).toFixed(1);
        $('#pr').style.stroke = on ? 'url(#g)' : 'var(--green)';
        $('#used').textContent = tpl(S.t.used, { min: Math.round((TOTAL - left) / 60) });
        const done = day.reduce((a, p) => a + p.s, 0);
        $('#segs').innerHTML =
            day.map((p) => `<i class="${p.k}" style="flex:${p.s} 1 0"></i>`).join('') +
            `<i class="f" style="flex:${Math.max(SHIFT - done, 1)} 1 0"></i>`;
    }
    const add = (k, secs) => {
        const last = day[day.length - 1];
        if (last && last.k === k) last.s += secs;
        else day.push({ k, s: secs });
    };
    // The clock runs fast: a working stretch grows in green, a break in orange while the countdown runs.
    function run() {
        clearInterval(tick);
        tick = setInterval(() => {
            const done = day.reduce((a, p) => a + p.s, 0);
            if (on) {
                if (left <= 0) return setOn(false);
                const step = Math.min(45, left);
                left -= step;
                add('b', step);
            } else if (done < SHIFT) {
                add('w', 60);
            } else {
                clearInterval(tick);
            }
            drawRing();
        }, 120);
    }
    function setOn(v) {
        on = v;
        const st = $('#st');
        st.textContent = on ? S.t.onBreak : S.t.working;
        st.style.background = on ? 'var(--palep)' : 'var(--paleg)';
        st.style.color = on ? 'var(--peachd)' : 'var(--green)';
        $('#tbt').textContent = on ? S.t.end : S.t.start;
        // As in the app: "Start break" is the peach button, "End break" the dark one.
        $('#tb').className = 'btn tbtn ' + (on ? 'pri' : 'peach');
        if (!on) add('w', 0);
        drawRing();
        if (!reduce) run();
    }
    let demo = false;
    $('#tb').addEventListener('click', () => {
        demo = false;
        setOn(!on);
    });
    setOn(false);
    if (!reduce) {
        // Working for a moment, a short break, then back to work.
        setTimeout(() => {
            if (!on && left === TOTAL) {
                demo = true;
                setOn(true);
                setTimeout(() => demo && on && setOn(false), 2600);
            }
        }, 1600);
    }
    setTimeout(() => $('#fa').classList.add('in'), reduce ? 0 : 900);
    setTimeout(() => $('#fb').classList.add('in'), reduce ? 0 : 1700);

    /* marquee */
    const star = '<svg class="i" viewBox="0 0 24 24"><path d="M12 3l1.9 5.8L20 10l-5 3.6L16.2 20 12 16.5 7.8 20 9 13.6 4 10l6.1-1.2Z"/></svg>';
    $('#mq').innerHTML = [...S.marquee, ...S.marquee].map((t) => `<span>${star}${esc(t)}</span>`).join('');

    /* leave chart: 22 days a year, +1.83 a month; peach = months with days taken */
    const usedM = [0, 0, 0, 4, 0, 0, 0, 2, 0, 0, 0, 1.5];
    $('#months').innerHTML = S.months
        .map((m, i) => `<i data-h="${(((22 / 12) * (i + 1)) / 22) * 100}" class="${usedM[i] ? 'used' : ''}"></i>`)
        .join('');
    $('#mlab').innerHTML = S.months.map((m) => `<span>${esc(m)}</span>`).join('');

    /* payslip: a net contract, as is usual in Albania: 120,000 agreed net, the company pays the rest on top (2026 rates) */
    const money = (v, kind) => (kind === 'plus' ? '+ ' : v < 0 ? '− ' : '') + nf(Math.abs(v)) + ' L';
    $('#lines').innerHTML = S.payslip
        .map(
            ([label, note, v, kind], i) =>
                `<div class="row ${kind || ''}" style="transition-delay:${i * 0.18}s"><div>${esc(label)}<small>${esc(note)}</small></div><span class="v ${kind === 'plus' ? 'neg' : ''}">${money(v, kind)}</span></div>`,
        )
        .join('');

    /* team today */
    const tones = {
        break: ['var(--palep)', 'var(--peachd)'],
        work: ['var(--paleg)', 'var(--green)'],
        over: ['var(--paler)', 'var(--red)'],
        leave: ['var(--paleb)', 'var(--blued)'],
    };
    $('#team').innerHTML = S.team
        .map(([name, status, tone, pct]) => {
            const [bg, c] = tones[tone];
            const photo = S.avatars[name.split(' ')[0].toLowerCase()];
            const initials = name
                .split(' ')
                .map((x) => x[0])
                .join('');
            const face = photo
                ? `<img src="${esc(photo)}" alt="" width="40" height="40" loading="lazy">`
                : `<span class="ini" style="background:${bg};color:${c}">${esc(initials)}</span>`;
            return `<div class="member"><span class="av">${face}<i class="st" style="background:${c}"></i></span><div class="who"><div>${esc(name)}</div><div>${esc(status)}</div></div>${pct ? `<div class="bar" aria-hidden="true"><i data-w="${pct}" style="background:${c}"></i></div>` : ''}</div>`;
        })
        .join('');

    /* count up */
    function count(el, to, suffix, dec) {
        if (reduce) return (el.textContent = nf(to, dec) + suffix);
        const t0 = performance.now(),
            d = 1400;
        const f = (t) => {
            const k = Math.min(1, (t - t0) / d),
                e = 1 - (1 - k) ** 3;
            el.textContent = nf(to * e, dec) + suffix;
            if (k < 1) requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
    }

    /* reveal on scroll */
    const io = new IntersectionObserver(
        (es) =>
            es.forEach((e) => {
                if (!e.isIntersecting) return;
                const t = e.target;
                t.classList.add('in');
                io.unobserve(t);
                if (t.id === 'leave') {
                    $$('#months i').forEach((b, i) => setTimeout(() => (b.style.height = b.dataset.h + '%'), reduce ? 0 : i * 70));
                    count($('#earn'), 22, '', 2);
                }
                if (t.id === 'slip') setTimeout(() => count($('#net'), 120000, ' L', 0), reduce ? 0 : 600);
                if (t.id === 'teamcard') $$('#team i[data-w]').forEach((b) => (b.style.width = b.dataset.w + '%'));
            }),
        { threshold: 0.25 },
    );
    $$('.reveal,#steps').forEach((el) => io.observe(el));

    /* pricing */
    let yearly = 0;
    function plans() {
        $('#plans').innerHTML = S.plans
            .map(([name, price, sub, feats, hot]) => {
                const v = yearly ? Math.round((price * 10) / 12) : price;
                return `<div class="card plan ${hot ? 'hot' : ''}">${hot ? `<span class="pill tag">${esc(S.t.popular)}</span>` : ''}<div><h3 style="font-size:22px">${esc(name)}</h3><div class="mut">${esc(sub)}</div></div><div class="price"><span class="num" data-v="${v}">${nf(v)}</span><span class="mut">${esc(yearly ? S.t.perYear : S.t.perMonth)}</span></div><ul>${feats.map((x) => `<li>${check}${esc(x)}</li>`).join('')}</ul><a class="btn ${hot ? 'pri' : 'sec'}" href="${esc(S.demoHref)}">${esc(S.t.trial)}</a></div>`;
            })
            .join('');
    }
    plans();

    /* compare every feature: a check where the plan has it, a faint line where it doesn't */
    const minus = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>';
    const cell = (c) =>
        c === '-'
            ? `<td><span class="n" role="img" aria-label="${esc(S.t.notIncluded)}">${minus}</span></td>`
            : `<td><span class="y" role="img" aria-label="${esc(S.t.included)}">${check}</span></td>`;
    $('#cmph').insertAdjacentHTML(
        'beforeend',
        S.plans.map(([name, , , , hot]) => `<th scope="col"${hot ? ' class="hot"' : ''}>${esc(name)}</th>`).join(''),
    );
    $('#cmpt').innerHTML = S.compare
        .map(
            ([group, rows]) =>
                `<tr class="g"><td colspan="4">${esc(group)}</td></tr>` +
                rows.map(([n, c]) => `<tr><td>${esc(n)}</td>${[...c].map(cell).join('')}</tr>`).join(''),
        )
        .join('');
    $('#cmpb').addEventListener('click', () => {
        const open = $('#cmp').classList.toggle('open');
        $('#cmpb').setAttribute('aria-expanded', String(open));
        $('#cmpb span').textContent = open ? S.t.compareHide : S.t.compare;
    });
    const tg = $('#tg'),
        pill = tg.querySelector('i');
    const place = (b) => {
        pill.style.left = b.offsetLeft + 'px';
        pill.style.width = b.offsetWidth + 'px';
    };
    tg.querySelectorAll('button').forEach((b) =>
        b.addEventListener('click', () => {
            tg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
            place(b);
            yearly = +b.dataset.y;
            plans();
            $$('#plans .num').forEach((el) => count(el, +el.dataset.v, '', 0));
        }),
    );
    requestAnimationFrame(() => place(tg.querySelector('[aria-pressed=true]')));
    addEventListener('resize', () => place(tg.querySelector('[aria-pressed=true]')));
})();
