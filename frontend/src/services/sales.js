const paid = new Set(['paid','fulfilled','shipped','delivered'])

export function summarize(orders, from = '', to = '') {
  const selected = orders.filter(o => (!from || o.created_at >= from) && (!to || o.created_at <= to))
  const days = new Map()
  const products = new Map()
  const counts = {}
  let revenue = 0, refunds = 0, paidCount = 0
  for (const order of selected) {
    const { created_at: date, status, total } = order
    const day = days.get(date) ?? { date, orders: 0, sales: 0, refunds: 0 }
    days.set(date, day)
    day.orders++
    counts[status] = (counts[status] || 0) + 1
    if (status === 'refunded') {
      refunds += total
      day.refunds += total
    }
    if (!paid.has(status)) continue
    revenue += total
    day.sales += total
    paidCount++
    for (const item of order.items) {
      const entry = products.get(item.sku) ?? { title:item.title, sku:item.sku, units:0 }
      entry.units += item.quantity
      products.set(item.sku, entry)
    }
  }
  return {
    revenue, refunds, average: paidCount ? revenue / paidCount : 0,
    count:selected.length, counts,
    days:[...days.values()].sort((a,b) => a.date.localeCompare(b.date)),
    top:[...products.values()].sort((a,b) => b.units-a.units)
  }
}

export function reportCsv(report, currency) {
  return [['Date','Orders','Sales','Refunds','Currency'],
    ...report.days.map(d => [d.date,d.orders,d.sales.toFixed(2),d.refunds.toFixed(2),currency])]
    .map(row => row.join(',')).join('\r\n')
}
