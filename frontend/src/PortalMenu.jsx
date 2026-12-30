import {useRef, useSyncExternalStore} from "react";
import {Menu, X} from "lucide-react";

const narrow = window.matchMedia("(max-width: 960px)");
function subscribe(update) {
  narrow.addEventListener("change", update);
  return () => narrow.removeEventListener("change", update);
}

export default function PortalMenu({roleName, children}) {
  const mobile = useSyncExternalStore(subscribe, () => narrow.matches);
  const panel = useRef(null);
  if (!mobile) return children;
  return <>
    <div className="portal-mobile-bar">
      <button aria-label="Open menu" aria-haspopup="dialog" onClick={() => panel.current.showModal()}><Menu size={22}/></button>
      <strong>Learnova</strong><span>{roleName} portal</span>
    </div>
    <dialog ref={panel} aria-label={roleName + " navigation"} className="portal-mobile-panel"
      onClick={e => {if (e.target === panel.current || e.target.closest("button,a")) panel.current.close();}}>
      <button className="portal-close" aria-label="Close menu"><X size={20}/></button>
      {children}
    </dialog>
  </>;
}
