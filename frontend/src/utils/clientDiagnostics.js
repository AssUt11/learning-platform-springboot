// Keep only a short, local diagnostic trail. Never record tokens, questions,
// response bodies, query strings, or user details.
export function recordClientFailure(kind, error, id = `ZD-${Date.now().toString(36)}`) {
  const record = {
    id,
    kind,
    name: error?.name || "Error",
    path: location.pathname,
    at: new Date().toISOString()
  };
  try {
    const previous = JSON.parse(sessionStorage.getItem("learning_client_failures") || "[]");
    sessionStorage.setItem(
      "learning_client_failures",
      JSON.stringify([...(Array.isArray(previous) ? previous : []), record].slice(-20))
    );
  } catch {
    /* A storage failure must never block the recovery screen. */
  }
  if (import.meta.env.DEV) console.error("知度课堂页面错误", record, error);
  return id;
}

export function installClientDiagnostics() {
  window.addEventListener("error", (event) => {
    if (event.error) recordClientFailure("runtime", event.error);
  });
  window.addEventListener("unhandledrejection", (event) =>
    recordClientFailure("promise", event.reason)
  );
}
