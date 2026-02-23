import { useEffect, useRef } from "react";

export function useRecognizer({ listening, onTranscript }) {
  const wsRef = useRef(null);
  const audioContextRef = useRef(null);

  // --- helper to ignore noise / filler words / single letters ---
  function cleanTranscript(text) {
    if (!text) return "";
    const cleaned = text.toLowerCase().trim();
    if (cleaned.length <= 1) return ""; // ignore single-letter noise
    const badTokens = ["i", "uh", "um", "ah", "a", "and"];
    if (badTokens.includes(cleaned)) return "";
    return cleaned;
  }

  useEffect(() => {
    if (!listening) {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.close();
      }
      if (
        audioContextRef.current &&
        audioContextRef.current.state !== "closed"
      ) {
        audioContextRef.current.close();
      }
      return;
    }

    const ws = new WebSocket(
      "wss://aigateway.prognocis.biz:441/AWSServiceGateway/transcribe"
    );

    ws.onopen = async () => {
      try {
        const micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        const audioContext = new AudioContext({ sampleRate: 16000 });
        audioContextRef.current = audioContext;

        await audioContext.audioWorklet.addModule(
          "javascript/pcm-processor.js"
        );

        const source = audioContext.createMediaStreamSource(micStream);
        const workletNode = new AudioWorkletNode(audioContext, "pcm-processor");

         workletNode.port.onmessage = (event) => {
          const float32Data = new Float32Array(event.data);
          let sumSquares = 0;
          for (let i = 0; i < float32Data.length; i++) {
            sumSquares += float32Data[i] * float32Data[i];
          }
          const rms = Math.sqrt(sumSquares / float32Data.length);
          const volumeThreshold = 0.01; // adjust if needed

          if (rms < volumeThreshold) return; // ignore silence / very quiet audio

          if (ws.readyState === WebSocket.OPEN) {
            ws.send(event.data);
          }
        };
        // workletNode.port.onmessage = (event) => {
        //   if (ws.readyState === WebSocket.OPEN) {
        //     ws.send(event.data);
        //   }
        // };

        source.connect(workletNode).connect(audioContext.destination);
      } catch (err) {
        console.error("Error setting up audio:", err);
      }
    };

    ws.onmessage = (event) => {
      let transcript;
      try {
        // If your backend sends JSON with partial/final info
        const data = JSON.parse(event.data);
        // Only process finalized transcription
        if (data.isPartial === true) return;
        transcript = cleanTranscript(data.transcript);
      } catch {
        // If backend just sends plain text
        transcript = cleanTranscript(event.data);
      }

      if (transcript) onTranscript(transcript);
    };

    ws.onerror = (err) => {
      console.error("WebSocket error:", err);
    };

    wsRef.current = ws;

    return () => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.close();
      }
      if (
        audioContextRef.current &&
        audioContextRef.current.state !== "closed"
      ) {
        audioContextRef.current.close();
      }
    };
  }, [listening, onTranscript]);
}
