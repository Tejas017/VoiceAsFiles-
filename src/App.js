import { useState } from "react";
import { useRecognizer } from "./useRecognizer";

function App() {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");

  useRecognizer({
    listening,
    onTranscript: (text) => {
      console.log("Heard:", text);
      setTranscript((prev) => prev + text + "\n");
    },
  });

  return (
    <div style={{ padding: "2rem" }}>
      <h1>AWS Voice Assistant</h1>
      <button onClick={() => setListening((p) => !p)}>
        {listening ? "Stop" : "Start"} Listening
      </button>
      <pre style={{ marginTop: "1rem", whiteSpace: "pre-wrap" }}>
        {transcript}
      </pre>
    </div>
  );
}

export default App;
