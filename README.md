# Gaja Korea — Korea travel money & survival kit

English, mobile-first guide for visitors to Korea, live at
**https://at6dole3-cmyk.github.io/gaja-korea/**

## What is inside

| Section | What it does |
|---|---|
| ① Live exchange calculator | Loads today's mid-market USD / JPY / EUR rates from the fx-gap open feed and compares the won you actually receive at an Incheon Airport bank counter, a Myeongdong money changer, a WOWPASS kiosk and a Wise-style travel card ATM — margins and fixed fees included. |
| ② What it costs today | Typical Seoul prices (coffee, gimbap, samgyeopsal, subway, AREX, taxi, Olive Young, palace entry) converted to the selected display currency. |
| ③ Survival cheat sheet | Naver Map / KakaoMap, T-money vs Climate Card, Kakao T / Uber, airport trains, tax refunds, data and apps, emergency numbers (112 / 119 / 1330 / 1345). |
| ④ DMZ & North Korea border | Imjingak, Third Tunnel, Dora Observatory, Unification Village, the current JSA closure, passport and Monday-closure rules, tour prices converted live. |
| ⑤ K-pop pilgrimage | BTS (HYBE Yongsan, Gyeongbokgung, Yoojung Sikdang, Jumunjin bus stop) and BLACKPINK / K-pop (YG Hapjeong, the SameE, Seongsu, Myeongdong, K-Star Road) with a budget table and ticketing / tax-refund notes. |
| ⑥ Tap-to-show Korean cards | 14 full-screen Korean phrase cards with romanisation and English meaning, plus optional Korean text-to-speech. |

## Files

```
index.html            the app (all sections, SEO, JSON-LD, GA4, AdSense)
privacy.html          privacy policy
assets/style.css      styles (mobile-first)
assets/app.js         rate loading, calculator, price conversion, card modal
assets/img/*.jpg|webp generated travel photography, compressed for web
manifest.webmanifest  home-screen install
robots.txt, sitemap.xml
```

## Rates

`assets/app.js` tries the fx-gap live feed in order:

1. `https://raw.githubusercontent.com/at6dole3-cmyk/fx-gap/data/data/rates.json`
2. `https://at6dole3-cmyk.github.io/fx-gap/data/rates.json`
3. a baked-in snapshot

If all three fail the page keeps the snapshot and labels it "last-known rates".
Bank / counter margins are typical values, not quotes; they are listed in the
"How this is calculated" note under the calculator.

## Local preview

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Deployment

GitHub Pages from the `main` branch root. Push to `main` and the site updates.
After changing CSS or JS, bump the `?v=` query on `assets/style.css` and
`assets/app.js` in `index.html` so returning visitors get the new files.

## Disclaimer

Independent guide. Not affiliated with HYBE, YG Entertainment, Incheon
International Airport, any bank or card issuer. Fares, hours and tour rules
change — confirm before you pay.
