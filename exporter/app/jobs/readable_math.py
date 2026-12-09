"""The explanation as text a slide can show: LaTeX written out in symbols.

The educator text is Markdown with $...$ LaTeX, which the site typesets with
KaTeX. A PowerPoint text box has no typesetter, and `$\\frac{x^{5}}{5}$` on a
slide is worse than the plain-text maths it replaced. This writes the maths
the way a teacher would type it: x⁵/5, √(x + 1), ∫ x⁴ dx.

Pure string work with no imports from the exporter, so it can be tested
without python-pptx or ffmpeg.
"""

import re
from typing import List, Tuple

_SUPERSCRIPT = dict(zip("0123456789+-=()ni", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ", strict=True))
_SUBSCRIPT = dict(zip("0123456789+-=()", "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎", strict=True))

_SYMBOLS = {
    "cdot": "·", "times": "×", "div": "÷", "pm": "±", "mp": "∓",
    "le": "≤", "leq": "≤", "ge": "≥", "geq": "≥", "neq": "≠", "ne": "≠",
    "approx": "≈", "equiv": "≡", "sim": "~", "infty": "∞", "int": "∫",
    "iint": "∬", "oint": "∮", "sum": "∑", "prod": "∏", "partial": "∂",
    "nabla": "∇", "to": "→", "rightarrow": "→", "leftarrow": "←",
    "Rightarrow": "⇒", "Leftrightarrow": "⇔", "implies": "⇒", "iff": "⇔",
    "in": "∈", "notin": "∉", "subset": "⊂", "cup": "∪", "cap": "∩",
    "emptyset": "∅", "forall": "∀", "exists": "∃", "angle": "∠",
    "perp": "⊥", "parallel": "∥", "circ": "°", "degree": "°", "prime": "′",
    "ldots": "…", "cdots": "⋯", "dots": "…", "triangle": "△", "Delta": "Δ",
    "alpha": "α", "beta": "β", "gamma": "γ", "delta": "δ", "epsilon": "ε",
    "varepsilon": "ε", "zeta": "ζ", "eta": "η", "theta": "θ", "lambda": "λ",
    "mu": "μ", "nu": "ν", "xi": "ξ", "pi": "π", "rho": "ρ", "sigma": "σ",
    "tau": "τ", "phi": "φ", "varphi": "φ", "chi": "χ", "psi": "ψ",
    "omega": "ω", "Gamma": "Γ", "Theta": "Θ", "Lambda": "Λ", "Pi": "Π",
    "Sigma": "Σ", "Phi": "Φ", "Psi": "Ψ", "Omega": "Ω",
}
# Written as words in maths too: \sin x reads "sin x".
_WORDS = {"sin", "cos", "tan", "cot", "sec", "csc", "ln", "log", "lg", "exp",
          "lim", "max", "min", "arcsin", "arccos", "arctan", "tg", "ctg"}
# Commands whose argument is just text.
_TEXT_COMMANDS = {"text", "mathrm", "mathbf", "mathit", "operatorname",
                  "textbf", "boldsymbol", "mathbb", "vec", "overline", "bar", "hat"}
_SPACES = {",": " ", ";": " ", ":": " ", "!": "", "quad": "  ", "qquad": "  ", " ": " "}
_DROP = {"left", "right", "displaystyle", "big", "Big", "bigg", "Bigg", "limits"}


def _group(src: str, i: int) -> Tuple[str, int]:
    """The argument starting at src[i]: a {...} group or a single token."""
    while i < len(src) and src[i] == " ":
        i += 1
    if i >= len(src):
        return "", i
    if src[i] == "{":
        depth, j = 0, i
        while j < len(src):
            if src[j] == "{":
                depth += 1
            elif src[j] == "}":
                depth -= 1
                if depth == 0:
                    return src[i + 1:j], j + 1
            j += 1
        return src[i + 1:], len(src)
    if src[i] == "\\":
        m = re.match(r"\\([A-Za-z]+|.)", src[i:])
        return m.group(0), i + len(m.group(0))
    return src[i], i + 1


def _simple(text: str) -> bool:
    """Whether a fraction part reads unambiguously without brackets."""
    scripts = "".join(_SUPERSCRIPT.values()) + "".join(_SUBSCRIPT.values())
    return bool(text) and all(ch.isalnum() or ch in ".′√π°" or ch in scripts for ch in text)


def _script(text: str, table: dict, mark: str) -> str:
    tight = text.replace(" ", "")
    if tight and all(ch in table for ch in tight):
        return "".join(table[ch] for ch in tight)
    return f"{mark}{text}" if len(text) == 1 else f"{mark}({text})"


def latex_to_text(src: str) -> str:
    """One LaTeX formula as plain text with Unicode symbols."""
    out: List[str] = []
    i = 0
    while i < len(src):
        ch = src[i]
        if ch == "\\":
            m = re.match(r"\\([A-Za-z]+|.)", src[i:])
            name = m.group(1)
            i += len(m.group(0))
            if name == "frac" or name == "dfrac" or name == "tfrac":
                top, i = _group(src, i)
                bottom, i = _group(src, i)
                top, bottom = latex_to_text(top), latex_to_text(bottom)
                top = top if _simple(top) else f"({top})"
                bottom = bottom if _simple(bottom) else f"({bottom})"
                out.append(f"{top}/{bottom}")
            elif name == "sqrt":
                index = ""
                if i < len(src) and src[i] == "[":
                    end = src.find("]", i)
                    index, i = src[i + 1:end], end + 1
                body, i = _group(src, i)
                body = latex_to_text(body)
                root = {"3": "∛", "4": "∜"}.get(index.strip(), "√")
                out.append(f"{root}{body}" if _simple(body) else f"{root}({body})")
            elif name in _TEXT_COMMANDS:
                body, i = _group(src, i)
                out.append(latex_to_text(body))
            elif name in _SYMBOLS:
                out.append(_SYMBOLS[name])
            elif name in _WORDS:
                out.append(name + " ")
            elif name in _SPACES:
                out.append(_SPACES[name])
            elif name in _DROP:
                pass
            elif name in "{}%$&#_":
                out.append(name)
            else:
                out.append(name)
            continue
        if ch in "^_":
            body, i = _group(src, i + 1)
            body = latex_to_text(body).strip()
            if ch == "^" and body in ("°", "∘"):
                out.append("°")
            else:
                out.append(_script(body, _SUPERSCRIPT if ch == "^" else _SUBSCRIPT, ch))
            continue
        if ch in "{}":
            i += 1
            continue
        out.append(ch)
        i += 1
    text = "".join(out)
    text = re.sub(r"[ \t]{2,}", " ", text)
    return text.strip()


_MATH = re.compile(r"\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)")


def readable(text: str) -> str:
    """The whole explanation with its maths written out and Markdown dropped."""
    if not text:
        return ""

    def _math(match: "re.Match[str]") -> str:
        formula = next(g for g in match.groups() if g is not None)
        return latex_to_text(formula)

    text = _MATH.sub(_math, text)
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    text = re.sub(r"__(.+?)__", r"\1", text)
    text = re.sub(r"(?m)^\s{0,3}#{1,6}\s+", "", text)
    return text
