interface Props {
  value: string;
  onChange(v: string): void;
  autoFocus?: boolean;
}

export const SearchField = ({ value, onChange, autoFocus }: Props) => (
  <label className="field">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21" /></svg>
    <input
      type="search" value={value} autoFocus={autoFocus} enterKeyHint="search" autoComplete="off"
      aria-label="Ad, şehir ya da yorumda ara" placeholder="Ad, şehir ya da yorum"
      onChange={(e) => onChange(e.target.value)}
    />
  </label>
);
