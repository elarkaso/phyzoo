# phyzoo

Platforma pro procvičování testových otázek. Každý Markdown soubor ve složce `tests/` je jeden test; úvodní stránka je rozcestník se všemi testy.

V záhlaví můžete přepínat světlý a tmavý režim a vybírat z pěti barevných motivů i během testu. Výchozí režim se řídí systémem. Vlastní volbu si prohlížeč pamatuje i při další návštěvě.

## Přidání testu

1. Vložte soubor `.md` do složky `tests/` (formát níže).
2. Spusťte `npm run build` – zkontroluje všechny testy a vygeneruje web do `dist/`.
3. Nasaďte (`vercel --prod`); Vercel build spouští sám.

Adresa testu vzniká z názvu souboru: `tests/fyziologie-zvirat-2.md` → `/fyziologie-zvirat-2.html`.

Na kartu testu můžete přidat ilustraci se stejným názvem jako v adrese, například `src/assets/covers/fyziologie-zvirat-2.webp` (poměr stran 5 : 2). Motiv umístěte vpravo, přes tmavou levou polovinu se automaticky doplní název testu z Markdownu.

Najde-li build v testu chybu, vypíše `soubor:řádek: popis` a skončí neúspěchem, takže se rozbitý test nenasadí.

Náhled bez serveru: po buildu otevřete `dist/index.html` v prohlížeči.

## Formát testu

```markdown
# Název testu

Krátký popis (první odstavec se zobrazí na rozcestníku). Celkem **2 otázky**.

## Obsah
1. [Téma](#1-téma) – 2 otázky

## 1. Téma

### 1. Text otázky:
- [ ] a) špatná možnost
- [x] b) správná možnost

**Správně:** b

### 2. Text otázky: *(varianta)*
- [x] a) správná možnost
- [x] b) správná možnost
- [ ] c) špatná možnost

**Správně:** a, b

> ℹ️ Poznámka zobrazená po vyhodnocení (⚠️ = varování).
```

- `# …` – název testu (povinný).
- `## N. …` – téma; otázky musí být pod tématem. Ostatní nadpisy `##` (např. Obsah) se přeskakují.
- `### N. …` – otázka; dovětek `*(varianta)*` ji označí štítkem.
- `- [x]` správná / `- [ ]` špatná možnost, písmena postupně od `a)`; alespoň 2 možnosti, alespoň 1 správná.
- Nepovinné, ale kontrolované: řádek `**Správně:**` musí odpovídat `[x]`, počty v Obsahu a věta „Celkem **N otázek**“ musí sedět s počtem otázek.
