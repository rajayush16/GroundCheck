"""Conservative comparisons of claims with policy excerpts."""
import re

from .retrieval import TOKEN

NUMBER = re.compile(r"[$€£]?\d+(?:\.\d+)?%?")
QUALIFIER = re.compile(r"\b(?:only|unless|except|if|provided|subject to)\b")
BOUND = re.compile(r"\b(?:within|under|above|before|after|at least|at most|up to|more than|less than)\b")
REWRITES = (
    (r"\bnon[- ]refundable\b", "not refundable"),
    (r"\b(?:cannot|can't|may not)\b", "may not"),
    (r"\bcan\b", "may"),
)


def normalize(text: str) -> str:
    text = text.casefold().replace("’", "'").replace("−", "-")
    for pattern, replacement in REWRITES:
        text = re.sub(pattern, replacement, text)
    text = re.sub(r"(?<=\d),(?=\d{3}\b)", "", text)
    text = re.sub(r"(?<!\w)-(?=\d)", " minus ", text)
    text = re.sub(r"[-–—/]", " separator ", text)
    return " ".join(re.findall(TOKEN, text))


def compare(claim: str, evidence: str) -> tuple[str, str] | None:
    """Return a verdict only when a specific comparison rule applies."""
    left, right = normalize(claim), normalize(evidence)
    if left and left == right:
        return "SUPPORTED", "The reference states the same policy."
    if QUALIFIER.search(left) or QUALIFIER.search(right):
        # An explicitly universal claim can conflict with a restriction.
        unrestricted = re.fullmatch(r"all (.+) qualify for (.+)", left)
        restricted = re.fullmatch(r"(.+) is available only for (.+)", right)
        if unrestricted and restricted:
            entity, benefit = unrestricted.groups()
            if restricted[1] == benefit and restricted[2].startswith(f"{entity} "):
                return "CONTRADICTED", "The reference restricts this benefit to a narrower range of cases."
        return None

    permission = re.fullmatch(r"customers may (return|exchange|cancel) (.+)", right)
    passive = re.fullmatch(r"(.+) may be (returned|exchanged|cancelled|canceled)(.*)", left)
    if permission and passive:
        verb, subject = permission.groups()
        item, action, remainder = passive.groups()
        if action.startswith(verb) and subject == item + remainder:
            return "SUPPORTED", "The reference explicitly grants this permission to customers."

    obligation = r"(.+) must provide (.+)"
    waiver = r"(.+) (?:do|does) not (?:need(?: to)?|have to)(?: provide)? (.+)"
    for required, waived in ((left, right), (right, left)):
        requirement = re.fullmatch(obligation, required)
        exception = re.fullmatch(waiver, waived)
        if requirement and exception and requirement.groups() == exception.groups():
            return "CONTRADICTED", "The reference and claim disagree on whether the same item is required."

    if re.sub(r"\bnot ", "", left) == re.sub(r"\bnot ", "", right):
        if (" not " in f" {left} ") != (" not " in f" {right} "):
            return "CONTRADICTED", "The claim reverses the reference's explicit negation."

    left_numbers, right_numbers = NUMBER.findall(left), NUMBER.findall(right)
    if len(left_numbers) == len(right_numbers) == 1 and left_numbers != right_numbers:
        left_shape = NUMBER.sub("<value>", left)
        right_shape = NUMBER.sub("<value>", right)
        left_unit = re.sub(r"\d+(?:\.\d+)?", "", left_numbers[0])
        right_unit = re.sub(r"\d+(?:\.\d+)?", "", right_numbers[0])
        if left_unit == right_unit and left_shape == right_shape and not BOUND.search(left):
            return "CONTRADICTED", (
                f"The claim specifies {left_numbers[0]}, while the matching policy specifies "
                f"{right_numbers[0]}."
            )
    return None
