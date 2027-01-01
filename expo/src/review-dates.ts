// The sample Medicaid review's dates, counted from today so that the review is never overdue when someone opens it.
// A review is due at the end of a month, and the other dates follow from that one: what DWS asks for is due 15 days
// into the next month, the children stay covered to the end of it, and a renewal lasts twelve months.
const YEAR_MONTH_DAY = { year: 'numeric', month: 'long', day: 'numeric' } as const;
const said = (date: Date) => date.toLocaleDateString('en-US', YEAR_MONTH_DAY);

export function reviewDates(today = new Date()) {
  const end = (months: number) => new Date(today.getFullYear(), today.getMonth() + 1 + months, 0);
  const through = end(12);
  return {
    due: said(end(0)),
    through: said(through),
    /** As it is printed on the coverage card. */
    thru: `${String(through.getMonth() + 1).padStart(2, '0')}/${through.getFullYear()}`,
    followUp: { due: said(new Date(today.getFullYear(), today.getMonth() + 1, 15)), covered: said(end(1)) },
    snap: { due: said(end(1)), through: said(end(7)) },
  };
}
