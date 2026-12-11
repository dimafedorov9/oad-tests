/* Основы анализа данных — сайт тестов. Без сборки: один файл, работает на GitHub Pages. */
'use strict';
const C = { ink: '#14142B', blue: '#1E4DFF', pink: '#FF2E88', cyan: '#00B8D9', green: '#00A57A', lime: '#8CC63F', yellow: '#F2C200', red: '#E5383B', amber: '#F5A623', grey: '#585D75', mute: '#8A8FA6', lg: '#C5C9D6', pale: '#EEF1FB' };
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $('#app');
const h = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('oad_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('oad_' + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem('oad_' + k); } catch (e) {} }
};
let charts = [];
const sess = { get(k) { try { return sessionStorage.getItem('oad_' + k) || ''; } catch (e) { return ''; } }, set(k, v) { try { sessionStorage.setItem('oad_' + k, v); } catch (e) {} }, del(k) { try { sessionStorage.removeItem('oad_' + k); } catch (e) {} } };
function saveToken(t, remember) { S.token = t; if (remember) { store.set('token', t); sess.del('token'); } else { sess.set('token', t); store.del('token'); } }
const S = { token: store.get('token', '') || sess.get('token'), admin: store.get('admin', ''), me: null, meta: null, adminData: null, year: null };

// ---------------------------------------------------------------- API
async function api(action, data = {}, opts = {}) {
  const tokenKind = action.startsWith('admin') && action !== 'adminLogin' ? 'admin' : 'token';
  const body = Object.assign({ action }, data);
  if (!('token' in data)) body.token = tokenKind === 'admin' ? S.admin : S.token;
  let res;
  try {
    const r = await fetch(window.API_URL, { method: 'POST', body: JSON.stringify(body), redirect: 'follow' });
    res = await r.json();
  } catch (e) {
    throw Object.assign(new Error('Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.'), { code: 'NET' });
  }
  if (!res.ok) {
    if (res.error === 'AUTH' && !opts.quiet) {
      if (tokenKind === 'admin') { S.admin = ''; store.del('admin'); go('#/admin'); }
      else { S.token = ''; store.del('token'); sess.del('token'); go('#/'); }
    }
    throw Object.assign(new Error(res.message || res.error), { code: res.error });
  }
  return res;
}

function toast(msg, bad) {
  const d = document.createElement('div'); d.textContent = msg; if (bad) d.className = 'bad';
  $('#toast').appendChild(d); setTimeout(() => d.remove(), 3500);
}
function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
function killCharts() { charts.forEach(c => c.destroy()); charts = []; }
const gradeOf = p => p >= 85 ? 5 : p >= 70 ? 4 : p >= 50 ? 3 : 2;
const gradeColor = g => ({ 5: C.green, 4: C.lime, 3: C.yellow, 2: C.red }[g] || C.lg);
const fmtDate = d => { if (!d) return ''; const [y, m, dd] = String(d).slice(0, 10).split('-'); return h(`${dd}.${m}.${y}`); };
const shortDate = d => { if (!d) return ''; const [, m, dd] = String(d).slice(0, 10).split('-'); return h(`${dd}.${m}`); };
const plural = (n, a, b, c) => { const m = Math.abs(n) % 100, k = m % 10; return n + ' ' + (m > 10 && m < 20 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c); };
const pct = x => (Math.round(x * 10) / 10).toString().replace('.', ',') + '%';
function mixColor(a, b, t) {
  const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
const heatColor = p => gradeColor(gradeOf(p));
const heatText = p => (p >= 85 || p < 50) ? '#fff' : C.ink;

function nav() {
  const r = location.hash;
  const items = [];
  if (r.startsWith('#/admin')) {
    if (S.admin) items.push(`<button onclick="adminLogout()">Выйти</button>`);
    items.push(`<a href="#/">Ученику</a>`);
  } else if (S.token && S.me) {
    items.push(`<span class="who">${h(S.me.student.fio.split(' ').slice(0, 2).join(' '))} · ${h(S.me.student.cls)}</span>`);
    items.push(`<a href="#/" class="${r === '#/' || r === '' ? 'on' : ''}">Кабинет</a>`);
    items.push(`<button onclick="passwordModal(false)">Пароль</button>`);
    items.push(`<button onclick="logout()">Выйти</button>`);
  }
  $('#nav').innerHTML = items.join('');
}
function logout() { S.token = ''; S.me = null; store.del('token'); sess.del('token'); go('#/'); }
function adminLogout() { S.admin = ''; S.adminData = null; store.del('admin'); go('#/admin'); }

// ---------------------------------------------------------------- РОУТЕР
window.addEventListener('hashchange', route);
async function route() {
  killCharts(); closeModal();
  const [, a, b, c] = (location.hash || '#/').split('/');
  window.scrollTo(0, 0);
  try {
    if (!window.API_URL || window.API_URL.startsWith('ВСТАВЬТЕ')) return showConfigHelp();
    if (a === 'admin') return await adminRoute(b, c);
    if (!S.token) return await viewLogin();
    if (a === 'test' && b) return await viewQuiz(b);
    if (a === 'result' && b) return await viewResult(b);
    return await viewCabinet();
  } catch (e) {
    if (e.code === 'AUTH') return;
    app.innerHTML = `<div class="card shadow pink" style="max-width:560px;margin:40px auto"><p class="kick">// ошибка</p><h2>${h(e.message)}</h2><button class="btn" onclick="route()">Попробовать ещё раз</button></div>`;
  } finally { nav(); }
}
function showConfigHelp() {
  app.innerHTML = `<div class="card shadow" style="max-width:640px;margin:40px auto"><p class="kick">// настройка</p><h2>Сайт ещё не подключён к серверу</h2>
  <p>Откройте <span class="mono">config.js</span> и вставьте адрес веб-приложения Apps Script.</p></div>`;
}

// ---------------------------------------------------------------- ВХОД
async function viewLogin() {
  if (!S.meta) S.meta = await api('meta');
  const m = S.meta;
  const last = store.get('last', {});
  app.innerHTML = `
  <div class="login-wrap">
    <div class="hero">
      <p class="kick">// ${h(m.year)} · гимназия «Краснообская»</p>
      <h1>Платформа курса<br><span class="hl">Основы анализа данных</span></h1>
      <p class="sub">Проходите тесты после лекций и смотрите свой прогресс: баллы, оценки и посещаемость за все годы.</p>
      <div class="steps"><span><b>01</b> войдите по ФИО и классу</span><span><b>02</b> пройдите тест</span><span><b>03</b> смотрите результаты</span></div>
    </div>
    <div class="shadow"><form class="card" id="lf" autocomplete="on">
      <p class="kick">// вход ученика</p>
      <h2 id="lf-title">Кто вы?</h2>
      <label class="f"><span>Фамилия и имя</span><input class="in" name="fio" required placeholder="Иванов Иван" value="${h(last.fio || '')}" autocomplete="name"></label>
      <label class="f"><span>Класс</span>
        <input class="in" name="cls" list="cls-list" required placeholder="8А" value="${h(last.cls || '')}" autocomplete="off">
        <datalist id="cls-list">${m.classes.map(c => `<option value="${h(c)}">`).join('')}</datalist></label>
      <label class="f" id="pin-row" ${m.requirePin ? '' : 'hidden'}><span>Пароль</span><input class="in" name="pin" type="password" maxlength="32" placeholder="0000, если ещё не меняли" autocomplete="current-password"></label>
      <label class="switch" style="margin:-4px 0 14px"><input type="checkbox" name="remember" ${last.remember === false ? '' : 'checked'}> запомнить меня на этом устройстве</label>
      <div class="err" id="lf-err"></div>
      <div class="row"><button class="btn" id="lf-btn">Войти</button>
        ${m.allowRegister ? `<button type="button" class="link" id="reg-btn" hidden>Меня нет в списке — зарегистрироваться</button>` : ''}</div>
    </form></div>
  </div>`;
  const f = $('#lf');
  const submit = async (action) => {
    const fio = f.fio.value.trim(), cls = f.cls.value.trim(), pin = f.pin.value.trim() || (S.meta.requirePin ? '' : '');
    $('#lf-err').textContent = ''; $('#lf-btn').disabled = true;
    try {
      const remember = f.remember.checked;
      const r = await api(action, { fio, cls, pin, remember, token: '' });
      saveToken(r.token, remember); store.set('last', remember ? { fio, cls, remember } : { remember });
      if (action === 'register') toast('Готово! Преподаватель подтвердит вас в списке.');
      if (r.defaultPassword) { S.askPw = true; }
      go('#/');
    } catch (e) {
      $('#lf-err').textContent = e.message;
      if (e.code === 'PIN_REQUIRED' || e.code === 'BAD_PIN') { $('#pin-row').hidden = false; f.pin.focus(); }
      if (e.code === 'NOT_FOUND' && $('#reg-btn')) { $('#reg-btn').hidden = false; $('#lf-err').textContent += ' Проверьте написание: фамилия и имя, как в журнале.'; }
    } finally { const b = $('#lf-btn'); if (b) b.disabled = false; }
  };
  f.onsubmit = e => { e.preventDefault(); submit('login'); };
  if ($('#reg-btn')) $('#reg-btn').onclick = () => {
    if (confirm(`Зарегистрировать «${f.fio.value.trim()}», ${f.cls.value.trim()}?\n\nЕсли вы уже проходили тесты, скорее всего, в фамилии или имени опечатка — тогда лучше исправить её, а не регистрироваться заново.`)) submit('register');
  };
}

// ---------------------------------------------------------------- КАБИНЕТ
async function viewCabinet() {
  app.innerHTML = `<div class="loading">Загружаем кабинет…</div>`;
  const me = S.me = await api('me');
  nav();
  const st = me.student;
  const cur = me.history.filter(x => x.year === st.year);
  const done = cur.filter(x => /^\d/.test(x.test));
  const avgP = done.length ? done.reduce((s, x) => s + x.percent, 0) / done.length : null;
  const attCur = me.attendance.filter(a => a.year === st.year && a.held);
  const present = attCur.filter(a => a.status === '1' || a.status === 'у').length;
  const attP = attCur.length ? present / attCur.length * 100 : null;
  const best = done.reduce((b, x) => x.percent > (b ? b.percent : -1) ? x : b, null);
  const first = st.fio.split(' ')[1] || st.fio;
  app.innerHTML = `
  <p class="kick">// кабинет · ${h(st.year)} · ${h(st.cls)}</p>
  <h1>Привет, ${h(first)}!</h1>
  <p class="sub">${st.pending ? '<span class="chip pink">ждёт подтверждения</span> Преподаватель скоро добавит вас в список. Тесты уже можно проходить.' : 'Здесь ваши тесты, оценки и посещаемость.'}</p>
  <div class="grid g4">
    ${kpi('Тестов в этом году', done.length, done.length ? 'пройдено' : 'пока нет', '')}
    ${kpi('Средний результат', avgP === null ? '—' : pct(avgP), avgP === null ? '' : 'средняя оценка ≈ ' + gradeOf(avgP), 'blue')}
    ${kpi('Посещаемость', attP === null ? '—' : Math.round(attP) + '%', attCur.length ? `${present} из ${plural(attCur.length, 'занятия', 'занятий', 'занятий')}` : 'отметок пока нет', '')}
    ${kpi('Лучший тест', best ? pct(best.percent) : '—', best ? best.title : '', 'ink')}
  </div>
  <section><div class="head-row"><h2>Открытые тесты</h2></div>
    ${me.tests.length ? `<div class="grid g3">${me.tests.map(testCard).join('')}</div>` : `<div class="empty">Сейчас открытых тестов нет. Они появятся после лекции.</div>`}
  </section>
  <section><div class="head-row"><h2>Мой прогресс</h2><span class="muted" style="font-size:13px">столбики — ваш результат (цвет — оценка), розовая линия — средний по группе</span></div>
    <div class="shadow"><div class="card"><div class="chart-box" style="height:300px"><canvas id="ch-progress"></canvas></div>
    ${done.length ? '' : '<p class="muted" style="text-align:center;margin:0">График появится после первого теста</p>'}</div></div>
  </section>
  <section><div class="head-row"><h2>Посещаемость</h2></div>
    <div class="shadow"><div class="card">${calendar(me.attendance.filter(a => a.year === st.year), st.year)}</div></div>
  </section>
  <section><div class="head-row"><h2>Все результаты</h2><span class="muted" style="font-size:13px">за все годы</span></div>
    ${historyTable(me.history)}
  </section>`;
  progressChart(done, me.groupAvg);
  if (S.askPw) { S.askPw = false; passwordModal(true); }
}

function passwordModal(first) {
  openModal(`<p class="kick">// пароль</p><h2>${first ? 'Придумайте свой пароль' : 'Сменить пароль'}</h2>
    ${first ? '<p>Сейчас у вас стандартный пароль 0000 — его знают все. Свой пароль защитит ваши результаты. Можно и оставить как есть.</p>' : ''}
    <form id="pwf"><label class="f"><span>Текущий пароль</span><input class="in" type="password" name="o" value="${first ? '0000' : ''}" required autocomplete="current-password"></label>
    <label class="f"><span>Новый пароль (от 4 символов)</span><input class="in" type="password" name="n" minlength="4" maxlength="32" required autocomplete="new-password"></label>
    <label class="f"><span>Ещё раз</span><input class="in" type="password" name="n2" required autocomplete="new-password"></label>
    <div class="err" id="pwf-err"></div><div class="row"><button class="btn">Сохранить</button>${first ? '<button type="button" class="btn white" id="pw-skip">Оставить 0000</button>' : ''}</div></form>`);
  if (first) $('#pw-skip').onclick = closeModal;
  $('#pwf').onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    if (f.n.value !== f.n2.value) return $('#pwf-err').textContent = 'Пароли не совпадают';
    try { const remember = !!store.get('token', ''); const r = await api('changePassword', { oldPassword: f.o.value, newPassword: f.n.value, remember });
      saveToken(r.token, remember); closeModal(); toast('Пароль сохранён. Запомните его!'); }
    catch (er) { $('#pwf-err').textContent = er.message; }
  };
}

