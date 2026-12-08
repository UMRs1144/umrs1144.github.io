"""Refresh direct relationships from the official Academic Family Tree export (CC BY 4.0).

An editor-confirmed person ID or an unambiguous ORCID is required. Run from any
directory. --cache-dir keeps verified source archives between manual runs.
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
from collections import defaultdict
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen

from academic_tree import tree_profile
from academic_tree_live import read_profile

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


def extract(people, connections, ids, orcids):
    profiles = {}
    matches = defaultdict(list)
    for row in rows(people):
        pid, orcid = row["pid"], row["orcid_id"]
        if pid not in ids and orcid not in orcids:
            continue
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
    return profiles


def refresh_recent_profiles():
    path = ROOT / "content/academic-tree-verifie.json"
    verified = json.loads(path.read_text(encoding="utf-8"))
    exported = json.loads(OUTPUT.read_text(encoding="utf-8"))["profiles"] if OUTPUT.exists() else {}
    additions = {}
    for record in sorted((ROOT / "content/membres").glob("*.json")):
        member = json.loads(record.read_text(encoding="utf-8"))
        if not member.get("academic_tree_url"):
            continue
        pid = tree_profile(member["academic_tree_url"])[1]
        if pid in verified or pid in exported:
            continue
        try:
            profile = read_profile(member)
        except (URLError, TimeoutError, ValueError) as error:
            print(f"AcademicTree {pid} : {error}")
            continue
        if profile:
            additions[pid] = profile
    if additions:
        verified.update(additions)
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as out:
            json.dump(verified, out, ensure_ascii=False, indent=2)
            out.write("\n")
        os.replace(out.name, path)
        print("Fiches Neurotree récupérées :", ", ".join(additions))


def refresh(cache):
    ids, orcids = set(), set()
    for path in (ROOT / "content/membres").glob("*.json"):
        member = json.loads(path.read_text(encoding="utf-8"))
        if member.get("academic_tree_url"):
            ids.add(tree_profile(member["academic_tree_url"])[1])
        if member.get("orcid"):
            orcids.add(member["orcid"])
    roster = hashlib.sha256("\n".join(sorted(ids | orcids)).encode()).hexdigest()
    with urlopen(LATEST, timeout=20) as response:
        record = json.load(response)
    doi = record["doi"]
    if OUTPUT.exists():
        old = json.loads(OUTPUT.read_text(encoding="utf-8"))
        if (old["doi"], old["roster"]) == (doi, roster):
            print("AcademicTree : extrait déjà à jour.")
            return
    files = {f["key"]: f for f in record["files"]}
    cache.mkdir(exist_ok=True, parents=True)
    people = source_file(cache, files["people.csv.gz"])
    connections = source_file(cache, files["connect.csv.gz"])
    profiles = extract(people, connections, ids, orcids)
    data = {"doi": doi, "date": record["metadata"]["publication_date"], "roster": roster, "profiles": profiles}
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=OUTPUT.parent, delete=False) as out:
        json.dump(data, out, ensure_ascii=False, indent=2)
        out.write("\n")
    os.replace(out.name, OUTPUT)
    print(f"AcademicTree : {len(profiles)} profils dans l’extrait.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache-dir", type=Path)
    args = parser.parse_args()
    refresh_recent_profiles()
    with tempfile.TemporaryDirectory() as tmp:
        refresh(args.cache_dir or Path(tmp))
