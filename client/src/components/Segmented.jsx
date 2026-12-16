export default function Segmented({ label, options, value, onChange }) {
  return (
    <div>
      <p className="mb-3 text-xs font-extrabold uppercase tracking-wide text-ink-400">{label}</p>
      <div className="flex flex-wrap gap-2.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={`btn btn-ghost !px-3.5 !py-2 !text-xs ${value === o.value ? 'is-active' : ''}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
