"""Refresh four generations of mentoring from AcademicTree and its official data export.

Resolve directory identities by verified URL, ORCID or unique name and affiliation.
--cache-dir reuses checked export files. --previous-live restores the last published records.
--restore-only stops there, without any network request (quick publication after a change).
"""
import argparse
import csv
import gzip
import hashlib
import json
import os
import re
import shutil
import tempfile
from datetime import date
from collections import defaultdict
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

from academic_tree import normalized_name, tree_profile, tree_url
from academic_tree_doctorates import doctoral_network
from academic_tree_live import discover, matches_unit, read_profile

ROOT = Path(__file__).resolve().parents[1]
LATEST = "https://zenodo.org/api/records/19739198/versions/latest"
OUTPUT = ROOT / "assets/data/academic-tree.json"


def source_file(cache, file):
    dest = cache / file["key"]
    checksum = file["checksum"]
    if dest.exists() and checksum == "md5:" + hashlib.md5(dest.read_bytes()).hexdigest():
        return dest
    with tempfile.NamedTemporaryFile(dir=cache, delete=False) as out:
        temp = Path(out.name)
    try:
        with urlopen(file["links"]["self"], timeout=90) as response, temp.open("wb") as out:
            shutil.copyfileobj(response, out)
        if checksum != "md5:" + hashlib.md5(temp.read_bytes()).hexdigest():
            raise ValueError(f"Archive incomplète : {dest.name}")
        temp.replace(dest)
    finally:
        temp.unlink(missing_ok=True)
    return dest


def rows(path):
    with gzip.open(path, "rt", encoding="utf-8", newline="") as stream:
        yield from csv.DictReader(stream)


def extract(people, connections, ids, orcids, roster):
    name_matches = defaultdict(list)
    profiles = {}
    matches = defaultdict(list)
    for row in rows(people):
        pid, orcid = row["pid"], row["orcid_id"]
        key = normalized_name(row["firstname"] + row["lastname"])
        candidates = roster.get(key, [])
        orcid_conflict = (len(candidates) == 1 and orcid not in ("", "NULL")
                          and candidates[0][1] and candidates[0][1] != orcid)
        matched_name = candidates and not orcid_conflict and matches_unit(row["location"])
        if pid not in ids and orcid not in orcids and not matched_name:
            continue
        if matched_name:
            name_matches[key].append(pid)
        areas = row["majorarea"].split(",")
        area = areas[0] if "neuro" not in areas and re.fullmatch("[a-z][a-z0-9_-]*", areas[0]) else "neurotree"
        profiles[pid] = {"area": area, "mentors": [], "trainees": [], "collaborators": []}
        if orcid in orcids:
            matches[orcid].append(pid)
    for orcid, pids in matches.items():
        if len(pids) == 1:
            profiles[pids[0]]["orcid"] = orcid
        else:
            for pid in pids:
                if pid not in ids:
                    del profiles[pid]

    for key, pids in name_matches.items():
        if len(pids) == 1 and len(roster[key]) == 1 and pids[0] in profiles:
            profiles[pids[0]]["member_id"] = roster[key][0][0]
        else:
            for pid in pids:
                if pid not in ids and not profiles.get(pid, {}).get("orcid"):
                    profiles.pop(pid, None)

    links = defaultdict(set)
    for row in rows(connections):
        child, parent, kind = row["pid1"], row["pid2"], row["relation"]
        if child == parent or "0" in (child, parent) or kind not in {"0", "1", "2", "3", "4"}:
            continue
        year = row["stopdate"][:4]
        year = year if year.isdigit() and year != "0000" else ""
        for pid, peer, direction in ((child, parent, "mentors"), (parent, child, "trainees")):
            if pid in profiles:
                group = "collaborators" if kind == "4" else direction
                links[peer].add((pid, group, kind, year))
    for row in rows(people):
        peer = row["pid"]
        if peer not in links:
            continue
        name = " ".join(row[k].strip() for k in ("firstname", "middlename", "lastname")
                        if row[k].strip() not in ("", "NULL"))
        if not name:
            continue
        for pid, group, kind, year in links[peer]:
            profiles[pid][group].append({"pid": peer, "name": name, "type": kind, "year": year})
    for profile in profiles.values():
        for group in ("mentors", "trainees", "collaborators"):
            profile[group].sort(key=lambda p: (p["name"].casefold(), p["pid"], p["type"], p["year"]))
    archive_ancestors(people, connections, profiles)
    return profiles


