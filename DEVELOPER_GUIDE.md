# 🎸 Guía del Desarrollador — Guitar Learning Platform

Bienvenido al equipo. Esta guía cubre todo lo que necesitas para configurar el entorno, entender las herramientas del proyecto y contribuir sin tropiezos.

---

## 1. 📋 Requisitos previos

Antes de clonar el proyecto, asegúrate de tener instalado:

| Herramienta | Versión mínima | Verificar con |
|-------------|---------------|---------------|
| **Node.js** | 18+ | `node --version` |
| **npm** | Incluido con Node | `npm --version` |
| **Git** | Cualquier versión reciente | `git --version` |
| **beads CLI (`bd`)** | Última disponible | `bd --version` |

---

## 2. 🛠️ Instalación de beads (`bd`)

beads es el sistema de issue tracking del proyecto. Los issues viven junto al código en el repositorio.

### Windows

```powershell
# Opción 1: usando npm (recomendado)
npm install -g @steveyegge/beads

# Opción 2: descarga el binario desde el repositorio oficial
# https://github.com/steveyegge/beads/releases
```

### macOS

```bash
# Usando Homebrew
brew install steveyegge/tap/beads

# O usando npm
npm install -g @steveyegge/beads
```

### Linux

```bash
# Usando npm
npm install -g @steveyegge/beads

# O descarga el binario y agrégalo al PATH
curl -L https://github.com/steveyegge/beads/releases/latest/download/bd-linux -o /usr/local/bin/bd
chmod +x /usr/local/bin/bd
```

### Verificar la instalación

```bash
bd --version
```

📎 Repositorio oficial: https://github.com/steveyegge/beads

---

## 3. 📦 Clonar y configurar el proyecto

```bash
git clone https://github.com/Lilkyeahaight/my_chords_platform.git
cd my_chords_platform
npm install
bd sync
bd hooks install
```

- `npm install` — instala todas las dependencias de Node.
- `bd sync` — importa los issues desde `.beads/issues.jsonl` a la base de datos local.
- `bd hooks install` — instala los git hooks de beads (exportación automática en commits).

---

## 4. ⚠️ Error conocido: Turbopack panic con caracteres no-ASCII

### El error

Si ejecutas `npx next dev` directamente (sin flags), puedes ver algo como:

```
FATAL: An unexpected Turbopack error occurred.
byte index 27 is not a char boundary; it is inside 'ó' (bytes 26..28)
```

### Causa

Next.js 16 usa **Turbopack** por defecto como bundler. Turbopack tiene un bug conocido con caracteres no-ASCII en la **ruta del directorio de trabajo** (por ejemplo: `Autónoma`, `Escritorio`, `Música`, `Diseño`, etc.).

Si tu proyecto está en una ruta como:
```
C:\Users\Christian\OneDrive - Universidad Autónoma Chapingo\Escritorio\my_shi\guitar-learning-platform
```
…el carácter `ó` en `Autónoma` rompe el parser de rutas de Turbopack.

### Solución ya aplicada ✅

Los scripts `dev` y `build` en `package.json` ya incluyen el flag `--webpack` para forzar el uso de Webpack en lugar de Turbopack:

```json
{
  "scripts": {
    "dev": "next dev --webpack",
    "build": "next build --webpack"
  }
}
```

### Si el error reaparece

- ✅ **Siempre usar** `npm run dev` en vez de `npx next dev`
- ✅ Si necesitas ejecutar Next directamente: `npx next dev --webpack`
- 🔄 **Alternativa radical**: mover el proyecto a una ruta sin caracteres especiales, por ejemplo:
  ```
  C:\projects\guitar-platform
  ```

---

## 5. 🐛 Sistema de issues con beads (`bd`)

### Cómo funciona el almacenamiento

- Los issues se almacenan en una base de datos **Dolt** dentro de `.beads/dolt/`
- La carpeta `dolt/` está en `.gitignore` — **NO es portátil** entre clones
- El archivo `.beads/issues.jsonl` **SÍ es portátil** — es el formato de intercambio
- Al hacer `bd sync` después de clonar, beads importa los issues desde `issues.jsonl`

### Comandos esenciales

```bash
bd list                                      # Ver todos los issues
bd ready                                     # Ver issues listos para trabajar
bd show <id>                                 # Ver detalle de un issue
bd update <id> --status in_progress          # Reclamar un issue
bd close <id>                                # Cerrar un issue
bd sync                                      # Sincronizar con git
bd create "Título" -t bug -p 2 -d "Desc"    # Crear un issue
```

### ⚠️ IMPORTANTE — Exportar antes de hacer push

Cada vez que crees, modifiques o cierres issues, **debes exportar** antes de hacer push:

```bash
bd export --format jsonl --output .beads/issues.jsonl
git add .beads/issues.jsonl
git commit -m "beads: update issues.jsonl"
git push
```

