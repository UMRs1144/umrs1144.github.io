"""One catalogue for profiles, the publication explorer, coauthorships and the five team feeds."""
from collections import defaultdict
import hashlib
import json
import re
from urllib.parse import quote

from fetch_citations import DATA, CACHE, identifiers, title_key
from fetch_publications import display_title, fold, orcid_norm, BYLINE_ALIASES, profile_only_dois


def link(a):
    if a["pmid"]:
        return "https://pubmed.ncbi.nlm.nih.gov/" + a["pmid"] + "/"
    if a["doi"]:
        return "https://doi.org/" + quote(a["doi"], safe="/():;")
    return a["url"]


def anchor(article):
    if article["pmid"]:
        return "pub-pmid-" + article["pmid"]
    key = article["doi"] or json.dumps([article.get("url"), article["titre"], article["date"], article["revue"]])
    return "pub-" + hashlib.sha256(key.encode()).hexdigest()[:20]


def open_link(item):
    pmc = (item.get("pmcid") or "").upper()
    if re.fullmatch("PMC[0-9]+", pmc):
        return "https://pmc.ncbi.nlm.nih.gov/articles/" + pmc + "/"
    url = item.get("url") or ""
    if re.match(r"https://(?:hal(?:\.[a-z-]+)*\.fr|hal\.science|pmc\.ncbi\.nlm\.nih\.gov)/", url):
        return url
    if item.get("open_access") and item.get("doi"):
        return "https://doi.org/" + item["doi"]
    return ""


def featured_issues(teams, members):
    """Compare the two ends of the editorial byline with the team's directory."""
    def key(value):
        return re.sub("[^a-z]", "", fold(value))

    for team in teams:
        group = [m for m in members if m["equipe"] == str(team["num"]) and m["prenom"]]
        for paper in team["publications_phares"]:
            authors = paper["auteurs"].split(",")
            ends = [authors[0].strip(), authors[-1].strip()]
            def matches(person, byline):
                parts = byline.rsplit(" ", 1)
                return (len(parts) == 2 and key(parts[0]) == key(person["nom"])
                        and key(parts[1]).startswith(key(person["prenom"])[:1]))
            if not any(sum(matches(m, name) for m in group) == 1 for name in ends):
                yield team["num"], paper.get("pmid") or paper["lien"], ends


