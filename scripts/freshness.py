"""Non-blocking editorial reminders. An archive alone never implies a stale announcement."""
import calendar
from datetime import datetime, date
from zoneinfo import ZoneInfo
import json
import re
import build_site as site


def reminders(today, members, notices, news):
    key = lambda first, last: re.sub("[^a-z]", "", site.norm(first + last))
    completed = {key(t["prenom"], t["nom"]) for t in notices if t["statut"] == "soutenue"}
    defended = {t["membre"] for t in notices if t["statut"] == "soutenue" and t.get("membre")}
    for t in notices:
        if t["statut"] == "en cours" and key(t["prenom"], t["nom"]) in completed:
            yield f'Registre · {t["prenom"]} {t["nom"]} figure aussi dans les thèses soutenues'
    for m in members:
        if m["categorie"] == "doctorant" and (m["id"] in defended or key(m["prenom"], m["nom"]) in completed):
            yield f'{m["nom_complet"]} · thèse soutenue et fiche encore doctorante'
        if m["categorie"] == "doctorat-annonce":
            if not m.get("date_annonce"):
                yield f'{m["nom_complet"]} · date de l’annonce à préciser'
                continue
            start = date.fromisoformat(m["date_annonce"])
            year, month = start.year + (start.month > 6), (start.month + 5) % 12 + 1
            if today > date(year, month, min(start.day, calendar.monthrange(year, month)[1])):
                yield f'{m["nom_complet"]} · arrivée annoncée depuis plus de six mois'
    for item in news:
        if not item.get("evenement"):
            continue
        rule = item.get("recurrence") or {}
        if rule.get("frequence") and not rule.get("fin"):
            continue
        expires = rule.get("fin") or item["date_evenement"]
        if expires < today.isoformat() and (item.get("a_la_une") or re.search(
                r"\b(prochain|à venir|aura lieu|se tiendra|inscrivez-vous|upcoming|will take place)\b",
                " ".join(item.get(k, "") for k in ("titre", "titre_en", "resume", "resume_en", "corps", "corps_en")), re.I)):
            yield f'{item["titre"]} · événement passé encore annoncé ({expires})'


if __name__ == "__main__":
    now = datetime.now(ZoneInfo("Europe/Paris"))
    issues = list(reminders(now.date(), site.load_members(), json.loads(site.read("assets/data/theses.json"))["theses"],
                            site.load_news()))
    for page in ("index.html", "en.html", "seminaires.html", "seminars.html"):
        for stamp in re.findall(r'class="next-event"[^>]*>.*?<time datetime="([^"]+)"', site.read(page), re.S):
            if datetime.fromisoformat(stamp) < now:
                issues.append(page + " · première date de l’agenda dépassée")
    for issue in issues:
        print("::warning::" + issue.replace("\n", " "))
    print(f"{len(issues)} point(s) de fraîcheur à vérifier")
