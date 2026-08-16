"""
Gramática para generar oraciones a partir de Axis of Interest y Plot Spans.
"""

from typing import Literal, NamedTuple, TypedDict

# ──────────────────────────────────────────────────────────────────────────────
# GRAMÁTICA · oraciones desde AOI + PlotSpan
# ──────────────────────────────────────────────────────────────────────────────

VerbForm = Literal["sg", "pl"]
Gender = Literal["m", "f", "x"]


class Hero(NamedTuple):
    """Personaje en una oración con su género gramatical opcional.

    - ``gender='m'`` o ``'f'``: explícito, se respeta tal cual.
    - ``gender=None``: se infiere del ``name`` en runtime con ``infer_gender``
      (consistente con cómo ``text_generator`` arma Heroes desde el schema).
    - ``gender='x'``: colapsa a masculino (default lingüístico español).

    Regla clásica para sujetos plurales mixtos: si hay al menos un ``m``, el
    verbo va en masculino genérico; sólo all-f activa la forma femenina.
    """

    name: str
    gender: Gender | None = None


class ObjetoEntry(TypedDict):
    """Pieza del predicado tras el verbo.

    - ``frase``: parte fija que va siempre que exista (ej. ``"contra su enemigo"``,
      ``"una tarea difícil otorgada"``, o ``""`` si no hay frase fija).
    - ``prep_complemento``: preposición que se imprime SOLO si el caller pasa un
      complemento humano. Evita prep colgante (A5): sin complemento, la prep
      no aparece y la oración no termina en ``"por."`` / ``"con."`` / ``"a."``.
    """

    frase: str
    prep_complemento: str | None


def oracionUnicoSujeto(aoi: str, span: str, atom: str, hero: str) -> str:
    """Genera una oración con un único sujeto.

    .. deprecated::
        Usar ``interactiva_oracion(aoi, span, atom, [Hero(hero)])`` en su lugar.
        El wrapper construye ``Hero(name, gender=None)`` — el género se decide
        por fallback a masculino (default lingüístico). Para concordancia
        explícita f/m, llamar directo ``interactiva_oracion``.
    """
    return interactiva_oracion(aoi, span, atom, [Hero(hero)])


def oracionDosSujetos(aoi: str, span: str, atom: str, hero: str, sujeto2: str) -> str:  # noqa: N803 — camelCase preservado por compat de signature histórica
    """Genera una oración con un sujeto y un complemento humano.

    El segundo argumento (``sujeto2``) NO es sujeto coordinado sino complemento de
    la acción (preserva la semántica histórica del helper). El nombre del param
    se mantiene por compatibilidad de signature — semánticamente sería ``complemento``.

    .. deprecated::
        Usar ``interactiva_oracion(aoi, span, atom, [Hero(hero), Hero(sujeto2)])`` en su lugar.
    """
    return interactiva_oracion(aoi, span, atom, [Hero(hero), Hero(sujeto2)])


def oracionMultipleSujetos(aoi: str, span: str, atom: str, hero: str, sujeto2: str, sujeto3: str) -> str:
    """Genera una oración con tres sujetos coordinados.

    .. deprecated::
        Usar ``interactiva_oracion(aoi, span, atom, [Hero(h) for h in [...]])`` en su lugar.
    """
    return interactiva_oracion(aoi, span, atom, [Hero(hero), Hero(sujeto2), Hero(sujeto3)])


def sujeto(hero: str) -> str:
    return f"{hero}"


