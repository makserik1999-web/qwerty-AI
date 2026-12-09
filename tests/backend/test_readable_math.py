"""The PPTX exporter writes the explanation's LaTeX out as readable symbols.

The exporter is its own service whose package is also called `app`, so the
module is loaded from its file rather than imported by name.
"""

import importlib.util
from pathlib import Path

_PATH = Path(__file__).resolve().parents[2] / "exporter" / "app" / "jobs" / "readable_math.py"
_spec = importlib.util.spec_from_file_location("exporter_readable_math", _PATH)
readable_math = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(readable_math)


def test_fraction_power_and_integral():
    assert readable_math.latex_to_text(r"5\int x^{4}\,dx = 5 \cdot \frac{x^{5}}{5} = x^{5}") == \
        "5∫ x⁴ dx = 5 · x⁵/5 = x⁵"


def test_compound_parts_get_brackets():
    assert readable_math.latex_to_text(r"\frac{x^{n+1}}{n+1}") == "xⁿ⁺¹/(n+1)"
    assert readable_math.latex_to_text(r"\sqrt{x + 1}") == "√(x + 1)"
    assert readable_math.latex_to_text(r"\sqrt{3}") == "√3"


def test_symbols_and_words():
    assert readable_math.latex_to_text(r"\alpha \le \pi") == "α ≤ π"
    assert readable_math.latex_to_text(r"\sin x") == "sin x"
    assert readable_math.latex_to_text(r"30^\circ") == "30°"
    assert readable_math.latex_to_text(r"v_{0} + a t") == "v₀ + a t"
    assert readable_math.latex_to_text(r"\text{м/с}") == "м/с"


def test_readable_drops_delimiters_and_markdown():
    text = "## Шешімі\n\n**Жауабы:** $x^{5} + C$\n\n$$\\int x\\,dx = \\frac{x^{2}}{2}$$"
    assert readable_math.readable(text) == "Шешімі\n\nЖауабы: x⁵ + C\n\n∫ x dx = x²/2"


def test_plain_text_is_unchanged():
    text = "Скорость 60 км/ч, ответ 3/4."
    assert readable_math.readable(text) == text
    assert readable_math.readable("") == ""
