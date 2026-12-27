# Sähkö HUD Card

Futuristinen sähkönäkymä Home Assistantiin: pörssihinta (Nordpool), teho ja vaihevirrat (AMS-lukija), kulutus ja kustannukset sekä Tesla-auton lataus (Tessie).

```yaml
type: custom:sahko-hud-card
fuse: 25          # pääsulakkeet, A
car: navetta_patsy  # Tessie-auton entity-etuliite
```

Paras paneelinäkymässä (`type: panel`) tummalla taustalla.

## Sähkökehät

Sama tiedosto sisältää toisen kortin: koko tontin kulutus kohteittain sisäkkäisinä kehinä (nyt, tänään, eilen) sekä vaiheet L1–L3 kohteittain.

```yaml
type: custom:sahko-kehat-card
fuse: 25
```

Uusi mittari lisätään tiedoston `KEHAT_METERS`-listaan. Auto lasketaan mukaan vain, kun lataus mahtuu tontin mittaamattomaan osuuteen eli auto latautuu kotona. "Muut rakennukset" sisältää myös auton lataushäviöt. Vaihevirtojen jako on arvio, koska se lasketaan kahden mittarin erotuksena.