function kpi(lab, val, note, kind) {
  return `<div class="shadow ${kind === 'blue' ? 'blue' : ''}"><div class="card kpi ${kind === 'ink' ? 'ink' : ''}"><div class="lab">${h(lab)}</div><div class="val">${h(val)}</div><div class="note">${h(note)}</div></div></div>`;
}

function testCard(t) {
  let status, btn;
  if (t.inProgress) { status = '<span class="chip solid pink">начат</span>'; btn = `<a class="btn pink" href="#/test/${h(t.id)}">Продолжить</a>`; }
  else if (t.canStart) { status = '<span class="chip blue">новый</span>'; btn = `<a class="btn" href="#/test/${h(t.id)}">Начать тест</a>`; }
  else { status = `<span class="chip solid green">пройден · ${pct(t.best)}</span>`; btn = `<span class="grade g${gradeOf(t.best)}">${gradeOf(t.best)}</span>`; }
  return `<div class="shadow"><div class="card test-card">
    <div class="row" style="justify-content:space-between"><span class="lec">ЛЕКЦИЯ ${h(String(t.lecture).padStart(2, '0'))}</span>${status}</div>
    <h3>${h(t.title)}</h3>
    <div class="meta">${plural(t.questions, 'вопрос', 'вопроса', 'вопросов')} · ${plural(t.maxPoints, 'балл', 'балла', 'баллов')}${t.timeLimit ? ' · ' + t.timeLimit + ' мин' : ''}${t.closes ? ` · <b style="color:${C.pink}">до ${fmtDate(t.closes)}</b>` : ''}${t.maxAttempts > 1 ? ` · попыток: ${t.attempts}/${t.maxAttempts}` : ''}</div>
    ${btn}</div></div>`;
}

function progressChart(done, groupAvg) {
  const el = $('#ch-progress'); if (!el || !window.Chart) return;
  Chart.defaults.font.family = 'Montserrat'; Chart.defaults.color = C.grey;
  const labels = done.map(x => /^\d+$/.test(x.test) ? 'Т' + x.test : x.title);
  charts.push(new Chart(el, {
    data: {
      labels,
      datasets: [
        { type: 'bar', label: 'Мой результат, %', data: done.map(x => x.percent), backgroundColor: done.map(x => gradeColor(gradeOf(x.percent))), borderRadius: 0, maxBarThickness: 46, order: 2 },
        { type: 'line', label: 'Средний по группе, %', data: done.map(x => groupAvg[x.test] ?? null), borderColor: C.pink, backgroundColor: C.pink, borderWidth: 2.5, pointRadius: 4, tension: .25, order: 1, spanGaps: true }
      ]
    },
    options: {
      maintainAspectRatio: false, scales: { y: { min: 0, max: Math.max(100, ...done.map(x => Math.ceil(x.percent / 10) * 10)), ticks: { callback: v => v + '%' }, grid: { color: '#ECEEF5' } }, x: { grid: { display: false } } },
      plugins: { legend: { display: false }, tooltip: { callbacks: { title: i => done[i[0].dataIndex].title, label: i => `${i.dataset.label}: ${pct(i.raw)}` } } }
    }
  }));
}

/** Календарь посещаемости учебного года: недели × дни, как на GitHub */
function calendar(att, year) {
  const y0 = parseInt(year), start = new Date(Date.UTC(y0, 8, 1)), end = new Date(Date.UTC(y0 + 1, 4, 31));
  const byDate = {}; att.forEach(a => byDate[a.date] = a);
  const day = d => d.toISOString().slice(0, 10);
  let d = new Date(start); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const weeks = [], months = [];
  const MN = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  let lastM = -1;
  while (d <= end) {
    const col = [];
    for (let i = 0; i < 6; i++) {
      const k = day(d), a = byDate[k];
      const inRange = d >= start && d <= end;
      let cls = 'd', style = '', title = fmtDate(k);
      if (!inRange) cls += ' x';
      else if (a && (a.status || a.held)) {
        const col_ = a.status === '1' ? C.green : a.status === 'у' ? C.cyan : C.red;
        style = `background:${col_}`; title += ' · ' + (a.status === '1' ? 'был' : a.status === 'у' ? 'уважительная' : 'не был') + (a.title ? ' · ' + a.title : '');
      }
      col.push(`<div class="${cls}" style="${style}" title="${h(title)}"></div>`);
      d.setUTCDate(d.getUTCDate() + 1);
    }
    d.setUTCDate(d.getUTCDate() + 1);
    const m = new Date(d.getTime() - 7 * 864e5).getUTCMonth();
    months.push(m !== lastM ? MN[m] : ''); lastM = m;
    weeks.push(`<div class="wk">${col.join('')}</div>`);
  }
  if (!att.length) return `<div class="cal-months">${months.map(m => `<div style="width:15px">${m}</div>`).join('')}</div><div class="cal">${weeks.join('')}</div><p class="muted" style="margin:12px 0 0">Отметок посещаемости за этот год пока нет.</p>`;
  return `<div style="overflow-x:auto"><div class="cal-months">${months.map(m => `<div style="width:15px;overflow:visible;white-space:nowrap">${m}</div>`).join('')}</div><div class="cal">${weeks.join('')}</div></div>
  <div class="legend"><span><i style="background:${C.green}"></i>был</span><span><i style="background:${C.red}"></i>не был</span><span><i style="background:${C.cyan}"></i>уважительная причина</span><span><i style="background:#ECEEF5"></i>нет занятия</span></div>`;
}

function historyTable(hist) {
  if (!hist.length) return `<div class="empty">Результатов пока нет.</div>`;
  const years = [...new Set(hist.map(x => x.year))].sort().reverse();
  return `<div class="tbl-wrap"><table class="t"><thead><tr><th>Тест</th><th>Класс</th><th>Дата</th><th style="text-align:right">Баллы</th><th style="text-align:right">%</th><th>Оценка</th><th></th></tr></thead><tbody>
  ${years.map(y => {
    const rows = hist.filter(x => x.year === y).slice().reverse();
    const nums = rows.filter(x => /^\d/.test(x.test));
    const av = nums.length ? nums.reduce((s, x) => s + x.percent, 0) / nums.length : null;
    return `<tr class="yearsep"><td colspan="7">${h(y)} · ${plural(rows.length, 'результат', 'результата', 'результатов')}${av !== null ? ' · средний ' + pct(av) : ''}</td></tr>` +
      rows.map(x => `<tr><td><b>${h(x.title)}</b></td><td>${h(x.cls)}</td><td class="mono">${fmtDate(x.date)}</td>
      <td class="num">${x.max ? h(fmtNum(x.score) + ' / ' + fmtNum(x.max)) : ''}</td><td class="num">${pct(x.percent)}</td>
      <td>${x.status === 'review' ? '<span class="chip pink">проверяется</span>' : `<span class="grade g${x.grade}">${x.grade}</span>`}</td>
      <td>${x.attemptId ? `<a href="#/result/${h(x.attemptId)}">разбор</a>` : ''}</td></tr>`).join('');
  }).join('')}</tbody></table></div>`;
}
const fmtNum = n => String(Math.round(n * 10) / 10).replace('.', ',');

// ---------------------------------------------------------------- ПРОХОЖДЕНИЕ ТЕСТА
let Q = null;
async function viewQuiz(testId) {
  app.innerHTML = `<div class="loading">Готовим ваш вариант…</div>`;
  const r = await api('startTest', { testId });
  const local = store.get('ans_' + r.attemptId, {});
  Q = { r, answers: Object.assign({}, r.answers, local), i: 0, fb: store.get('fb_' + r.attemptId, { rating: 0, text: '' }), timer: null, dirty: false };
  if (!r.questions.length) throw new Error('В тесте нет вопросов');
  renderQuiz();
  if (r.test.timeLimit) {
    Q.timer = setInterval(() => {
      const left = new Date(r.startedAt).getTime() + r.test.timeLimit * 60000 - Date.now();
      const el = $('#timer'); if (!el) return clearInterval(Q.timer);
      if (left <= 0) { clearInterval(Q.timer); toast('Время вышло — отправляем ответы'); submitQuiz(true); return; }
      el.textContent = Math.floor(left / 60000) + ':' + String(Math.floor(left / 1000) % 60).padStart(2, '0');
      el.classList.toggle('low', left < 120000);
    }, 1000);
  }
  Q.saver = setInterval(() => { if (Q && Q.dirty) { Q.dirty = false; api('saveAnswers', { attemptId: r.attemptId, answers: Q.answers }, { quiet: true }).catch(() => {}); } }, 15000);
}

function isAnswered(q) { const a = Q.answers[q.qid]; return Array.isArray(a) ? a.length > 0 : a !== undefined && a !== null && a !== ''; }
function setAns(qid, v) { Q.answers[qid] = v; Q.dirty = true; store.set('ans_' + Q.r.attemptId, Q.answers); }

function renderQuiz() {
  const { r } = Q; const n = r.questions.length;
  const onFb = Q.i === n;
  const q = r.questions[Q.i];
  const answered = r.questions.filter(isAnswered).length;
  app.innerHTML = `<div class="quiz">
    <div class="row" style="justify-content:space-between">
      <div><p class="kick">// лекция ${h(String(r.test.lecture).padStart(2, '0'))} · тест</p><h1 style="font-size:30px">${h(r.test.title)}</h1></div>
      ${r.test.timeLimit ? '<span class="timer" id="timer">…</span>' : ''}
    </div>
    ${r.test.intro && Q.i === 0 ? `<p class="sub" style="margin:4px 0 0">${h(r.test.intro)}</p>` : ''}
    <div class="qbar">${r.questions.map((x, i) => `<button data-i="${i}" class="${i === Q.i ? 'cur' : isAnswered(x) ? 'ans' : ''}" title="Вопрос ${i + 1}">${i + 1}</button>`).join('')}
      <button data-i="${n}" class="fb ${onFb ? 'cur' : ''}">ОТПРАВИТЬ</button><span class="mono muted" style="font-size:12px;align-self:center">отвечено ${answered}/${n}</span></div>
    <div class="shadow"><div class="card q">${onFb ? finishHtml(answered, n) : questionHtml(q, Q.i)}</div></div>
    <div class="qnav">
      <button class="btn white" id="prev" ${Q.i === 0 ? 'disabled' : ''}>← Назад</button>
      ${onFb ? '' : `<button class="btn" id="next">${Q.i === n - 1 ? 'К отправке →' : 'Дальше →'}</button>`}
    </div></div>`;
  $$('.qbar button').forEach(b => b.onclick = () => { Q.i = +b.dataset.i; renderQuiz(); });
  $('#prev').onclick = () => { Q.i--; renderQuiz(); };
  if ($('#next')) $('#next').onclick = () => { Q.i++; renderQuiz(); };
  if (onFb) bindFinish(); else bindQuestion(q);
}

