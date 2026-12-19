const steps = ['pending', 'paid', 'fulfilled', 'shipped', 'delivered']
const labels = { pending: 'Placed', paid: 'Paid', fulfilled: 'Packed', shipped: 'Shipped', delivered: 'Delivered' }

export default function OrderStatus({ status }) {
  return <span className={'shop-status' + (steps.includes(status) ? '' : ' ended')}>{status}</span>
}

export function OrderTracking({ status }) {
  const current = steps.indexOf(status)
  // Cancelled and refunded orders left the delivery path.
  if (current < 0) return <p className="shop-banner error">This order was {status}.</p>
  return (
    <ol className="shop-track" aria-label="Order progress">
      {steps.map((step, index) => (
        <li key={step} aria-current={index === current ? 'step' : undefined}
          className={(index <= current ? 'done' : '') + (index < current ? ' passed' : '')}>{labels[step]}</li>
      ))}
    </ol>
  )
}