def catalogue(members, pubmed, records, cache, feeds, profile_only=frozenset(), hal=(), exclusions=(), opened=None):
    directory = {m["id"]: m for m in members}
    orcids = {orcid_norm(m["orcid"]): mid for mid, m in directory.items() if m["orcid"]}
    names = defaultdict(set)
    for mid, m in directory.items():
        names[fold(m["prenom"]), fold(m["nom"])].add(mid)
    for name, mid in BYLINE_ALIASES.items():
        if mid in directory:
            names[name].add(mid)

    full_names = defaultdict(set)
    for (first, last), ids in names.items():
        full_names[first + " " + last].update(ids)

    def byline(authors, unit):
        rows = []
        for parts in authors:
            name = " ".join(filter(None, parts[:2]))
            if not name:
                continue
            mid = ""
            if len(parts) == 3 and parts[2]:
                mid = orcids.get(parts[2], "")
            elif unit and len(parts) >= 2:
                candidates = names[fold(parts[0]), fold(parts[1])]
                if len(candidates) == 1:
                    mid = next(iter(candidates))
            rows.append([name, mid, len(rows)])
        return rows

    # A PMID-only ORCID work and a publisher DOI may refer to the same paper.
    meta, by_title = {}, defaultdict(dict)
    for row in cache.values():
        key = title_key(row.get("titre", ""), row.get("date", ""))
        if key and row.get("pmid"):
            by_title[key][row["pmid"]] = row
        for key in identifiers(row):
            if key:
                meta[key] = row
    articles, by_id, titles = [], {}, defaultdict(list)
    owners = defaultdict(set)
    confirmed = defaultdict(dict)
    excluded = {str(item).strip().lower() for item in exclusions or []}

    def add(source, owner="", team=None):
        doi, pmid = identifiers(source)
        extra = meta.get(doi) or meta.get(pmid) or {}
        title = source.get("titre") or source["title"]
        # A congress abstract may share its title and year with a different journal article.
        # Check the venue for detailed citations. Summary-only records often abbreviate it.
        venue = source.get("journal") or source.get("revue")
        def compatible(row):
            return (not source.get("auteurs") or not venue or not row.get("revue")
                    or fold(venue) == fold(row["revue"]))

        if not (doi or pmid):
            matches = by_title.get(title_key(title, source["date"]), {})
            if len(matches) == 1:
                candidate = next(iter(matches.values()))
                if compatible(candidate):
                    extra = candidate
        doi, pmid = doi or extra.get("doi", ""), pmid or extra.get("pmid", "")
        # Cached and ORCID records also pass through this display correction.
        title = display_title(title, pmid, doi)
        issued = extra.get("date") or source["date"]
        if issued and source["date"].startswith(issued) and owner:
            issued = source["date"]
        key = title_key(title, issued)
        a = by_id.get(pmid) or by_id.get(doi)
        # Exact long title + year only for an unambiguous work without identifiers.
        if not a and not (doi or pmid) and key and len(titles[key]) == 1 and compatible(titles[key][0]):
            a = titles[key][0]
        unit = source.get("unite") or extra.get("unite", False)
        if not a:
            if owner and "position" in source:
                authors = [[name, owner if i == source["position"] else "", i]
                           for i, name in enumerate(source["auteurs"])]
            else:
                authors = [list(row) for row in source.get("auteurs", [])]
            detailed = byline(extra.get("authors", []), unit)
            if not authors or (team and detailed):
                authors = detailed
            elif len(detailed) == source.get("n_auteurs") and all(
                    fold(name) == fold(detailed[pos][0]) for name, _, pos in authors):
                for _, mid, pos in authors:
                    if mid:
                        detailed[pos][1] = mid
                authors = detailed
            a = dict(titre=title, date=issued, doi=doi, pmid=pmid,
                     revue=source.get("revue") or source.get("journal") or extra.get("revue", ""),
                     revue_abr=source.get("revue_abr") or extra.get("revue_abr", ""),
                     auteurs=authors, n_auteurs=max(len(authors), source.get("n_auteurs", 0)),
                     membres=[], equipes=[], type=source.get("type") or extra.get("type", "autre"),
                     unite=unit,
                     retire=source.get("retire") or extra.get("retire", False))
            for field in ("volume", "numero", "pages", "numero_article"):
                value = source.get(field) or extra.get(field)
                if value:
                    a[field] = str(value)
            if "numero_article" in a:
                a.pop("pages", None)
            elif re.fullmatch(r"e\d+|\d{6,}", a.get("pages", ""), re.I):
                a["numero_article"] = a.pop("pages")
            if not doi and not pmid:
                url = source["url"]
                a["url"] = url if url.startswith(("https://", "http://")) else "https://orcid.org/" + directory[owner]["orcid"]
            articles.append(a)
            if key:
                titles[key].append(a)
        if doi:
            by_id[doi] = a
            a["doi"] = a["doi"] or doi
            if a["doi"] != doi:  # alternate identifiers assigned to a single PMID
                aliases = {a["doi"], doi, *a.get("doi_aliases", [])}
                canonical = extra.get("doi") or a["doi"]
                if canonical in aliases:
                    a["doi"] = canonical
                a["doi_aliases"] = sorted(aliases - {a["doi"]})
        if pmid:
            by_id[pmid] = a
            a["pmid"] = a["pmid"] or pmid
        # Re-evaluate the evidence after merging. Cached member IDs alone are not proof.
        if owner:
            owners[id(a)].add(owner)
        a["unite"] = bool(a["unite"] or unit)
        evidence = confirmed[id(a)]
        for parts in extra.get("authors", []):
            if len(parts) == 3 and parts[2]:
                evidence[fold(" ".join(parts[:2]))] = orcids.get(orcid_norm(parts[2]), "")
        for name, oid in source.get("orcid_auteurs", {}).items():
            evidence[fold(name)] = orcids.get(orcid_norm(oid), "")
        free = open_link(source) or open_link(extra) or (opened or {}).get(doi) or (opened or {}).get(pmid)
        if free:
            a["acces_ouvert"] = free
        a["equipes"] = sorted(set(a["equipes"]) | set(source.get("equipes", [])) | ({team} if team else set()))

    for row in pubmed["articles"]:
        add(row)
    works = [(mid, w) for oid, mid in orcids.items() for w in records.get(oid, {}).get("works", [])]
    for mid, w in works:
        if any(identifiers(w)):
            add(w, mid)
    for feed in feeds:
        for item in feed["articles"]:
            add(dict(item, auteurs=[[name, "", i] for i, name in enumerate(item["auteurs"])],
                     n_auteurs=len(item["auteurs"]) + int(item.get("et_al", False))), team=feed["equipe"])
    # HAL posters can share a proceedings DOI. Use only individual DOIs and HAL records.
    for notice in hal:
        authors = []
        for i, name in enumerate(notice["auteurs"]):
            ids = full_names.get(fold(name), set())
            authors.append([name, next(iter(ids)) if len(ids) == 1 else "", i])
        add(dict(notice, auteurs=authors, type="autre"))
    for mid, w in works:
        if not any(identifiers(w)):
            add(w, mid)

    articles.sort(key=lambda a: a["date"], reverse=True)
    profiles = defaultdict(list)
    for a in articles:
        keys = {a["pmid"], a["doi"], *a.get("doi_aliases", [])} - {""}
        a["ancre"] = anchor(a)
        blocked = bool(excluded & keys)
        ids = set() if blocked else owners[id(a)].copy()
        for row in a["auteurs"]:
            name = fold(row[0])
            candidates = full_names.get(name, set())
            verified = confirmed[id(a)]
            if blocked:
                mid = ""
            elif name in verified:
                mid = verified[name]
            elif row[1] and row[1] in owners[id(a)]:
                mid = row[1]
            elif len(candidates) == 1 and (a["unite"] or candidates & owners[id(a)]):
                mid = next(iter(candidates))
            else:
                mid = ""
            row[1] = mid
            if mid:
                ids.add(mid)
        a["membres"] = sorted(ids)
        a["equipes"] = sorted(set(a["equipes"]) | {int(directory[mid]["equipe"]) for mid in ids
                                                   if directory[mid]["equipe"]})
        # Apply after all sources and DOI aliases have been merged, before team feeds.
        if profile_only.intersection([a["doi"], *a.get("doi_aliases", [])]):
            a["profil_uniquement"] = True
            a["equipes"] = []
        for mid in a["membres"]:
            team = directory[mid]["equipe"]
            if team and not a.get("profil_uniquement") and int(team) not in a["equipes"]:
                raise ValueError(f"Missing team {team} for {mid}: {link(a)}")
            profiles[mid].append(a)
    used = {mid: dict(nom=m["nom"], prenom=m["prenom"], equipe=int(m["equipe"] or 0))
            for mid, m in directory.items() if mid in profiles}
    data = dict(mis_a_jour=max([pubmed["mis_a_jour"]] + [r["checked"] for r in records.values()]),
                source="PubMed, ORCID, Europe PMC, Crossref, HAL", requetes=pubmed["requetes"],
                membres=used, articles=articles)
    return data, profiles


