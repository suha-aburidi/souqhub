import { useState } from 'react'
import { currencies } from '../../services/merchantLive'
import Icon from '../../components/merchant/Icon'

export default function StoreSettings({store,updated,api}) {
  const [draft,setDraft] = useState(store)
  const [message,setMessage] = useState('')
  const [error,setError] = useState('')
  function change(event) {
    setDraft({...draft,[event.target.name]:event.target.value})
    setMessage('')
    setError('')
  }
  async function submit(event) {
    event.preventDefault()
    try {
      const changes={name:draft.store.trim(),slug:draft.slug}
      if (draft.currency!==store.currency) changes.currency=draft.currency
      const result=await api.request('store','PATCH',changes)
      const saved={...result,store:result.name}
      updated(saved)
      setDraft(saved)
      setMessage('Store settings saved.')
    } catch (err) { setError(err.message) }
  }
  return <>
    <h1>Store settings</h1>
    <div className="panels">
      <section><h2>Store information</h2>
        <form onSubmit={submit} className="store-form">
          <label>Store name<input name="store" required maxLength={120} value={draft.store} onChange={change}/></label>
          <label>Store slug<input name="slug" required maxLength={120} value={draft.slug} onChange={change}
            aria-describedby="slug-help"/></label>
          <small id="slug-help">Use lowercase letters, numbers and single hyphens.</small>
          <label>Display currency<select name="currency" value={draft.currency} onChange={change}>
            {[...new Set([store.currency,...currencies])].map(code => <option key={code}>{code}</option>)}
          </select></label>
          <small>Changing currency does not convert prices. Reports use the selected currency.</small>
          {error && <div role="alert">{error}</div>}
          {message && <div role="status">{message}</div>}
          <div className="row"><button type="button" onClick={()=>{
            setDraft(store);setError('');setMessage('')
          }}>Reset changes</button><button className="primary">Save changes</button></div>
        </form>
      </section>
      <section className="store-preview">
        <div className="row"><h2>Store preview</h2><span className="tile"><Icon name="store"/></span></div>
        <div className="line"><b>{draft.store}</b><br/>/{draft.slug}</div>
        <div className="row line">Currency <b>{draft.currency}</b></div>
        <div className="row line">Created <b>{store.created_at}</b></div>
      </section>
    </div>
  </>
}
