import React, { useEffect, useState } from 'react';
import { Emblem, publicUrl } from './icons.jsx';

// Logo + tri reda: Islamska zajednica / Medžlis / Džemat
export default function Header({ config }) {
  const [logoFailed, setLogoFailed] = useState(false);
  useEffect(() => setLogoFailed(false), [config.logo]);

  return (
    <header className="header">
      {config.logo && !logoFailed ? (
        <img
          className="logo"
          src={publicUrl(config.logo)}
          alt={config.logoAlt || ''}
          onError={() => setLogoFailed(true)}
        />
      ) : (
        <Emblem className="logo emblem" />
      )}
      <div className="org">
        {config.orgLine1 && <div className="org-1">{config.orgLine1}</div>}
        {config.orgLine2 && <div className="org-2">{config.orgLine2}</div>}
        {config.dzematName && <div className="org-3">{config.dzematName}</div>}
      </div>
    </header>
  );
}
