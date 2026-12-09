import { Plug } from "lucide-react";
import { getUser } from "@/lib/auth";
import { formatWhen } from "@/lib/dates";
import { appOrigin } from "@/lib/guests";
import { listConnections } from "@/lib/oauth/server";
import { DisconnectButton } from "./DisconnectButton";

/**
 * Ajustes › Conexiones: apps that use my account (Claude, through the MCP
 * connector), each with «Desconectar»; with none, how to connect Claude.
 */
export async function Connections() {
  const user = await getUser();
  const [connections, origin] = await Promise.all([listConnections(user.id), appOrigin()]);
  const now = new Date();

  return (
    <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <Plug aria-hidden size={22} className="mt-0.5 shrink-0 text-primary" />
        <div className="flex flex-col gap-0.5">
          <p className="text-[15px] font-semibold text-ink">Conectar con Claude</p>
          <p className="text-[13px] text-ink-2">
            Pídele a Claude que mire o apunte tus tareas. En Claude: Ajustes › Conectores › Añadir conector
            personalizado, con esta dirección:
          </p>
        </div>
      </div>
      <p className="rounded-xl bg-segment px-3 py-2.5 text-center text-[14px] font-semibold break-all text-ink select-all">
        {origin}/api/mcp
      </p>

      {connections.length > 0 && (
        <ul aria-label="Apps conectadas" className="flex flex-col divide-y divide-divider border-t border-divider">
          {connections.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-3 last:pb-0">
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="truncate text-[15px] font-semibold text-ink">{c.name}</p>
                <p className="text-[13px] text-ink-2">
                  {c.lastUsedAt
                    ? `Último uso: ${formatWhen(c.lastUsedAt, false, now)}`
                    : `Conectado: ${formatWhen(c.connectedAt, false, now)}`}
                </p>
              </div>
              <DisconnectButton id={c.id} name={c.name} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
