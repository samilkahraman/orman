import { useEffect, useRef, useState } from "react";
import { formatDate, isReview, type Tree } from "../data/trees";

interface Props {
  tree: Tree;
  order: number;
  onClose(): void;
  onStep(by: 1 | -1): void;
}

export function Detail({ tree, order, onClose, onStep }: Props) {
  const panel = useRef<HTMLElement>(null);
  const review = isReview(tree);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  useEffect(() => setCopied(false), [tree.id]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}${location.pathname}#agac=${tree.id}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <aside className="detail" ref={panel} tabIndex={-1} aria-label="Ağaç bilgisi">
      <header>
        <p className="tag">{order}. ağaç</p>
        <button className="icon" onClick={onClose} aria-label="Kapat">
          <svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" /></svg>
        </button>
      </header>
      <div className="story" key={tree.id} aria-live="polite">
        <h2>{tree.name}</h2>
        <p className="where">{tree.city}</p>
        {review && <blockquote className={tree.comment.length > 220 ? "long" : undefined}>{tree.comment}</blockquote>}
        <dl>
          {!review && tree.comment && <div><dt>Bağış nedeni</dt><dd>{tree.comment.replace(/[.\s]+$/, "")}</dd></div>}
          {tree.date && <div><dt>Bağış tarihi</dt><dd>{formatDate(tree.date)}</dd></div>}
          {tree.org && <div><dt>Bağış yapılan yer</dt><dd>{tree.org} Vakfı</dd></div>}
        </dl>
        <p className="links">
          <a className="text-link" href={tree.url} target="_blank" rel="noreferrer">Sertifikayı aç</a>
          <button className="text-link" onClick={copy}>{copied ? "Bağlantı kopyalandı" : "Bağlantıyı kopyala"}</button>
        </p>
      </div>
      <footer>
        <button className="step" onClick={() => onStep(-1)}>
          <svg viewBox="0 0 24 24"><path d="M20 12H4M10 6l-6 6 6 6" /></svg>Önceki
        </button>
        <button className="step" onClick={() => onStep(1)}>
          Sonraki<svg viewBox="0 0 24 24"><path d="M4 12h16M14 6l6 6-6 6" /></svg>
        </button>
      </footer>
    </aside>
  );
}
