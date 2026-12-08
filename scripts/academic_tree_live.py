"""Read the public relationship tables of a confirmed profile newer than the export."""
from datetime import date
from html.parser import HTMLParser
import re
import unicodedata
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from academic_tree import tree_profile


def normalized_name(value):
    return "".join(c for c in unicodedata.normalize("NFKD", value).casefold() if c.isalpha())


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


def read_profile(member):
    url = member["academic_tree_url"]
    area, pid = tree_profile(url)
    source = f"https://{urlsplit(url).hostname}/{area}/peopleinfo.php?pid={pid}"
    req = Request(source, headers={"User-Agent": "UMRS1144-Directory/1.0 (+https://umrs1144.fr/)"})
    with urlopen(req, timeout=12) as response:
        page = response.read().decode("utf-8")
    parser = ProfileTables(pid)
    parser.feed(page)
    if (not parser.confirmed_pid or normalized_name(parser.name) != normalized_name(f'{member["prenom"]} {member["nom"]}')
            or set(parser.tables) != set(parser.groups.values())):
        raise ValueError("Identité ou tables de relations non confirmées")
    if any(parser.tables.values()):
        return {"date": date.today().isoformat(), **parser.tables}
    return None
