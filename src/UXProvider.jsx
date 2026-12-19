import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import "./UXProvider.css";

const UXContext = createContext(null);
export const useUX = () => useContext(UXContext);

export default function UXProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const toast = useCallback((message, type = "info") => {
    const id = `${Date.now()}-${Math.random()}`;
    const content = String(message);
    const detected = type === "info" && /success|saved|added|updated|deleted|welcome/i.test(content) ? "success" : type === "info" && /failed|error|could not|not found|cannot|not valid|please select|please enter/i.test(content) ? "error" : type;
    setToasts(items => [...items, { id, message: content, type: detected }]);
    window.setTimeout(() => setToasts(items => items.filter(item => item.id !== id)), 4200);
  }, []);
  const confirm = useCallback((message, title = "Please confirm") => new Promise(resolve => setDialog({ type: "confirm", message, title, resolve })), []);
  const prompt = useCallback((message, initialValue = "", title = "Update value") => new Promise(resolve => setDialog({ type: "prompt", message, title, initialValue, resolve })), []);
  const close = value => { dialog?.resolve(value); setDialog(null); };

  useEffect(() => {
    window.__appToast = toast;
    window.__appConfirm = confirm;
    window.__appPrompt = prompt;
    return () => { delete window.__appToast; delete window.__appConfirm; delete window.__appPrompt; };
  }, [toast, confirm, prompt]);

  return <UXContext.Provider value={{ toast, confirm, prompt }}>
    {children}
    <div className="ux-toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map(item => <div className={`ux-toast ux-toast-${item.type}`} key={item.id} role="status"><span className="ux-toast-icon">{item.type === "success" ? "✓" : item.type === "error" ? "!" : item.type === "warning" ? "⚠" : "i"}</span><span>{item.message}</span><button aria-label="Dismiss notification" onClick={() => setToasts(items => items.filter(x => x.id !== item.id))}>×</button></div>)}
    </div>
    {dialog && <div className="ux-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) close(dialog.type === "prompt" ? null : false); }}>
      <section className="ux-modal" role="dialog" aria-modal="true" aria-labelledby="ux-modal-title">
        <div className="ux-modal-mark">{dialog.type === "confirm" ? "?" : "✎"}</div>
        <h2 id="ux-modal-title">{dialog.title}</h2><p>{dialog.message}</p>
        {dialog.type === "prompt" && <input autoFocus className="ux-modal-input" defaultValue={dialog.initialValue} id="ux-prompt-value" onKeyDown={e => { if (e.key === "Enter") close(e.currentTarget.value); if (e.key === "Escape") close(null); }} />}
        <div className="ux-modal-actions"><button className="ux-btn-secondary" onClick={() => close(dialog.type === "prompt" ? null : false)}>Cancel</button><button className="ux-btn-primary" onClick={() => close(dialog.type === "prompt" ? document.getElementById("ux-prompt-value")?.value ?? "" : true)}>{dialog.type === "prompt" ? "Save changes" : "Yes, continue"}</button></div>
      </section>
    </div>}
  </UXContext.Provider>;
}
