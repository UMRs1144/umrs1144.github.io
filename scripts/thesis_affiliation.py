"""Resolve a theses.fr record against the unit's member directory."""
import unicodedata


def name_key(person):
    def normalise(value):
        return "".join(c for c in unicodedata.normalize("NFKD", value or "").casefold() if c.isalpha())
    return normalise(person.get("prenom")), normalise(person.get("nom"))


# Name variants in the ABES records for these two directory entries.
SUPERVISOR_ALIASES = {
    ("mikhael", "mazighi"): ("mikael", "mazighi"),
    ("laurence", "labat"): ("laurence", "labatdeveaux"),
}


class ThesisDirectory:
    def __init__(self, members):
        self.students = {}
        self.staff = {}
        self.thesis_urls = {}
        for member in members:
            url = member.get("these_url")
            if member.get("categorie") == "doctorant" and url:
                self.thesis_urls[url] = member if url not in self.thesis_urls else None
            key = name_key(member)
            if all(key):
                names = self.students if member.get("categorie") in ("doctorant", "doctorat-annonce") else self.staff
                # A homonym requires more evidence than the name alone.
                names[key] = member if key not in names else None

    def student(self, thesis):
        url = thesis.get("url")
        if url in self.thesis_urls:
            return self.thesis_urls[url]
        member = self.students.get(name_key(thesis))
        if member and member.get("categorie") == "doctorat-annonce":
            supervisors = [self.supervisor(d) for d in thesis.get("directeurs", [])]
            if not any(d and d["id"] == member["direction_prevue"] for d in supervisors):
                return None
        return member

    def supervisor(self, person):
        key = name_key(person)
        if key in self.staff:
            return self.staff[key]
        return self.staff.get(SUPERVISOR_ALIASES.get(key))

    def team(self, thesis):
        student = self.student(thesis)
        if student and student.get("equipe"):
            return student["equipe"]
        for director in thesis.get("directeurs", []):
            member = self.supervisor(director)
            if member and member.get("equipe"):
                return member["equipe"]
        return ""
