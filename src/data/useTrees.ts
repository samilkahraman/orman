import { useEffect, useState } from "react";
import { fetchTrees, type Tree } from "./trees";

const PATIENCE = 1500;

/**
 * Canlı tabloyu bekler; tablo gecikirse ya da açılmazsa depodaki son kopyayı gösterir.
 * Tablo sonradan gelirse yeni ağaçlar ormana eklenir.
 */
export function useTrees(): Tree[] {
  const [trees, setTrees] = useState<Tree[]>([]);
  useEffect(() => {
    const ctrl = new AbortController();
    let live = false;
    const useSnapshot = async () => {
      const { default: snapshot } = await import("./snapshot.json");
      if (!live && !ctrl.signal.aborted) setTrees((now) => (now.length ? now : snapshot));
    };
    const timer = setTimeout(useSnapshot, PATIENCE);
    fetchTrees(ctrl.signal)
      .then((fresh) => {
        live = true;
        if (!ctrl.signal.aborted) setTrees(fresh);
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        console.warn("Canlı tablo okunamadı, son kopya gösteriliyor.", err);
        void useSnapshot();
      })
      .finally(() => clearTimeout(timer));
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, []);
  return trees;
}
