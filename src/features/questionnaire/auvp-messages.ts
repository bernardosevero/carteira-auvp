import { AuvpError } from "@/server/auvp/client";

const LOGIN = "Rode `npm run auvp:login` e tente de novo.";

/** pt-BR message for the toast (#26); never includes the session or the upstream body. */
export function auvpErrorMessage(error: unknown): string {
  if (!(error instanceof AuvpError)) {
    // parseSecretKey: the server has no AUVP_SECRET_KEY.
    if (error instanceof Error && error.message.includes("AUVP_SECRET_KEY"))
      return `AUVP não configurada no servidor: ${error.message}`;
    throw error;
  }
  switch (error.code) {
    case "not_connected":
      return `AUVP Analítica não conectada. ${LOGIN}`;
    case "expired":
      return `Sessão da AUVP expirou. ${LOGIN}`;
    case "timeout":
      return "A AUVP não respondeu a tempo. Tente de novo em instantes.";
    case "network":
      return "Falha de rede ao consultar a AUVP. Tente de novo.";
    case "unexpected":
      return `${error.message}: as sugestões precisam ser atualizadas no app.`;
    default:
      return `A AUVP respondeu com erro${error.status ? ` (${error.status})` : ""}. Tente de novo mais tarde.`;
  }
}

/** Without a valid session (or key) nothing else will work, so the bulk preview stops. */
export const isSessionError = (error: unknown) =>
  !(error instanceof AuvpError) || error.code === "expired" || error.code === "not_connected";