def archive_ancestors(people, connections, profiles):
    frontier = {p["pid"] for root in profiles.values() for p in root["mentors"]}
    ancestors = defaultdict(set)
    checked = set()
    for _ in range(3):
        if not frontier:
            break
        further = set()
        for row in rows(connections):
            child, parent = row["pid1"], row["pid2"]
            if child in frontier and parent not in ("0", child) and row["relation"] in ("0", "1", "2", "3"):
                ancestors[child].add(parent)
                further.add(parent)
        checked.update(frontier)
        frontier = further - checked
    if not ancestors:
        return
    wanted = set().union(*ancestors.values())
    names = {r["pid"]: " ".join(r[k].strip() for k in ("firstname", "middlename", "lastname")
             if r[k].strip() not in ("", "NULL")) for r in rows(people) if r["pid"] in wanted}

    def extend(node, path, level):
        pid = node["pid"]
        if level == 4:
            return
        relatives = [{"pid": p, "name": names[p]} for p in ancestors[pid] if names.get(p) and p not in path]
        if relatives:
            node["mentors"] = sorted(relatives, key=lambda p: (p["name"].casefold(), p["pid"]))
            for parent in relatives:
                extend(parent, path | {parent["pid"]}, level + 1)

    for pid, root in profiles.items():
        for mentor in root["mentors"]:
            extend(mentor, {pid, mentor["pid"]}, 1)


def known_training_pairs(directories, reported):
    notices = {}
    for path in ("content/academic-tree-theses.json", "assets/data/theses-unite.json"):
        data = json.loads((ROOT / path).read_text(encoding="utf-8"))
        notices.update((t["id"], t) for t in (data["theses"] if isinstance(data, dict) else data))
    roster = [dict(m, id=slug) for slug, m in directories.items()]
    parents, students = doctoral_network(roster, reported, notices.values())
    return {
        slug: {
            "mentors": {normalized_name(p["name"]) for p in parents.get(slug, [])},
            "trainees": {normalized_name(p["name"]) for p in students.get(slug, [])},
        }
        for slug in parents.keys() | students.keys()
    }


def referenced_profiles(live, verified, directories, expected):
    """Use the public PID on a known person's page and the documented supervision in both directions."""
    candidates = defaultdict(set)
    slugs = defaultdict(list)
    for slug in expected:
        m = directories[slug]
        slugs[normalized_name(m.get("prenom", "") + m["nom"])].append(slug)
    roots = {tree_profile(m["academic_tree_url"])[1]: slug for slug, m in directories.items() if m.get("academic_tree_url")}
    for pid, data in {**verified, **live}.items():
        root = roots.get(pid) or data.get("member_id")
        if not data.get("date") or root not in expected:
            continue
        source = directories[root]
        root_name = normalized_name(source.get("prenom", "") + source["nom"])
        for kind, reverse in (("trainees", "mentors"), ("mentors", "trainees")):
            for peer in data[kind]:
                name = normalized_name(peer["name"])
                matches = slugs.get(name, [])
                if len(matches) == 1 and name in expected[root][kind] and root_name in expected[matches[0]][reverse]:
                    if re.fullmatch(r"[1-9][0-9]*", peer["pid"]):
                        candidates[matches[0]].add(peer["pid"])
    return {slug: next(iter(pids)) for slug, pids in candidates.items() if len(pids) == 1}


