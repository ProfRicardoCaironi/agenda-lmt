const icones = {
  home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
  devices: <><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M2 21h20M8 17l-1 4m9-4 1 4" /></>,
  loans: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 3.5h6M9 10h6m-6 4h6m-6 4h3" /></>,
  map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z" /><path d="M9 3v15m6-12v15" /><path d="M12 9a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm0 4v2" /></>,
  history: <><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" /><path d="M3 3v5h5m4-1v5l3 2" /></>,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  admin: <><path d="M4 5h16v14H4z" /><path d="M8 9h8M8 13h5m-5 3h8" /></>,
  logout: <><path d="M10 17l5-5-5-5m5 5H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
  search: <><circle cx="10.8" cy="10.8" r="6.3" /><path d="m16 16 4.5 4.5" /></>,
  add: <><path d="M12 5v14M5 12h14" /></>,
  download: <><path d="M12 3v12m-5-5 5 5 5-5" /><path d="M5 17v3h14v-3" /></>,
  inventory: <><path d="M5 4h14l2 3v13H3V7l2-3Z" /><path d="M3 8h18M8 12h8m-8 4h5" /></>,
  notebook: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 3v18m4-13h4m-4 4h4m-4 4h4" /></>,
  phone: <><rect x="7" y="2.5" width="10" height="19" rx="2" /><path d="M10 5h4m-3 13h2" /></>,
  transfer: <><path d="M7 7h12l-3-3m3 3-3 3M17 17H5l3 3m-3-3 3-3" /></>,
  alert: <><path d="m12 3 9 17H3L12 3Z" /><path d="M12 9v5m0 3h.01" /></>,
  check: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
  details: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4.5h6M9 10h6m-6 4h6m-6 4h3" /></>,
  eye: <><path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.5" /></>,
  eyeOff: <><path d="m3 3 18 18M10.6 6.2A10.7 10.7 0 0 1 12 6c6.1 0 9.5 6 9.5 6a16 16 0 0 1-3.1 3.6M6.2 6.3C3.8 7.8 2.5 12 2.5 12s3.4 6 9.5 6a10 10 0 0 0 3.4-.6" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>,
};

export default function Icon({ children, name }) {
  return (
    <span className={`icon ${name ? 'icon-svg' : ''}`} aria-hidden="true">
      {name ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {icones[name]}
        </svg>
      ) : children}
    </span>
  );
}
