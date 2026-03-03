"use client";

import { useState, useEffect, useCallback } from "react";

interface UseSignedPlaybackResult {
    token: string | null;
    loading: boolean;
    error: string | null;
    retry: () => void;
}

/**
 * Hook that fetches a signed playback token from /api/mux-token
 * for Mux assets configured with playback_policy: "signed".
 */
export function useSignedPlayback(
    playbackId: string | null | undefined
): UseSignedPlaybackResult {
    const [token, setToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchToken = useCallback(async (pbId: string) => {
        setLoading(true);
        setError(null);
        console.log("[useSignedPlayback] Stream ID:", pbId);
        try {
            const res = await fetch("/api/mux-token", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ playbackId: pbId, type: "video" }),
            });
            const data = await res.json();
            if (!res.ok) {
                console.error("[useSignedPlayback] API Error:", data);
                throw new Error(data.error || "Error al obtener token");
            }
            console.log("[useSignedPlayback] Token received:", data.token?.substring(0, 20) + "...");
            setToken(data.token);
        } catch (err) {
            console.error("[useSignedPlayback] Catch Error:", err);
            setError(err instanceof Error ? err.message : "Error desconocido");
            setToken(null);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (playbackId) {
            setToken(null);
            fetchToken(playbackId);
        } else {
            setToken(null);
            setError(null);
        }
    }, [playbackId, fetchToken]);

    const retry = useCallback(() => {
        if (playbackId) {
            fetchToken(playbackId);
        }
    }, [playbackId, fetchToken]);

    return { token, loading, error, retry };
}