def predicado(
    aoi: str,
    span: str,
    atom: str,
    complemento: str | None = None,
    *,
    number: VerbForm,
    gender: Gender = "m",
) -> str:
    """Genera el predicado de la oración.

    La preposición que conecta el verbo con un complemento humano (``por``,
    ``con``, ``a``...) vive en ``OBJETOS_POR_ATOM[...]["prep_complemento"]``
    y se imprime SOLO si el caller pasa ``complemento``. Sin complemento la
    prep no aparece, evitando el A5 (prep colgante antes del punto).

    ``gender`` se propaga a ``verbo()`` para concordancia m/f.
    """
    partes = [verbo(aoi, span, atom, number=number, gender=gender)]

    obj_entry = OBJETOS_POR_ATOM.get((aoi, span, atom), OBJETOS_POR_ATOM.get((aoi, span), FALLBACK_OBJETO))
    if obj_entry["frase"]:
        partes.append(obj_entry["frase"])

    if complemento:
        if obj_entry["prep_complemento"]:
            partes.append(obj_entry["prep_complemento"])
        partes.append(complemento)

    return " ".join(partes)


FALLBACK_VERBO: dict[VerbForm, str] = {
    "sg": "realiza una acción en",
    "pl": "realizan una acción en",
}
FALLBACK_OBJETO: ObjetoEntry = {"frase": "", "prep_complemento": None}

