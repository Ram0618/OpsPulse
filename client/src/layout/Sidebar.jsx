const icons = {
  dashboard: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  services: 'M3 4h18v6H3z M3 14h18v6H3z M6 7h2 M6 17h2',
  incidents: 'M12 3 2 21h20z M12 9v5 M12 16v2',
};
function Icon({ name }) {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
    >
      <path d={icons[name]} />
    </svg>
  );
}
export default function Sidebar({ tab, busy, navigate, theme, setTheme, onLogout }) {
  return (
    <aside>
      <div className="brand">
        <span className="mark" aria-hidden="true">
          &#8767;
        </span>
        <h1>OpsPulse</h1>
      </div>
      <nav aria-label="Monitoring">
        {Object.keys(icons).map((name) => (
          <button
            key={name}
            aria-current={name === tab ? 'page' : undefined}
            disabled={busy}
            onClick={() => navigate(name)}
          >
            <Icon name={name} />
            {name}
          </button>
        ))}
      </nav>
      <div className="account">
        <button
          onClick={() => {
            const next = theme === 'light' ? 'dark' : 'light';
            localStorage.setItem('opspulse.theme', next);
            setTheme(next);
          }}
        >
          {theme === 'light' ? 'Dark theme' : 'Light theme'}
        </button>
        <button onClick={onLogout}>Sign out</button>
      </div>
    </aside>
  );
}
