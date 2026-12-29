import { formatDate, type Tree } from "../data/trees";
import { SearchField } from "./SearchField";

interface Props {
  trees: Tree[];
  total: number;
  query: string;
  onQuery(q: string): void;
  /** 3B orman yoksa verilmez */
  onShow?(id: string): void;
}

export function ListView({ trees, total, query, onQuery, onShow }: Props) {
  return (
    <main className="list">
      <div className="list-head">
        <h1>{onShow ? "Yorumlar" : "Ağaçlar"}</h1>
        <SearchField value={query} onChange={onQuery} />
      </div>
      <p className="count" role="status">{query.trim() ? `${trees.length} sonuç` : `${total} ${onShow ? "yorum" : "ağaç"}, yeniden eskiye`}</p>
      {trees.length === 0 && total > 0 && <Empty onClear={() => onQuery("")} />}
      <ol>
        {[...trees].reverse().map((t) => (
          <li key={t.id}>
            <div className="who">
              <h2>{t.name}</h2>
              <p>{t.city}</p>
              <p>{formatDate(t.date)}</p>
            </div>
            <p className="said">{t.comment}</p>
            <p className="links">
              {onShow && <button className="text-link" onClick={() => onShow(t.id)}>Ormanda gör</button>}
              <a className="text-link" href={t.url} target="_blank" rel="noreferrer">Sertifika</a>
            </p>
          </li>
        ))}
      </ol>
    </main>
  );
}

export const Empty = ({ onClear }: { onClear(): void }) => (
  <p className="empty">
    Bu aramayla eşleşen kayıt yok. Yalnızca adınızı ya da şehrinizi yazmayı deneyin.{" "}
    <button className="text-link" onClick={onClear}>Aramayı temizle</button>
  </p>
);
