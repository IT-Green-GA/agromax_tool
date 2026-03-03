# Agent Instructions - AgroMax Tool

> **NOTA**: Este archivo combina instrucciones globales (~/.agent-instructions/global.md) con instrucciones específicas de este proyecto.

---

## 🚀 Inicio de Sesión - RECUPERAR ESTADO

**Cuando inicies una nueva sesión**, ejecuta SIEMPRE estos comandos:

```bash
bd show agromax_tool-aup.9
bd ready
git status && git log --oneline -5
```

El issue `agromax_tool-aup.9` contiene el estado actual del proyecto.

---

## 🛑 TERMINAMOS POR HOY - REGISTRO FINAL

**Cuando el usuario diga "terminamos por hoy", "hasta aquí llegamos", "vamos a parar", o frases similares**, DEBES ejecutar OBLIGATORIAMENTE el siguiente flujo de cierre:

### Flujo de Cierre (OBLIGATORIO)

**Paso 1: Guardar cambios pendientes en git**
```bash
git status
# Si hay cambios sin commit:
git add .
git commit -m "wip: trabajo en progreso"
```

**Paso 2: Actualizar el issue de estado de sesión**
```bash
bd update agromax_tool-aup.9 --description "<nueva descripción con estado actualizado>"
```
El contenido debe incluir:
- Rama activa actual
- Último commit
- Trabajo realizado en esta sesión
- Trabajo pendiente / próximos pasos
- Cualquier bloqueo o problema

**Paso 3: Exportar y sincronizar beads**
```bash
bd export --format jsonl --output .beads/issues.jsonl
```

**Paso 4: Commit de beads**
```bash
git add .beads/
git commit -m "beads: registro final de sesión"
```

**Paso 5: PUSH a GitHub (CRÍTICO)**
```bash
git pull --rebase
git push
git status  # DEBE mostrar "up to date with origin"
```

**Paso 6: Confirmar al usuario**
Mostrar un resumen de:
- Rama actual
- Último commit
- Issues actualizados
- Confirmación de push exitoso

### ⚠️ REGLAS CRÍTICAS
- NUNCA terminar sin hacer `git push`
- NUNCA decir "listo para push cuando quieras" - TÚ debes hacer el push
- Si el push falla, resolver el problema y reintentar
- SIEMPRE actualizar `agromax_tool-aup.9` con el estado actual

---

## Quick Reference

```bash
bd ready              # Ver trabajo disponible
bd show <id>          # Ver detalles de issue
bd update <id> --status in_progress  # Reclamar trabajo
bd close <id>         # Cerrar issue
bd sync               # Sincronizar con git
bd status             # Ver resumen de base de datos
bd list               # Listar todos los issues
```

---

## Project Memory

| ID | Descripción |
|----|-------------|
| `agromax_tool-aup` | Epic principal - Memoria del Proyecto |
| `agromax_tool-aup.9` | Estado Actual de Sesión (ACTUALIZAR AL FINAL) |

**Stack**: Next.js 16 + React 19 + TypeScript + Tailwind 4 + Supabase + Mux + Whisper
