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


def normalized_title(title):
    # Keep significant characters such as Greek letters (and their spelled-out forms).
    import unicodedata
    text = unicodedata.normalize("NFKD", title.casefold().replace("γ", "gamma"))
    return "".join(c for c in text if c.isalnum())


def preprint(article):
    return article["doi"].startswith(("10.1101/", "10.21203/rs.", "10.2139/ssrn.")) or (
        fold(article["revue"]) in {"medrxiv", "biorxiv", "research square"})


def same_work(a, b):
    """Only combine exact title matches supported by other evidence."""
    key = normalized_title(a["titre"])
    if not key or key != normalized_title(b["titre"]):
        return False
    if a["retire"] != b["retire"]:
        return False
    if preprint(a) != preprint(b):
        return len(key) >= 40 and bool((b if preprint(a) else a)["pmid"] or
                                      (b if preprint(a) else a)["doi"])
    # Distinct journals, chapters, conference records and corrections can have identical titles.
    journals = [normalized_title(r["revue"].split(" : ")[0]).removeprefix("the") for r in (a, b)]
    if (len(key) >= 40 and journals[0] == journals[1] and a.get("pages") and
            a["pages"] == b.get("pages") and a["date"][:4] == b["date"][:4]):
        return True
    if (a["pmid"] and b["pmid"] and a["pmid"] != b["pmid"]) or (
            a["doi"] and b["doi"] and a["doi"] != b["doi"]):
        return False
    if not all(journals):
        return len(key) >= 40 and (not a["date"] or not b["date"] or a["date"][:4] == b["date"][:4])
    if journals[0] != journals[1]:
        return False
    return len(key) >= 20 and not any(a.get(k) and b.get(k) and a[k] != b[k]
                                      for k in ("volume", "pages", "numero_article"))


def merge_versions(articles, owners, confirmed):
    """Prefer the published paper. Keep secondary identifiers for search and exclusions."""
    groups = defaultdict(list)
    for paper in sorted(articles, key=lambda a: (preprint(a), not a["pmid"], not a["doi"], not a["date"])):
        group = groups[normalized_title(paper["titre"])]
        matches = [r for r in group if same_work(r, paper)]
        if preprint(paper) and len(matches) > 1:
            indexed = [r for r in matches if r["pmid"]]
            if len(indexed) == 1:
                matches = indexed
        if len(matches) != 1:
            group.append(paper)
            continue
        target = matches[0]
        owners[id(target)].update(owners[id(paper)])
        confirmed[id(target)].update(confirmed[id(paper)])
        target["equipes"] = sorted(set(target["equipes"] + paper["equipes"]))
        target["unite"] |= paper["unite"]
        for field in ("doi", "pmid"):
            aliases = set(target.get(field + "_aliases", []) + paper.get(field + "_aliases", []))
            if not preprint(paper):
                target[field] = target[field] or paper[field]
            aliases.add(paper[field])
            aliases -= {"", target[field]}
            if aliases:
                target[field + "_aliases"] = sorted(aliases)
        for field in ("acces_ouvert", "hal"):
            if paper.get(field):
                target.setdefault(field, paper[field])
        if not preprint(paper):
            target["date"] = target["date"] or paper["date"]
            if not target["auteurs"] and paper["auteurs"]:
                target["auteurs"], target["n_auteurs"] = paper["auteurs"], paper["n_auteurs"]
            if "citations" in paper and "citations" not in target:
                target["citations"] = paper["citations"]
    return [a for group in groups.values() for a in group]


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
    meta, by_title, dated = {}, defaultdict(dict), defaultdict(dict)
    for row in cache.values():
        key = title_key(row.get("titre", ""), row.get("date", ""))
        if row.get("titre") and row.get("date") and row.get("pmid"):
            dated[normalized_title(row["titre"])][row["pmid"]] = row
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
            if not source["date"]:
                # No dates inferred from DOI substrings, ORCID record numbers or upload dates.
                norm = normalized_title(title)
                candidates = dated[norm]
                if len(candidates) == 1:
                    candidate = next(iter(candidates.values()))
                    venue_match = venue and (normalized_title(venue).removeprefix("the") ==
                                             normalized_title(candidate.get("revue", "").split(" : ")[0]).removeprefix("the"))
                    if len(norm) >= 40 or (venue_match and len(norm) >= 24):
                        matches = candidates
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
        for location in (source.get("url"), free, (opened or {}).get(doi)):
            found = re.match(r"https://hal(?:[.][a-z-]+)*[.](?:fr|science)/([a-z-]+-[0-9]+)(?:v[0-9]+)?(?:/|$)", location or "")
            if found:
                a["hal"] = found[1]
        if "citations" in extra:
            a["citations"] = extra["citations"]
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

    articles = merge_versions(articles, owners, confirmed)
    articles.sort(key=lambda a: a["date"], reverse=True)
    profiles = defaultdict(list)
    for a in articles:
        keys = {a["pmid"], *a.get("pmid_aliases", []), a["doi"], *a.get("doi_aliases", [])} - {""}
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
                person = directory[mid]
                row[0] = (person["prenom"] + " " + person["nom"]).strip()
                ids.add(mid)
        a["membres"] = sorted(ids)
        unlisted = sorted(ids - {row[1] for row in a["auteurs"]})
        if unlisted:
            a["rattachements"] = {mid: (directory[mid]["prenom"] + " " + directory[mid]["nom"]).strip()
                                    for mid in unlisted}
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
