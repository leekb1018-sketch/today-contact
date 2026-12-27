// '오늘 연락' 저장 규칙. 화면과 분리해 Node로 시험한다.
(function (root) {
  const KEY = 'todayContact.v1', PREV = 'todayContact.v1.prev';
  const DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

  function validDate(d) {
    if (typeof d !== 'string' || !DATE.test(d)) return false;
    const t = new Date(d + 'T00:00:00Z');
    return !isNaN(t) && t.toISOString().slice(0, 10) === d;
  }
  function clean(x) {
    if (!x || typeof x.id !== 'string' || !x.id) throw new Error('항목 ID가 없어요');
    if (typeof x.name !== 'string' || !x.name.trim()) throw new Error('이름이 없어요');
    if (!validDate(x.date)) throw new Error('날짜가 올바르지 않아요');
    if (x.time && !TIME.test(x.time)) throw new Error('시간이 올바르지 않아요');
    return { id: x.id, name: x.name.trim().slice(0, 40), date: x.date, time: x.time || '',
      memo: String(x.memo || '').slice(0, 300), done: !!x.done };
  }
  // 하나라도 잘못되면 전체를 거부한다. 일부만 조용히 잃지 않기 위해서다.
  function parse(text) {
    let data;
    try { data = JSON.parse(text); } catch (e) { throw new Error('백업 파일 형식이 아니에요'); }
    if (!data || data.app !== 'today-contact' || data.version !== 1 || !Array.isArray(data.items))
      throw new Error('오늘 연락 백업이 아니에요');
    const items = data.items.map(clean);
    if (new Set(items.map(i => i.id)).size !== items.length) throw new Error('같은 ID가 두 번 있어요');
    return items;
  }
  const serialize = items => JSON.stringify({ app: 'today-contact', version: 1, items });

  // 읽기 실패는 0건이 아니다. error가 있으면 저장을 막는다.
  function load(store) {
    try {
      const text = store.getItem(KEY);
      return { items: text === null ? [] : parse(text), error: '' };
    } catch (e) { return { items: [], error: e.message || '저장 공간을 읽을 수 없어요' }; }
  }
  // 직전 상태를 남기고 저장한 뒤 다시 읽어 확인한다.
  function save(store, items) {
    const next = serialize(items.map(clean));
    const before = store.getItem(KEY);
    if (before !== null) store.setItem(PREV, before);
    store.setItem(KEY, next);
    if (store.getItem(KEY) !== next) throw new Error('저장 확인에 실패했어요');
  }
  function undo(store) {
    const prev = store.getItem(PREV);
    if (prev === null) throw new Error('되돌릴 기록이 없어요');
    const items = parse(prev);
    save(store, items);
    return items;
  }
  function view(items, today) {
    const order = (a, b) => (a.date + (a.time || '99:99')).localeCompare(b.date + (b.time || '99:99'));
    const open = items.filter(i => !i.done).sort(order);
    return { late: open.filter(i => i.date < today), today: open.filter(i => i.date === today),
      later: open.filter(i => i.date > today), done: items.filter(i => i.done) };
  }
  // 완료 처리. 다음 연락일이 있으면 같은 사람의 새 항목을 만든다.
  function complete(items, id, nextDate, newId) {
    const hit = items.find(i => i.id === id && !i.done);
    if (!hit) return items;
    if (nextDate && !validDate(nextDate)) throw new Error('날짜가 올바르지 않아요');
    const out = items.map(i => i === hit ? { ...i, done: true } : i);
    if (nextDate) out.push({ ...hit, id: newId, date: nextDate, time: '', done: false });
    return out;
  }
  // 수정은 ID와 완료 여부를 바꾸지 않는다. 값 검사는 save에서 한다.
  function update(items, id, fields) {
    return items.map(i => i.id === id ? { ...i, name: fields.name, date: fields.date,
      time: fields.time, memo: fields.memo } : i);
  }
  const remove = (items, id) => items.filter(i => i.id !== id);
  const api = { KEY, PREV, validDate, parse, serialize, load, save, undo, view, complete, update, remove };
  if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(this);
