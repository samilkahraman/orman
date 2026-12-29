import { useEffect, useRef, useState } from "react";
import type { Tree } from "../data/trees";
import type { Forest, Insets } from "../forest/engine";

interface Props {
  trees: Tree[];
  selected: string | null;
  matches: Set<string> | null;
  insets: Insets;
  isHome: boolean;
  paused: boolean;
  onSelect(id: string | null): void;
  onFail(): void;
}

export function ForestView({ trees, selected, matches, insets, isHome, paused, onSelect, onFail }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const [forest, setForest] = useState<Forest | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const handlers = useRef({ onSelect, onFail });
  handlers.current = { onSelect, onFail };

  useEffect(() => {
    let engine: Forest | undefined;
    let gone = false;
    import("../forest/engine")
      .then(({ Forest }) => {
        if (gone || !host.current) return;
        const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
        engine = new Forest(host.current, {
          onSelect: (id) => handlers.current.onSelect(id),
          onHover: setHovered,
          onLabel: (pos) => {
            if (label.current && pos) label.current.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
          },
        }, still);
        setForest(engine);
      })
      .catch((err) => {
        console.warn("3B orman açılamadı, liste gösteriliyor.", err);
        if (!gone) handlers.current.onFail();
      });
    return () => {
      gone = true;
      engine?.dispose();
      setForest(null);
    };
  }, []);

  const { left, right, top, bottom } = insets;
  useEffect(() => forest?.setInsets({ left, right, top, bottom }, isHome), [forest, left, right, top, bottom, isHome]);
  useEffect(() => {
    if (trees.length) forest?.setTrees(trees);
  }, [forest, trees]);
  useEffect(() => forest?.setMatches(matches), [forest, matches]);
  useEffect(() => forest?.select(selected), [forest, selected, trees]);
  useEffect(() => forest?.setPaused(paused), [forest, paused]);

  const wasHome = useRef(true);
  useEffect(() => {
    if (isHome && !wasHome.current) forest?.goHome();
    wasHome.current = isHome;
  }, [forest, isHome]);

  const tree = hovered ? trees.find((t) => t.id === hovered) : undefined;
  return (
    <div className="canvas" ref={host} aria-hidden="true">
      <div className="label" ref={label} data-on={tree ? "" : undefined}>
        <span>{tree?.name}{tree?.city && <i>{tree.city}</i>}</span>
      </div>
    </div>
  );
}
