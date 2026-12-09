"""Read the public relationship tables of a confirmed profile newer than the export."""
from datetime import date
from html.parser import HTMLParser
import re
import json
from urllib.error import HTTPError, URLError
import unicodedata
from functools import lru_cache
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from academic_tree import normalized_name, tree_profile, tree_url


class ProfileTables(HTMLParser):
    groups = {"Parents": "mentors", "Children": "trainees", "Collaborators": "collaborators"}
    roles = {"research assistant": "0", "grad student": "1", "post-doc": "2", "research scientist": "3"}

    def __init__(self, pid):
        super().__init__()
        self.tree_link = f"tree.php?pid={pid}"
        self.confirmed_pid = False
        self.name = ""
        self.heading = None
        self.group = None
        self.tables = {}
        self.in_table = False
        self.row = []
        self.cell = None
        self.peer = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in ("h1", "h4"):
            self.heading = []
        elif tag == "table":
            self.in_table = self.group is not None and "connection_list" in attrs.get("class", "").split()
            if self.in_table:
                self.tables.setdefault(self.group, [])
        elif tag == "a":
            href = attrs.get("href", "")
            if href == self.tree_link:
                self.confirmed_pid = True
            if self.in_table and self.cell is not None and not self.row:
                match = re.fullmatch(r"peopleinfo\.php\?pid=([1-9][0-9]*)", href)
                if match:
                    self.peer = match[1]
        elif self.in_table and tag == "tr":
            self.row, self.peer = [], None
        elif self.in_table and tag == "td":
            self.cell = []

    def handle_data(self, text):
        if self.heading is not None:
            self.heading.append(text)
        if self.cell is not None:
            self.cell.append(text)

    def handle_endtag(self, tag):
        if tag in ("h1", "h4") and self.heading is not None:
            title = " ".join(" ".join(self.heading).split())
            if tag == "h1":
                self.name = title
            else:
                self.group = self.groups.get(title)
            self.heading = None
        elif self.in_table and tag == "td" and self.cell is not None:
            self.row.append(" ".join(" ".join(self.cell).split()))
            self.cell = None
        elif self.in_table and tag == "tr" and self.peer and len(self.row) >= 2:
            role = "4" if self.group == "collaborators" else self.roles.get(self.row[1].lower(), "")
            self.tables[self.group].append({"pid": self.peer, "name": self.row[0], "type": role,
                                           "institution": self.row[3] if len(self.row) > 3 else ""})
        elif tag == "table":
            self.in_table = False


def matches_unit(text):
    label = "".join(c for c in unicodedata.normalize("NFKD", text).casefold() if c.isalnum())
    return any(s in label for s in ("universitepariscite", "universitypariscite", "parisdescartes",
                                    "umrs1144", "umr1144", "hopitallariboisiere", "universityofpariscite"))


def fetch(url):
    req = Request(url, headers={"User-Agent": "UMRS1144-Directory/1.0 (+https://umrs1144.fr/)"})
    with urlopen(req, timeout=12) as response:
        return response.read().decode("utf-8")


def discover(member, expected=None):
    name = (member.get("prenom", "") + " " + member["nom"]).strip()
    for query in dict.fromkeys((name, member["nom"])):
        url = "https://www.academictree.org/neurotree/include/check_people.php?" + urlencode({"term": query})
        results = json.loads(fetch(url))
        candidates = [r for r in results if normalized_name(r["value"]) == normalized_name(name)]
        if candidates:
            ids = {str(r["id"]) for r in candidates}
            if len(ids) != 1:
                return None
            pid = ids.pop()
            if not re.fullmatch(r"[1-9][0-9]*", pid):
                return None
            host = "www.academictree.org"
            if any(matches_unit(r["label"]) for r in candidates):
                return tree_url("neurotree", pid, host)
            if expected:
                groups = read_relations("neurotree", pid, host, name)
                for kind, names in expected.items():
                    if any(normalized_name(p["name"]) in names for p in groups[kind]):
                        return tree_url("neurotree", pid, host)
            return None
    return None


@lru_cache(maxsize=1024)
def read_relations(area, pid, host, name):
    parser = ProfileTables(pid)
    parser.feed(fetch(f"https://{host}/{area}/peopleinfo.php?pid={pid}"))
    # Profile headings may append degrees that are absent from the relationship tables.
    heading = re.sub(r"(?:,\s*(?:Ph\.?D|Pharm\.?D|M\.?D|Full Professor)\.?)+$", "", parser.name, flags=re.I)
    if (not parser.confirmed_pid or normalized_name(heading) != normalized_name(name)
            or set(parser.tables) != set(parser.groups.values())):
        raise ValueError(f"Identité ou relations à vérifier pour {pid}")
    return parser.tables


def read_profile(url, name, previous=None):
    area, pid = tree_profile(url)
    host = urlsplit(url).hostname
    direct = read_relations(area, pid, host, name)
    complete = True
    available = True

    def parents(relatives, seen, levels, prior):
        nonlocal complete, available
        previous_nodes = {p["pid"]: p for p in prior}
        result = []
        for relative in relatives:
            peer = relative["pid"]
            if peer in seen:
                continue
            entry = dict(relative)
            older = previous_nodes.get(peer, {}).get("mentors", [])
            if levels > 1 and available:
                try:
                    current = read_relations(area, peer, host, entry["name"])["mentors"]
                except (ValueError, KeyError, URLError, TimeoutError) as error:
                    complete = False
                    if isinstance(error, (URLError, TimeoutError)):
                        available = isinstance(error, HTTPError) and error.code in (404, 410)
                else:
                    older = parents(current, seen | {peer}, levels - 1, older)
            if older:
                entry["mentors"] = older
            result.append(entry)
        return result

    mentors = parents(direct["mentors"], {pid}, 4, (previous or {}).get("mentors", []))
    record = {**direct, "mentors": mentors, "date": date.today().isoformat(),
              "depth_requested": 4 if complete else 0}
    return record, available
