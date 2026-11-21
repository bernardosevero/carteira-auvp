import { AuvpError } from "./client";

const STATUS_BY_CODE: Record<AuvpError["code"], number> = {
  not_connected: 409,
  expired: 409,
  read_only: 405,
  bad_path: 400,
  http: 502,
  network: 502,
  timeout: 504,
  unexpected: 502,
};

/** Maps a client error to our API's JSON answer (never includes credentials). */
export function errorResponse(error: unknown): Response {
  if (!(error instanceof AuvpError)) throw error;
  return Response.json(
    {
      error: error.code,
      message: error.message,
      upstreamStatus: error.status,
      upstreamBody: error.body,
    },
    { status: STATUS_BY_CODE[error.code] },
  );
}
