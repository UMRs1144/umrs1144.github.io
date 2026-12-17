"""Typography for displayed HTML text only. Source identifiers, URLs and code stay intact."""
from functools import lru_cache
import re
import unicodedata


def plain(value):
    return "".join(c for c in unicodedata.normalize("NFD", value.casefold()) if not unicodedata.combining(c))


def display(m):
    first, last = m.get("prenom", ""), m["nom"]
    if m.get("nom_affiche"):
        value = m["nom_affiche"].strip()
        if plain(value) != plain((first + " " + last).strip()):
            raise ValueError(f"{m['id']} · le nom affiché doit reprendre la même identité")
        first, last = (value[:len(first)], value[len(first):].strip()) if first else ("", value)
    return first, last.upper()


def variants(word):
    equivalents = {"e": "eéèêë", "a": "aáàâä", "i": "iíîï", "o": "oóôö", "u": "uùúûü", "c": "cç"}
    return "".join("[" + equivalents[c] + "]" if c in equivalents else re.escape(c) for c in plain(word))


class Spellings:
    def __init__(self, members):
        replacements = {}
        for m in members:
            first, last = display(m)
            full = (first + " " + last).strip()
            if first:
                replacements[plain(full)] = full
            if first and plain(last) != last.casefold():
                # Do not transfer a surname accent to a different author sharing that surname.
                replacements[plain(last + " et al.")] = last + " et al."
                initials = "".join(part[0] for part in first.split("-") if part)
                for initial in {first[0], initials, ".".join(initials), ".-".join(initials)}:
                    for pattern in (initial + " " + last, initial + ". " + last, last + " " + initial):
                        replacements[plain(pattern)] = pattern
        self.forms = replacements
        self.pattern = re.compile(r"(?<![\w@/-])(?:" + "|".join(variants(w) for w in sorted(replacements, key=len, reverse=True))
                                  + r")(?![\w@/-])", re.I) if replacements else None

    def replace(self, match):
        raw = match[0]
        if raw.islower():
            return raw
        target = self.forms[plain(raw)]
        # Keep the typographic case of the byline, including particles and capital surnames.
        result = "".join(b.upper() if a.isupper() else b.lower() for a, b in zip(raw, target))
        return re.sub(r"(?<=-)\w", lambda m: m[0].upper(), result)

    @lru_cache(maxsize=24000)
    def normalize(self, text):
        return self.pattern.sub(self.replace, text) if self.pattern and len(text) > 3 else text


SPELLINGS = None
TOKEN = re.compile(r'<!--.*?-->|<(script|style|code|pre|textarea)\b[^>]*>.*?</\1>|<[^>]+>|[^<]+', re.S | re.I)
ADDRESS = re.compile(r'(?:https?://|www\.|10\.\d{4,9}/|[\w.+-]+@)[^\s<>]+')
APOSTROPHE = re.compile(r"(?<=[^\W\d_])(?:'|&#x27;|&#39;|&apos;)(?=[^\W\d_])")
SPACING = re.compile(r"(?<![\s;:!?])(?:[ \u00a0\u202f]|&nbsp;)*([;:!?])(?=\s|$|[»”])")
TEXT_ATTR = re.compile(r'( (?:aria-label|alt|placeholder|title)=")([^"]+)(")')


@lru_cache(maxsize=32000)
def punctuation(value, english):
    masked = []
    def protect(m):
        masked.append(m[0])
        return "\x01" + str(len(masked)-1) + "\x02"
    if "@" in value or "/" in value:
        value = ADDRESS.sub(protect, value)
    if "'" in value or "&" in value:
        value = APOSTROPHE.sub("’", value)
    if "&" in value and not english:
        value = re.sub(r"&(?!nbsp;[;:!?])(?:#?[a-zA-Z0-9]+);", protect, value)
    if english:
        value = re.sub(r'«[ \xa0\u202f]*', '“', value)
        value = re.sub(r'[ \xa0\u202f]*»', '”', value)
        value = re.sub(r'(?:"|&quot;)(.+?)(?:"|&quot;)', r'“\1”', value)
    else:
        value = re.sub(r'«[ \xa0\u202f]*', '« ', value)
        value = re.sub(r'[ \xa0\u202f]*»', ' »', value)
        value = SPACING.sub(lambda m: (" " if m[1] == ":" else " ") + m[1], value)
        value = re.sub(r'^[ \xa0\u202f]+([;:!?])(?=\s|$)', lambda m: (" " if m[1] == ":" else " ") + m[1], value)
    if masked:
        value = re.sub(r"\x01(\d+)\x02", lambda m: masked[int(m[1])], value)
    return value


# Empty alternatives are reserved for these audited images, adjacent to their text equivalents.
DECORATION = re.compile(r'(?:^|/)assets/(?:actualites/[-a-z]+\.svg|img/(?:'
                        r'brand/(?:emblem|hero-planet|inserm|upc)\.svg|brand/og-image\.jpg|'
                        r'financeurs/[^/]+|membres/[^/]+|equipes/equipe-[1-5]-theme-1\.jpg|'
                        r'equipes/equipe-2/photo-laboratoire\.jpg|(?:met-vaisseau|equipe3-bhe|astrocytes-gfap|illu-formations)\.jpg|'
                        r'news-(?:224|223|221|220|218)\.(?:jpg|png)))(?:\?.*)?$')


def decorative(tag):
    src = re.search(r' src="([^"]+)"', tag)
    return bool(src and DECORATION.search(src[1]))


def normalize(source, english, spellings=None):
    names = spellings or SPELLINGS
    def text(value):
        if names:
            value = names.normalize(value)
        if any(c in value for c in "'&«»\";:!?"):
            value = punctuation(value, english)
        return value

    def token(m):
        raw = m[0]
        if not raw.startswith("<"):
            return text(raw)
        if m[1] or raw.startswith("<!--"):
            return raw
        if raw.startswith("<img ") and ' alt=""' in raw and 'data-decorative=' not in raw and decorative(raw):
            raw = raw.replace(' alt=""', ' alt="" data-decorative="true"')
        if any(key in raw for key in (' alt=', ' aria-label=', ' placeholder=', ' title=')):
            raw = TEXT_ATTR.sub(lambda a: a[1] + text(a[2]) + a[3], raw)
        return raw
    return TOKEN.sub(token, source)