def refresh_recent_profiles(previous, restore_only=False):
    path = ROOT / "assets/data/academic-tree-live.json"
    live = json.loads(path.read_text(encoding="utf-8"))
    if previous and previous.is_file() and previous.stat().st_size:
        for pid, record in json.loads(previous.read_text(encoding="utf-8")).items():
            # Keep a later published observation when main still contains the initial import.
            if pid not in live or record.get("date", "") > live[pid].get("date", ""):
                live[pid] = record
    verified = json.loads((ROOT / "content/academic-tree-verifie.json").read_text(encoding="utf-8"))
    directories = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in (ROOT / "content/membres").glob("*.json")}
    live = {pid: entry for pid, entry in live.items() if entry.get("member_id") in directories}
    if restore_only:
        save_profiles(path, live)
        print(f"AcademicTree : {len(live)} profils déjà publiés repris.")
        return
    by_member = {entry["member_id"]: pid for pid, entry in live.items()}
    reported = json.loads((ROOT / "content/academic-tree-doctorats.json").read_text(encoding="utf-8"))
    expected = known_training_pairs(directories, reported)
    linked = referenced_profiles(live, verified, directories, expected)
    failures = {"search": 0, "profile": 0}
    # Check explicitly reported names first when the upstream has intermittent availability.
    # Vary the first names each day so partial outages do not repeatedly skip the same people.
    today = date.today().isoformat()
    order = sorted(directories, key=lambda k: (k not in reported, k not in expected,
                   hashlib.sha256((today + k).encode()).digest()))
    for slug in order:
        member = directories[slug]
        name = (member.get("prenom", "") + " " + member["nom"]).strip()
        pid = by_member.get(slug)
        url = member.get("academic_tree_url")
        if not url and pid and normalized_name(live[pid]["name"]) == normalized_name(name):
            url = tree_url("neurotree", pid, "www.academictree.org")
        if not url and slug in linked:
            url = tree_url("neurotree", linked[slug], "www.academictree.org")
        operation = "profile" if url else "search"
        try:
            if not url:
                if failures["search"] >= 2:
                    continue
                url = discover(member, expected.get(slug))
                failures["search"] = 0
            if not url:
                continue
            operation = "profile"
            _, pid = tree_profile(url)
            old = live.get(pid) or verified.get(pid) or {}
            if old.get("member_id", slug) != slug:
                continue
            if (old.get("date") and (date.today() - date.fromisoformat(old["date"])).days < 7
                    and old.get("depth_requested", 0) >= 4):
                continue
            # Keep a confirmed identification even if a subsequent relationship request fails.
            if pid not in verified and pid not in live:
                live[pid] = {"member_id": slug, "name": name, "mentors": [], "trainees": [], "collaborators": []}
            if failures["profile"] >= 2:
                continue
            record, available = read_profile(url, old.get("source_name", name), old)
            failures["profile"] = 0
            live[pid] = {**record, "member_id": slug, "name": name}
            if old.get("source_name"):
                live[pid]["source_name"] = old["source_name"]
            linked = referenced_profiles(live, verified, directories, expected)
            if not available:
                print("AcademicTree indisponible pendant la lecture des branches. Données déjà vérifiées conservées.")
                break
        except (URLError, TimeoutError) as error:
            if isinstance(error, HTTPError) and error.code in (404, 410):
                continue
            print(f"AcademicTree · {slug} : {error}")
            if isinstance(error, HTTPError) and error.code in (403, 429):
                break
            failures[operation] += 1
        except (ValueError, KeyError) as error:
            print(f"AcademicTree · {slug} : {error}")
    save_profiles(path, live)


def save_profiles(path, live):
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as out:
        json.dump(live, out, ensure_ascii=False, indent=2, sort_keys=True)
        out.write("\n")
    os.replace(out.name, path)


def refresh(cache):
    ids, orcids = set(), set()
    name_roster = defaultdict(list)
    for path in (ROOT / "content/membres").glob("*.json"):
        member = json.loads(path.read_text(encoding="utf-8"))
        name_roster[normalized_name(member.get("prenom", "") + member["nom"])].append((path.stem, member.get("orcid", "")))
        if member.get("academic_tree_url"):
            ids.add(tree_profile(member["academic_tree_url"])[1])
        if member.get("orcid"):
            orcids.add(member["orcid"])
    names = {f"{name}:{slug}" for name, entries in name_roster.items() for slug, _ in entries}
    fingerprint = "four-generations\n" + "\n".join(sorted(ids | orcids | names))
    roster = hashlib.sha256(fingerprint.encode()).hexdigest()
    with urlopen(LATEST, timeout=20) as response:
        record = json.load(response)
    doi = record["doi"]
    if OUTPUT.exists():
        old = json.loads(OUTPUT.read_text(encoding="utf-8"))
        if (old["doi"], old["roster"], old.get("depth_requested")) == (doi, roster, 4):
            print("AcademicTree : extrait déjà à jour.")
            return
    files = {f["key"]: f for f in record["files"]}
    cache.mkdir(exist_ok=True, parents=True)
    people = source_file(cache, files["people.csv.gz"])
    connections = source_file(cache, files["connect.csv.gz"])
    profiles = extract(people, connections, ids, orcids, name_roster)
    data = {"doi": doi, "date": record["metadata"]["publication_date"], "roster": roster, "depth_requested": 4, "profiles": profiles}
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=OUTPUT.parent, delete=False) as out:
        json.dump(data, out, ensure_ascii=False, indent=2)
        out.write("\n")
    os.replace(out.name, OUTPUT)
    print(f"AcademicTree : {len(profiles)} profils dans l’extrait.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache-dir", type=Path)
    parser.add_argument("--previous-live", type=Path)
    parser.add_argument("--restore-only", action="store_true")
    args = parser.parse_args()
    refresh_recent_profiles(args.previous_live, args.restore_only)
    if not args.restore_only:
        with tempfile.TemporaryDirectory() as tmp:
            refresh(args.cache_dir or Path(tmp))
