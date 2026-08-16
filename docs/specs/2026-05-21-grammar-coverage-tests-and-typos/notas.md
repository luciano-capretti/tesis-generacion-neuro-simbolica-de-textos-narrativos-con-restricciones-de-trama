# Notas de implementación

## Estado rojo pre-fix (T4)

Tras T1 (refactor module-level) + T2 (test_grammar_coverage) + T3 (test_profile_coverage), corrida sobre el código **antes** de los fixes de A1 + A2:

```
tests/unit/story_engine/aois/test_grammar_coverage.py::test_every_real_atom_has_verbo_entry  PASSED
tests/unit/story_engine/aois/test_grammar_coverage.py::test_every_real_atom_has_objeto_entry PASSED
tests/unit/story_engine/aois/test_grammar_coverage.py::test_grammar_has_no_dead_entries      FAILED
tests/unit/story_engine/aois/test_profile_coverage.py::test_every_aoi_role_has_profile       PASSED

1 failed, 3 passed in 0.66s
```

### Hallazgos

- **A2 atrapado**: `test_grammar_has_no_dead_entries` reporta `[('OBJETOS_POR_ATOM', 'RAGS TO RICHES', 'Richness')]` — exactamente la entrada muerta esperada (AOI name incorrecto + atom inexistente). Confirma diseño del test.
- **A1 NO atrapado por los tests** (esperado): `("KIDNAPPING", "Rescue", "Rescue"): "es rescado"` es typo de **valor**, no de **presencia**. La key existe correctamente. La red de seguridad de cobertura no detecta typos de valor por diseño — eso requeriría un test de "diccionario gold" hardcoded, que no es lo que buscamos (los valores pueden cambiar legítimamente).
- **Cobertura de perfiles verde**: confirma que el cleanup de PR #60 dejó `ROLE_ATTRIBUTE_PROFILES` consistente con los AOIs actuales. No hay roles huérfanos.
- **Ningún hallazgo fuera del scope**: no aparecieron otros atoms sin verbo/objeto ni otros roles huérfanos. Scope del PR queda como estaba planeado (A1 + A2 + 2 tests).

### Decisión

Continuar con T5 (fix A1) + T6 (fix A2) sin expandir scope.

A1 queda "cubierto" por inspección manual + corrección puntual; no se agrega un test de "valor correcto" porque sería un dict gold paralelo al SUT (alto costo de mantenimiento, bajo retorno). El verdadero seguro contra typos de valor es revisión humana o herramientas externas (spell-check sobre strings literales — fuera del scope).