function questionHtml(q, i) {
  const a = Q.answers[q.qid];
  let body = '';
  if (q.type === 'single' || q.type === 'multi') {
    const sel = Array.isArray(a) ? a : a === undefined || a === null || a === '' ? [] : [a];
    body = q.options.map((o, k) => `<label class="opt ${q.type} ${sel.includes(k) ? 'sel' : ''}" data-k="${k}">
      <input type="${q.type === 'multi' ? 'checkbox' : 'radio'}" name="o" ${sel.includes(k) ? 'checked' : ''}>
      <span class="mk">${sel.includes(k) ? (q.type === 'multi' ? '✓' : '●') : ''}</span><span>${h(o)}</span></label>`).join('');
  } else if (q.type === 'text') body = `<input class="in" id="ta" value="${h(a || '')}" placeholder="Ваш ответ">`;
  else if (q.type === 'number') body = `<input class="in" id="ta" inputmode="decimal" value="${h(a || '')}" placeholder="Число">`;
  else if (q.type === 'file') body = `<div class="drop ${a ? 'has' : ''}" id="drop">${a ? `📎 <b>${h(a.name)}</b> загружен · <button class="link" type="button">заменить</button>` : 'Нажмите, чтобы выбрать файл (до 10 МБ)'}</div><input type="file" id="fi" hidden accept="${h(q.accept || '')}">`;
  return `<div class="pts">ВОПРОС ${i + 1} · ${plural(q.points, 'БАЛЛ', 'БАЛЛА', 'БАЛЛОВ')}${q.type === 'multi' ? ' · НЕСКОЛЬКО ОТВЕТОВ' : ''}</div>
    <div class="qt">${h(q.text)}</div>${q.help ? `<div class="help">${h(q.help)}</div>` : ''}
    ${q.image ? `<img class="qi zoom" src="${h(q.image)}" alt="Иллюстрация к вопросу" loading="lazy" title="Нажмите, чтобы увеличить">` : ''}${body}`;
}

function bindQuestion(q) {
  $$('.opt').forEach(el => el.onclick = e => {
    e.preventDefault();
    const k = +el.dataset.k;
    if (q.type === 'multi') {
      const cur = new Set(Array.isArray(Q.answers[q.qid]) ? Q.answers[q.qid] : []);
      cur.has(k) ? cur.delete(k) : cur.add(k);
      setAns(q.qid, [...cur].sort((x, y) => x - y));
    } else setAns(q.qid, k);
    renderQuiz();
  });
  const ta = $('#ta');
  if (ta) { ta.oninput = () => { setAns(q.qid, ta.value); $$('.qbar button')[Q.i].classList.toggle('ans', !!ta.value.trim()); }; ta.focus(); }
  const drop = $('#drop'), fi = $('#fi');
  if (drop) {
    drop.onclick = () => fi.click();
    fi.onchange = async () => {
      const f = fi.files[0]; if (!f) return;
      if (f.size > 10 * 1048576) return toast('Файл больше 10 МБ', true);
      drop.textContent = 'Загружаем…';
      const data = await new Promise(res => { const rd = new FileReader(); rd.onload = () => res(String(rd.result).split(',')[1]); rd.readAsDataURL(f); });
      try { const up = await api('upload', { attemptId: Q.r.attemptId, qid: q.qid, name: f.name, mime: f.type, data }); setAns(q.qid, { fileId: up.fileId, url: up.url, name: up.name }); toast('Файл загружен'); }
      catch (e) { toast(e.message, true); }
      renderQuiz();
    };
  }
}

function finishHtml(answered, n) {
  const miss = n - answered;
  return `<div class="pts">ПОСЛЕДНИЙ ШАГ</div><div class="qt">Проверьте ответы и отправьте</div>
    <p>${miss ? `<span class="chip solid pink">без ответа: ${miss}</span> Нажмите на номер вопроса вверху, чтобы вернуться к нему.` : '<span class="chip solid green">все ответы даны</span>'}</p>
    ${Q.r.test.feedback ? `<h3 style="margin-top:22px">Как вам лекция?</h3>
    <div class="stars">${[1, 2, 3, 4, 5].map(k => `<button type="button" data-k="${k}" class="${Q.fb.rating >= k ? 'on' : ''}" aria-label="${k}">★</button>`).join('')}</div>
    <label class="f"><span>Что было непонятно или особенно интересно? (необязательно)</span><textarea class="in" id="fbt">${h(Q.fb.text)}</textarea></label>` : ''}
    <button class="btn pink" id="send">Отправить ответы</button>`;
}

function bindFinish() {
  $$('.stars button').forEach(b => b.onclick = () => { Q.fb.rating = +b.dataset.k; store.set('fb_' + Q.r.attemptId, Q.fb); $$('.stars button').forEach(x => x.classList.toggle('on', +x.dataset.k <= Q.fb.rating)); });
  if ($('#fbt')) $('#fbt').oninput = e => { Q.fb.text = e.target.value; store.set('fb_' + Q.r.attemptId, Q.fb); };
  $('#send').onclick = () => submitQuiz(false);
}

async function submitQuiz(force) {
  const n = Q.r.questions.length, miss = n - Q.r.questions.filter(isAnswered).length;
  if (!force && miss && !confirm(`Без ответа ${plural(miss, 'вопрос', 'вопроса', 'вопросов')}. Всё равно отправить?`)) return;
  const btn = $('#send'); if (btn) { btn.disabled = true; btn.textContent = 'Отправляем…'; }
  try {
    const res = await api('submit', { attemptId: Q.r.attemptId, answers: Q.answers, feedback: Q.fb });
    store.del('ans_' + Q.r.attemptId); store.del('fb_' + Q.r.attemptId);
    clearInterval(Q.timer); clearInterval(Q.saver);
    S.lastResult = res; Q = null;
    go('#/result/' + res.attemptId);
  } catch (e) {
    toast(e.message + ' Ответы сохранены на этом устройстве — попробуйте ещё раз.', true);
    if (btn) { btn.disabled = false; btn.textContent = 'Отправить ответы'; }
  }
}
window.addEventListener('hashchange', () => { if (Q && !location.hash.startsWith('#/test/')) { clearInterval(Q.timer); clearInterval(Q.saver); if (Q.dirty) api('saveAnswers', { attemptId: Q.r.attemptId, answers: Q.answers }, { quiet: true }).catch(() => {}); Q = null; } });

// ---------------------------------------------------------------- РЕЗУЛЬТАТ
async function viewResult(id) {
  let r = S.lastResult && S.lastResult.attemptId === id ? S.lastResult : null;
  S.lastResult = null;
  if (!r) { app.innerHTML = `<div class="loading">Загружаем результат…</div>`; r = await api('attempt', { attemptId: id }); }
  const g = r.grade, review = r.status === 'review';
  const msg = review ? 'Часть заданий проверит преподаватель — оценка может измениться.' :
    g === 5 ? 'Отлично! Так держать.' : g === 4 ? 'Хорошо! Чуть-чуть до пятёрки.' : g === 3 ? 'Неплохо, но стоит повторить конспект.' : 'Повторите конспект лекции и спросите, что непонятно.';
  app.innerHTML = `
  <p class="kick">// результат · лекция ${h(String(r.test.lecture).padStart(2, '0'))}</p>
  <h1>${h(r.test.title)}</h1>
  <div class="shadow" style="margin-top:18px"><div class="card result-hero">
    <div class="big-grade" style="background:${gradeColor(g)};color:${g === 3 || g === 4 ? C.ink : '#fff'}">${review ? '…' : g}</div>
    <div><div class="kpi"><div class="lab">набрано</div><div class="val">${fmtNum(r.score)} из ${fmtNum(r.max)} · ${pct(r.percent)}</div></div>
      <p style="margin:8px 0 0;font-size:16px">${h(msg)}</p>${r.comment ? `<p class="muted">Комментарий преподавателя: ${h(r.comment)}</p>` : ''}</div>
  </div></div>
  ${r.questions ? `<section><h2>Разбор</h2><div class="shadow"><div class="card mark-list">${r.questions.map((q, i) => `
    <div class="mi"><span class="ic ${q.pending ? 'wait' : q.ok ? 'ok' : 'no'}">${q.pending ? '?' : q.ok ? '✓' : '✗'}</span>
    <div style="flex:1"><div class="muted mono" style="font-size:11px">ВОПРОС ${i + 1} · ${fmtNum(q.got)} из ${plural(q.points, 'балла', 'баллов', 'баллов')}</div>
    <div style="font-weight:600">${h(q.text)}</div>
    ${q.image ? `<img class="qi zoom" src="${h(q.image)}" alt="" style="max-width:320px;margin:6px 0">` : ''}${reviewAnswer(q, r.review)}${q.explain ? `<div class="muted" style="margin-top:6px">${h(q.explain)}</div>` : ''}</div></div>`).join('')}</div></div>
    ${r.review === 'marks' ? '<p class="muted">Правильные ответы разберём на следующей лекции.</p>' : ''}</section>` : ''}
  <div class="row" style="margin-top:26px"><a class="btn" href="#/">В кабинет</a></div>`;
}
function reviewAnswer(q, mode) {
  if (q.type === 'single' || q.type === 'multi') {
    const sel = Array.isArray(q.answer) ? q.answer : q.answer === undefined || q.answer === '' || q.answer === null ? [] : [q.answer];
    if (mode !== 'full') return `<div class="mono" style="font-size:13px;margin-top:4px">Ваш ответ: ${sel.length ? sel.map(k => h(q.options[k])).join('; ') : '—'}</div>`;
    return `<div style="margin-top:8px">${q.options.map((o, k) => `<div class="opt ${q.type} ${q.correct.includes(k) ? 'good' : sel.includes(k) ? 'bad' : ''}" style="cursor:default;padding:8px 10px;font-size:14px;margin-bottom:6px"><span class="mk">${sel.includes(k) ? '●' : ''}</span><span>${h(o)}</span></div>`).join('')}</div>`;
  }
  if (q.type === 'file') return `<div class="mono" style="font-size:13px">Файл: ${q.answer ? h(q.answer.name) : '—'}</div>`;
  return `<div class="mono" style="font-size:13px;margin-top:4px">Ваш ответ: ${h(q.answer || '—')}${mode === 'full' && q.correctText ? ' · верно: ' + h(q.correctText) : ''}</div>`;
}

