import Papa from "papaparse";

export interface Tree {
  /** Sertifika bağlantısından türetilir; paylaşılan #agac= bağlantıları buna dayanır. */
  id: string;
  name: string;
  city: string;
  org: string;
  /** YYYY-MM-DD, bilinmiyorsa boş */
  date: string;
  comment: string;
  url: string;
}

export const SHEET_URL: string =
  import.meta.env.VITE_SHEET_URL ??
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vT6WiJQeX9yG43YwfCxHNPTwgcaEklwZUKaiTyYNTa5bggadfILyHm40ZI_dsWp4lRDhBQo6TF37SeF/pub?output=csv";

const capitalize = (word: string, locale = "tr") =>
  word.charAt(0).toLocaleUpperCase("tr") + word.slice(1).toLocaleLowerCase(locale);

/**
 * Tablodaki kayıtların çoğu yorum değil, "İlk alışverişe fidan kampanyası" gibi bağış nedeni.
 * Bunlar müşterinin sözüymüş gibi gösterilmez.
 */
export const isReview = (t: Tree) =>
  t.comment !== "" && !(t.comment.length < 70 && /kampanya|geri bildirimi/i.test(t.comment));

/** "mustafa soner KARATEPE" -> "Mustafa Soner K." Soyadı açık yazılmaz. */
export function shortName(full: string): string {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "İsimsiz";
  if (parts.length === 1) return capitalize(parts[0]);
  const last = parts.pop()!;
  // Türkçe harf kullanılmadan yazılmış "ISMAIL", "Ismaıl" olmasın.
  const locale = /[çğışöüİ]/i.test(full) ? "tr" : "en";
  return `${parts.map((p) => capitalize(p, locale)).join(" ")} ${last.charAt(0).toLocaleUpperCase("tr")}.`;
}

/**
 * Tablodaki tarihler ay önce yazılmış: "2/20/2022". Google, günü 12'yi geçmeyenleri
 * "02.08.2021" diye biçimlemiş ama sıra yine ay.gün (sipariş numaralarıyla doğrulandı).
 * İlk sayı 12'den büyükse gün.ay olarak okunur.
 */
export function parseDate(raw: string): string {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw.trim());
  if (iso) return iso[0];
  const m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(raw.trim());
  if (!m) return "";
  let month = Number(m[1]);
  let day = Number(m[2]);
  if (month > 12) [month, day] = [day, month];
  if (month < 1 || month > 12 || day < 1 || day > 31) return "";
  return `${m[3]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function treeId(url: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < url.length; i++) h = Math.imul(h ^ url.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

export function parseSheet(csv: string): Tree[] {
  const { data } = Papa.parse<Record<string, string>>(csv, { header: true, skipEmptyLines: true });
  const seen = new Set<string>();
  const trees: Tree[] = [];
  for (const row of data) {
    const url = (row["Donation URL"] ?? "").trim();
    if (row.Status?.trim() !== "Done" || !/^https?:\/\//i.test(url) || seen.has(url)) continue;
    seen.add(url);
    trees.push({
      id: treeId(url),
      name: shortName(row.Name ?? ""),
      city: (row.City ?? "").trim(),
      org: (row["Donated To"] ?? "").trim(),
      date: parseDate(row["Donation Date"] ?? ""),
      comment: (row.Comment ?? "").trim().replace(/[ \t]{2,}/g, " "),
      url,
    });
  }
  return sortTrees(trees);
}

/** En eski ağaç ortada durur; tarihi bilinmeyenler en dışa gider. */
export const sortTrees = (trees: Tree[]) =>
  [...trees].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || a.id.localeCompare(b.id));

export async function fetchTrees(signal?: AbortSignal): Promise<Tree[]> {
  const res = await fetch(SHEET_URL, { signal });
  if (!res.ok) throw new Error(`Tablo okunamadı (${res.status})`);
  const trees = parseSheet(await res.text());
  if (trees.length === 0) throw new Error("Tablo boş döndü");
  return trees;
}

const fold = (s: string) =>
  s.toLocaleLowerCase("tr").replace(/ı/g, "i").normalize("NFD").replace(/\p{M}/gu, "");

const words = (s: string) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Türkçe harf duyarsız arama. "Ayşe Yılmaz" yazan, "Ayşe Y." kaydını bulur. */
export function searchTrees(trees: Tree[], query: string): Tree[] {
  const q = words(query);
  if (q.length === 0) return trees;
  return trees.filter((t) => {
    const text = fold(`${t.name} ${t.city} ${t.org} ${t.comment}`);
    if (q.every((w) => text.includes(w))) return true;
    const name = words(t.name);
    const initial = name.pop();
    const surname = q[q.length - 1];
    return (
      name.length > 0 && q.length > 1 && initial?.length === 1 && surname.startsWith(initial) &&
      q.slice(0, -1).every((w) => name.includes(w))
    );
  });
}

export const formatDate = (iso: string) =>
  iso
    ? new Date(`${iso}T12:00:00`).toLocaleDateString("tr-TR", { year: "numeric", month: "long", day: "numeric" })
    : "";