VERBOS_POR_ATOM: dict[tuple[str, ...], dict[VerbForm, str]] = {
    # JOURNEY
    ("JOURNEY", "Out", "Departure"): {"sg": "parte", "pl": "parten"},
    ("JOURNEY", "Back", "Return"): {"sg": "regresa", "pl": "regresan"},
    # CONFLICT
    ("CONFLICT", "Struggle", "Struggle"): {"sg": "lucha", "pl": "luchan"},
    ("CONFLICT", "Victory", "Victory"): {"sg": "vence", "pl": "vencen"},
    # TASK
    ("TASK", "TaskSet", "DifficultTask"): {"sg": "recibe", "pl": "reciben"},
    ("TASK", "TaskSolved", "Solution"): {"sg": "completa", "pl": "completan"},
    # DONOR
    ("DONOR", "Tested", "Tested"): {"sg": "es probado", "pl": "son probados"},
    ("DONOR", "Tested", "Character'sReaction"): {"sg": "reacciona ante", "pl": "reaccionan ante"},
    ("DONOR", "Tested", "ProvisionOfAMagicalAgent"): {"sg": "recibe", "pl": "reciben"},
    ("DONOR", "UseOfAMagicalAgent", "UseOfAMagicalAgent"): {"sg": "usa", "pl": "usan"},
    # CALL TO ACTION REWARD
    ("CALL TO ACTION REWARD", "Call", "CallToAction"): {"sg": "recibe", "pl": "reciben"},
    ("CALL TO ACTION REWARD", "Reward", "Reward"): {"sg": "es recompensado", "pl": "son recompensados"},
    # RIVALRY
    ("RIVALRY", "RivalryDeclared", "Rivalry"): {"sg": "declara una rivalidad", "pl": "declaran una rivalidad"},
    ("RIVALRY", "Cooperation", "Cooperation"): {"sg": "coopera", "pl": "cooperan"},
    ("RIVALRY", "Reconciliation", "Reconciliation"): {"sg": "se reconcilia", "pl": "se reconcilian"},
    # PURSUIT
    ("PURSUIT", "Chase", "Pursuit"): {"sg": "es perseguido", "pl": "son perseguidos"},
    ("PURSUIT", "Escape", "RescueFromPursuit"): {"sg": "escapa", "pl": "escapan"},
    # KIDNAPPING
    ("KIDNAPPING", "Abduction", "Abduction"): {"sg": "es secuestrado", "pl": "son secuestrados"},
    ("KIDNAPPING", "Rescue", "Rescue"): {"sg": "es rescatado", "pl": "son rescatados"},
    # KIDNAPPING PUNISHMENT
    ("KIDNAPPING PUNISHMENT", "Kidnapping", "Abduction"): {"sg": "es secuestrado", "pl": "son secuestrados"},
    ("KIDNAPPING PUNISHMENT", "Rescue", "Rescue"): {"sg": "rescata", "pl": "rescatan"},
    ("KIDNAPPING PUNISHMENT", "Punishment", "Punishment"): {"sg": "es castigado", "pl": "son castigados"},
    # INTERDICTION VIOLATED
    ("INTERDICTION VIOLATED", "Interdiction", "Interdiction"): {"sg": "es advertido", "pl": "son advertidos"},
    ("INTERDICTION VIOLATED", "Absentation", "Interdiction"): {"sg": "se ausenta", "pl": "se ausentan"},
    ("INTERDICTION VIOLATED", "InterdictionViolated", "Interdiction"): {
        "sg": "viola la prohibición",
        "pl": "violan la prohibición",
    },
    # REPENTANCE
    ("REPENTANCE", "Transformation", "Transformation"): {"sg": "se transforma", "pl": "se transforman"},
    ("REPENTANCE", "Repentance", "Repentance"): {"sg": "se arrepiente", "pl": "se arrepienten"},
    ("REPENTANCE", "RepentanceRewarded", "RepentanceRewarded"): {"sg": "es perdonado", "pl": "son perdonados"},
    # RELENTING GUARDIAN
    ("RELENTING GUARDIAN", "DesireToJoin", "CoupleWantsToMarry"): {"sg": "desea casarse", "pl": "desean casarse"},
    ("RELENTING GUARDIAN", "Obstacle", "UnrelentingGuardian"): {"sg": "es impedido", "pl": "son impedidos"},
    ("RELENTING GUARDIAN", "Solution", "RelentingGuardian"): {"sg": "logra convencer", "pl": "logran convencer"},
    ("RELENTING GUARDIAN", "Joining", "Wedding"): {"sg": "se casa", "pl": "se casan"},
    # UNRELENTING GUARDIAN
    ("UNRELENTING GUARDIAN", "DesireToJoin", "CoupleWantsToMarry"): {"sg": "desea casarse", "pl": "desean casarse"},
    ("UNRELENTING GUARDIAN", "Obstacle", "UnrelentingGuardian"): {"sg": "es impedido", "pl": "son impedidos"},
    ("UNRELENTING GUARDIAN", "Solution", "HighStatusRevealed"): {
        "sg": "intenta convencer",
        "pl": "intentan convencer",
    },
    ("UNRELENTING GUARDIAN", "Joining", "Wedding"): {"sg": "fracasa en casarse", "pl": "fracasan en casarse"},
    # SHIFTING LOVE
    ("SHIFTING LOVE", "FirstMeeting", "BoyMeetsGirl"): {"sg": "conoce", "pl": "conocen"},
    ("SHIFTING LOVE", "LoveShift", "LoveShift"): {"sg": "cambia de amor", "pl": "cambian de amor"},
    ("SHIFTING LOVE", "Reconciliation", "Reconciliation"): {"sg": "se reconcilia", "pl": "se reconcilian"},
    # RAGS 2 RICHES
    ("RAGS 2 RICHES", "Rags", "Poverty"): {"sg": "vive en pobreza", "pl": "viven en pobreza"},
    ("RAGS 2 RICHES", "Aspiration", "Aspiration"): {"sg": "aspira a más", "pl": "aspiran a más"},
    ("RAGS 2 RICHES", "Transformation", "Transformation"): {"sg": "se transforma", "pl": "se transforman"},
    ("RAGS 2 RICHES", "Riches", "Reward"): {"sg": "alcanza la riqueza", "pl": "alcanzan la riqueza"},
}

