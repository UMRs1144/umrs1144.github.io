"""Connect the reported supervisors and their doctoral students using cited ABES notices."""
from collections import defaultdict
from urllib.parse import urlsplit

from academic_tree import normalized_name
from thesis_affiliation import ThesisDirectory, name_key


def doctoral_network(members, lineages, notices):
    directory = ThesisDirectory(members)
    mentors = {slug: list(branches) for slug, branches in lineages.items()}
    students = defaultdict(list)
    for thesis in notices:
        url = thesis.get("url", "")
        if urlsplit(url).hostname != "theses.fr":
            continue
        directors = [(p, directory.supervisor(p)) for p in thesis["directeurs"]]
        reported = {m["id"] for _, m in directors if m and m["id"] in lineages}
        if not reported:
            continue
        student = directory.student(thesis)
        if not student:
            # Former doctoral students can now be staff. Match a unique full name
            # in the unit and a thesis directed by one of the reported supervisors.
            student = directory.staff.get(name_key(thesis))
        name = (thesis["prenom"] + " " + thesis["nom"]).strip()
        year = (thesis.get("soutenance") or thesis.get("inscription") or "")[:4]
        entry = {"name": name, "source": url, "year": year, "member": student["id"] if student else ""}
        for slug in reported:
            students[slug].append(entry)
        if not student:
            continue
        family = mentors.setdefault(student["id"], [])
        for person, member in directors:
            advisor = (person["prenom"] + " " + person["nom"]).strip()
            if not advisor or member and member["id"] == student["id"]:
                continue
            if any(normalized_name(n["name"]) == normalized_name(advisor) and n["source"] == url for n in family):
                continue
            parent = {"name": advisor, "source": url, "year": year}
            if member and member["id"] in lineages:
                parent["mentors"] = lineages[member["id"]]
            family.append(parent)
    return mentors, students
