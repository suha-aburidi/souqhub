import { useNavigate, useSearchParams } from 'react-router-dom'

export default function SearchBar() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const current = params.get('q') || ''

  function submit(event) {
    event.preventDefault()
    const q = new FormData(event.currentTarget).get('q').trim()
    if (q) navigate('/search?' + new URLSearchParams({ q }))
  }

  return (
    <form className="shop-search" role="search" onSubmit={submit}>
      {/* The key resets the field when the query in the address changes. */}
      <input key={current} type="search" name="q" defaultValue={current} maxLength={100}
        placeholder="Search all stores" aria-label="Search products" />
      <button>Search</button>
    </form>
  )
}