# Solo entradas que cambian por género. Los verbos invariantes
# ("parte", "lucha", "conoce", "coopera", "se reconcilia", "se transforma",
# "se arrepiente", "desea casarse", "logra/intenta/fracasa", etc.) NO van
# acá — verbo(..., gender="f") cae al base masculino vía fallback chain.
VERBOS_FEM_POR_ATOM: dict[tuple[str, ...], dict[VerbForm, str]] = {
    # DONOR
    ("DONOR", "Tested", "Tested"): {"sg": "es probada", "pl": "son probadas"},
    # CALL TO ACTION REWARD
    ("CALL TO ACTION REWARD", "Reward", "Reward"): {"sg": "es recompensada", "pl": "son recompensadas"},
    # PURSUIT
    ("PURSUIT", "Chase", "Pursuit"): {"sg": "es perseguida", "pl": "son perseguidas"},
    # KIDNAPPING
    ("KIDNAPPING", "Abduction", "Abduction"): {"sg": "es secuestrada", "pl": "son secuestradas"},
    ("KIDNAPPING", "Rescue", "Rescue"): {"sg": "es rescatada", "pl": "son rescatadas"},
    # KIDNAPPING PUNISHMENT
    ("KIDNAPPING PUNISHMENT", "Kidnapping", "Abduction"): {"sg": "es secuestrada", "pl": "son secuestradas"},
    ("KIDNAPPING PUNISHMENT", "Punishment", "Punishment"): {"sg": "es castigada", "pl": "son castigadas"},
    # INTERDICTION VIOLATED
    ("INTERDICTION VIOLATED", "Interdiction", "Interdiction"): {"sg": "es advertida", "pl": "son advertidas"},
    # REPENTANCE
    ("REPENTANCE", "RepentanceRewarded", "RepentanceRewarded"): {"sg": "es perdonada", "pl": "son perdonadas"},
    # RELENTING GUARDIAN
    ("RELENTING GUARDIAN", "Obstacle", "UnrelentingGuardian"): {"sg": "es impedida", "pl": "son impedidas"},
    # UNRELENTING GUARDIAN
    ("UNRELENTING GUARDIAN", "Obstacle", "UnrelentingGuardian"): {"sg": "es impedida", "pl": "son impedidas"},
}


# Inferencia heurística de género desde el nombre. Cubierta de los presets
# vivos del repo + nombres clásicos comunes. Casos ambiguos (Cruz, Alex,
# René) caen al heurístico endswith("a") y pueden requerir override
# explícito vía Character.gender.
NAMES_TO_GENDER: dict[str, Gender] = {
    # f
    "Aurelia": "f",
    "Nora": "f",
    "Sofía": "f",
    "Sofia": "f",
    "María": "f",
    "Maria": "f",
    "Ana": "f",
    "Cora": "f",
    "Dora": "f",
    "Beatriz": "f",
    "Carmen": "f",
    "Lucía": "f",
    "Lucia": "f",
    "Marta": "f",
    "Elena": "f",
    "Isabel": "f",
    "Clara": "f",
    "Julia": "f",
    "Laura": "f",
    "Paula": "f",
    # m
    "Teo": "m",
    "Bruno": "m",
    "Juan": "m",
    "JP": "m",
    "Luis": "m",
    "Beto": "m",
    "Carlos": "m",
    "Pedro": "m",
    "Pablo": "m",
    "Diego": "m",
    "Marcos": "m",
    "Tomás": "m",
    "Tomas": "m",
    "Mateo": "m",
    "Hugo": "m",
    "Iván": "m",
    "Ivan": "m",
    "Andrés": "m",
    "Andres": "m",
    "Felipe": "m",
    "Gabriel": "m",
    "Joaquín": "m",
    "Joaquin": "m",
    "Manuel": "m",
    # m terminados en 'a' — override de la heurística endswith('a') → f
    "Andrea": "m",
    "Luca": "m",
    "Bautista": "m",
}


def infer_gender(name: str) -> Gender:
    """Inferencia best-effort: dict ad-hoc + heurística `endswith("a") → f`.

    Documentado fallible: nombres ambiguos (Cruz/Alex/René) y nombres masculinos
    terminados en 'a' (Joshua, Tobías) pueden ser mal-clasificados — para esos
    casos, el caller debería pasar ``Character.gender`` explícito.

    Pública (sin underscore) porque es consumida cross-module por
    ``character_assigner.py`` y por el dispatcher interno (``_effective_gender``).
    """
    if name in NAMES_TO_GENDER:
        return NAMES_TO_GENDER[name]
    return "f" if name.endswith("a") else "m"


