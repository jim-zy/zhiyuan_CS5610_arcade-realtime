import { Hono } from "hono";
import { logger } from "hono/logger";
import { upgradeWebSocket } from "@hono/node-server";
import { serve } from "@hono/node-server";
import { WebSocketServer } from "ws";
import { handleMessage, handleClose, type Connection } from "./connections.js";

if (!process.env.PORT || !process.env.API_URL || !process.env.SERVICE_SECRET || !process.env.TICKET_SECRET) {
    console.error("Missing required env variables");
    process.exit(1);
}

const app = new Hono();
const wss = new WebSocketServer({ noServer: true });

app.use(logger());

app.get("/health", (c) => {
    return c.text("OK");
});

app.get("/ws",
    upgradeWebSocket(() => {
        const conn: Connection = { userId: null, room: null };
        return {
            onMessage: (evt, ws) => handleMessage(conn, evt.data, ws),
            onClose: (_evt, ws) => handleClose(conn, ws),
            onError: () => console.error("Socket error"),
        };
    })
);

serve(
    {
        fetch: app.fetch,
        port: Number(process.env.PORT) || 4000,
        websocket: { server: wss }
    },

    (info) => {
        console.log(`Server listening on port ${info.port}`);
    }
)