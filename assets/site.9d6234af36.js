(() => {
    const S = window.SITE;
    const $ = (s) => document.querySelector(s);
    const $$ = (s) => [...document.querySelectorAll(s)];
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nf = (v, dec = 0) => v.toLocaleString(S.numberLocale, { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const tpl = (t, p) => t.replace(/:(\w+)/g, (_, k) => (k in p ? p[k] : ':' + k));
    const check = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

    /* Today: the live break countdown */
    const TOTAL = 75 * 60,
        C = 540.4;
    let left = TOTAL,
        on = false,
        splits = [],
        cur = 0,
        tick = null;
    const fmt = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    function drawRing() {
        $('#left').textContent = fmt(left);
        $('#pr').style.strokeDashoffset = (C * (1 - left / TOTAL)).toFixed(1);
        $('#used').textContent = tpl(S.t.used, { min: Math.round((TOTAL - left) / 60) });
        const parts = [...splits, cur].filter((x) => x > 0);
        $('#segs').innerHTML = parts.map((p) => `<i style="flex:${p} 1 0"></i>`).join('') + `<i class="f" style="flex:${Math.max(left, 1)} 1 0"></i>`;
    }
    function setOn(v) {
        on = v;
        const st = $('#st');
        st.textContent = on ? S.t.onBreak : S.t.working;
        st.style.background = on ? 'var(--palep)' : 'var(--paleg)';
        st.style.color = on ? 'var(--peachd)' : 'var(--green)';
        $('#tbt').textContent = on ? S.t.end : S.t.start;
        $('#tb').className = 'btn tbtn ' + (on ? 'pri' : 'sec');
        if (on) {
            tick = setInterval(() => {
                if (left <= 0) return setOn(false);
                left = Math.max(0, left - 20);
                cur += 20;
                drawRing();
            }, 120);
        } else {
            clearInterval(tick);
            if (cur) splits.push(cur);
            cur = 0;
            drawRing();
        }
    }
    let demo = false;
    $('#tb').addEventListener('click', () => {
        demo = false;
        setOn(!on);
    });
    drawRing();
    if (!reduce) {
        setTimeout(() => {
            if (!on && left === TOTAL) {
                demo = true;
                setOn(true);
                setTimeout(() => demo && on && setOn(false), 2600);
            }
        }, 1400);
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

    /* payslip: 120,000 gross, 2026 rates */
    const money = (v) => (v < 0 ? '− ' : '') + nf(Math.abs(v)) + ' L';
    $('#lines').innerHTML = S.payslip
        .map(
            ([label, note, v], i) =>
                `<div class="row" style="transition-delay:${i * 0.18}s"><div>${esc(label)}<small>${esc(note)}</small></div><span class="v ${v < 0 ? 'neg' : ''}">${money(v)}</span></div>`,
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
            const initials = name
                .split(' ')
                .map((x) => x[0])
                .join('');
            return `<div class="member"><span class="av" style="background:${bg};color:${c}">${esc(initials)}</span><div class="who"><div>${esc(name)}</div><div>${esc(status)}</div></div>${pct ? `<div class="bar" aria-hidden="true"><i data-w="${pct}" style="background:${c}"></i></div>` : ''}</div>`;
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
                if (t.id === 'slip') setTimeout(() => count($('#net'), 94860, ' L', 0), reduce ? 0 : 600);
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
