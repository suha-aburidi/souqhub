export function Loading({ children = 'Loading…' }) {
  return <p className="shop-state" role="status">{children}</p>
}

export function Failure({ error, retry, children }) {
  return (
    <div className="shop-state" role="alert">
      <p>{error.message}</p>
      {retry && <button className="shop-button" onClick={retry}>Try again</button>}
      {children}
    </div>
  )
}
