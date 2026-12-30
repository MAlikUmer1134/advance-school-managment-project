import { useState, useEffect } from 'react'
import './owner.css'

const money = value => 'Rs. '+Number(value).toLocaleString('en-PK')
async function request(path='', data) {
  const res=await fetch('/api/owner'+path,{
    method:data?'POST':'GET',headers:{Accept:'application/json','Content-Type':'application/json'},
    body:JSON.stringify(data)
  })
  if(res.status===401 && path!='/login') {sessionStorage.clear();location.replace('/')}
  const json=await res.json()
  if(!res.ok) throw Error(json.message||'Request failed')
  return json
}
function Field({label,name,type='text',value,required=true,...props}){
  return <label>{label}<input name={name} defaultValue={value} required={required} type={type} {...props}/></label>
}
function AccountSettings({email,close,busy,run}){
  const [visible,toggle]=useState(false)
  const type=visible?'text':'password'
  function finish(){
    sessionStorage.clear()
    location.replace('/?signedout=1')
  }
  function save(e){
    e.preventDefault()
    const body=Object.fromEntries(new FormData(e.currentTarget))
    run(async()=>{
      if(body.password!==body.password_confirmation)throw Error('The new passwords do not match.')
      if(!body.password){delete body.password;delete body.password_confirmation}
      await request('/account',body)
      finish()
    })
  }
  return <section className="owner-account">
    <div className="panel">
      <button className="close" onClick={close}>Back</button>
      <h1>Account settings</h1>
      <p>Changes apply only to your Super Admin login.</p>
      <form onSubmit={save}>
        <Field label="Email address" name="email" type="email" value={email} autoComplete="username" maxLength="191"/>
        <Field label="Current password" name="currentPassword" type={type} autoComplete="current-password"/>
        <hr/>
        <p>To change only your email, leave both new password fields blank.</p>
        <Field label="New password" name="password" required={false} type={type} minLength="12" maxLength="72" placeholder="At least 12 characters" autoComplete="new-password"/>
        <Field label="Confirm new password" name="password_confirmation" required={false} type={type} autoComplete="new-password"/>
        <label className="show"><input type="checkbox" checked={visible} onChange={e=>toggle(e.target.checked)}/> Show passwords</label>
        <p>Saving signs you out on all devices. Sign in again with your updated details.</p>
        <button disabled={busy}>Save changes</button>
      </form>
    </div>
    <div className="panel"><h2>Signed-in devices</h2>
      <p>End all Super Admin sessions, including this one.</p>
      <button className="danger" onClick={()=>{if(confirm('Sign out of all Super Admin sessions now?'))run(async()=>{await request('/logout-all',{});finish()})}}>Sign out on all devices</button>
    </div>
  </section>
}
export default function Owner({site}) {
  const [settings,openSettings]=useState(false)
  const [data,set]=useState(null), [error,fail]=useState(''), [busy,lock]=useState(false)
  const [selected,select]=useState(''), [search,filter]=useState('')
  const schools=data?.schools||[], school=schools.find(s=>s.slug===selected)
  async function run(fn){
    lock(true);fail('')
    try {await fn()} catch(e){fail(e.message)} finally{lock(false)}
  }
  async function refresh(){set(await request())}
  useEffect(()=>{if(sessionStorage.token)run(refresh)},[])
  function submit(action){
    return e=>{
      e.preventDefault()
      const form=e.currentTarget, body=Object.fromEntries(new FormData(form))
      run(async()=>{
        if(body.logo?.size){
          if(body.logo.size>150000)throw Error('Use a PNG or JPEG under 150 KB')
          body.logo=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(body.logo)})
        } else delete body.logo
        if(action==='login'){
          sessionStorage.token=(await request('/login',body)).token
        } else {
          const result=await request('/'+action,body)
          if(!action.endsWith("/edit"))form.reset()
          if(result.slug)select(result.slug)
        }
        await refresh()
      })
    }
  }
  const base='/'+selected
  const active=schools.filter(s=>!s.blocked)
  return <main className="owner">
    <header><strong>Learnova / Owner</strong>{data&&<div>{!settings&&<button disabled={busy} onClick={()=>{fail("");openSettings(true)}}>Account settings</button>} <button disabled={busy} onClick={()=>run(async()=>{await request('/logout',{});sessionStorage.clear();location.replace('/')})}>Sign out</button></div>}</header>
    {error&&<p role="alert">{error}</p>}
    <fieldset disabled={busy}>
    {settings&&data?<AccountSettings email={data.email} busy={busy} run={run} close={()=>{fail("");openSettings(false)}}/>:!data?<form className="signin" onSubmit={submit('login')}><h1>Owner sign in</h1>{location.search.includes("signedout=1")&&<p>You are signed out on all devices. Please sign in again.</p>}<Field label="Email" name="email" type="email"/><Field label="Password" name="password" type="password"/><button>Sign in</button></form>:<>
    <section>{[['Schools',schools.length],['Active',active.length],['Suspended',schools.length-active.length],['Students',schools.reduce((a,s)=>a+s.students,0)],['Monthly fees',money(active.reduce((a,s)=>a+Number(s.fee),0))],['Collected this month',money(data.received)],['Past due',money(data.due)]].map(([label,n])=><article key={label}>{label}<b>{n}</b></article>)}</section>
    <div className="tools"><input placeholder="Find a school" value={search} onChange={e=>filter(e.target.value)}/><button onClick={()=>select('new-school!')}>+ Add school</button></div>
    {selected&&<div className="panel" key={selected+(school?.expiry||"")}>
      <button className="close" onClick={()=>select('')}>Close</button>
      <h2>{school?.name||'Register a school'}</h2>
      {!school&&<p>The first month is granted on creation. To record the first payment here, set the first unpaid day to today, then record the payment.</p>}
      {school&&<div className="tools">
        <button onClick={()=>run(async()=>{const user=await request(base+'/open',{});sessionStorage.school=selected;sessionStorage.user=JSON.stringify(user);location.assign('/admin-dashboard')})}>Open full dashboard</button>
        <button onClick={()=>run(async()=>{
          const response=await fetch('/api/owner'+base+'/backup')
          if(!response.ok)throw Error('Backup unavailable')
          const link=document.createElement('a')
          link.href=URL.createObjectURL(await response.blob())
          link.download=selected+'-'+new Date().toISOString().slice(0,10)+'.zip'
          link.click()
          setTimeout(()=>URL.revokeObjectURL(link.href),60000)
        })}>Download private backup</button>
        <button onClick={()=>{if(confirm('Change manual access for '+school.name+'?'))run(async()=>{await request(base+'/block',{manual:!school.manual});await refresh()})}}>{school.manual?'Remove manual block':'Suspend school'}</button>
      </div>}
      <form onSubmit={submit(school?selected+'/edit':'create')}>
        <Field label="School name" name="name" value={school?.name}/>
        {!school&&<><Field label={'Subdomain on '+site.domain} name="slug" pattern="[a-z][a-z0-9]{1,29}"/>
        <Field label="Admin name" name="admin"/><Field label="Admin email" type="email" name="email"/>
        <Field label="Initial password" type="password" name="password" minLength="12"/></>}
        <Field label="Phone" name="phone" required={false} value={school?.phone}/>
        <Field label="Logo (PNG/JPEG)" type="file" name="logo" required={false} accept="image/png,image/jpeg"/>
        <Field label="Monthly fee (PKR)" name="fee" type="number" min="1" value={school?.fee}/>
        <Field label="Grace days" name="grace" type="number" min="0" max="30" value={school?.grace??3}/>
        <Field label="First unpaid day" name="expiry" type="date" value={school?.expiry||data.expiry}/>
        <button>{school?'Save changes':'Create school'}</button>
      </form>
      {school&&<>
        <h3>Record one month · {money(school.fee)}</h3>
        <form onSubmit={submit(selected+'/pay')}>
          <input type="hidden" name="expiry" value={school.expiry}/><input type="hidden" name="fee" value={school.fee}/>
          <label>Method<select name="method">{['Cash','Bank','JazzCash','EasyPaisa'].map(m=><option key={m}>{m}</option>)}</select></label>
          <Field label="Unique transaction or receipt no." name="reference"/><button>Record & renew</button>
        </form>
        <details><summary>Payments and receipts</summary>{data.payments.filter(p=>p.slug===selected).map(p=><article key={p.id} className="receipt">{school.name} · #{p.id} · {p.paid} · {money(p.amount)} · {p.method} · {p.reference} · Renewed until {p.until} <button onClick={e=>{const el=e.target.parentNode;el.classList.add('printing');window.print();el.classList.remove('printing')}}>Print</button></article>)}</details>
        <details><summary>Reset school admin password</summary><form onSubmit={submit(selected+'/reset')}><Field label="Admin email" name="email" type="email"/><Field label="New password" name="password" type="password" minLength="12"/><button>Reset & revoke sessions</button></form></details>
      </>}
    </div>}
    <table><thead><tr>{['School','Students','Monthly fee','First unpaid day','Access',''].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>
    {schools.filter(s=>(s.name+s.slug).toLowerCase().includes(search.toLowerCase())).map(s=><tr key={s.slug}><td><strong>{s.name}</strong><br/><a href={'https://'+s.slug+'.'+site.domain}>{s.slug}.{site.domain}</a></td><td>{s.students}</td><td>{money(s.fee)}</td><td>{s.expiry}</td><td style={{color:s.blocked?'#ac3024':'#006859'}}>{s.status}</td><td><button onClick={()=>select(s.slug)}>Manage</button></td></tr>)}
    </tbody></table>
    <details><summary>Recent owner activity</summary>{data.audit.map(a=><p key={a.id}>{a.at} · {a.slug} · {a.action}</p>)}</details>
    </>}
    </fieldset>
  </main>
}