// ================================================================ АДМИНКА
async function adminRoute(tab, arg) {
  if (!S.admin) return adminLogin();
  if (!S.adminData || S.adminData.year !== (S.year || S.adminData.currentYear)) {
    app.innerHTML = `<div class="loading">Загружаем данные…</div>`;
    S.adminData = await api('adminOverview', { year: S.year || undefined });
    S.year = S.adminData.year;
    await ensureProgram();
  }
  tab = tab || 'overview';
  const D = S.adminData;
  const tabs = [['overview', 'Обзор'], ['program', 'Программа'], ['results', 'Результаты'], ['attendance', 'Посещаемость'], ['students', 'Ученики'], ['tests', 'Банк тестов'], ['settings', 'Настройки']];
  app.innerHTML = `<div class="row noprint" style="justify-content:space-between;margin-bottom:14px">
    <div><p class="kick">// админка</p><h1 style="font-size:32px">Курс «Основы анализа данных»</h1></div>
    <label class="row"><span class="mono muted" style="font-size:12px">УЧЕБНЫЙ ГОД</span>
      <select class="in" id="yearSel" style="width:auto">${D.years.map(y => `<option ${y === D.year ? 'selected' : ''}>${h(y)}</option>`).join('')}</select></label></div>
    <div class="tabs">${tabs.map(([k, v]) => `<a href="#/admin/${k}" class="${tab === k ? 'on' : ''}">${v}</a>`).join('')}</div><div id="tab"></div>`;
  $('#yearSel').onchange = e => { S.year = e.target.value; S.adminData = null; S.resFilter = null; route(); };
  const fn = { overview: adminOverview, program: adminProgram, results: adminResults, attendance: adminAttendance, students: adminStudents, tests: adminTests, settings: adminSettings, attempt: adminAttemptView }[tab];
  if (!fn) return go('#/admin');
  await fn($('#tab'), arg);
}
async function reloadAdmin() { S.adminData = await api('adminOverview', { year: S.year }); await ensureProgram(); }
/** Совместимость: если сервер старой версии не прислал программу года — берём её отдельным запросом */
async function ensureProgram() {
  const D = S.adminData;
  if (!D || D.program) return;
  try { const P = await api('adminProgram', { year: D.year }); D.program = P.items.map(i => ({ test: i.test, label: i.label, state: i.eff || i.state, title: i.title, maxPoints: i.maxPoints }));
    D.program.forEach(p => { const t = D.tests.find(x => x.id === p.test); if (t) { t.title = p.title; t.maxPoints = t.maxPoints || p.maxPoints; } }); }
  catch (e) { D.program = []; }
}

function adminLogin() {
  app.innerHTML = `<div class="shadow" style="max-width:440px;margin:50px auto"><form class="card" id="af">
    <p class="kick">// вход преподавателя</p><h2>Админка</h2>
    <label class="f"><span>Пароль</span><input class="in" type="password" name="p" required autocomplete="current-password"></label>
    <div class="err" id="af-err"></div><button class="btn ink">Войти</button></form></div>`;
  $('#af').onsubmit = async e => {
    e.preventDefault();
    try { const r = await api('adminLogin', { password: e.target.p.value, token: '' }); S.admin = r.token; store.set('admin', r.token); route(); }
    catch (er) { $('#af-err').textContent = er.message; }
  };
}

const numTests = D => yearTests(D);
function bestMap(D) {
  const m = {};
  D.attempts.filter(a => a.status === 'done' || a.status === 'review').forEach(a => { const k = a.sid + '|' + a.test; if (!m[k] || a.percent > m[k].percent) m[k] = a; });
  return m;
}
function heldDates(D) { const h_ = new Set(); D.attendance.forEach(a => { if (a.status) h_.add(a.date); }); return D.lessons.map(l => l.date).filter(d => h_.has(d)); }
/** Посещаемость: занятие считается проведённым, если на нём есть хоть одна отметка; пустая клетка = не был */
function attStats(D) {
  const held = heldDates(D), m = {};
  if (!held.length) return m;
  const yes = {}; D.attendance.forEach(a => { if (a.status === '1' || a.status === 'у') yes[a.sid + '|' + a.date] = 1; });
  D.students.forEach(s => { m[s.id] = { all: held.length, yes: held.filter(d => yes[s.id + '|' + d]).length }; });
  return m;
}
/** Тесты года: по программе (кроме скрытых), затем старые тесты, по которым есть результаты */
function yearTests(D) {
  const byId = {}; D.tests.forEach(t => byId[t.id] = t);
  const out = (D.program || []).filter(p => p.state !== 'hidden' && byId[p.test]).map(p => Object.assign({}, byId[p.test], { label: p.label }));
  const seen = new Set(out.map(t => t.id));
  D.tests.filter(t => !seen.has(t.id) && D.attempts.some(a => a.test === t.id)).forEach(t => out.push(t));
  return out;
}

function adminOverview(el) {
  const D = S.adminData, best = bestMap(D), att = attStats(D);
  const tests = numTests(D).filter(t => /^\d/.test(t.id));
  const done = D.attempts.filter(a => a.status === 'done' && /^\d/.test(a.test));
  const avg = done.length ? done.reduce((s, a) => s + a.percent, 0) / done.length : 0;
  const allAtt = Object.values(att).reduce((s, x) => ({ yes: s.yes + x.yes, all: s.all + x.all }), { yes: 0, all: 0 });
  const review = D.attempts.filter(a => a.status === 'review').length;
  const pending = D.students.filter(s => s.status === 'pending');
  const ratings = D.attempts.filter(a => a.rating).map(a => +a.rating);
  el.innerHTML = `
  ${pending.length ? `<div class="shadow pink" style="margin-bottom:22px"><div class="card"><b>Новые ученики ждут подтверждения: ${pending.length}.</b> ${pending.map(s => h(s.fio + ' (' + s.cls + ')')).join(', ')} · <a href="#/admin/students">открыть</a></div></div>` : ''}
  ${review ? `<div class="shadow pink" style="margin-bottom:22px"><div class="card"><b>Нужно проверить вручную: ${plural(review, 'работа', 'работы', 'работ')}.</b> <a href="#/admin/results">к результатам</a></div></div>` : ''}
  <div class="grid g4">
    ${kpi('Учеников', D.students.length, [...new Set(D.students.map(s => s.cls))].sort().join(' · '), '')}
    ${kpi('Пройдено тестов', done.length, plural(tests.length, 'тест', 'теста', 'тестов') + ' в году', 'blue')}
    ${kpi('Средний результат', done.length ? pct(avg) : '—', done.length ? 'оценка ≈ ' + gradeOf(avg) : '', '')}
    ${kpi('Посещаемость', allAtt.all ? Math.round(allAtt.yes / allAtt.all * 100) + '%' : '—', D.lessons.length + ' занятий' + (ratings.length ? ' · лекции ★' + (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : ''), 'ink')}
  </div>
  <section class="grid g2">
    <div><h2>Средний результат по тестам</h2><div class="shadow"><div class="card"><div class="chart-box"><canvas id="ch-tests"></canvas></div></div></div></div>
    <div><h2>Оценки</h2><div class="shadow"><div class="card"><div class="chart-box"><canvas id="ch-grades"></canvas></div></div></div></div>
  </section>
  <section><div class="head-row"><h2>Тепловая карта результатов</h2><span class="muted" style="font-size:13px">лучший результат каждого ученика, %</span></div>
    <div class="shadow"><div class="card" style="overflow-x:auto">${heatmapResults(D, best, att)}</div></div></section>`;
  if (!window.Chart) return;
  const tAvg = tests.map(t => { const xs = done.filter(a => a.test === t.id); return xs.length ? xs.reduce((s, a) => s + a.percent, 0) / xs.length : null; });
  charts.push(new Chart($('#ch-tests'), { type: 'bar', data: { labels: tests.map(t => 'Т' + t.id), datasets: [{ data: tAvg, backgroundColor: tAvg.map(v => gradeColor(gradeOf(v || 0))) }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { title: i => tests[i[0].dataIndex].title, label: i => pct(i.raw) + ' · ' + plural(done.filter(a => a.test === tests[i.dataIndex].id).length, 'работа', 'работы', 'работ') } } },
      scales: { y: { min: 0, max: 100, ticks: { callback: v => v + '%' } }, x: { grid: { display: false } } } } }));
  const gc = [2, 3, 4, 5].map(g => done.filter(a => a.grade === g).length);
  charts.push(new Chart($('#ch-grades'), { type: 'bar', data: { labels: ['2', '3', '4', '5'], datasets: [{ data: gc, backgroundColor: [C.red, C.yellow, C.lime, C.green] }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } } } } }));
}

