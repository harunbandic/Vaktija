import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import SettingsForm from './SettingsForm.jsx';

// Panel za postavke na samom TV-u (daljinski: strelice gore/dolje, OK, Back).
// Sam obrazac je u SettingsForm.jsx (isti se koristi i u web admin panelu).

// Polja u koja se kuca (tekst, broj, vrijeme, textarea) – ona se otvaraju tek na OK / klik
const isTextField = (el) =>
  el?.tagName === 'TEXTAREA' || (el?.tagName === 'INPUT' && el.type !== 'checkbox');

// Kratak otisak postavki (za ponovno učitavanje obrasca kad se postavke promijene)
const configKey = (config) => {
  const s = JSON.stringify(config);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return String(h);
};

const fmtCode = (code) => (code && code.length === 6 ? `${code.slice(0, 3)}-${code.slice(3)}` : code);

// Veza s admin panelom: kod za povezivanje ili džemat s kojim je TV povezan
function CloudBox({ cloud }) {
  const [confirm, setConfirm] = useState(false);
  if (!cloud?.enabled) return null;

  if (cloud.paired) {
    return (
      <div className="cloud-box">
        <div>
          <div className="cloud-title">Povezano s admin panelom</div>
          <div className="cloud-text">
            {cloud.dzematName || 'Džemat'} · ekran „{cloud.screenName || 'TV'}”.{' '}
            {cloud.pending
              ? 'Izmjene s ovog TV-a čekaju internet i poslat će se same.'
              : 'Izmjene se čuvaju za cijeli džemat.'}
          </div>
        </div>
        <button
          type="button"
          className={confirm ? 'danger' : ''}
          onClick={() => {
            if (!confirm) {
              setConfirm(true);
              return;
            }
            setConfirm(false);
            cloud.unpair();
          }}
        >
          {confirm ? 'Potvrdi odspajanje' : 'Odspoji ekran'}
        </button>
      </div>
    );
  }

  return (
    <div className="cloud-box">
      <div>
        <div className="cloud-title">Povezivanje s admin panelom</div>
        <div className="cloud-text">
          {cloud.pairCode
            ? 'U web panelu otvorite „Ekrani” → „Poveži novi ekran” i upišite ovaj kod.'
            : cloud.status === 'offline'
              ? 'Nema interneta – kod će se pojaviti kad se TV poveže na internet.'
              : 'Povezivanje…'}
        </div>
      </div>
      {cloud.pairCode && <div className="cloud-code">{fmtCode(cloud.pairCode)}</div>}
    </div>
  );
}

export default function SettingsPanel({ config, now, cloud, onSave, onReset, onSync, onClose }) {
  const panelRef = useRef(null);

  // Polje koje se trenutno uređuje. Sva ostala tekstualna polja su "zaključana" (readOnly),
  // pa kretanje strelicama ne otvara tastaturu ni birač vremena.
  const [editing, setEditing] = useState(null);
  const editingRef = useRef(null);
  editingRef.current = editing;

  useLayoutEffect(() => {
    panelRef.current?.querySelectorAll('input, textarea').forEach((el) => {
      if (!isTextField(el)) return;
      el.readOnly = el !== editing;
      el.classList.toggle('editing', el === editing);
    });
  });

  const startEdit = (el) => {
    el.readOnly = false;
    el.classList.add('editing');
    setEditing(el);
    // ponovni fokus nakon otključavanja otvara tastaturu na Androidu
    el.blur();
    el.focus();
    if (el.type === 'time') {
      try {
        el.showPicker?.();
      } catch {
        /* birač nije dostupan – vrijeme se unosi tastaturom */
      }
    } else if (el.type !== 'number') {
      const end = el.value.length;
      try {
        el.setSelectionRange(end, end);
      } catch {
        /* neki tipovi polja ne podržavaju kursor */
      }
    }
  };

  const stopEdit = (el) => {
    setEditing(null);
    if (!el) return;
    el.readOnly = true;
    el.classList.remove('editing');
    // ponovni fokus zatvara tastaturu, a polje ostaje označeno
    el.blur();
    el.focus();
  };

  useEffect(() => {
    panelRef.current?.querySelector('fieldset input, fieldset select')?.focus();
  }, []);

  // Fokus otišao na drugo polje (dodir, miš) – završi uređivanje prethodnog
  useEffect(() => {
    const panel = panelRef.current;
    const onFocusIn = (e) => {
      if (editingRef.current && e.target !== editingRef.current) setEditing(null);
    };
    panel.addEventListener('focusin', onFocusIn);
    return () => panel.removeEventListener('focusin', onFocusIn);
  }, []);

  // Daljinski: gore/dolje kroz polja, OK otvara polje za uređivanje,
  // Back/OK završava uređivanje, Back van uređivanja zatvara postavke.
  useEffect(() => {
    const onKey = (e) => {
      const isBack = e.key === 'Escape' || e.key === 'GoBack' || e.key === 'BrowserBack';
      const ed = editingRef.current;

      if (ed) {
        if (isBack || (e.key === 'Enter' && ed.tagName !== 'TEXTAREA')) {
          e.preventDefault();
          stopEdit(ed);
        }
        return; // dok se uređuje, strelice i tipke rade normalno unutar polja
      }

      if (isBack) {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        // preskoči onemogućena polja (npr. Sačuvaj dok je vrijeme sabaha neispravno)
        const els = [...panelRef.current.querySelectorAll('input, select, textarea, button')].filter((el) => !el.disabled);
        const i = els.indexOf(document.activeElement);
        const n = e.key === 'ArrowDown' ? Math.min(els.length - 1, i + 1) : Math.max(0, i - 1);
        els[n]?.focus();
        els[n]?.scrollIntoView({ block: 'nearest' });
        return;
      }

      const el = document.activeElement;
      if (e.key !== 'Enter' || !el || !panelRef.current.contains(el)) return;
      if (isTextField(el)) {
        e.preventDefault();
        startEdit(el);
      } else if (el.type === 'checkbox') {
        e.preventDefault();
        el.click();
      } else if (el.tagName === 'SELECT' && el.showPicker) {
        e.preventDefault();
        try {
          el.showPicker();
        } catch {
          /* ostaje zadano ponašanje */
        }
      }
      // dugmad: Enter ih klikne sam
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]); // eslint-disable-line react-hooks/exhaustive-deps

  // Miš / dodir: klik na zaključano polje ga otvara za uređivanje
  const onPanelClick = (e) => {
    const el = e.target;
    if (isTextField(el) && editingRef.current !== el) startEdit(el);
  };

  return (
    <div className="settings-backdrop" onDoubleClick={(e) => e.stopPropagation()}>
      <div className="settings" ref={panelRef} role="dialog" aria-label="Postavke" onClick={onPanelClick}>
        <h2>Postavke ekrana</h2>
        <p className="settings-help">
          Strelice gore/dolje: kretanje kroz polja · OK: uredi polje · OK ili Back: završi uređivanje · Back: zatvori
        </p>
        <CloudBox cloud={cloud} />
        <SettingsForm
          // postavke stigle s drugog mjesta (panel, povezivanje): obrazac se učita ponovo,
          // da "Sačuvaj" na TV-u ne vrati stare vrijednosti
          key={configKey(config)}
          config={config}
          now={now}
          onSave={onSave}
          onCancel={onClose}
          onSync={onSync}
          onReset={onReset}
        />
      </div>
    </div>
  );
}
