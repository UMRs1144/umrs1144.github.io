"""Public academic titles omit administrative classes, including on spreadsheet import."""
import re


# Match only in a job title, so that research topics and publication titles remain intact.
_CLASS = re.compile(
    r"(?:,?\s+(?:de\s+(?:la\s+)?)?)(?:(?:1re|1ère|1ere|1er|2e|2ème|2eme|"
    r"première|deuxième|seconde)\s+classe|classe\s+(?:exceptionnelle|normale|supérieure)|hors[-\s]+classe)\b",
    re.IGNORECASE,
)
_CODE = re.compile(r"\b(PU[- ]?PH|MCU[- ]?PH|MCF|PU|PR|DR|CR|IR|IE)(?:[- ]?(?:[12]|HC|EX|CE|CN))?\b")
_PUBLIC = {"PUPH": "PU-PH", "MCUPH": "MCU-PH"}


def public_grade(value):
    title = _CLASS.sub("", value.strip())
    if title.casefold() in {"tech", "tch"}:
        return "TCH"
    title = _CODE.sub(lambda m: _PUBLIC.get(m[1].replace("-", "").replace(" ", ""), m[1]), title)
    title = re.sub(r"^PR\b", "PU", title)
    title = "AI" if title == "ASI" else title
    return re.sub(r"\b[EÉ]merite\b|\b[EÉ]mérite\b", "émérite", title)


def academic_title(grade, english=False):
    """Short titles used for the unit’s team leaders. Leave unknown grades unassigned."""
    grade = public_grade(grade)
    if grade in {"PU-PH", "PU", "PR"}:
        return "Prof." if english else "Pr"
    if grade in {"MCU-PH", "DR"}:
        return "Dr"
    return ""