OBJETOS_POR_ATOM: dict[tuple[str, ...], ObjetoEntry] = {
    # JOURNEY
    ("JOURNEY", "Out", "Departure"): {"frase": "hacia lo desconocido", "prep_complemento": None},
    ("JOURNEY", "Back", "Return"): {"frase": "a casa", "prep_complemento": None},
    # CONFLICT
    ("CONFLICT", "Struggle", "Struggle"): {"frase": "contra su enemigo", "prep_complemento": None},
    ("CONFLICT", "Victory", "Victory"): {"frase": "en la batalla", "prep_complemento": "a"},
    # TASK
    ("TASK", "TaskSet", "DifficultTask"): {"frase": "una tarea difícil otorgada", "prep_complemento": "por"},
    ("TASK", "TaskSolved", "Solution"): {"frase": "la tarea", "prep_complemento": None},
    # DONOR — "por el donante" es frase fija (la entidad ya está nombrada como rol);
    # el complemento humano agrega el nombre concreto del donante.
    ("DONOR", "Tested", "Tested"): {"frase": "por el donante", "prep_complemento": None},
    ("DONOR", "Tested", "Character'sReaction"): {"frase": "la prueba del donante", "prep_complemento": None},
    ("DONOR", "Tested", "ProvisionOfAMagicalAgent"): {"frase": "un objeto mágico", "prep_complemento": "de"},
    ("DONOR", "UseOfAMagicalAgent", "UseOfAMagicalAgent"): {"frase": "el objeto mágico", "prep_complemento": None},
    # CALL TO ACTION REWARD
    ("CALL TO ACTION REWARD", "Call", "CallToAction"): {"frase": "un llamado a la acción", "prep_complemento": "de"},
    ("CALL TO ACTION REWARD", "Reward", "Reward"): {"frase": "", "prep_complemento": None},
    # RIVALRY
    ("RIVALRY", "RivalryDeclared", "Rivalry"): {"frase": "", "prep_complemento": "con"},
    ("RIVALRY", "Cooperation", "Cooperation"): {"frase": "con su rival", "prep_complemento": None},
    ("RIVALRY", "Reconciliation", "Reconciliation"): {"frase": "con su rival", "prep_complemento": None},
    # PURSUIT
    ("PURSUIT", "Chase", "Pursuit"): {"frase": "", "prep_complemento": "por"},
    ("PURSUIT", "Escape", "RescueFromPursuit"): {"frase": "de la persecución", "prep_complemento": None},
    # KIDNAPPING
    ("KIDNAPPING", "Abduction", "Abduction"): {"frase": "", "prep_complemento": "por"},
    ("KIDNAPPING", "Rescue", "Rescue"): {"frase": "", "prep_complemento": "por"},
    # KIDNAPPING PUNISHMENT
    ("KIDNAPPING PUNISHMENT", "Kidnapping", "Abduction"): {"frase": "", "prep_complemento": "por"},
    ("KIDNAPPING PUNISHMENT", "Rescue", "Rescue"): {"frase": "", "prep_complemento": "a"},
    ("KIDNAPPING PUNISHMENT", "Punishment", "Punishment"): {"frase": "por el secuestro", "prep_complemento": None},
    # INTERDICTION VIOLATED
    ("INTERDICTION VIOLATED", "Interdiction", "Interdiction"): {"frase": "", "prep_complemento": "por"},
    ("INTERDICTION VIOLATED", "Absentation", "Interdiction"): {"frase": "", "prep_complemento": None},
    ("INTERDICTION VIOLATED", "InterdictionViolated", "Interdiction"): {
        "frase": "establecida",
        "prep_complemento": None,
    },
    # REPENTANCE
    ("REPENTANCE", "Transformation", "Transformation"): {"frase": "", "prep_complemento": None},
    ("REPENTANCE", "Repentance", "Repentance"): {"frase": "", "prep_complemento": None},
    ("REPENTANCE", "RepentanceRewarded", "RepentanceRewarded"): {"frase": "", "prep_complemento": None},
    # RELENTING GUARDIAN
    ("RELENTING GUARDIAN", "DesireToJoin", "CoupleWantsToMarry"): {"frase": "", "prep_complemento": "con"},
    ("RELENTING GUARDIAN", "Obstacle", "UnrelentingGuardian"): {"frase": "", "prep_complemento": "por"},
    ("RELENTING GUARDIAN", "Solution", "RelentingGuardian"): {"frase": "", "prep_complemento": "a"},
    ("RELENTING GUARDIAN", "Joining", "Wedding"): {"frase": "", "prep_complemento": "con"},
    # UNRELENTING GUARDIAN
    ("UNRELENTING GUARDIAN", "DesireToJoin", "CoupleWantsToMarry"): {"frase": "", "prep_complemento": "con"},
    ("UNRELENTING GUARDIAN", "Obstacle", "UnrelentingGuardian"): {"frase": "", "prep_complemento": "por"},
    ("UNRELENTING GUARDIAN", "Solution", "HighStatusRevealed"): {"frase": "", "prep_complemento": "a"},
    ("UNRELENTING GUARDIAN", "Joining", "Wedding"): {"frase": "", "prep_complemento": "con"},
    # SHIFTING LOVE
    ("SHIFTING LOVE", "FirstMeeting", "BoyMeetsGirl"): {"frase": "", "prep_complemento": "a"},
    ("SHIFTING LOVE", "LoveShift", "LoveShift"): {"frase": "", "prep_complemento": "por"},
    ("SHIFTING LOVE", "Reconciliation", "Reconciliation"): {"frase": "", "prep_complemento": "con"},
    # RAGS 2 RICHES
    ("RAGS 2 RICHES", "Rags", "Poverty"): {"frase": "", "prep_complemento": None},
    ("RAGS 2 RICHES", "Aspiration", "Aspiration"): {"frase": "", "prep_complemento": None},
    ("RAGS 2 RICHES", "Transformation", "Transformation"): {"frase": "", "prep_complemento": None},
    ("RAGS 2 RICHES", "Riches", "Reward"): {"frase": "", "prep_complemento": None},
}


