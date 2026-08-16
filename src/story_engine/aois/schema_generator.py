"""
Generador de Plot Schemas a partir de Axis of Interest.
Permite combinar e intercalar plot spans de diferentes AOIs para crear narrativas complejas.
"""

import json
import logging
import random

from src.llm.factory import build_client_by_provider
from src.story_engine.aois.prompts import template_prompt_interleave_llm
from src.story_engine.aois.registry import list_of_aoi
from src.story_engine.aois.schemas import AxisOfInterest, PlotSchema, PlotSpan

logger = logging.getLogger(__name__)

# ──────────────────────────────────────────────────────────────────────────────
# GENERADOR · PlotSchema (interleaving de AOIs)
# ──────────────────────────────────────────────────────────────────────────────


# Pesos fijos para la estrategia weighted_round_robin (interleaving de plot
# spans entre múltiples AOIs).
#
# Cada peso representa cuántos plot spans CONSECUTIVOS toma un AOI cuando le
# toca su turno en el round-robin. Por ejemplo, con pesos {"X": 2, "Y": 1} y
# AOIs [X, Y]: el orden resultante es X.0 → X.1 → Y.0 → X.2 → X.3 → Y.1 → ...
# (X toma 2 por turno, Y toma 1 por turno). AOIs que no figuran en este dict
# usan peso 1 por default (= round_robin clásico para esos).
#
# Por qué estos 4 AOIs tienen peso 2 (decisión narrativa, 2026-05-18): la
# estructura interna de cada uno forma una pareja secuencial inseparable
# (setup + resolución, conflicto + cierre, etc.). Romperlos con un round-robin
# estricto de 1-1 destruye el mini-arco; tomar 2 spans seguidos preserva la
# lógica interna del AOI mientras se sigue intercalando con los otros.
#
# La match es por `name` exacto (case-sensitive) contra `AxisOfInterest.name`
# en `aois/registry.py`. Si renombran un AOI hay que actualizar acá también.
#
# La calibración empírica de estos pesos vs scoring del LaaJ queda como
# trabajo futuro.
WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS: dict[str, int] = {
    "RAGS 2 RICHES": 2,
    "RELENTING GUARDIAN": 2,
    "SHIFTING LOVE": 2,
    "UNRELENTING GUARDIAN": 2,
}


