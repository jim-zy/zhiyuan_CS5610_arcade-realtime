import type { Room } from './rooms.js';
import { setTimeout as sleep } from 'node:timers/promises';

const API_URL = process.env.API_URL ?? '';
const SERVICE_SECRET = process.env.SERVICE_SECRET ?? '';
const RETRY_MS = Number(process.env.API_RETRY_MS) || 5000;
const TIMEOUT_MS = Number(process.env.API_TIMEOUT_MS) || 10000;
const MAX_ATTEMPTS = 20;


interface StartBody  { players: { userId: string; username: string }[] }
interface ResultBody { winner: { userId: string; username: string } }

async function callApi(path: string, body: unknown): Promise<void> {
    for (let i = 1; i <= MAX_ATTEMPTS; i++) {
        try {
            const res = await fetch(`${API_URL}/api/internal${path}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Service-Secret': SERVICE_SECRET
                },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(TIMEOUT_MS)
            });
            if (res.ok) return;
            if (res.status < 500) {
                console.error(`API call to ${path} failed with status ${res.status}: ${await res.text()}`);
                return;
            }
            console.error(`API call to ${path} failed with status ${res.status}, attempt ${i} of ${MAX_ATTEMPTS}`);
        } catch (error) {
            console.error(`API call to ${path} failed on attempt ${i} of ${MAX_ATTEMPTS}:`, error);
        }
        await sleep(RETRY_MS);
    }
    console.error(`API call to ${path} gave up after ${MAX_ATTEMPTS} attempts`);
}

export function notifyStart(room: Room): void {
    const body: StartBody = {
        players: [...room.members].map(([id, m]) => ({ userId: id, username: m.username }))
    };
    void callApi(`/rooms/${room.id}/start`, body);
}

export function notifyResult(room: Room): void {
    const winnerId = room.state?.winnerId;
    if (!room.state || !winnerId) return;
    const winner = room.state.players.find((p) => p.id === winnerId);
    if (!winner) {
        console.error("No winner found for room", room.id);
        return;
    }
    const body: ResultBody = { winner: { userId: winner.id, username: winner.username } };
    void callApi(`/rooms/${room.id}/result`, body);
}