def verbo(aoi: str, span: str, atom: str, *, number: VerbForm, gender: Gender = "m") -> str:
    """Retorna el verbo (sg/pl × m/f) según AOI, span, atom, número y género.

    ``number`` y ``gender`` son kwarg-only para forzar al caller a decidir
    explícitamente (no reabrir A4 ni concordancia silenciosa).

    Si ``gender == "f"`` y existe entry en ``VERBOS_FEM_POR_ATOM``, retorna
    esa forma. Sino cae al base masculino — esto cubre verbos invariantes en
    español (``parte``, ``lucha``, ``conoce``...) que no cambian por género.
    ``gender == "x"`` colapsa a masculino (default lingüístico).
    """
    if gender == "f":
        fem_entry = VERBOS_FEM_POR_ATOM.get((aoi, span, atom))
        if fem_entry and number in fem_entry:
            return fem_entry[number]
    entry = VERBOS_POR_ATOM.get((aoi, span, atom), VERBOS_POR_ATOM.get((aoi, span), FALLBACK_VERBO))
    return entry.get(number, FALLBACK_VERBO[number])


def objeto(aoi: str, span: str, atom: str) -> str:
    """Retorna la ``frase`` del objeto según el AOI, span y atom.

    .. deprecated::
        Consumer canónico es ``predicado()``. Se preserva como helper que
        devuelve sólo la parte ``frase`` (sin ``prep_complemento``) por
        compatibilidad. Para construir un predicado, usar ``predicado()``.
    """
    obj_entry = OBJETOS_POR_ATOM.get((aoi, span, atom), OBJETOS_POR_ATOM.get((aoi, span), FALLBACK_OBJETO))
    return obj_entry["frase"]