function heatmapResults(D, best, att) {
  const tests = numTests(D);
  if (!D.students.length) return '<p class="muted">Учеников в этом году пока нет.</p>';
  let cur = '';
  const rows = D.students.map(s => {
    let head = '';
    if (s.cls !== cur) { cur = s.cls; head = `<tr class="cls"><td colspan="${tests.length + 3}">${h(s.cls)}</td></tr>`; }
    const cells = tests.map(t => {
      const a = best[s.id + '|' + t.id];
      if (!a) return `<td class="cell" style="background:#F2F3F8"></td>`;
      return `<td class="cell click" style="background:${heatColor(a.percent)};color:${heatText(a.percent)}" title="${h(s.fio)} · ${h(t.title)}: ${pct(a.percent)} (${a.grade})" onclick="go('#/admin/attempt/${a.id}')">${Math.round(a.percent)}</td>`;
    }).join('');
    const xs = tests.map(t => best[s.id + '|' + t.id]).filter(a => a && /^\d/.test(a.test));
    const av = xs.length ? xs.reduce((q, a) => q + a.percent, 0) / xs.length : null;
    const prog = tests.filter(t => (D.program || []).some(p => p.test === t.id));
    const doneN = prog.filter(t => best[s.id + '|' + t.id]).length;
    return head + `<tr><td class="name">${h(s.fio)}${s.status === 'pending' ? ' <span class="chip pink">new</span>' : ''}</td>
      <td class="cell" style="background:${av === null ? '#F2F3F8' : gradeColor(gradeOf(av))};color:${av === null ? '#fff' : heatText(av)}" title="средний по тестам">${av === null ? '' : Math.round(av)}</td>
      <td class="cell" style="background:#fff;color:${C.grey};border-right:2px solid ${C.ink}" title="сдано тестов программы: ${doneN} из ${prog.length}">${prog.length ? Math.round(doneN / prog.length * 100) + '%' : ''}</td>${cells}</tr>`;
  }).join('');
  return `<table class="heat"><thead><tr><th></th><th class="rot"><div>СРЕДНИЙ</div></th><th class="rot"><div>СДАНО</div></th>${tests.map(t => `<th class="rot" title="${h(t.title)}"><div>${h(/^\d/.test(t.id) ? 'Т' + t.id : t.title.length > 12 ? t.title.slice(0, 11) + '…' : t.title)}</div></th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
  <div class="legend"><span><i style="background:${heatColor(20)}"></i>&lt;50%</span><span><i style="background:${heatColor(60)}"></i>50–69</span><span><i style="background:${heatColor(78)}"></i>70–84</span><span><i style="background:${heatColor(95)}"></i>85–100</span><span>«сдано» — доля тестов программы года, за которые есть оценка · клик по клетке — разбор попытки</span></div>`;
}


// ---- Программа года: какие тесты из банка идут в этом году, в каком порядке и когда открыты
async function adminProgram(el) {
  el.innerHTML = '<div class="loading">Загружаем программу…</div>';
  let P = await api('adminProgram', { year: S.year });
  let items = P.items.map(i => Object.assign({}, i));
  let dirty = false;
  const ST = { hidden: ['скрыт', C.mute], open: ['открыт', C.green], closed: ['закрыт', C.pink] };
  const EFF = { soon: 'откроется ' , closed: 'срок прошёл' };
  const draw = () => {
    const inP = new Set(items.map(i => i.test));
    const lib = P.library.filter(t => !inP.has(t.test)).concat(P.items.filter(i => !inP.has(i.test)).map(i => ({ test: i.test, title: i.title, lecture: i.label })));
    el.innerHTML = `<div class="toolbar">
      <span class="muted" style="font-size:13px;max-width:560px">Это порядок тестов в ${h(S.year)}. Ученики видят только <b>открытые</b>. Тесты берутся из банка: старые можно использовать снова, новые — вставлять между ними. Дата «открыть с» — это день занятия: оно само появится в посещаемости с номером и темой лекции.</span><span class="grow"></span>
      <select class="in" id="pg-add"><option value="">+ Добавить тест из банка…</option>${lib.map(t => `<option value="${h(t.test)}">${h(t.test + ' · ' + t.title)}</option>`).join('')}</select>
      <select class="in" id="pg-copy"><option value="">Скопировать программу года…</option>${P.years.filter(y => y !== S.year).map(y => `<option>${h(y)}</option>`).join('')}</select>
      <button class="btn sm ${dirty ? 'pink' : 'white'}" id="pg-save" ${dirty ? '' : 'disabled'}>Сохранить порядок и даты</button></div>
    ${items.length ? `<div class="tbl-wrap"><table class="t"><thead><tr><th></th><th>№</th><th>Тест</th><th>Состояние</th><th>Открыть с</th><th>Сдать до</th><th>Сдали</th><th></th></tr></thead><tbody>
    ${items.map((i, k) => `<tr>
      <td style="white-space:nowrap"><button class="btn sm white" data-up="${k}" ${k ? '' : 'disabled'} title="выше">↑</button> <button class="btn sm white" data-dn="${k}" ${k < items.length - 1 ? '' : 'disabled'} title="ниже">↓</button></td>
      <td><input class="in" style="width:58px;padding:5px" data-lb="${k}" value="${h(i.label)}" title="номер лекции в этом году"></td>
      <td><b>${h(i.title)}</b><div class="muted mono" style="font-size:11px">банк: ${h(i.test)}${i.questions ? ' · ' + i.questions + ' вопр.' : ' · без вопросов'}</div></td>
      <td><select class="in" style="padding:5px;width:auto;color:${ST[i.state] ? ST[i.state][1] : C.ink};font-weight:700" data-st="${k}">${Object.entries(ST).map(([v, [t]]) => `<option value="${v}" ${i.state === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
        ${i.state === 'open' && i.eff && i.eff !== 'open' ? `<div class="muted" style="font-size:11px">${i.eff === 'soon' ? 'откроется ' + fmtDate(i.opens) : 'срок прошёл'}</div>` : ''}</td>
      <td><input class="in" type="date" style="padding:5px;width:auto" data-op="${k}" value="${h(i.opens || '')}"></td>
      <td><input class="in" type="date" style="padding:5px;width:auto" data-cl="${k}" value="${h(i.closes || '')}"></td>
      <td class="num">${i.total !== undefined ? `<button class="link" data-miss="${k}" title="кто не сдал">${i.done}/${i.total}</button>` : ''}${i.review ? ` <span class="chip pink">${i.review} проверить</span>` : ''}</td>
      <td><button class="link" data-rm="${k}" style="color:${C.pink}">убрать</button></td></tr>`).join('')}</tbody></table></div>`
    : `<div class="empty">Программа на ${h(S.year)} пуста. Добавьте тесты из банка или скопируйте программу прошлого года.</div>`}`;
    const mod = fn => e => { fn(e); dirty = true; draw(); };
    $$('[data-up]').forEach(b => b.onclick = mod(() => { const k = +b.dataset.up; [items[k - 1], items[k]] = [items[k], items[k - 1]]; }));
    $$('[data-dn]').forEach(b => b.onclick = mod(() => { const k = +b.dataset.dn; [items[k + 1], items[k]] = [items[k], items[k + 1]]; }));
    $$('[data-rm]').forEach(b => b.onclick = mod(() => items.splice(+b.dataset.rm, 1)));
    const soft = () => { dirty = true; const b = $('#pg-save'); b.disabled = false; b.classList.add('pink'); b.classList.remove('white'); };
    $$('[data-lb]').forEach(x => x.oninput = () => { items[+x.dataset.lb].label = x.value.trim(); soft(); });
    $$('[data-st]').forEach(x => x.onchange = mod(() => items[+x.dataset.st].state = x.value));
    $$('[data-op]').forEach(x => x.oninput = x.onchange = () => { items[+x.dataset.op].opens = x.value; soft(); });
    $$('[data-cl]').forEach(x => x.oninput = x.onchange = () => { items[+x.dataset.cl].closes = x.value; soft(); });
    $$('[data-miss]').forEach(b => b.onclick = () => { const i = items[+b.dataset.miss];
      openModal(`<p class="kick">// ${h(i.title)}</p><h2>Не сдали: ${i.missing.length}</h2>${i.missing.length ? `<ol>${i.missing.map(m => `<li>${h(m)}</li>`).join('')}</ol>` : '<p>Сдали все 🎉</p>'}`); });
    $('#pg-add').onchange = e => { const id = e.target.value; if (!id) return; const t = lib.find(x => x.test === id);
      const it = { test: id, label: String(t.lecture === undefined ? '' : t.lecture), state: 'hidden', opens: '', closes: '', title: t.title, questions: t.questions };
      const n = parseFloat(it.label), at = isNaN(n) ? -1 : items.findIndex(x => parseFloat(x.label) > n);
      at < 0 ? items.push(it) : items.splice(at, 0, it); dirty = true; draw(); };
    $('#pg-copy').onchange = async e => { const y = e.target.value; if (!y) return;
      if (!confirm(`Заменить программу ${S.year} программой ${y}? Все тесты будут скрыты — открывайте их по ходу года.`)) { e.target.value = ''; return; }
      P = await api('adminProgramCopy', { from: y, to: S.year, replace: true }); items = P.items.map(i => Object.assign({}, i)); dirty = false; toast('Программа скопирована'); draw(); };
    $('#pg-save').onclick = async () => {
      const bad = items.find(i => [i.opens, i.closes].some(d => d && !(/^\d{4}-\d{2}-\d{2}$/.test(d) && +d.slice(0, 4) >= 2020 && +d.slice(0, 4) <= 2100)));
      if (bad) return toast(`Проверьте даты у теста «${bad.title}» — год должен быть из четырёх цифр`, true);
      try { P = await api('adminProgramSave', { year: S.year, items: items.map(i => ({ test: i.test, label: i.label, state: i.state, opens: i.opens, closes: i.closes })) });
        items = P.items.map(i => Object.assign({}, i)); dirty = false; toast('Программа сохранена'); await reloadAdmin(); draw(); }
      catch (e) { toast(e.message, true); }
    };
  };
  draw();
}

// ---- Результаты (таблица попыток с фильтрами + ручной ввод)
async function adminResults(el) {
  const D = S.adminData;
  const sMap = {}; D.students.forEach(s => sMap[s.id] = s);
  const f = S.resFilter = S.resFilter || { test: '', cls: '', status: '' };
  const classes = [...new Set(D.students.map(s => s.cls))];
  const draw = () => {
    const list = D.attempts.filter(a => (!f.test || a.test === f.test) && (!f.cls || (sMap[a.sid] || {}).cls === f.cls) && (!f.status || a.status === f.status))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    $('#res-body').innerHTML = list.length ? list.map(a => { const s = sMap[a.sid] || { fio: '(не в списке этого года)', cls: '' }; const t = D.tests.find(x => x.id === a.test) || { title: a.test };
      return `<tr><td><b>${h(s.fio)}</b></td><td>${h(s.cls)}</td><td>${h(t.title)}</td><td class="mono">${fmtDate(a.date)}</td>
      <td class="num">${a.status === 'started' ? '' : fmtNum(a.score) + ' / ' + fmtNum(a.max)}</td><td class="num">${a.status === 'started' ? '' : pct(a.percent)}</td>
      <td>${a.status === 'started' ? '<span class="chip grey">идёт</span>' : a.status === 'review' ? '<span class="chip solid pink">проверить</span>' : `<span class="grade g${a.grade}">${a.grade}</span>`}${a.override ? ' <span class="chip grey">вручную</span>' : ''}</td>
      <td>${a.rating ? '★' + h(a.rating) : ''}</td><td class="mono muted" style="font-size:11px">${h(a.source)}</td>
      <td><a href="#/admin/attempt/${h(a.id)}">открыть</a></td></tr>`; }).join('') : '<tr><td colspan="10" class="muted">Ничего не найдено</td></tr>';
    $('#res-n').textContent = plural(list.length, 'запись', 'записи', 'записей');
  };
  el.innerHTML = `<div class="toolbar">
    <select class="in" id="f-test"><option value="">Все тесты</option>${yearTests(D).map(t => `<option value="${h(t.id)}" ${f.test === t.id ? 'selected' : ''}>${h(t.title)}</option>`).join('')}</select>
    <select class="in" id="f-cls"><option value="">Все классы</option>${classes.map(c => `<option ${f.cls === c ? 'selected' : ''}>${h(c)}</option>`).join('')}</select>
    <select class="in" id="f-status"><option value="">Все статусы</option><option value="done" ${f.status === 'done' ? 'selected' : ''}>готово</option><option value="review" ${f.status === 'review' ? 'selected' : ''}>на проверке</option><option value="started" ${f.status === 'started' ? 'selected' : ''}>идёт</option></select>
    <span class="muted" id="res-n"></span><span class="grow"></span>
    <button class="btn sm white" id="manual">+ Оценка вручную</button><button class="btn sm white" id="csv">Скачать CSV</button></div>
    <div class="tbl-wrap"><table class="t"><thead><tr><th>Ученик</th><th>Класс</th><th>Тест</th><th>Дата</th><th style="text-align:right">Баллы</th><th style="text-align:right">%</th><th>Оценка</th><th>Лекция</th><th>Откуда</th><th></th></tr></thead><tbody id="res-body"></tbody></table></div>`;
  ['test', 'cls', 'status'].forEach(k => $('#f-' + k).onchange = e => { f[k] = e.target.value; draw(); });
  $('#csv').onclick = () => downloadCsv(D);
  $('#manual').onclick = () => manualResult();
  draw();
}

function downloadCsv(D) {
  const sMap = {}; D.students.forEach(s => sMap[s.id] = s);
  const rows = [['ФИО', 'Класс', 'Тест', 'Название', 'Дата', 'Баллы', 'Максимум', 'Процент', 'Оценка', 'Статус', 'Оценка лекции']];
  D.attempts.forEach(a => { const s = sMap[a.sid] || {}; const t = D.tests.find(x => x.id === a.test) || {}; rows.push([s.fio, s.cls, a.test, t.title, a.date, a.score, a.max, a.percent, a.grade, a.status, a.rating]); });
  const cell = v => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t) && !/^-?\d/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
  const csv = '\ufeff' + rows.map(r => r.map(cell).join(';')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = document.createElement('a'); a.href = url; a.download = `результаты_${D.year.replace('/', '-')}.csv`; a.click(); URL.revokeObjectURL(url);
}

function manualResult(pre = {}) {
  const D = S.adminData;
  const PT = (D.program || []).map(p => Object.assign({ label: p.label }, D.tests.find(t => t.id === p.test) || { id: p.test, title: 'Тест ' + p.test }));
  openModal(`<p class="kick">// оценка без теста на сайте</p><h2>Результат вручную</h2>
  <p class="muted">Для бумажного теста, пересдачи или переноса старых оценок.</p><form id="mf">
  <label class="f"><span>Ученик</span><select class="in" name="sid">${D.students.map(s => `<option value="${h(s.id)}" ${pre.sid === s.id ? 'selected' : ''}>${h(s.cls + ' · ' + s.fio)}</option>`).join('')}</select></label>
  <label class="f"><span>Тест из программы ${h(S.year)}</span><select class="in" name="test" required>
    ${PT.map(t => `<option value="${h(t.id)}" data-max="${t.maxPoints || 20}" ${pre.test === t.id ? 'selected' : ''}>Лекция ${h(t.label)} · ${h(t.title)}</option>`).join('')}
    <option value="__other">Другой (ввести номер вручную)…</option></select>
    <input class="in" name="other" placeholder="например, КР или 05.5" style="margin-top:8px" hidden></label>
  <div class="row"><label class="f grow"><span>Баллы</span><input class="in" name="score" required inputmode="decimal"></label><label class="f grow"><span>Из</span><input class="in" name="max" value="20" inputmode="decimal"></label>
  <label class="f grow"><span>Оценка (пусто — по шкале)</span><input class="in" name="grade" inputmode="numeric"></label></div>
  <label class="f"><span>Дата</span><input class="in" type="date" name="date" value="${new Date().toISOString().slice(0, 10)}"></label>
  <button class="btn">Сохранить</button></form>`);
  const mf = $('#mf');
  const syncMax = () => { const o = mf.test.selectedOptions[0]; mf.other.hidden = mf.test.value !== '__other'; if (o && o.dataset.max) mf.max.value = o.dataset.max; };
  mf.test.onchange = syncMax; syncMax();
  $('#mf').onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    const test = f.test.value === '__other' ? f.other.value.trim() : f.test.value;
    if (!test) return toast('Укажите тест', true);
    try { await api('adminResultSet', { year: S.year, sid: f.sid.value, test, score: f.score.value.replace(',', '.'), max: f.max.value.replace(',', '.'), grade: f.grade.value, date: f.date.value });
      toast('Сохранено'); closeModal(); await reloadAdmin(); route(); } catch (er) { toast(er.message, true); }
  };
}

