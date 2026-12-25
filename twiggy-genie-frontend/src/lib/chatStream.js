const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

export async function streamGenieChat({
  token,
  messages,
  onToolStart,
  onToolEnd,
  onDelta,
  onDone,
  onError,
  signal,
}) {
  const res = await fetch(`${API_URL}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ messages }),
    signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    onError?.(errText || `HTTP ${res.status}`);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const processBlock = (rawEvent) => {
    let eventName = "message";
    let dataStr = "";

    for (const line of rawEvent.split("\n")) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataStr += line.slice(5).trim();
      }
    }

    if (!dataStr) return null;

    let data;
    try {
      data = JSON.parse(dataStr);
    } catch {
      return null;
    }

    if (eventName === "tool_start") onToolStart?.(data);
    else if (eventName === "tool_end") onToolEnd?.(data);
    else if (eventName === "delta") onDelta?.(data.text || "");
    else if (eventName === "done") onDone?.(data.text || "");
    else if (eventName === "error") onError?.(data.message || "Unknown error");

    return eventName;
  };

  while (true) {
    const { value, done } = await reader.read();

    if (done) {
      if (buffer.trim()) processBlock(buffer);
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() || "";

    for (const rawEvent of events) {
      const eventName = processBlock(rawEvent);
      if (eventName === "done" || eventName === "error") {
        await reader.cancel().catch(() => {});
        return;
      }
    }
  }
}