def _effective_gender(h: Hero) -> Gender:
    """Resuelve el género runtime del Hero.

    - ``"m"`` o ``"f"`` explícitos: se respetan.
    - ``None``: se infiere del ``name`` con ``infer_gender`` (consistente con
      lo que hace ``text_generator`` al construir Hero desde el lookup del
      schema). Evita asimetría entre el dispatcher directo y el caller real.
    - ``"x"``: colapsa a ``"m"`` (default lingüístico español, decisión spec).
    """
    if h.gender in ("m", "f"):
        return h.gender
    if h.gender is None:
        return infer_gender(h.name)
    return "m"  # "x"


def interactiva_oracion(aoi: str, span: str, atom: str, heroes: list[Hero]) -> str:
    """Genera la oración correcta según ``len(heroes)`` y el género de cada uno.

    Reglas de número:
        - ``len == 1`` → singular: ``"X verbo objeto."``
        - ``len == 2`` → singular con complemento: ``"X verbo objeto Y."``
          (Y es el segundo personaje, tratado como complemento humano;
          preserva la semántica histórica de CONFLICT/RIVALRY/SHIFTING LOVE
          donde el atom modela "uno hace algo al otro").
        - ``len >= 3`` → plural coordinado: ``"X, Y y Z verbo objeto."``

    Reglas de género:
        - ``len <= 2``: el género del sujeto principal (``heroes[0]``) decide.
        - ``len >= 3``: ``f`` si TODOS los heroes son ``f``; sino ``m``
          (regla clásica del español, masculino genérico para mixed/all-m).
    """
    if not heroes:
        raise ValueError("interactiva_oracion requiere al menos 1 hero")

    if len(heroes) == 1:
        g = _effective_gender(heroes[0])
        partes = [sujeto(heroes[0].name), predicado(aoi, span, atom, number="sg", gender=g)]
    elif len(heroes) == 2:
        g = _effective_gender(heroes[0])
        partes = [
            sujeto(heroes[0].name),
            predicado(aoi, span, atom, complemento=heroes[1].name, number="sg", gender=g),
        ]
    else:
        all_f = all(_effective_gender(h) == "f" for h in heroes)
        g_plural: Gender = "f" if all_f else "m"
        names = [h.name for h in heroes]
        sujetos_str = ", ".join(names[:-1]) + " y " + names[-1]
        partes = [sujeto(sujetos_str), predicado(aoi, span, atom, number="pl", gender=g_plural)]

    return " ".join(partes) + "."


def main():
    # Ejemplos de uso
    print("Ejemplos de generación de oraciones:\n")

    print("1. Un sujeto:")
    print("  ", oracionUnicoSujeto("JOURNEY", "Out", "Departure", "El héroe"))
    print("  ", oracionUnicoSujeto("TASK", "TaskSolved", "Solution", "Ana"))
    print()

    print("2. Dos sujetos:")
    print("  ", oracionDosSujetos("CONFLICT", "Struggle", "Struggle", "El héroe", "el villano"))
    print("  ", oracionDosSujetos("RIVALRY", "Cooperation", "Cooperation", "Juan", "María"))
    print()

    print("3. Múltiples sujetos:")
    print(
        "  ",
        interactiva_oracion(
            "TASK", "TaskSet", "DifficultTask", [Hero("El héroe"), Hero("El compañero"), Hero("El mentor")]
        ),
    )
    print(
        "  ", interactiva_oracion("JOURNEY", "Back", "Return", [Hero("Sofía", "f"), Hero("JP", "m"), Hero("Luis", "m")])
    )

    print()
    print("4. Concordancia de género:")
    print("  ", interactiva_oracion("KIDNAPPING", "Abduction", "Abduction", [Hero("Aurelia", "f")]))
    print(
        "  ",
        interactiva_oracion(
            "KIDNAPPING", "Rescue", "Rescue", [Hero("Aurelia", "f"), Hero("Nora", "f"), Hero("Sofía", "f")]
        ),
    )
    print(
        "  ",
        interactiva_oracion(
            "KIDNAPPING", "Rescue", "Rescue", [Hero("Aurelia", "f"), Hero("Teo", "m"), Hero("Nora", "f")]
        ),
    )


if __name__ == "__main__":
    main()