// ---- Разбор попытки и правка
async function adminAttemptView(el, id) {
  el.innerHTML = '<div class="loading">Загружаем попытку…</div>';
  const a = await api('adminAttempt', { id });
  el.innerHTML = `<a href="#/admin/results" class="mono" style="font-size:12px">← к результатам</a>
  <div class="row" style="justify-content:space-between;margin:10px 0 18px"><div><h2 style="margin:0">${h(a.fio)} · ${h(a.cls)}</h2>
  <div class="muted">${h(a.title)} · ${h(a.year)} · ${a.finished ? 'сдан ' + fmtDate(a.finished) : 'не завершён'} · ${h(a.source)}</div></div>
  <div class="row"><span class="grade g${a.grade}" style="width:44px;height:44px;font-size:22px">${a.grade || '–'}</span><b style="font-size:20px">${fmtNum(a.score)} / ${fmtNum(a.max)} · ${pct(a.percent)}</b></div></div>
  ${a.rating || a.feedback ? `<div class="shadow" style="margin-bottom:20px"><div class="card pale"><b>Отзыв о лекции:</b> ${a.rating ? '★'.repeat(Math.min(5, Math.max(0, +a.rating || 0))) : ''} ${h(a.feedback || '')}</div></div>` : ''}
  <form id="ef"><div class="shadow"><div class="card">
  ${a.questions.length ? a.questions.map((q, i) => `<div class="qa"><div class="row" style="justify-content:space-between;align-items:flex-start">
    <div style="flex:1"><span class="ic ${q.pending ? 'wait' : q.ok ? 'ok' : 'no'}" style="display:inline-flex;width:22px;height:22px;justify-content:center;color:#fff;font-weight:800;margin-right:6px">${q.pending ? '?' : q.ok ? '✓' : '✗'}</span><b>${i + 1}. ${h(q.text)}</b>
    ${q.image ? `<img class="qi zoom" src="${h(q.image)}" alt="" style="max-width:260px;margin:6px 0">` : ''}<div class="ans" style="margin-top:6px">${adminAns(q)}</div></div>
    <label class="row" style="gap:6px"><input class="in" style="width:70px;padding:6px" name="g${i}" value="${fmtNum(q.got)}" inputmode="decimal"><span class="muted">/ ${fmtNum(q.points)}</span></label></div></div>`).join('')
    : '<p class="muted">Результат перенесён без ответов — можно изменить только итог.</p>'}
  <div class="row" style="margin-top:16px;align-items:flex-end">
    <label class="f grow"><span>Итог баллов (вручную)</span><input class="in" name="score" placeholder="${fmtNum(a.score)}"></label>
    <label class="f grow"><span>Оценка (вручную)</span><input class="in" name="grade" placeholder="${a.grade}"></label>
    <label class="f" style="flex:3"><span>Комментарий ученику</span><input class="in" name="comment" value="${h(a.comment || '')}"></label></div>
  <div class="row"><button class="btn">Сохранить</button><button type="button" class="btn white" id="del">Удалить попытку (разрешить пересдачу)</button></div>
  </div></div></form>`;
  $('#ef').onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    const got = a.questions.map((q, i) => { const v = f['g' + i].value.replace(',', '.').trim(); return v === String(q.got) && !q.pending ? '' : v; });
    try { await api('adminAttemptUpdate', { id, got: a.questions.length ? got : undefined, score: f.score.value.replace(',', '.'), grade: f.grade.value, comment: f.comment.value });
      toast('Сохранено'); await reloadAdmin(); route(); } catch (er) { toast(er.message, true); }
  };
  $('#del').onclick = async () => { if (!confirm('Удалить попытку? Ученик сможет пройти тест заново.')) return;
    await api('adminAttemptDelete', { id }); toast('Попытка удалена'); await reloadAdmin(); go('#/admin/results'); };
}
function adminAns(q) {
  if (q.type === 'single' || q.type === 'multi') {
    const sel = Array.isArray(q.answer) ? q.answer : q.answer === undefined || q.answer === '' || q.answer === null ? [] : [q.answer];
    return q.options.map((o, k) => `<div style="${q.correct.includes(k) ? 'color:' + C.green + ';font-weight:700' : sel.includes(k) ? 'color:' + C.pink : ''}">${sel.includes(k) ? '●' : '○'} ${h(o)}${q.correct.includes(k) ? ' ✓' : ''}</div>`).join('');
  }
  if (q.type === 'file') return q.answer && /^https:\/\/(drive|docs)\.google\.com\//.test(q.answer.url || '') ? `📎 <a href="${h(q.answer.url)}" target="_blank" rel="noopener">${h(q.answer.name)}</a>` : 'файл не загружен';
  return `Ответ: <b>${h(q.answer || '—')}</b>${q.correctText ? ` · принимается: ${h(q.correctText)}` : ''}`;
}

// ---- Посещаемость: клик по клетке — пусто → был → не был → уважительная
async function adminAttendance(el) {
  const D = S.adminData;
  const map = {}; D.attendance.forEach(a => map[a.sid + '|' + a.date] = a.status);
  const pendingSave = {};
  let timer = null;
  const ST = { '': ['', '#F2F3F8', C.ink], '1': ['✓', C.green, '#fff'], '0': ['✗', C.red, '#fff'], 'у': ['У', C.cyan, '#fff'] };
  const next = { '': '1', '1': '0', '0': 'у', 'у': '' };
  const flush = async () => {
    const marks = Object.values(pendingSave); for (const k in pendingSave) delete pendingSave[k];
    if (!marks.length) return;
    try { await api('adminAttendanceSet', { year: S.year, marks }); $('#att-st').textContent = 'сохранено'; D.attendance = Object.entries(map).filter(([, v]) => v).map(([k, v]) => { const [sid, date] = k.split('|'); return { sid, date, status: v }; }); }
    catch (e) { toast(e.message, true); $('#att-st').textContent = 'ошибка сохранения'; }
  };
  const draw = () => {
    let cur = '';
    const rows = D.students.map(s => {
      let head = ''; if (s.cls !== cur) { cur = s.cls; head = `<tr class="cls"><td colspan="${D.lessons.length + 2}">${h(s.cls)}</td></tr>`; }
      const cells = D.lessons.map(l => { const v = map[s.id + '|' + l.date] || ''; const [t, bg, fg] = ST[v] || ST[''];
        return `<td class="cell click" data-k="${h(s.id + '|' + l.date)}" style="background:${bg};color:${fg}">${t}</td>`; }).join('');
      const heldL = D.lessons.filter(l => D.students.some(o => map[o.id + '|' + l.date]));
      const p = heldL.length ? Math.round(heldL.filter(l => map[s.id + '|' + l.date] === '1' || map[s.id + '|' + l.date] === 'у').length / heldL.length * 100) : null;
      return head + `<tr><td class="name">${h(s.fio)}</td>${cells}<td class="cell" style="color:${C.grey}">${p === null ? '' : p + '%'}</td></tr>`;
    }).join('');
    $('#att-grid').innerHTML = D.lessons.length ? `<table class="heat"><thead><tr><th></th>${D.lessons.map(l => `<th class="rot" title="${h(l.title || '')}"><div><a href="#" data-l="${h(l.date)}" style="color:inherit;text-decoration:none">${shortDate(l.date)}${l.lecture ? ' · Л' + h(l.lecture) : ''}</a></div></th>`).join('')}<th class="rot"><div>ИТОГО</div></th></tr></thead><tbody>${rows}</tbody></table>
      <div class="legend"><span><i style="background:${C.green}"></i>был</span><span><i style="background:${C.red}"></i>не был</span><span><i style="background:${C.cyan}"></i>уважительная</span><span><b>клик по клетке:</b> пусто → ✓ был → ✗ не был → У → пусто · клик по дате — изменить занятие</span></div>` : '<p class="muted">Добавьте первое занятие.</p>';
    $$('#att-grid td.click').forEach(td => td.onclick = () => {
      const k = td.dataset.k, v = next[map[k] || ''];
      map[k] = v; const [t, bg, fg] = ST[v]; td.textContent = t; td.style.background = bg; td.style.color = fg;
      const [sid, date] = k.split('|'); pendingSave[k] = { sid, date, status: v };
      $('#att-st').textContent = 'сохраняем…'; clearTimeout(timer); timer = setTimeout(flush, 900);
    });
    $$('#att-grid a[data-l]').forEach(a => a.onclick = e => { e.preventDefault(); lessonModal(D.lessons.find(l => l.date === a.dataset.l)); });
  };
  el.innerHTML = `<div class="toolbar"><button class="btn sm pink" id="today">Отметить сегодня</button><button class="btn sm" id="add-l">+ Занятие</button><button class="btn sm white" id="add-st">+ Ученик или класс</button><button class="btn sm white" id="all-today">Отметить всех на последнем занятии</button>
    <span class="muted mono" id="att-st" style="font-size:12px"></span></div>
    <div class="shadow"><div class="card" style="overflow-x:auto" id="att-grid"></div></div>`;
  $('#add-l').onclick = () => lessonModal(null);
  $('#today').onclick = () => todayMode();
  $('#add-st').onclick = () => studentModal(null);
  $('#all-today').onclick = () => {
    const l = D.lessons[D.lessons.length - 1]; if (!l) return toast('Сначала добавьте занятие', true);
    D.students.forEach(s => { const k = s.id + '|' + l.date; if (!map[k]) { map[k] = '1'; pendingSave[k] = { sid: s.id, date: l.date, status: '1' }; } });
    draw(); $('#att-st').textContent = 'сохраняем…'; flush();
  };
  draw();
}

