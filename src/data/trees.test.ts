import { describe, expect, it } from "vitest";
import { isReview, parseDate, parseSheet, searchTrees, shortName } from "./trees";
import snapshot from "./snapshot.json";

const HEAD = "Name,City Code,City,Donation URL,Status,Order No,Donated To,Donation Date,Comment\n";

describe("parseDate", () => {
  it("iki biçimi de ay önce okur", () => {
    expect(parseDate("2/20/2022")).toBe("2022-02-20");
    expect(parseDate("02.08.2021")).toBe("2021-02-08");
  });
  it("ilk sayı ay olamazsa gün sayar", () => expect(parseDate("25.03.2023")).toBe("2023-03-25"));
  it("anlamsız tarihi boş döndürür", () => {
    expect(parseDate("")).toBe("");
    expect(parseDate("99/99/2021")).toBe("");
  });
});

describe("shortName", () => {
  it("soyadını kısaltır, Türkçe harfleri korur", () => {
    expect(shortName("mustafa soner karatepe")).toBe("Mustafa Soner K.");
    expect(shortName("hızır İNCE")).toBe("Hızır İ.");
    expect(shortName("ISMAIL IREN SALTALI")).toBe("Ismail Iren S.");
    expect(shortName("Tek")).toBe("Tek");
    expect(shortName(" ")).toBe("İsimsiz");
  });
});

describe("parseSheet", () => {
  const csv =
    HEAD +
    'Ayşe Yılmaz,TR34,İstanbul,https://x.test/2,Done,#2,TEMA,2/20/2022,"Güzel, ""çok"" güzel\nikinci satır"\n' +
    "Ali Can,TR06,Ankara,https://x.test/1,Done,#1,OGEM,01.12.2021,İyi\n" +
    "Bekleyen Kişi,,,https://x.test/3,Pending,#3,OGEM,,x\n" +
    "Linksiz Kişi,,,,Done,#4,OGEM,,x\n" +
    "Kötü Link,,,javascript:alert(1),Done,#5,OGEM,,x\n" +
    "Ali Can,TR06,Ankara,https://x.test/1,Done,#1,OGEM,01.12.2021,İyi\n";
  const trees = parseSheet(csv);

  it("yalnız tamamlanmış, geçerli ve tekil kayıtları eskiden yeniye alır", () =>
    expect(trees.map((t) => t.name)).toEqual(["Ali C.", "Ayşe Y."]));
  it("tırnaklı ve çok satırlı yorumu bozmaz", () =>
    expect(trees[1].comment).toBe('Güzel, "çok" güzel\nikinci satır'));
  it("soyadı ve sipariş numarasını taşımaz", () => {
    expect(JSON.stringify(trees)).not.toContain("Yılmaz");
    expect(JSON.stringify(trees)).not.toContain("#2");
  });
  it("Türkçe harf duyarsız ve tam adla arar", () => {
    expect(searchTrees(trees, "ISTANBUL")).toHaveLength(1);
    expect(searchTrees(trees, "ayse yilmaz")).toHaveLength(1);
    expect(searchTrees(trees, "ayse kaya")).toHaveLength(0);
    expect(searchTrees(trees, "  ")).toHaveLength(2);
  });
});

describe("snapshot", () => {
  it("kimlikler tekil ve her kaydın tarihi var", () => {
    expect(new Set(snapshot.map((t) => t.id)).size).toBe(snapshot.length);
    expect(snapshot.every((t) => t.date && t.url && t.comment)).toBe(true);
  });
  it("kampanya notlarını yorum saymaz", () => {
    const reviews = snapshot.filter(isReview);
    expect(reviews.length).toBeGreaterThan(20);
    expect(reviews.some((t) => /^(İlk|1000₺)/.test(t.comment) && /kampanya/.test(t.comment))).toBe(false);
  });
});