def recent(data, team):
    items = []
    for a in data["articles"]:
        if team not in a["equipes"] or a["retire"]:
            continue
        items.append(dict(titre=a["titre"], date=a["date"], revue=a["revue"], lien=link(a),
                          auteurs=[v[0] for v in a["auteurs"][:6]], et_al=a["n_auteurs"] > 6))
        if len(items) == 15:
            break
    return dict(equipe=team, mis_a_jour=data["mis_a_jour"], articles=items)


def load_catalogue(members):
    content = DATA.parents[1] / "content"
    controls = json.loads((content / "publications-controle.json").read_text())
    opened = {row["identifiant"].lower(): row["url"] for row in controls.get("ouvertes") or []}
    if any(not url.startswith("https://") for url in opened.values()):
        raise ValueError("Adresse HTTPS attendue pour les versions en accès ouvert")
    for path in (content / "equipes").glob("*.json"):
        for paper in json.loads(path.read_text()).get("publications_phares", []):
            if paper.get("acces") == "ouvert":
                for identifier in identifiers(dict(url=paper["lien"], pmid=paper.get("pmid"))):
                    if identifier:
                        opened.setdefault(identifier, paper["lien"])
    return catalogue(members, json.loads((DATA / "pubmed.json").read_text()),
                     json.loads((DATA / "orcid.json").read_text()), json.loads(CACHE.read_text()),
                     [json.loads(p.read_text()) for p in sorted(DATA.glob("pubmed-equipe-*.json"))],
                     profile_only_dois(), json.loads((content / "publications-hal.json").read_text()),
                     controls.get("exclusions", []), opened)
