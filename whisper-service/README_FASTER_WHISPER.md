# Servicio de Transcripción Optimizado (Faster-Whisper)

Este servicio ha sido actualizado para usar **Faster-Whisper** y **procesamiento paralelo**, lo que reduce drásticamente el tiempo de transcripción para videos largos.

## 🚀 Mejoras
- **Velocidad**: 4x a 10x más rápido que la versión anterior.
- **Paralelismo**: Divide videos largos en segmentos de 10 minutos y los procesa simultáneamente.
- **Memoria**: Uso optimizado con cuantización INT8 (en CPU).

## 🛠️ Instalación y Ejecución

### 1. Instalar dependencias nuevas
Asegúrate de estar en la carpeta `whisper-service`:

```bash
cd whisper-service
pip install -r requirements.txt
```

### 2. Ejecutar el servicio
El comando es el mismo de siempre:

```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

## ⚙️ Configuración (Opcional)
Puedes ajustar el comportamiento con variables de entorno (en tu archivo `.env` o al ejecutar):

- `WHISPER_MODEL`: Tamaño del modelo (default: `small`). Opciones: `tiny`, `base`, `small`, `medium`, `large-v2`.
- `TRANSCRIPTION_WORKERS`: Número de hilos para procesamiento paralelo (default: `4`). Si tienes pocos núcleos o poca RAM, bájalo a `2`.
- `USE_GPU`: Ponlo en `true` si tienes NVIDIA GPU + Drivers CUDA instalados.

Ejemplo con configuración personalizada (Windows PowerShell):
```powershell
$env:TRANSCRIPTION_WORKERS="2"; uvicorn main:app --reload
```

## ⚠️ Requisitos del Sistema
- **FFmpeg**: Debe estar instalado y accesible en tu terminal (`ffmpeg -version`). El servicio lo usa para dividir el video.