/** Отметка на уроке с телефона: все «был», снимаете отсутствующих */
async function todayMode() {
  const D = S.adminData, date = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  if (!D.lessons.some(l => l.date === date)) {
    const lec = prompt('Новое занятие ' + fmtDate(date).replace(/&#39;/g, '') + '. Номер лекции (можно пусто):', '');
    if (lec === null) return;
    await api('adminLessonSave', { year: S.year, date, lecture: lec.trim(), title: '' }); await reloadAdmin();
  }
  const map = {}; S.adminData.attendance.filter(a => a.date === date).forEach(a => map[a.sid] = a.status);
  const st = {}; S.adminData.students.forEach(s => st[s.id] = map[s.id] || '1');
  const BT = [['1', '✓ был', C.green], ['0', '✗ нет', C.red], ['у', 'У', C.cyan]];
  const draw = () => {
    const cnt = Object.values(st).filter(v => v !== '0').length;
    let cur = '';
    $('#tab').innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:12px"><h2 style="margin:0">Занятие ${fmtDate(date)}</h2><b class="mono">${cnt}/${S.adminData.students.length}</b></div>
      <p class="muted" style="font-size:13px">Все отмечены «был» — нажмите на отсутствующих.</p>
      ${S.adminData.students.map(s => { const head = s.cls !== cur ? (cur = s.cls, `<div class="mono" style="color:${C.blue};font-weight:700;font-size:12px;margin:14px 0 6px">${h(s.cls)}</div>`) : '';
        return head + `<div class="row" style="justify-content:space-between;padding:6px 0;border-bottom:1px solid ${C.pale};flex-wrap:nowrap"><span style="font-weight:600">${h(s.fio)}</span>
        <span class="row" style="gap:4px;flex-wrap:nowrap">${BT.map(([v, t, c]) => `<button class="btn sm" data-s="${h(s.id)}" data-v="${v}" style="min-width:${v === 'у' ? 38 : 64}px;box-shadow:none;background:${st[s.id] === v ? c : '#fff'};color:${st[s.id] === v ? '#fff' : C.ink}">${t}</button>`).join('')}</span></div>`; }).join('')}
      <div class="row" style="margin-top:18px;position:sticky;bottom:10px"><button class="btn" id="t-save">Сохранить отметки</button><button class="btn white" id="t-back">К сетке</button></div>`;
    $$('[data-s]').forEach(b => b.onclick = () => { st[b.dataset.s] = b.dataset.v; draw(); });
    $('#t-back').onclick = () => route();
    $('#t-save').onclick = async () => {
      try { await api('adminAttendanceSet', { year: S.year, marks: Object.entries(st).map(([sid, status]) => ({ sid, date, status })) }); toast('Посещаемость сохранена'); await reloadAdmin(); route(); }
      catch (e) { toast(e.message, true); }
    };
  };
  draw();
}

function lessonModal(l) {
  openModal(`<p class="kick">// занятие</p><h2>${l ? 'Изменить занятие' : 'Новое занятие'}</h2><form id="lf2">
    <label class="f"><span>Дата</span><input class="in" type="date" name="date" required value="${h(l ? l.date : new Date().toISOString().slice(0, 10))}"></label>
    <div class="row"><label class="f" style="width:120px"><span>Лекция №</span><input class="in" name="lecture" value="${h(l ? l.lecture : '')}"></label>
    <label class="f grow"><span>Тема</span><input class="in" name="title" value="${h(l ? l.title : '')}"></label></div>
    <div class="row"><button class="btn">Сохранить</button>${l ? '<button type="button" class="btn white" id="ldel">Удалить занятие</button>' : ''}</div></form>`);
  $('#lf2').onsubmit = async e => { e.preventDefault(); const f = e.target;
    try { await api('adminLessonSave', { year: S.year, date: f.date.value, oldDate: l ? l.date : undefined, lecture: f.lecture.value, title: f.title.value }); closeModal(); await reloadAdmin(); route(); } catch (er) { toast(er.message, true); } };
  if (l) $('#ldel').onclick = async () => { if (!confirm('Удалить занятие и все отметки за него?')) return; await api('adminLessonDelete', { year: S.year, date: l.date }); closeModal(); await reloadAdmin(); route(); };
}

// ---- Ученики
function adminStudents(el) {
  const D = S.adminData;
  const best = bestMap(D), att = attStats(D);
  let q = '';
  const draw = () => {
    const list = D.students.filter(s => !q || (s.fio + ' ' + s.cls).toLowerCase().includes(q));
    $('#st-body').innerHTML = list.map(s => {
      const xs = Object.values(best).filter(a => a.sid === s.id && /^\d/.test(a.test));
      const av = xs.length ? xs.reduce((p, a) => p + a.percent, 0) / xs.length : null; const at = att[s.id];
      return `<tr><td><b>${h(s.fio)}</b> ${s.status === 'pending' ? '<span class="chip solid pink">новый</span>' : ''}</td><td>${h(s.cls)}</td>
      <td class="mono muted" style="font-size:12px">${s.enrollments.filter(e => e.year !== D.year).map(e => h(e.year + ': ' + e.cls)).join('<br>')}</td>
      <td class="num">${xs.length}</td><td class="num">${av === null ? '' : pct(av)}</td><td class="num">${at ? Math.round(at.yes / at.all * 100) + '%' : ''}</td>
      <td>${s.hasPassword ? '<span class="chip green">свой</span>' : '<span class="chip grey">0000</span>'}</td><td><button class="link" data-e="${h(s.id)}">изменить</button></td></tr>`; }).join('') || '<tr><td colspan="8" class="muted">Никого</td></tr>';
    $$('[data-e]').forEach(b => b.onclick = () => studentModal(D.students.find(s => s.id === b.dataset.e)));
  };
  el.innerHTML = `<div class="toolbar"><input class="in" id="sq" placeholder="Поиск по ФИО или классу" style="min-width:240px">
    <span class="grow"></span><button class="btn sm" id="add-s">+ Ученик</button><button class="btn sm white" id="bulk">Добавить списком</button></div>
    <div class="tbl-wrap"><table class="t"><thead><tr><th>ФИО</th><th>Класс</th><th>Раньше</th><th style="text-align:right">Тестов</th><th style="text-align:right">Средний</th><th style="text-align:right">Посещ.</th><th>Пароль</th><th></th></tr></thead><tbody id="st-body"></tbody></table></div>`;
  $('#sq').oninput = e => { q = e.target.value.toLowerCase(); draw(); };
  const key = s => s.fio.toLowerCase().replace(/ё/g, 'е').split(/\s+/).slice(0, 2).sort().join(' ');
  const surname = s => s.fio.toLowerCase().replace(/ё/g, 'е').split(/\s+/)[0];
  const groups = {}; D.students.forEach(s => (groups[key(s)] = groups[key(s)] || []).push(s));
  D.students.forEach(s => { if (s.status === 'pending') D.students.filter(o => o !== s && surname(o) === surname(s) && o.cls === s.cls).forEach(o => { const k = 'p|' + surname(s) + '|' + s.cls; groups[k] = groups[k] || [o]; if (!groups[k].includes(s)) groups[k].push(s); }); });
  const dups = Object.values(groups).filter(g => g.length > 1);
  if (dups.length) el.insertAdjacentHTML('afterbegin', `<div class="shadow pink" style="margin-bottom:18px"><div class="card"><b>Похоже на дубли:</b> ${dups.map(g => g.map(s => `<button class="link" data-e="${h(s.id)}">${h(s.fio)} (${h(s.cls)})</button>`).join(' = ')).join(' · ')}<div class="muted" style="font-size:13px;margin-top:4px">Откройте лишнюю запись → «Объединить с…»: результаты и посещаемость перейдут к выбранному ученику.</div></div></div>`);
  $$('.card [data-e]', el).forEach(b => b.onclick = () => studentModal(D.students.find(s => s.id === b.dataset.e)));
  $('#add-s').onclick = () => studentModal(null);
  $('#bulk').onclick = bulkModal;
  draw();
}
function studentModal(s) {
  openModal(`<p class="kick">// ученик · ${h(S.year)}</p><h2>${s ? h(s.fio) : 'Новый ученик'}</h2><form id="sf">
    <label class="f"><span>ФИО</span><input class="in" name="fio" required value="${h(s ? s.fio : '')}"></label>
    <div class="row"><label class="f grow"><span>Класс в ${h(S.year)}</span><input class="in" name="cls" required value="${h(s ? s.cls : '')}" placeholder="8А"></label>
    </div>${s ? `<label class="switch" style="margin-bottom:14px"><input type="checkbox" name="reset"> сбросить пароль на стандартный (${h(S.adminData.settings.defaultPassword)})${s.hasPassword ? '' : ' — сейчас и так стандартный'}</label>` : ''}
    <label class="f"><span>Заметка</span><input class="in" name="note" value="${h(s ? s.note : '')}"></label>
    ${s ? `<label class="f"><span>Объединить с… (если ученик записан дважды)</span><select class="in" name="merge"><option value="">— не объединять —</option>${S.adminData.students.filter(o => o.id !== s.id).map(o => `<option value="${h(o.id)}">${h(o.cls + ' · ' + o.fio)}</option>`).join('')}</select></label>` : ''}
    ${s && s.enrollments.length > 1 ? `<p class="muted mono" style="font-size:12px">${s.enrollments.map(e => h(e.year + ' — ' + e.cls)).join(' · ')}</p>` : ''}
    <div class="row"><button class="btn">${s && s.status === 'pending' ? 'Подтвердить и сохранить' : 'Сохранить'}</button>
    ${s ? `<button type="button" class="btn white" id="s-del-y">Убрать из ${h(S.year)}</button><button type="button" class="btn white" id="s-del">Удалить совсем</button>` : ''}</div></form>`);
  $('#sf').onsubmit = async e => { e.preventDefault(); const f = e.target;
    if (s && f.merge.value) {
      const o = S.adminData.students.find(x => x.id === f.merge.value);
      if (!confirm(`Объединить «${s.fio}» с «${o.fio} (${o.cls})»?\n\nОстанется «${o.fio}», к нему перейдут все результаты и посещаемость «${s.fio}». Запись «${s.fio}» будет удалена. Отменить нельзя.`)) return;
      try { await api('adminMerge', { keep: o.id, drop: s.id }); toast('Ученики объединены'); closeModal(); await reloadAdmin(); route(); } catch (er) { toast(er.message, true); }
      return;
    }
    try { await api('adminStudentSave', { year: S.year, student: { id: s ? s.id : undefined, fio: f.fio.value, cls: f.cls.value, resetPassword: !!(f.reset && f.reset.checked), note: f.note.value, status: 'active' } });
      toast('Сохранено'); closeModal(); await reloadAdmin(); route(); } catch (er) { toast(er.message, true); } };
  if (s) {
    $('#s-del-y').onclick = async () => { if (!confirm('Убрать ученика из списка этого года? Результаты сохранятся.')) return; await api('adminStudentDelete', { id: s.id, year: S.year }); closeModal(); await reloadAdmin(); route(); };
    $('#s-del').onclick = async () => { if (!confirm('Удалить ученика? Он пропадёт из всех списков.')) return; await api('adminStudentDelete', { id: s.id }); closeModal(); await reloadAdmin(); route(); };
  }
}
function bulkModal() {
  openModal(`<p class="kick">// список</p><h2>Добавить учеников списком</h2><p class="muted">Каждая строка: «ФИО; класс», например «Иванов Иван Иванович; 8А». Можно вставить из Excel (ФИО и класс в двух колонках).</p>
  <form id="bf"><textarea class="in" name="t" style="min-height:220px" placeholder="Иванов Иван Иванович; 8А"></textarea><div class="err" id="bf-err"></div><button class="btn">Добавить</button></form>`);
  $('#bf').onsubmit = async e => { e.preventDefault();
    const lines = e.target.t.value.split('\n').map(l => l.trim()).filter(Boolean);
    const exist = new Set(S.adminData.students.map(s => s.fio.toLowerCase().replace(/ё/g, 'е') + '|' + s.cls));
    let n = 0, bad = [];
    for (const l of lines) {
      const [fio, cls] = l.split(/[;\t]/).map(x => (x || '').trim());
      if (!fio || !cls) { bad.push(l); continue; }
      if (exist.has(fio.toLowerCase().replace(/ё/g, 'е') + '|' + cls.toUpperCase())) continue;
      try { await api('adminStudentSave', { year: S.year, student: { fio, cls } }); n++; $('#bf-err').textContent = `добавлено ${n}…`; } catch (er) { bad.push(l + ' — ' + er.message); }
    }
    toast(`Добавлено: ${n}`); if (bad.length) { $('#bf-err').textContent = 'Не добавлены: ' + bad.join('; '); } else closeModal();
    await reloadAdmin(); if (!bad.length) route();
  };
}
// ---- Тесты
async function adminTests(el) {
  el.innerHTML = '<div class="loading">Загружаем тесты…</div>';
  const { tests } = await api('adminTests');
  const RV = { score: 'только балл', marks: 'балл + верно/неверно', full: 'полный разбор' };
  el.innerHTML = `<div class="toolbar"><button class="btn sm" id="imp">+ Загрузить тест (JSON)</button><span class="muted" style="font-size:13px">Банк — все тесты за все годы. Какие из них идут в этом году и когда открыты — во вкладке «Программа». Настройки здесь общие для всех лет.</span></div>
  <div class="grid g2">${tests.filter(t => t.questions).map(t => `<div class="shadow ${t.open ? 'blue' : ''}"><div class="card">
    <div class="row" style="justify-content:space-between"><span class="mono" style="color:${C.pink};font-weight:700;font-size:12px">ТЕСТ ${h(t.id)}</span>
      ${t.open ? '<span class="chip solid green">открыт сейчас</span>' : '<span class="chip grey">не открыт</span>'}</div>
    <h3 style="font-size:18px;margin-top:6px">${h(t.title)}</h3>
    <div class="muted" style="font-size:13px">${t.questions ? plural(t.questions, 'вопрос', 'вопроса', 'вопросов') + ' · ' + plural(t.maxPoints, 'балл', 'балла', 'баллов') : 'старый тест, без вопросов'} · сдали: ${t.done}${t.review_needed ? ` · <b style="color:${C.pink}">проверить: ${t.review_needed}</b>` : ''}</div>
    ${t.questions ? `<div class="row" style="margin-top:12px">
      <label class="f" style="margin:0"><span>Попыток</span><input class="in" style="width:70px;padding:6px" data-att="${h(t.id)}" value="${t.maxAttempts}"></label>
      <label class="f" style="margin:0"><span>Время, мин (0 — без)</span><input class="in" style="width:90px;padding:6px" data-tl="${h(t.id)}" value="${t.timeLimit}"></label>
      <label class="f" style="margin:0"><span>После сдачи показать</span><select class="in" style="padding:6px" data-rv="${h(t.id)}">${Object.entries(RV).map(([k, v]) => `<option value="${k}" ${t.review === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
    <div class="row" style="margin-top:12px"><button class="btn sm white" data-dl="${h(t.id)}">Скачать JSON</button><button class="btn sm white" data-res="${h(t.id)}">Результаты</button><button class="btn sm white" data-an="${h(t.id)}">Аналитика</button><button class="btn sm white" data-del="${h(t.id)}">Удалить</button></div>` : `<div class="row" style="margin-top:12px"><button class="btn sm white" data-res="${h(t.id)}">Результаты</button></div>`}
  </div></div>`).join('')}</div>
  ${tests.some(t => !t.questions) ? `<section><h2>Старые тесты</h2><p class="muted" style="font-size:13px">Перенесены из Google Форм и журнала: только баллы, без вопросов.</p><div class="row">${tests.filter(t => !t.questions).sort((a, b) => String(a.id).localeCompare(String(b.id), 'ru', { numeric: true })).map(t => `<button class="btn sm white" data-res="${h(t.id)}">${h(t.title)} · ${t.done}</button>`).join('')}</div></section>` : ''}`;
  const save = async (id, meta) => { try { await api('adminTestSave', { id, meta }); toast('Сохранено'); } catch (e) { toast(e.message, true); } };
  $$('[data-an]').forEach(x => x.onclick = () => statsModal(x.dataset.an));
  $$('[data-att]').forEach(x => x.onchange = () => save(x.dataset.att, { maxAttempts: Math.max(1, +x.value || 1) }));
  $$('[data-tl]').forEach(x => x.onchange = () => save(x.dataset.tl, { timeLimit: Math.max(0, +x.value || 0) }));
  $$('[data-rv]').forEach(x => x.onchange = () => save(x.dataset.rv, { review: x.value }));
  $$('[data-res]').forEach(x => x.onclick = () => { S.resFilter = { test: x.dataset.res, cls: '', status: '' }; go('#/admin/results'); });
  $$('[data-del]').forEach(x => x.onclick = async () => { if (!confirm('Удалить тест? Результаты учеников останутся.')) return; await api('adminTestDelete', { id: x.dataset.del }); await reloadAdmin(); route(); });
  $$('[data-dl]').forEach(x => x.onclick = async () => { const { def } = await api('adminTestDef', { id: x.dataset.dl });
    const url = URL.createObjectURL(new Blob([JSON.stringify(def, null, 1)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `test${def.id}.json`; a.click(); URL.revokeObjectURL(url); });
  $('#imp').onclick = () => {
    openModal(`<p class="kick">// новый тест</p><h2>Загрузить тест</h2><p class="muted">Файл JSON (его готовит Claude вместе с лекцией). Если тест с таким номером уже есть, вопросы заменятся, а результаты останутся. Картинки положите в папку <span class="mono">img/</span> сайта.</p>
      <form id="tf"><input type="file" accept=".json,application/json" name="f" required><label class="switch" style="margin:14px 0"><input type="checkbox" name="open" checked> добавить в программу ${h(S.adminData.currentYear)} и открыть</label><div class="err" id="tf-err"></div><button class="btn">Загрузить</button></form>`);
    $('#tf').onsubmit = async e => { e.preventDefault();
      try { const txt = await e.target.f.files[0].text(); const def = JSON.parse(txt);
        await api('adminTestSave', { def, meta: e.target.open.checked ? { open: true } : {} }); toast('Тест загружен'); closeModal(); await reloadAdmin(); route(); }
      catch (er) { $('#tf-err').textContent = er.message; } };
  };
}


async function statsModal(id) {
  openModal('<div class="loading">Считаем…</div>');
  const r = await api('adminTestStats', { id });
  const bySlot = {}; r.questions.forEach(q => (bySlot[q.slot] = bySlot[q.slot] || []).push(q));
  const bar = p => `<div style="background:#ECEEF5;height:10px;width:120px;display:inline-block;vertical-align:middle"><div style="height:10px;width:${p}%;background:${p >= 70 ? C.green : p >= 50 ? C.amber : C.pink}"></div></div>`;
  openModal(`<p class="kick">// аналитика · тест ${h(id)}</p><h2>${h(r.title)}</h2>
    <p class="muted">${plural(r.attempts, 'попытка', 'попытки', 'попыток')} на сайте${r.rating ? ` · лекция ★ ${String(r.rating).replace('.', ',')} (${r.ratings})` : ''}. Красные — трудные вопросы: проверьте формулировку или разберите на уроке.</p>
    ${Object.keys(bySlot).sort((a, b) => a - b).map(k => `<div class="qa"><div class="mono muted" style="font-size:11px">ВОПРОС ${k}</div>${bySlot[k].map(q => {
      const p = q.n ? Math.round(q.ok / q.n * 100) : 0;
      const top = q.options.length ? Object.entries(q.picks).filter(([o]) => !q.correct.includes(+o)).sort((a, b) => b[1] - a[1])[0] : null;
      return `<div style="margin:6px 0"><div class="row" style="gap:8px;flex-wrap:nowrap">${bar(p)}<b class="mono" style="width:44px">${p}%</b><span style="font-size:13px">${h(q.text)}</span></div>
        <div class="muted" style="font-size:12px;margin-left:178px">${q.ok}/${q.n} верно${top ? ` · чаще всего ошибались: «${h(q.options[top[0]])}» (${top[1]})` : ''}</div></div>`; }).join('')}</div>`).join('') || '<p>Пока никто не сдал.</p>'}
    ${r.feedback.length ? `<h3 style="margin-top:18px">Отзывы о лекции</h3>${r.feedback.map(f => `<div class="qa" style="padding:8px 0">${f.rating ? '★'.repeat(Math.min(5, f.rating)) + ' ' : ''}${h(f.text)}</div>`).join('')}` : ''}`);
}

// ---- Настройки
function adminSettings(el) {
  const D = S.adminData, st = D.settings;
  const y = parseInt(D.currentYear), nextY = (y + 1) + '/' + String(y + 2).slice(2);
  el.innerHTML = `<div class="grid g2">
    <div class="shadow"><div class="card"><h3>Вход учеников</h3>
      <label class="switch"><input type="checkbox" id="s-reg" ${st.allowRegister ? 'checked' : ''}> новенькие могут зарегистрироваться сами</label><br><br>
      <label class="switch"><input type="checkbox" id="s-pin" ${st.requirePin ? 'checked' : ''}> вход с паролем</label>
      <form id="dpw" class="row" style="margin-top:12px"><label class="f grow" style="margin:0"><span>Стандартный пароль для всех, кто не менял</span><input class="in" name="d" value="${h(st.defaultPassword)}" minlength="4"></label><button class="btn sm white" style="align-self:flex-end">Сохранить</button></form>
      <p class="muted" style="font-size:12px">Ученик может сменить пароль в кабинете. Забыл — «Ученики → изменить → сбросить пароль».</p></div></div>
    <div class="shadow"><div class="card"><h3>Учебный год</h3><p>Текущий: <b>${h(D.currentYear)}</b>. Ученики входят и видят тесты текущего года.</p>
      <p class="muted" style="font-size:13px">Новый год: все ученики переходят в следующий класс (8А → 9А), 11-е выпускаются. Результаты прошлых лет остаются в кабинете.</p>
      <button class="btn pink" id="s-year">Начать ${h(nextY)}</button></div></div>
    <div class="shadow"><div class="card"><h3>Пароль админа</h3><form id="pw"><label class="f"><span>Новый пароль (от 8 символов)</span><input class="in" type="password" name="p" minlength="8" required autocomplete="new-password"></label><button class="btn ink">Сменить</button></form></div></div>
    <div class="shadow"><div class="card"><h3>Резервные копии</h3><p class="muted" style="font-size:13px">Каждую ночь копия базы сохраняется на Диск в «ОАД — система тестов / Резервные копии» (хранятся 30 последних). Можно скачать всё вручную.</p><button class="btn white" id="s-exp">Скачать базу (JSON)</button></div></div>
    <div class="shadow"><div class="card"><h3>Версия сервера</h3><p class="mono">${h(D.version || 'старая (до 1.4)')}</p><p class="muted" style="font-size:13px">Если после замены Code.gs здесь старая версия — обновите развёртывание: Развернуть → Управление развёртываниями → ✏️ → «Новая версия».</p></div></div>
    <div class="shadow"><div class="card"><h3>Журнал действий</h3><p class="muted" style="font-size:13px">Кто, когда и что менял.</p><button class="btn white" id="s-log">Открыть журнал</button></div></div>
  </div>`;
  const set = async o => { try { await api('adminSettings', { set: o }); toast('Сохранено'); await reloadAdmin(); } catch (e) { toast(e.message, true); } };
  $('#s-reg').onchange = e => set({ allowRegister: e.target.checked });
  $('#s-pin').onchange = e => set({ requirePin: e.target.checked });
  $('#dpw').onsubmit = e => { e.preventDefault(); set({ defaultPassword: e.target.d.value }); };
  $('#s-exp').onclick = async () => { const { data } = await api('adminExport');
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `ОАД_база_${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(url); };
  $('#pw').onsubmit = e => { e.preventDefault(); set({ newPassword: e.target.p.value }); e.target.reset(); };
  $('#s-year').onclick = async () => {
    if (!confirm(`Начать ${nextY}? Все ученики ${D.currentYear} перейдут в следующий класс. Отменить можно, поменяв текущий год обратно.`)) return;
    try { const r = await api('adminNewYear', { from: D.currentYear, to: nextY }); toast(`Переведено учеников: ${r.moved}`); S.year = null; S.adminData = null; route(); } catch (e) { toast(e.message, true); }
  };
  $('#s-log').onclick = async () => { const { log } = await api('adminLog');
    openModal(`<p class="kick">// журнал</p><h2>Последние действия</h2><div class="tbl-wrap" style="max-height:60vh;overflow:auto"><table class="t"><tbody>${log.map(l => `<tr><td class="mono" style="font-size:11px;white-space:nowrap">${h(l.time.replace('T', ' ').slice(0, 16))}</td><td>${h(l.actor)}</td><td><b>${h(l.action)}</b></td><td class="mono" style="font-size:11px">${h(l.details).slice(0, 160)}</td></tr>`).join('')}</tbody></table></div>`); };
}

document.addEventListener('click', e => {
  const im = e.target.closest && e.target.closest('img.zoom');
  if (!im) return;
  const m = $('#modal'); m.innerHTML = `<img src="${h(im.getAttribute('src'))}" alt="" style="max-width:100%;max-height:90vh;margin:auto;display:block;background:#fff;border:2px solid #14142B">`;
  m.hidden = false; m.onclick = closeModal;
});
// ---------------------------------------------------------------- МОДАЛКА
function openModal(html) {
  const m = $('#modal'); m.innerHTML = `<div class="shadow" style="width:100%;max-width:680px"><div class="card"><button class="x" aria-label="Закрыть">×</button>${html}</div></div>`;
  m.hidden = false; $('.x', m).onclick = closeModal; m.onclick = e => { if (e.target === m) closeModal(); };
}
function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

route();
