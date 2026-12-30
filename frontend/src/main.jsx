import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import "./apiClient.js"
import App from './App.jsx'
import Owner from './Owner.jsx'
import "./professional.css"

const root=createRoot(document.getElementById('root'))
function unavailable(message){
  root.render(<main className="owner"><article><h1>School unavailable</h1>
    <p>{message}</p><button onClick={()=>location.reload()}>Try again</button>
  </article></main>)
}
async function start(){
  try {
    for (const storage of [window.sessionStorage, window.localStorage]) {
      const key = 'learnova-test-' + Math.random()
      storage.setItem(key, '1')
      storage.removeItem(key)
    }
  } catch {
    return unavailable('This app needs browser storage. Enable DOM storage in the WebViewer and reopen the app.')
  }
  let response
  for (let attempt=0; attempt<2; attempt++) {
    try {
      response=await fetch('/api/site',{cache:'no-store'})
      if(response.status<500 || attempt) break
    } catch {
      if(attempt) return unavailable('Cannot reach the school server. Check your internet connection.')
    }
    await new Promise(resolve=>setTimeout(resolve,1000))
  }
  if(!response.ok) return unavailable('School lookup failed (HTTP '+response.status+').')
  let site
  try { site=await response.json() }
  catch { return unavailable('The school server returned an unexpected response. Check /api/site.') }
  window.schoolSite=site
  if(site.mode==='owner'){
    if(!sessionStorage.school || !sessionStorage.token || location.pathname==='/'){
      delete sessionStorage.school
      delete sessionStorage.user
      root.render(<Owner site={site}/>)
      return
    }
    root.render(<><div className="lv-owner-bar">Managing {sessionStorage.school} as {JSON.parse(sessionStorage.user||"{}").email} · <button onClick={()=>location.replace('/')}>Back to owner panel</button></div><App/></>)
    return
  }
  if(site.blocked){
    root.render(<main className="owner"><article><h1>{site.name}</h1><h2>Account suspended</h2><p>{site.manual?'Contact the service provider to restore access.':'Subscription expired on '+site.expiry+'. Please renew to restore access.'}</p>{/^\d{8,15}$/.test(site.contact)&&<a href={'https://wa.me/'+site.contact}>Contact on WhatsApp</a>}</article></main>)
    return
  }
  if(site.name)document.title=site.name
  if(site.mode==="school"){
    const verify=async()=>{
      try{
        const res=await fetch("/api/site",{cache:"no-store"})
        if(res.ok){
          const next=await res.json()
          if(next.blocked)location.reload()
        }
      }catch{/* The API still checks access on every request. */}
    }
    setInterval(verify,120000)
  }
  let user
  try{user=JSON.parse(sessionStorage.user||localStorage.user||'null')}catch{user=null}
  root.render(<StrictMode>{user?.role==='admin'&&site.days<=7&&<div className="lv-owner-bar">{site.days>0?'Subscription expires in '+site.days+' day(s)':'Payment due · grace period'} · {site.expiry}</div>}<App/></StrictMode>)
}
start().catch(()=>unavailable('The portal could not start. Please contact your school administrator.'))