class PlotSchemaGenerator:
    """
    Genera PlotSchemas combinando e intercalando plot spans de diferentes Axis of Interest.

    Ejemplo de uso:
        generator = PlotSchemaGenerator()

        # Generar schema intercalando AOIs
        schema = generator.generate_schema(
            schema_name="Hero's Journey with Conflict",
            aoi_names=["JOURNEY", "CONFLICT", "TASK"],
            interleaving_strategy="sequential"
        )
    """

    def __init__(self, available_aois: list[AxisOfInterest] | None = None):
        """
        Inicializa el generador con una lista de AOIs disponibles.

        Args:
            available_aois: Lista de AOIs disponibles. Si no se proporciona, usa todos los AOIs definidos.
        """
        self.available_aois = available_aois or list_of_aoi
        self.aoi_index = {aoi.name: aoi for aoi in self.available_aois}

    def get_aoi_by_name(self, name: str) -> AxisOfInterest | None:
        """Obtiene un AOI por su nombre."""
        return self.aoi_index.get(name)

    def generate_schema(
        self,
        schema_name: str,
        aoi_names: list[str],
        interleaving_strategy: str = "sequential",
        llm_provider: str | None = None,
        schema_description: str | None = None,
        schema_id: str | None = None,
    ) -> PlotSchema:
        """
        Genera un PlotSchema intercalando los plot spans de los AOIs especificados.

        Args:
            schema_name: Nombre del schema a generar
            aoi_names: Lista de nombres de AOIs a combinar (ej: ["JOURNEY", "CONFLICT"])
            interleaving_strategy: Estrategia de intercalado:
                - "sequential": Concatena todos los spans del primer AOI, luego del segundo, etc.
                - "round_robin": Intercala spans tomando uno de cada AOI en orden circular
                - "weighted_round_robin": En cada turno de AOI toma N spans según su peso
                - "random": Elige aleatoriamente entre los AOIs, respetando el orden interno de cada uno
                - "llm": Consulta a un LLM para decidir el orden completo de los spans
            llm_provider: Proveedor de LLM (si la estrategia es "llm"). Si es None, usa settings.default_provider
            schema_description: Descripción opcional del schema
            schema_id: ID opcional del schema (se genera automáticamente si no se proporciona)

        Returns:
            PlotSchema con los plot spans intercalados

        Raises:
            ValueError: Si algún AOI no existe
        """
        if not aoi_names:
            raise ValueError("aoi_names no puede estar vacío")
        duplicates = sorted({name for name in aoi_names if aoi_names.count(name) > 1})
        if duplicates:
            raise ValueError(f"aoi_names contiene duplicados: {duplicates}")

        # Validar que todos los AOIs existen
        selected_aois = []
        for aoi_name in aoi_names:
            aoi = self.get_aoi_by_name(aoi_name)
            if not aoi:
                raise ValueError(f"AOI '{aoi_name}' no encontrado. AOIs disponibles: {list(self.aoi_index.keys())}")
            selected_aois.append(aoi)

        # Intercalar plot spans según la estrategia
        if interleaving_strategy == "sequential":
            interleaved_spans = self._interleave_sequential(selected_aois)
        elif interleaving_strategy == "round_robin":
            interleaved_spans = self._interleave_round_robin(selected_aois)
        elif interleaving_strategy == "weighted_round_robin":
            interleaved_spans = self._interleave_weighted_round_robin(selected_aois)
        elif interleaving_strategy == "random":
            interleaved_spans = self._interleave_random(selected_aois)
        elif interleaving_strategy == "llm":
            interleaved_spans = self._interleave_llm(selected_aois, provider=llm_provider)
        else:
            raise ValueError(
                f"Estrategia '{interleaving_strategy}' no reconocida. "
                f"Usa: 'sequential', 'round_robin', 'weighted_round_robin', 'random', o 'llm'"
            )

        # Generar ID si no se proporciona
        if not schema_id:
            schema_id = f"schema_{'_'.join(aoi_name.lower() for aoi_name in aoi_names)}"

        # Generar descripción si no se proporciona
        if not schema_description:
            schema_description = (
                f"Plot schema combinando {len(selected_aois)} axis of interest: "
                f"{', '.join(aoi.name for aoi in selected_aois)} "
                f"usando estrategia '{interleaving_strategy}'"
            )

        return PlotSchema(
            id=schema_id,
            name=schema_name,
            description=schema_description,
            plots_span=interleaved_spans,
        )

    def _interleave_sequential(self, aois: list[AxisOfInterest]) -> list[PlotSpan]:
        """
        Estrategia secuencial: concatena todos los spans de cada AOI en orden.

        Ejemplo: [AOI1.span1, AOI1.span2, AOI2.span1, AOI2.span2, AOI3.span1]
        """
        result = []
        for aoi in aois:
            result.extend(aoi.plot_spans)
        return result

    def _interleave_round_robin(self, aois: list[AxisOfInterest]) -> list[PlotSpan]:
        """
        Estrategia round-robin: intercala spans tomando uno de cada AOI circularmente.

        Ejemplo: [AOI1.span1, AOI2.span1, AOI3.span1, AOI1.span2, AOI2.span2]
        """
        result = []
        # Crear iteradores para cada AOI
        iterators = [iter(aoi.plot_spans) for aoi in aois]
        active_iterators = list(range(len(iterators)))

        while active_iterators:
            for i in list(active_iterators):  # copiar lista para poder modificarla
                try:
                    span = next(iterators[i])
                    result.append(span)
                except StopIteration:
                    active_iterators.remove(i)

        return result

    def _interleave_weighted_round_robin(self, aois: list[AxisOfInterest]) -> list[PlotSpan]:
        """
        Round-robin con cuotas por turno.

        Si un AOI tiene peso 2, en cada vuelta toma hasta 2 spans consecutivos.
        Mantiene siempre el orden interno de cada AOI.
        """
        result: list[PlotSpan] = []
        iterators = [iter(aoi.plot_spans) for aoi in aois]
        quotas = [self._resolve_weight_quota(aoi.name) for aoi in aois]
        active_iterators = list(range(len(iterators)))

        while active_iterators:
            for i in list(active_iterators):
                quota = quotas[i]
                took_any = False

                for _ in range(quota):
                    try:
                        span = next(iterators[i])
                        result.append(span)
                        took_any = True
                    except StopIteration:
                        if i in active_iterators:
                            active_iterators.remove(i)
                        break

                if not took_any and i in active_iterators:
                    active_iterators.remove(i)

        return result

    def _resolve_weight_quota(self, aoi_name: str) -> int:
        raw = WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS.get(aoi_name, 1)
        try:
            parsed = int(raw)
        except (TypeError, ValueError):
            parsed = 1
        return max(1, parsed)

    def _interleave_random(self, aois: list[AxisOfInterest]) -> list[PlotSpan]:
        """
        Estrategia aleatoria: elige aleatoriamente entre los AOIs disponibles,
        pero respetando el orden interno de cada AOI.

        Es decir, si JOURNEY tiene [Out, Back], primero debe aparecer Out antes que Back.
        Pero el orden entre diferentes AOIs es aleatorio.

        Ejemplo posible: [AOI2.span1, AOI1.span1, AOI3.span1, AOI1.span2, AOI3.span2, AOI2.span2]
        """
        result = []
        # Mantener un índice de posición actual para cada AOI
        aoi_positions = dict.fromkeys(range(len(aois)), 0)

        # Mientras haya spans por agregar
        while any(pos < len(aois[i].plot_spans) for i, pos in aoi_positions.items()):
            # Obtener lista de AOIs que aún tienen spans disponibles
            available_aois = [i for i, pos in aoi_positions.items() if pos < len(aois[i].plot_spans)]

            if not available_aois:
                break

            # Elegir aleatoriamente uno de los AOIs disponibles
            chosen_aoi_idx = random.choice(available_aois)

            # Agregar el siguiente span de ese AOI
            pos = aoi_positions[chosen_aoi_idx]
            result.append(aois[chosen_aoi_idx].plot_spans[pos])

            # Incrementar la posición para ese AOI
            aoi_positions[chosen_aoi_idx] += 1

        return result

    def _interleave_llm(self, aois: list[AxisOfInterest], provider: str | None = None) -> list[PlotSpan]:
        """
        Estrategia LLM: consulta a un LLM para decidir el orden completo de los spans.
        El resultado siempre cubre todos los spans (si faltan, se completan al final).
        """
        if not aois:
            return []

        span_entries = []
        id_to_span = {}
        for aoi in aois:
            for idx, span in enumerate(aoi.plot_spans):
                span_id = f"{aoi.name}::{idx}"
                span_entries.append(
                    {
                        "id": span_id,
                        "axis_of_interest": aoi.name,
                        "name": span.name,
                        "description": span.description or "",
                    }
                )
                id_to_span[span_id] = span

        spans_json = json.dumps(span_entries, ensure_ascii=False, indent=2)
        prompt = template_prompt_interleave_llm.replace("<<SPANS_JSON>>", spans_json)

        chosen_provider = provider or "google"
        client = build_client_by_provider(chosen_provider)
        response = client.generate(prompt, temperature=0.2)

        ids = self._extract_json_array(response)

        valid_ids = [entry["id"] for entry in span_entries]
        valid_id_set = set(valid_ids)
        ordered_ids = []
        seen = set()
        invalid_ids = []

        for item in ids:
            if isinstance(item, str) and item in valid_id_set and item not in seen:
                ordered_ids.append(item)
                seen.add(item)
            else:
                invalid_ids.append(item)

        missing_ids = [span_id for span_id in valid_ids if span_id not in seen]

        if invalid_ids:
            logger.warning(
                "LLM devolvió ids inválidos o duplicados en interleave",
                extra={"invalid_ids": [str(x) for x in invalid_ids]},
            )

        if missing_ids:
            logger.warning(
                "LLM no incluyó todos los spans; se completan al final",
                extra={"missing_ids": missing_ids},
            )
            ordered_ids.extend(missing_ids)

        return [id_to_span[span_id] for span_id in ordered_ids]

    def _extract_json_array(self, text: str) -> list[str]:
        """Extrae y parsea un JSON array desde un texto del LLM."""
        start = text.find("[")
        end = text.rfind("]")
        if start == -1 or end == -1 or end < start:
            raise ValueError("Respuesta del LLM no contiene un JSON array válido")
        raw = text[start : end + 1]
        data = json.loads(raw)
        if not isinstance(data, list):
            raise ValueError("Respuesta del LLM no es un JSON array")
        return data

    def generate_custom_schema(
        self,
        schema_name: str,
        plot_spans: list[PlotSpan],
        schema_description: str | None = None,
        schema_id: str | None = None,
    ) -> PlotSchema:
        """
        Genera un PlotSchema con plot spans especificados manualmente.

        Útil cuando quieres control total sobre el orden de los spans.

        Args:
            schema_name: Nombre del schema
            plot_spans: Lista de PlotSpans en el orden deseado
            schema_description: Descripción opcional
            schema_id: ID opcional

        Returns:
            PlotSchema con los spans especificados
        """
        if not schema_id:
            schema_id = f"schema_custom_{schema_name.lower().replace(' ', '_')}"

        if not schema_description:
            schema_description = f"Custom plot schema: {schema_name}"

        return PlotSchema(
            id=schema_id,
            name=schema_name,
            description=schema_description,
            plots_span=plot_spans,
        )

    def list_available_aois(self) -> list[str]:
        """Retorna lista de nombres de todos los AOIs disponibles."""
        return list(self.aoi_index.keys())

    def get_aoi_info(self, aoi_name: str) -> dict | None:
        """
        Obtiene información detallada de un AOI.

        Returns:
            Diccionario con información del AOI o None si no existe
        """
        aoi = self.get_aoi_by_name(aoi_name)
        if not aoi:
            return None

        return {
            "id": aoi.id,
            "name": aoi.name,
            "description": aoi.description,
            "protagonist_role": aoi.protagonist_role,
            "roles": aoi.roles,
            "num_plot_spans": len(aoi.plot_spans),
            "plot_span_names": [span.name for span in aoi.plot_spans],
        }


# Función de conveniencia para uso rápido
def create_plot_schema(
    schema_name: str,
    aoi_names: list[str],
    strategy: str = "sequential",
    description: str | None = None,
) -> PlotSchema:
    """
    Función de conveniencia para crear un plot schema rápidamente.

    Args:
        schema_name: Nombre del schema
        aoi_names: Lista de nombres de AOIs (ej: ["JOURNEY", "CONFLICT"])
        strategy: Estrategia de intercalado ("sequential", "round_robin", "weighted_round_robin")
        description: Descripción opcional

    Returns:
        PlotSchema generado

    Ejemplo:
        schema = create_plot_schema(
            "Epic Quest",
            ["JOURNEY", "TASK", "CONFLICT"],
            strategy="weighted_round_robin"
        )
    """
    generator = PlotSchemaGenerator()
    return generator.generate_schema(
        schema_name=schema_name,
        aoi_names=aoi_names,
        interleaving_strategy=strategy,
        schema_description=description,
    )
