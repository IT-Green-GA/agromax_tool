"""
Microservicio de transcripción con Faster-Whisper.
Soporta transcripción paralela mediante chunking (división) del video.
"""

import asyncio
import json
import logging
import os
import queue
import shutil
import tempfile
import threading
import traceback
import urllib.request
import subprocess
import glob
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from functools import partial
from typing import List

from faster_whisper import WhisperModel
from fastapi import FastAPI, HTTPException, Request, UploadFile, File, Form
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

# Configuración del modelo
# "small" es un buen balance. "int8" reduce memoria y acelera en CPU.
WHISPER_MODEL_SIZE = os.getenv("WHISPER_MODEL", "small")
DEVICE = "cuda" if os.getenv("USE_GPU", "false").lower() == "true" else "cpu"
COMPUTE_TYPE = "int8" if DEVICE == "cpu" else "float16"

# Configuración de concurrencia
# Número de workers para procesar chunks en paralelo. 
# Ajustar según CPU. 4 es conservador para un servidor estándar.
MAX_WORKERS = int(os.getenv("TRANSCRIPTION_WORKERS", "4"))

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')

def get_cpu_threads():
    try:
        count = os.cpu_count() or 4
        # Reservar 1-2 hilos para sistema/API
        available = max(1, count - 1)
        return available
    except:
        return 4

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Carga el pool de modelos Faster-Whisper al iniciar."""
    logging.info(f"Iniciando servicio. Detectado CPU cores: {os.cpu_count()}")
    
    # Configuración de hilos
    total_threads = get_cpu_threads()
    # Si tenemos 4 workers y 8 threads, cada worker usa 2 threads.
    threads_per_worker = max(1, total_threads // MAX_WORKERS)
    
    logging.info(f"Configuración: {MAX_WORKERS} workers, {threads_per_worker} threads/modelo (Total CPU threads usados: {MAX_WORKERS * threads_per_worker})")

    app.state.model_pool = queue.Queue()
    
    # Cargar modelos en el pool
    try:
        for i in range(MAX_WORKERS):
            logging.info(f"Cargando modelo {i+1}/{MAX_WORKERS} ({WHISPER_MODEL_SIZE})...")
            model = WhisperModel(
                WHISPER_MODEL_SIZE, 
                device=DEVICE, 
                compute_type=COMPUTE_TYPE,
                cpu_threads=threads_per_worker,
                num_workers=1 # Cada instancia maneja 1 worker interno
            )
            app.state.model_pool.put(model)
        
        logging.info(f"Pool de modelos cargado ({MAX_WORKERS} instancias).")
    except Exception as e:
        logging.error(f"Error cargando pool de modelos: {e}")
        raise
    
    # ThreadPool para descargas y orquestación (no para inferencia, eso va por pool)
    app.state.executor = ThreadPoolExecutor(max_workers=MAX_WORKERS + 4) 
    
    yield
    
    app.state.executor.shutdown(wait=False)
    # Limpiar pool (opcional, GC lo hará)
    while not app.state.model_pool.empty():
        m = app.state.model_pool.get()
        del m

app = FastAPI(title="Faster-Whisper Transcription Service", lifespan=lifespan)

from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Permitir todo para desarrollo local
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class TranscribeRequest(BaseModel):
    video_url: str

class TranscribeResponse(BaseModel):
    transcription: str
    success: bool = True

@app.get("/health")
def health():
    return {
        "status": "ok", 
        "model": WHISPER_MODEL_SIZE, 
        "backend": "faster-whisper",
        "pool_size": MAX_WORKERS,
        "device": DEVICE
    }

def _download_video(video_url: str, video_path: str) -> None:
    """Descarga el video de forma síncrona."""
    req = urllib.request.Request(
        video_url, 
        headers={"User-Agent": "Mozilla/5.0 (compatible; AgromaxTranscriber/1.0)"}
    )
    with urllib.request.urlopen(req, timeout=3600) as resp:
        with open(video_path, "wb") as f:
            chunk_size = 64 * 1024
            while chunk := resp.read(chunk_size):
                f.write(chunk)

def _get_duration(input_path: str) -> float:
    """Obtiene la duración en segundos usando ffprobe."""
    cmd = [
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", input_path
    ]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        return float(result.stdout.strip())
    except Exception as e:
        logging.error(f"Error obteniendo duración: {e}")
        return 0.0

def _split_audio(input_path: str, output_dir: str, segment_time: int = 600, overlap: int = 0) -> List[str]:
    """
    Extrae audio y lo divide en chunks con solapamiento opcional.
    Usa ffmpeg en un bucle para extraer segmentos específicos.
    """
    duration = _get_duration(input_path)
    if duration <= 0:
        # Fallback si no podemos detectar duración: intentar método antiguo (sin overlap)
        logging.warning("No se pudo detectar duración, usando split simple sin overlap.")
        output_pattern = os.path.join(output_dir, "chunk_%03d.mp3")
        cmd = [
            "ffmpeg", "-y", "-i", input_path, "-f", "segment", 
            "-segment_time", str(segment_time), "-c:a", "libmp3lame", 
            "-b:a", "64k", "-vn", output_pattern
        ]
        subprocess.run(cmd, capture_output=True, check=True)
        return sorted(glob.glob(os.path.join(output_dir, "chunk_*.mp3")))

    chunks = []
    start = 0
    idx = 0
    
    # Bucle de extracción con overlap
    while start < duration:
        # Calcular duración real del chunk (puede ser menor al final)
        end = min(start + segment_time, duration)
        current_duration = end - start
        
        # Si el chunk es muy pequeño (<1s) y no es el único, saltarlo
        if current_duration < 1.0 and idx > 0:
            break

        out_name = f"chunk_{idx:03d}.mp3"
        out_path = os.path.join(output_dir, out_name)
        
        # Extraer segmento preciso
        # -ss antes de -i es más rápido pero menos preciso, después de -i es preciso.
        # Para audio mp3, precisión aceptable.
        cmd = [
            "ffmpeg", "-y",
            "-ss", str(start),
            "-t", str(current_duration),
            "-i", input_path,
            "-c:a", "libmp3lame", "-b:a", "64k", "-vn",
            out_path
        ]
        
        try:
            subprocess.run(cmd, capture_output=True, check=True)
            chunks.append(out_path)
        except subprocess.CalledProcessError as e:
            logging.error(f"Error extrayendo chunk {idx}: {e}")
        
        # Avanzar start (segment_time - overlap)
        step = segment_time - overlap
        if step <= 0: step = segment_time # Evitar bucle infinito si overlap >= segment_time
        
        start += step
        idx += 1

    logging.info(f"Split completado: {len(chunks)} chunks generados (Duration: {duration}s, Overlap: {overlap}s).")
    return chunks

def _transcribe_chunk(model: WhisperModel, chunk_path: str) -> str:
    """Procesa un solo chunk con Faster-Whisper y limpieza de alucinaciones."""
    logging.info(f"Transcribiendo chunk: {os.path.basename(chunk_path)}")
    try:
        # vad_filter=True activa la detección de voz para ignorar silencios (principal causa de alucinaciones)
        # vad_parameters: defaults suelen ser ok.
        segments, _ = model.transcribe(
            chunk_path, 
            language="es", 
            beam_size=5, 
            vad_filter=True,
            vad_parameters=dict(min_silence_duration_ms=500)
        )
        
        # Filtrado de texto basura conocido
        blacklist = [
            "Subtítulos por la comunidad de Amara.org",
            "Subtítulos realizados por la comunidad de Amara.org",
            "Amara.org",
            "¡Suscríbete!",
            "Suscríbete"
        ]
        
        cleaned_segments = []
        for segment in segments:
            text = segment.text.strip()
            
            # Limpieza básica
            for bad_phrase in blacklist:
                if bad_phrase.lower() in text.lower():
                    # Reemplazar la frase insensible a mayúsculas es complejo en una línea,
                    # pero comúnmente viene exacta. 
                    # Si el segmento ES solo la frase basura, lo ignoramos.
                    if len(text) < len(bad_phrase) + 5: 
                        text = ""
                    else:
                        text = text.replace(bad_phrase, "") # Simple replace
            
            if text:
                cleaned_segments.append(text)
                
        return " ".join(cleaned_segments)
    except Exception as e:
        logging.error(f"Error en chunk {chunk_path}: {e}")
        raise

@app.post("/transcribe", response_model=TranscribeResponse)
async def transcribe(request: TranscribeRequest):
    """
    Endpoint optimizado: Descarga -> Split -> Transcripción Paralela (Model Pool) -> Join
    """
    video_url = request.video_url.strip()
    if not video_url:
        raise HTTPException(status_code=400, detail="video_url vacío")

    tmpdir = tempfile.mkdtemp()
    video_path = os.path.join(tmpdir, "video.mp4")
    
    try:
        loop = asyncio.get_event_loop()
        executor = app.state.executor
        model_pool = app.state.model_pool

        # 1. Descargar
        logging.info("Descargando video...")
        await loop.run_in_executor(executor, partial(_download_video, video_url, video_path))
        
        # 2. Verificar archivo
        if not os.path.exists(video_path) or os.path.getsize(video_path) == 0:
             raise HTTPException(status_code=400, detail="Descarga fallida (archivo vacío)")

        # 3. Split (chunking)
        # Dividimos en segmentos de 10 min (600s)
        logging.info("Dividiendo video en chunks...")
        chunks = await loop.run_in_executor(
            executor, 
            partial(_split_audio, video_path, tmpdir, 200, 0)
        )
        
        if not chunks:
             # Si el video es muy corto o falló algo sutil, intentar transcribir directo el mp4
             logging.warning("No se generaron chunks (video corto?), intentando directo video.mp4")
             chunks = [video_path]

        # 4. Transcripción Paralela con Pool
        logging.info(f"Iniciando transcripción paralela de {len(chunks)} chunks con Pool de {MAX_WORKERS} modelos...")
        
        def process_chunk_with_pool(chunk_path):
            # Obtener modelo del pool (bloquea hasta que haya uno libre)
            model = model_pool.get()
            try:
                return _transcribe_chunk(model, chunk_path)
            finally:
                # SIEMPRE devolver al pool
                model_pool.put(model)

        def process_all_chunks():
            # Usar ThreadPool para lanzar tareas 'process_chunk_with_pool'
            # max_workers=MAX_WORKERS para que coincida con el tamaño del pool
            with ThreadPoolExecutor(max_workers=MAX_WORKERS) as chunk_executor:
                results = list(chunk_executor.map(process_chunk_with_pool, chunks))
            return results

        transcriptions = await loop.run_in_executor(executor, process_all_chunks)
        
        # 5. Concatenar
        full_text = " ".join(transcriptions)
        logging.info(f"Transcripción final completa: {len(full_text)} caracteres")
        
        return TranscribeResponse(transcription=full_text)

    except Exception as e:
        logging.error(f"Error global en /transcribe: {e}\n{traceback.format_exc()}")
        raise HTTPException(status_code=500, detail=str(e))
        
    finally:
        try:
            shutil.rmtree(tmpdir, ignore_errors=True)
        except Exception:
            pass

@app.post("/transcribe-stream")
async def transcribe_stream(http_request: Request, body: TranscribeRequest):
    """
    Versión Streaming Legacy. Usa un modelo del pool y lo retiene todo el tiempo.
    """
    video_url = body.video_url.strip()
    if not video_url:
        raise HTTPException(status_code=400, detail="video_url vacío")

    model_pool = http_request.app.state.model_pool
    
    async def event_generator():
        tmpdir = tempfile.mkdtemp()
        video_path = os.path.join(tmpdir, "video.mp4")
        
        # Adquirir modelo
        model = model_pool.get()
        
        try:
            yield f"data: {json.dumps({'type': 'status', 'message': 'Descargando video...', 'progress': 0})}\n\n"
            
            # Descarga
            loop = asyncio.get_event_loop()
            await loop.run_in_executor(None, partial(_download_video, video_url, video_path))
            
            yield f"data: {json.dumps({'type': 'status', 'message': 'Video descargado. Iniciando Faster-Whisper...', 'progress': 10})}\n\n"
            
            # Inferencia monolítica
            segments, info = model.transcribe(video_path, language="es", beam_size=5, vad_filter=True)
            total_duration = info.duration
            full_text = []

            # Cola para streaming desde thread
            q = queue.Queue()
            
            def worker():
                try:
                    for segment in segments:
                        q.put({"type": "segment", "data": segment})
                    q.put({"type": "done"})
                except Exception as e:
                    q.put({"type": "error", "error": str(e)})

            t = threading.Thread(target=worker)
            t.start()
            
            processed_time = 0
            while True:
                try:
                    item = await loop.run_in_executor(None, lambda: q.get(timeout=0.5))
                    
                    if item["type"] == "done": break
                    if item["type"] == "error":
                        yield f"data: {json.dumps({'type': 'error', 'message': item['error']})}\n\n"
                        return
                    
                    seg = item["data"]
                    full_text.append(seg.text)
                    processed_time = seg.end
                    progress = 10 + int((processed_time / total_duration) * 89)
                    
                    yield f"data: {json.dumps({
                        'type': 'segment', 
                        'text': seg.text, 
                        'start': seg.start, 
                        'end': seg.end, 
                        'progress': progress
                    })}\n\n"
                    
                except queue.Empty:
                    yield f"data: {json.dumps({'type': 'heartbeat'})}\n\n"
            
            t.join()
            final_text = " ".join(full_text)
            yield f"data: {json.dumps({'type': 'done', 'transcription': final_text, 'progress': 100})}\n\n"

        except Exception as e:
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"
        finally:
            shutil.rmtree(tmpdir, ignore_errors=True)
            # Liberar modelo
            model_pool.put(model)
            
    return StreamingResponse(event_generator(), media_type="text/event-stream")

class TranscribeTestRequest(BaseModel):
    chunk_duration: int = 600
    overlap: int = 0

@app.post("/transcribe-test")
async def transcribe_test(
    file: UploadFile = File(...), 
    chunk_duration: int = Form(600),
    overlap: int = Form(0)
):
    """
    Endpoint de prueba para subida directa de archivos (multipart/form-data).
    Realiza streaming de eventos SSE con logs y resultados parciales de chunks.
    """
    
    async def event_generator():
        tmpdir = tempfile.mkdtemp()
        video_path = os.path.join(tmpdir, file.filename or "uploaded_video.mp4")
        
        try:
            # 1. Guardar archivo subido
            yield f"data: {json.dumps({'type': 'log', 'message': f'Recibiendo archivo: {file.filename}'})}\n\n"
            
            with open(video_path, "wb") as f:
                while content := await file.read(1024 * 1024):  # 1MB chunks
                    f.write(content)
            
            file_size_mb = os.path.getsize(video_path) / (1024 * 1024)
            yield f"data: {json.dumps({'type': 'log', 'message': f'Archivo guardado ({file_size_mb:.2f} MB). Iniciando proceso...'})}\n\n"

            # 2. Split
            yield f"data: {json.dumps({'type': 'log', 'message': f'Dividiendo video en chunks de {chunk_duration}s (Overlap: {overlap}s)...'})}\n\n"
            
            loop = asyncio.get_event_loop()
            executor = app.state.executor
            model_pool = app.state.model_pool
            
            try:
                chunks = await loop.run_in_executor(
                    executor, 
                    partial(_split_audio, video_path, tmpdir, chunk_duration, overlap)
                )
            except Exception as e:
                yield f"data: {json.dumps({'type': 'error', 'message': f'Error en split: {str(e)}'})}\n\n"
                return

            if not chunks:
                yield f"data: {json.dumps({'type': 'log', 'message': 'No se generaron chunks. Usando archivo original.'})}\n\n"
                chunks = [video_path]
            else:
                yield f"data: {json.dumps({'type': 'log', 'message': f'Generados {len(chunks)} chunks.'})}\n\n"
                yield f"data: {json.dumps({'type': 'init', 'total_chunks': len(chunks)})}\n\n"

            # 3. Transcripción Paralela con Streaming de Resultados
            logging.info(f"Iniciando transcripción con Pool de {MAX_WORKERS} modelos...")
            yield f"data: {json.dumps({'type': 'log', 'message': f'Iniciando transcripción con {MAX_WORKERS} workers en Pool...'})}\n\n"
            
            # Cola para comunicar resultados
            result_queue = queue.Queue()
            
            def process_chunk(index, chunk_path):
                # Adquirir modelo del pool
                model = model_pool.get()
                try:
                    text = _transcribe_chunk(model, chunk_path)
                    result_queue.put({
                        "type": "chunk_result", 
                        "index": index, 
                        "text": text,
                        "chunk_name": os.path.basename(chunk_path)
                    })
                except Exception as e:
                    result_queue.put({
                        "type": "log", 
                        "message": f"Error transcribiendo chunk {index}: {str(e)}"
                    })
                    result_queue.put({
                        "type": "chunk_error", 
                        "index": index,
                        "error": str(e)
                    })
                finally:
                    # Devolver modelo
                    model_pool.put(model)

            # Lanzar tareas en el executor
            futures = []
            for i, chunk in enumerate(chunks):
                future = executor.submit(process_chunk, i, chunk)
                futures.append(future)
            
            # Monitorear cola y enviar eventos
            completed_count = 0
            while completed_count < len(chunks):
                try:
                    # Espera no bloqueante del loop async
                    item = await loop.run_in_executor(None, result_queue.get, True, 0.5) 
                    
                    yield f"data: {json.dumps(item)}\n\n"
                    
                    if item.get("type") in ["chunk_result", "chunk_error"]:
                        completed_count += 1
                        progress = int((completed_count / len(chunks)) * 100)
                        yield f"data: {json.dumps({'type': 'progress', 'percent': progress})}\n\n"
                        
                except queue.Empty:
                    # Chequear si hubo excepciones fatales en submit (ver future status si se quisiera)
                    yield f"data: {json.dumps({'type': 'heartbeat'})}\n\n"

            yield f"data: {json.dumps({'type': 'log', 'message': 'Proceso completado.'})}\n\n"
            yield f"data: {json.dumps({'type': 'done'})}\n\n"

        except Exception as e:
            logging.error(f"Error en transcribe_test: {e}\n{traceback.format_exc()}")
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"
        finally:
            shutil.rmtree(tmpdir, ignore_errors=True)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        }
    )