> **¿Por qué?** El pre-commit hook intenta hacer esto automáticamente, pero actualmente falla. Hasta que se corrija, la exportación manual es obligatoria. Sin este paso, otros clones tendrán datos de issues desactualizados.

---

## 6. 🚀 Ejecutar el proyecto

```bash
npm run dev      # Desarrollo local (usa Webpack, NO Turbopack)
npm run build    # Build de producción
npm run start    # Servir el build de producción
npm run lint     # Ejecutar el linter (ESLint)
```

> 🔑 **Recuerda**: siempre usa `npm run dev`, nunca `npx next dev` directamente.

---

## 7. 🗂️ Estructura del proyecto

```
guitar-learning-platform/
├── app/            # Next.js App Router — páginas, layouts y rutas
├── components/     # Componentes React reutilizables
├── hooks/          # Custom React hooks
├── lib/            # Utilidades, helpers y lógica de negocio
├── types/          # TypeScript types e interfaces
├── data/           # Datos mock y constantes
├── public/         # Assets estáticos (icons, manifest, imágenes)
├── .beads/         # Issue tracking (beads/dolt + issues.jsonl)
├── docs/           # Documentación de diseño y propuestas
├── supabase/       # Configuración y migraciones de Supabase
└── DEVELOPER_GUIDE.md  # Este archivo
```

### Descripción de carpetas clave

| Carpeta | Descripción |
|---------|-------------|
| `app/` | Contiene las rutas de la aplicación usando el App Router de Next.js 13+. Cada subcarpeta es una ruta. |
| `components/` | Componentes React compartidos entre páginas. Organizados por dominio (ui, layout, guitar, etc.). |
| `hooks/` | Hooks personalizados de React para lógica reutilizable (estado, efectos, fetching). |
| `lib/` | Funciones utilitarias puras, clientes de API, helpers de Supabase. |
| `types/` | Definiciones de TypeScript: interfaces, tipos y enums del dominio. |
| `data/` | Datos estáticos y mocks usados durante el desarrollo. |
| `public/` | Archivos servidos directamente (favicon, manifest.json, imágenes). |
| `.beads/` | Base de datos de issues (Dolt, gitignoreada) y el archivo portátil `issues.jsonl`. |
| `docs/` | Propuestas de diseño, paletas de colores y documentación técnica. |

---

## 8. 🎨 Paleta de colores "Rosewood"

La aplicación usa una paleta personalizada llamada **Rosewood**, definida mediante CSS variables en `app/globals.css`.

### Regla de oro

> ❌ **No usar** colores hardcoded de Tailwind (ej: `bg-red-500`, `text-gray-800`)
> ✅ **Siempre usar** las clases semánticas del sistema de diseño

### Clases semánticas disponibles

```css
/* Fondos */
bg-bg-primary       /* Fondo principal de la app */
bg-bg-secondary     /* Fondo de tarjetas y paneles */
bg-bg-tertiary      /* Fondo de elementos anidados */

/* Textos */
text-text-primary   /* Texto principal */
text-text-secondary /* Texto secundario / subtítulos */
text-text-muted     /* Texto deshabilitado o de baja jerarquía */

/* Acentos */
bg-accent-primary   /* Color de acento principal (Rosewood) */
bg-accent-secondary /* Color de acento secundario */
text-accent-primary /* Texto en color de acento */

/* Bordes */
border-border-primary   /* Borde estándar */
border-border-secondary /* Borde sutil */
```

La propuesta completa de la paleta, con muestras de color y justificación de diseño, está en:
```
docs/color-palette-proposal.md
```

---

## 9. 🔧 Troubleshooting

### Error de Turbopack (caracteres no-ASCII en la ruta)
```
FATAL: An unexpected Turbopack error occurred.
byte index 27 is not a char boundary...
```
**Solución**: Usa `npm run dev` (ya incluye `--webpack`). Ver sección 4 para más detalles.

---

### `bd list` no muestra issues (lista vacía)
La base de datos Dolt local está vacía porque es nueva o fue eliminada.

**Solución**:
```bash
bd sync   # Importa los issues desde .beads/issues.jsonl
bd list   # Ahora debería mostrar los issues
```

---

### Build falla por errores de TypeScript
**Solución**: Ejecuta el type-checker directamente para ver los errores específicos:
```bash
npx tsc --noEmit
```

---

### Puerto 3000 ya está en uso
```
Error: listen EADDRINUSE: address already in use :::3000
```
**Solución**: Usa un puerto diferente:
```bash
npm run dev -- -p 3001
```

---

### `bd hooks install` falla o los hooks no se ejecutan
**Solución temporal**: Exportar manualmente antes de cada push (ver sección 5).

---

## 10. 📞 Contacto y recursos

- **Repositorio**: https://github.com/Lilkyeahaight/my_chords_platform
- **beads CLI**: https://github.com/steveyegge/beads
- **Next.js docs**: https://nextjs.org/docs
- **Supabase docs**: https://supabase.com/docs

---

*Última actualización: Febrero 2026*
