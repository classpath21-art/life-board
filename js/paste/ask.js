// 확실하지 않은 것을 사용자에게 묻는 줄. 앱이 대신 고치거나 정하지 않고, 추천을 보여 주고 고르게 한다.

const sumOf = (amounts) => amounts.reduce((total, amount) => total + amount, 0);

/**
 * rowsOf()는 지금 보는 줄들, onSettle(row, same, place)는 정한 뒤에 앱이 차례를 맞추고 다시 그리는 함수, word는 '낸'이나 '받은'이다.
 * place는 고른 금액의 자리이고, 금액을 고른 것이 아니면 없다.
 * format은 { day, fullDate, money, input }으로 날짜와 금액의 글자와 칸에 넣을 금액을 만든다.
 * 줄은 records.js가 돌려준 것에 앱이 쓰는 것을 더한 것이고, 정하면 이 줄을 바꾼다. amount는 칸에 넣을 글자다. read는 처음에 읽은 날이다.
 * 앱이 만든 물음이면 title(물음), why(까닭), labels(고르는 버튼의 글자), skipLabel을 줄에 적는다.
 */
export function createAsk({ rowsOf, onSettle, word, format, parts: { h, button } }) {
  const isAsking = (row) => !row.isSkipped && Boolean(row.suggested || row.isDoubtful || row.choices);
  const yearOf = (date) => `${Number(date.slice(0, 4))}년`;
  const card = (row, about, answers) => h('li', { class: 'visit-line visit-question', 'data-row': row.id }, h('p', {}, about),
    h('div', { class: 'visit-answers' }, answers, button(row.skipLabel ?? '이날은 빼기', () => {
      row.isSkipped = true;
      onSettle(row, [row]);
    })));

  // 잘못 읽은 것 같은 날짜. 연도가 없는 글에서는 같은 해로 추천한 줄을 한 번에 정한다.
  function yearCard(row) {
    const same = row.noYear ? rowsOf().filter((other) => !other.isSkipped && other.noYear && other.suggested?.slice(0, 4) === row.suggested.slice(0, 4)) : [row];
    const settle = (choose, note) => {
      for (const one of same) Object.assign(one, { date: choose(one), suggested: undefined, note: [note, one.note].filter(Boolean).join(' ') || null });
      onSettle(row, same);
    };
    const money = row.amount ? ` 금액은 ${row.amount}원입니다.` : null;
    return card(row, row.noYear
      ? [h('strong', {}, `${Number(row.date.slice(5, 7))}월 ${Number(row.date.slice(8))}일은 몇 년인가요?`), ` 연도가 적혀 있지 않습니다. 놓인 차례를 보면 ${yearOf(row.suggested)} 같습니다.`, money, same.length > 1 ? ` 고르면 같은 해로 보이는 ${same.length}일에 함께 씁니다.` : null]
      : [h('strong', {}, `${format.fullDate(row.date)}로 읽혔습니다.`), ` 다른 날짜를 보면 ${format.fullDate(row.suggested)} 같습니다.`, money],
    [button(`${yearOf(row.suggested)}${row.noYear ? '이에요' : '으로 고치기'}`, () => settle((one) => one.suggested, row.noYear ? null : `${yearOf(row.date)}으로 읽힌 것을 고쳤습니다.`), { class: 'complete' }),
      button(`${yearOf(row.date)}${row.noYear ? '이에요' : '이 맞아요'}`, () => settle((one) => one.date, null))]);
  }

  // 금액이 여럿인 날. 더하거나 고르지 않는다. 은행 내역처럼 나란히 붙은 금액은 한 번 고르면 같은 자리를 다른 날에도 쓴다.
  function amountCard(row) {
    const same = row.isRow ? rowsOf().filter((other) => !other.isSkipped && !other.suggested && other.isRow && other.choices?.length === row.choices.length) : [row];
    const settle = (choose, place) => {
      for (const one of same) Object.assign(one, { amount: format.input(choose(one.choices)), choices: undefined });
      onSettle(row, same, place);
    };
    const why = row.why ?? (row.choices.length === 1 ? '다른 날에는 금액이 여럿인데 이날은 하나뿐입니다. 잔액이 아닌지 보세요.'
      : row.isRow ? `${word} 돈과 잔액이 함께 적힌 것일 수 있습니다.` : `같은 날 나누어 ${word} 것이거나, 날짜 한 줄이 빠진 것일 수 있습니다.`);
    return card(row, [h('strong', {}, row.title ?? `${format.day(row.date)}에 ${word} 돈은 얼마인가요?`), ` ${why}`, same.length > 1 ? ` 고르면 ${same.length}일에 같은 자리의 금액을 씁니다.` : null],
      [...row.choices.map((amount, place) => button(row.labels?.[place] ?? format.money(amount), () => settle((amounts) => amounts[place], place))),
        row.isRow ? null : button(`모두 더해 ${format.money(sumOf(row.choices))}`, () => settle(sumOf)),
        button('직접 적기', () => settle(() => ''))]);
  }

  /** 물을 것이 있는 줄의 물음. 날짜를 고쳐 적어야 하는 줄(isDoubtful)은 앱이 날짜 칸을 보여 준다. 물을 것이 없으면 null. */
  const question = (row) => (row.isSkipped ? null : row.suggested ? yearCard(row) : row.choices && !row.isDoubtful ? amountCard(row) : null);

  return { isAsking, question };
}
