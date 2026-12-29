import { useCallback, useDeferredValue, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { isReview, searchTrees } from "./data/trees";
import { useTrees } from "./data/useTrees";
import type { Insets } from "./forest/engine";
import { Detail } from "./ui/Detail";
import { ForestView } from "./ui/ForestView";
import { Empty, ListView } from "./ui/ListView";
import { SearchField } from "./ui/SearchField";

type Route = { view: "forest" | "list"; id: string | null };

function readRoute(hash: string): Route {
  if (hash === "#yorumlar") return { view: "list", id: null };
  const id = /^#agac=([a-z0-9]+)$/.exec(hash)?.[1] ?? null;
  return { view: "forest", id };
}

const onHash = (cb: () => void) => {
  addEventListener("hashchange", cb);
  return () => removeEventListener("hashchange", cb);
};

const wideQuery = matchMedia("(min-width: 900px)");
const onWide = (cb: () => void) => {
  wideQuery.addEventListener("change", cb);
  return () => wideQuery.removeEventListener("change", cb);
};

/** İki panel ile ormanın yan yana sığdığı genişlik */
const roomyQuery = matchMedia("(min-width: 1240px)");
const onRoomy = (cb: () => void) => {
  roomyQuery.addEventListener("change", cb);
  return () => roomyQuery.removeEventListener("change", cb);
};

/** Ağaçtan ağaca geçmek geri tuşunu doldurmasın diye geçişler replace ile yapılır. */
function go(hash: string, replace = false) {
  const url = hash || location.pathname + location.search;
  if (replace) history.replaceState(null, "", url);
  else history.pushState(null, "", url);
  dispatchEvent(new HashChangeEvent("hashchange"));
}

export function App() {
  const trees = useTrees();
  const { view: wanted, id: wantedId } = readRoute(useSyncExternalStore(onHash, () => location.hash));
  const wide = useSyncExternalStore(onWide, () => wideQuery.matches);
  const roomy = useSyncExternalStore(onRoomy, () => roomyQuery.matches);
  const [no3d, setNo3d] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);

  const view = no3d ? "list" : wanted;
  const found = useMemo(() => searchTrees(trees, deferred), [trees, deferred]);
  const listed = useMemo(() => (no3d ? found : found.filter(isReview)), [no3d, found]);
  const listTotal = useMemo(() => (no3d ? trees : trees.filter(isReview)).length, [no3d, trees]);
  const matches = useMemo(
    () => (searching && deferred.trim() ? new Set(found.map((t) => t.id)) : null),
    [searching, deferred, found],
  );
  const index = view === "forest" && wantedId ? trees.findIndex((t) => t.id === wantedId) : -1;
  const tree = index >= 0 ? trees[index] : undefined;
  const cities = useMemo(() => new Set(trees.map((t) => t.city).filter(Boolean)).size, [trees]);
  const since = trees[0]?.date.slice(0, 4);

  const select = useCallback((id: string | null) => {
    const open = readRoute(location.hash).id;
    if (id !== open) go(id ? `#agac=${id}` : "", Boolean(open));
  }, []);

  const step = useCallback((by: 1 | -1) => {
    const pool = matches?.size ? found : trees;
    const at = pool.findIndex((t) => t.id === wantedId);
    if (pool.length) select(pool[(at + by + pool.length) % pool.length].id);
  }, [matches, found, trees, wantedId, select]);

  const closeSearch = useCallback(() => {
    setSearching(false);
    setQuery("");
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (view !== "forest" || e.altKey || e.ctrlKey || e.metaKey) return;
      const typing = e.target instanceof HTMLInputElement;
      if (e.key === "Escape") {
        if (tree) select(null);
        else if (searching) closeSearch();
      } else if (tree && !typing && e.key === "ArrowRight") step(1);
      else if (tree && !typing && e.key === "ArrowLeft") step(-1);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [view, tree, searching, select, step, closeSearch]);

  const insets: Insets = wide
    ? { left: tree && !(searching && roomy) ? 0 : 460, right: tree ? 440 : 0, top: 0, bottom: 70 }
    : { left: 0, right: 0, top: 64, bottom: Math.round(innerHeight * (tree ? 0.56 : searching ? 0.5 : 0.44)) };

  const leave = (hash: string) => {
    closeSearch();
    go(hash);
  };

  return (
    <div className="app" data-view={view} data-open={tree ? "" : undefined}>
      <header className="bar">
        <a className="logo" href="https://ahsaplar.com/"><img src="/logo.webp" alt="Ahşaplar.com" width="802" height="221" /></a>
        <nav aria-label="Görünüm">
          {!no3d && <button aria-current={view === "forest" ? "page" : undefined} onClick={() => view === "list" && leave("")}>Orman</button>}
          <button aria-current={view === "list" ? "page" : undefined} onClick={() => view === "forest" && leave("#yorumlar")}>Yorumlar</button>
        </nav>
      </header>

      {!no3d && (
        <ForestView
          trees={trees} selected={tree?.id ?? null} matches={matches} insets={insets}
          isHome={!tree && !searching} paused={view === "list"} onSelect={select} onFail={() => setNo3d(true)}
        />
      )}

      {view === "list" && (
        <ListView trees={listed} total={listTotal} query={query} onQuery={setQuery} onShow={no3d ? undefined : (id) => leave(`#agac=${id}`)} />
      )}

      {view === "forest" && !searching && !tree && (
        <main className="intro">
          <h1>Her ağaç bir&nbsp;müşterimiz</h1>
          <p>Alışverişleri ve yorumları adına OGEM ve TEMA vakıflarına fidan bağışlıyoruz. Bir ağaca dokunun, kimin için bağışlandığını görün.</p>
          <div className="actions">
            <button className="main-button" onClick={() => setSearching(true)}>Ağacını bul</button>
            <button className="text-link" onClick={() => leave("#yorumlar")}>Yorumları oku</button>
          </div>
          <p className="stats" data-ready={trees.length ? "" : undefined}>
            {trees.length} ağaç, {cities} şehir{since && `, ${since} yılından beri`}
          </p>
        </main>
      )}

      {view === "forest" && searching && (roomy || !tree) && (
        <main className="search">
          <header>
            <h1>Ağacını bul</h1>
            <button className="icon" onClick={closeSearch} aria-label="Aramayı kapat">
              <svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" /></svg>
            </button>
          </header>
          <SearchField value={query} onChange={setQuery} autoFocus />
          <p className="count" role="status">{found.length} ağaç</p>
          {found.length === 0 && <Empty onClear={() => setQuery("")} />}
          <ul>
            {found.map((t) => (
              <li key={t.id}>
                <button onClick={() => select(t.id)} aria-current={t.id === tree?.id || undefined}>
                  <span>{t.name}</span><span>{t.city}</span>
                </button>
              </li>
            ))}
          </ul>
        </main>
      )}

      {tree && <Detail tree={tree} order={index + 1} onClose={() => select(null)} onStep={step} />}
    </div>
  );
}
