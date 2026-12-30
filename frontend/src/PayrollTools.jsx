import {useState} from "react";
import "./PayrollTools.css";

function todayIn(month) {
  const now = new Date();
  const local = new Date(now - now.getTimezoneOffset()*60000).toISOString().slice(0,10);
  return local.startsWith(month) ? local : month+"-01";
}
const states = ["Present","Absent","Leave","Unpaid Leave"];

export function Register({teachers, records, month, save, busy}) {
  const [date,setDate] = useState(() => todayIn(month));
  const [edits,setEdits] = useState({});
  const saved = new Map(records.filter(r => r.date.slice(0,10)===date).map(r=>[r.teacherId,r]));
  const rows = teachers.map(t => {
    const record = edits[t._id] || saved.get(t._id);
    return {teacherId:t._id, status:record?.status || "", note:record?.note || ""};
  });
  function change(row,field,value) {
    setEdits(prev=>({...prev,[row.teacherId]:{...row,[field]:value}}));
  }
  async function submit() {
    if (await save({date,records:rows.filter(row=>row.status)})) setEdits({});
  }
  return <section className="payroll-panel">
    <div className="panel-title"><div><h2>Teacher attendance</h2>
      <p>Choose a status for each teacher. Only unpaid leave reduces salary when payroll is generated.</p></div>
      <label>Attendance date<input type="date" min={month+"-01"} max={month+"-"+new Date(...month.split("-").map(Number),0).getDate()}
        disabled={busy} value={date} onChange={async e=>{
          const next=e.target.value;
          if(next.startsWith(month) && (!Object.keys(edits).length || await window.__appConfirm("Discard unsaved attendance changes?"))) {
            setDate(next);setEdits({});
          }
        }}/></label></div>
    <div className="register-summary">{states.map(status=><span key={status}>{status} <b>{rows.filter(row=>row.status===status).length}</b></span>)}
      <button disabled={busy||!rows.length} onClick={()=>setEdits(Object.fromEntries(rows.map(row=>[row.teacherId,{...row,status:row.status||"Present"}])))}>Mark unmarked present</button></div>
    {teachers.length===0 && <p>No teachers found.</p>}
    {rows.map((row,i)=><div key={row.teacherId} className="teacher-mark">
      <strong>{teachers[i].name}<small>{teachers[i].subject}</small></strong>
      <div role="radiogroup" aria-label={teachers[i].name}>{states.map(status=>
        <label key={status} className={row.status===status?"marked":""}><input type="radio" name={"status-"+row.teacherId} value={status}
          disabled={busy} checked={row.status===status} onChange={()=>change(row,"status",status)}/>{status}</label>)}</div>
      <input aria-label={"Note for "+teachers[i].name} placeholder="Optional note" disabled={busy} maxLength={191} value={row.note} onChange={e=>change(row,"note",e.target.value)}/>
    </div>)}
    <button className="primary" disabled={busy||!Object.keys(edits).length||Object.values(edits).some(row=>!row.status)} onClick={submit}>Save attendance</button>
    <h3>Monthly history</h3><div className="table-scroll"><table><thead><tr><th>Date</th><th>Teacher</th><th>Status</th><th>Note</th></tr></thead>
    <tbody>{records.map(r=><tr key={r._id}><td>{r.date.slice(0,10)}</td><td>{r.teacherName}</td><td>{r.status}</td><td>{r.note||"—"}</td></tr>)}</tbody></table></div>
  </section>;
}

const money = value => "Rs. "+Number(value).toLocaleString("en-PK",{maximumFractionDigits:2});
export function ExpenseTable({expenses,edit,remove,busy}) {
  return <div className="table-scroll"><table><thead><tr><th>Date</th><th>Category</th><th>Details</th><th>Amount</th>{edit&&<th>Actions</th>}</tr></thead>
    <tbody>{expenses.map(e=><tr key={e.id}><td>{e.date}</td><td>{e.category}</td><td>{e.note||"—"}</td><td>{money(e.amount)}</td>
      {edit&&<td><button disabled={busy} onClick={()=>edit(e)}>Edit</button> <button disabled={busy} onClick={()=>remove(e)}>Delete</button></td>}</tr>)}
      {!expenses.length&&<tr><td colSpan={edit?5:4}>No school expenses this month.</td></tr>}</tbody></table></div>;
}

export function Expenses({month, expenses, total, save, busy}) {
  const blank = {date:todayIn(month),category:"",amount:"",note:""};
  const [form,set] = useState(blank);
  function field(key){return {value:form[key]??"",onChange:e=>set({...form,[key]:e.target.value})}}
  async function remove(row){
    if(await window.__appConfirm("Delete "+row.category+" · "+money(row.amount)+"?")) {
      if(await save(row,true) && row.id===form.id)set(blank);
    }
  }
  return <section className="payroll-panel">
    <div className="panel-title"><h2>School expenses</h2><strong>{month} · {money(total)}</strong></div>
    <form className="payroll-form" onSubmit={async e=>{e.preventDefault();if(await save(form,false))set(blank)}}>
      <label>Date<input type="date" required min={month+"-01"} max={month+"-"+new Date(...month.split("-").map(Number),0).getDate()} {...field("date")}/></label>
      <label>Category<input required list="cost-types" placeholder="Select or type" maxLength={60} {...field("category")}/></label>
      <datalist id="cost-types">{["Electricity","Rent","Furniture","Water","Internet","Transport","Maintenance","Stationery","Other"].map(c=><option key={c} value={c}/>)}</datalist>
      <label>Amount (Rs.)<input required type="number" min="0.01" step="0.01" {...field("amount")}/></label>
      <label>Details<input maxLength={255} placeholder="Optional" {...field("note")}/></label>
      <button className="primary" disabled={busy}>{form.id?"Update expense":"Add expense"}</button>
      {form.id&&<button type="button" onClick={()=>set(blank)}>Cancel</button>}
    </form>
    <ExpenseTable expenses={expenses} edit={set} remove={remove} busy={busy}/>
  </section>;
}
